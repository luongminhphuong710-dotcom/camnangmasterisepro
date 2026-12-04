import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db/client";
import { ensureStoreListingColumns } from "@/lib/db/listing-columns";
import { countRecentLeadsFromIp, hasRecentDuplicateLead, insertListingLead } from "@/lib/db/listing-leads";
import { projects, stores } from "@/lib/db/schema";
import { isListingCategory, LISTING_UNIT_TYPES, RENT_CATEGORY_ID } from "@/lib/listings";

// Public endpoint behind the "Nhận thông tin căn này" / "Đăng ký tìm căn" forms
// on rental and resale listings. Leads are stored in `listing_leads` and pulled
// into the "Khách hàng" tab of the BĐS Sheet by its Apps Script (see
// docs/bds-listings.md). Listing details are read from the database, not trusted
// from the browser.

export const runtime = "nodejs";

const NEEDS = ["Thuê", "Mua"] as const;
const MAX_LEADS_PER_IP_PER_10_MIN = 8;

type LeadBody = {
  storeId?: unknown;
  need?: unknown;
  projectId?: unknown;
  unitType?: unknown;
  budget?: unknown;
  name?: unknown;
  phone?: unknown;
  message?: unknown;
  consent?: unknown;
  pageUrl?: unknown;
  website?: unknown;
};

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as LeadBody;
    // Honeypot: real visitors never see or fill this field.
    if (clean(body.website, 200)) return json({ ok: true });

    const name = clean(body.name, 80);
    const phone = normalizePhone(clean(body.phone, 30));
    if (name.length < 2) return json({ message: "Vui lòng nhập họ tên." }, 400);
    if (!phone) return json({ message: "Số điện thoại chưa đúng, ví dụ 0912 345 678." }, 400);
    if (body.consent !== true) return json({ message: "Vui lòng đồng ý để Cẩm nang Masterise liên hệ với bạn." }, 400);

    const ipHash = hashIp(request);
    if (ipHash && (await countRecentLeadsFromIp(ipHash)) >= MAX_LEADS_PER_IP_PER_10_MIN) {
      return json({ message: "Bạn gửi hơi nhanh, vui lòng thử lại sau ít phút." }, 429);
    }

    await ensureStoreListingColumns();
    const storeId = clean(body.storeId, 160) || null;
    const store = storeId ? (await db.select().from(stores).where(eq(stores.id, storeId)))[0] : undefined;
    if (storeId && (!store || !isListingCategory(store.category.trim()))) {
      return json({ message: "Tin này không còn trên web." }, 404);
    }
    if (await hasRecentDuplicateLead(phone, store?.id ?? null)) return json({ ok: true });

    const projectId = store?.projectId.trim() || clean(body.projectId, 120) || null;
    const project = projectId ? (await db.select().from(projects).where(eq(projects.id, projectId)))[0] : undefined;
    const requestedUnit = clean(body.unitType, 40);
    const need = store
      ? store.category.trim() === RENT_CATEGORY_ID
        ? "Thuê"
        : "Mua"
      : NEEDS.find((item) => item === clean(body.need, 10)) ?? null;

    await insertListingLead({
      storeId: store?.id ?? null,
      storeName: store?.name.trim() ?? null,
      category: store?.category.trim() ?? null,
      projectId: project?.id.trim() ?? null,
      projectName: project?.name.trim() ?? null,
      unitType: store?.unitType?.trim() || ((LISTING_UNIT_TYPES as readonly string[]).includes(requestedUnit) ? requestedUnit : null),
      price: store?.price ?? null,
      need,
      budget: clean(body.budget, 80) || null,
      name,
      phone,
      message: clean(body.message, 1000) || null,
      pageUrl: clean(body.pageUrl, 500) || null,
      ipHash,
    });
    return json({ ok: true });
  } catch (error) {
    console.error("listing-leads", error);
    return json({ message: "Chưa gửi được, vui lòng thử lại sau ít phút." }, 500);
  }
}

// Vietnamese mobile / landline: 0xxxxxxxxx (10–11 digits) or +84 / 84 prefix.
function normalizePhone(value: string) {
  let digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+84")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("84") && digits.length >= 11) digits = `0${digits.slice(2)}`;
  return /^0\d{9,10}$/.test(digits) ? digits : "";
}

function hashIp(request: NextRequest) {
  const ip = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "").split(",")[0].trim();
  if (!ip) return null;
  return crypto.createHash("sha256").update(`${ip}|${process.env.STORE_SYNC_SECRET || "camnang"}`).digest("hex").slice(0, 32);
}

function clean(value: unknown, maxLength: number) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
