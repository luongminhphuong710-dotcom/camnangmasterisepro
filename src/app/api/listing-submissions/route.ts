import { eq } from "drizzle-orm";
import { type NextRequest } from "next/server";
import { isConsignImageUrl, signConsignUpload } from "@/lib/cloudinary";
import { db } from "@/lib/db/client";
import {
  countRecentSubmissionsFromIp,
  findRecentDuplicateSubmission,
  insertListingSubmission,
  recordUploadSignature,
} from "@/lib/db/listing-submissions";
import { projects } from "@/lib/db/schema";
import {
  LISTING_CATEGORIES,
  LISTING_DIRECTION_OPTIONS,
  LISTING_FURNITURE_OPTIONS,
  LISTING_UNIT_TYPES,
  MAX_CONSIGN_IMAGES,
  consignSubmissionCode as submissionCode,
  parseVnAmount,
} from "@/lib/listings";
import { cleanLine, cleanParagraphs, hashIp, noStoreJson as json, normalizePhone } from "@/lib/public-form";

// Public endpoint behind the "Đăng tin ký gửi" page (/ky-gui-can-ho).
//   POST ?action=sign  → a Cloudinary signature so the browser uploads photos
//                        straight to Cloudinary (not through Vercel).
//   POST               → saves the listing as waiting for approval. Nothing is
//                        published here: the BĐS Apps Script copies it into the
//                        "Nguồn hàng" tab, emails the admin, and publishes it
//                        once the admin sets the row to OK (docs/bds-listings.md).

export const runtime = "nodejs";

const MAX_SUBMISSIONS_PER_IP_PER_HOUR = 5;
const MAX_SIGNATURES_PER_IP_PER_HOUR = 15;
const OWNER_ROLES = ["Chủ nhà", "Người được chủ nhà ủy quyền", "Môi giới"] as const;

type SubmissionBody = Record<string, unknown>;

export async function POST(request: NextRequest) {
  try {
    if (request.nextUrl.searchParams.get("action") === "sign") return await handleSign(request);
    return await handleSubmit(request);
  } catch (error) {
    console.error("listing-submissions", error);
    return json({ message: "Chưa gửi được, vui lòng thử lại sau ít phút." }, 500);
  }
}

async function handleSign(request: NextRequest) {
  const count = await recordUploadSignature(hashIp(request));
  if (count > MAX_SIGNATURES_PER_IP_PER_HOUR) {
    return json({ message: "Bạn đã tải ảnh nhiều lần, vui lòng thử lại sau ít phút." }, 429);
  }
  return json(signConsignUpload());
}

async function handleSubmit(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as SubmissionBody;
  // Honeypot: real visitors never see or fill this field.
  if (cleanLine(body.website, 200)) return json({ ok: true, code: "" });

  const category = LISTING_CATEGORIES.find((item) => item.id === cleanLine(body.category, 40));
  if (!category) return fail("Chọn hình thức Cho thuê hoặc Chuyển nhượng.");

  const projectId = cleanLine(body.projectId, 120);
  const project = projectId ? (await db.select().from(projects).where(eq(projects.id, projectId)))[0] : undefined;
  if (!project) return fail("Chọn dự án của căn hộ.");

  const unitType = oneOf(LISTING_UNIT_TYPES, body.unitType);
  if (!unitType) return fail("Chọn loại căn.");
  const floor = cleanLine(body.floor, 80);
  if (!floor) return fail("Nhập tòa / tầng của căn hộ.");
  const area = parseVnAmount(cleanLine(body.area, 30), false);
  if (!area || area < 10 || area > 2000) return fail("Diện tích chưa đúng, ví dụ 75 hoặc 65,5.");
  const priceRaw = cleanLine(body.price, 60);
  const price = parseVnAmount(priceRaw, true);
  if (!price || price < 1_000_000) return fail("Giá chưa đọc được, ví dụ 15 triệu hoặc 5,2 tỷ.");
  const furniture = oneOf(LISTING_FURNITURE_OPTIONS, body.furniture);
  if (!furniture) return fail("Chọn tình trạng nội thất.");
  const description = cleanParagraphs(body.description, 3000);
  if (description.length < 20) return fail("Mô tả căn hộ cần ít nhất 20 ký tự.");

  const images = Array.from(
    new Set((Array.isArray(body.images) ? body.images : []).map((item) => cleanLine(item, 400)).filter(Boolean)),
  );
  if (!images.length) return fail("Thêm ít nhất 1 ảnh căn hộ.");
  if (images.length > MAX_CONSIGN_IMAGES) return fail(`Tối đa ${MAX_CONSIGN_IMAGES} ảnh.`);
  if (!images.every(isConsignImageUrl)) return fail("Ảnh chưa tải lên xong, vui lòng chọn lại ảnh.");

  const ownerName = cleanLine(body.ownerName, 80);
  if (ownerName.length < 2) return fail("Nhập họ tên người liên hệ.");
  const ownerPhone = normalizePhone(cleanLine(body.ownerPhone, 30));
  if (!ownerPhone) return fail("Số điện thoại chưa đúng, ví dụ 0912 345 678.");
  const ownerEmail = cleanLine(body.ownerEmail, 120);
  if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) return fail("Email chưa đúng định dạng.");
  const ownerRole = oneOf(OWNER_ROLES, body.ownerRole);
  if (!ownerRole) return fail("Chọn bạn là chủ nhà, người được ủy quyền hay môi giới.");
  if (body.consent !== true) return fail("Vui lòng xác nhận thông tin và đồng ý để Cẩm nang Masterise đăng tin.");

  const ipHash = hashIp(request);
  if (ipHash && (await countRecentSubmissionsFromIp(ipHash)) >= MAX_SUBMISSIONS_PER_IP_PER_HOUR) {
    return json({ message: "Bạn đã gửi nhiều tin trong 1 giờ qua, vui lòng thử lại sau." }, 429);
  }
  const duplicate = await findRecentDuplicateSubmission(ownerPhone);
  if (duplicate) return json({ ok: true, code: submissionCode(duplicate) });

  const seq = await insertListingSubmission({
    category: category.id,
    projectId: project.id.trim(),
    projectName: project.name.trim(),
    floor,
    unitCode: cleanLine(body.unitCode, 40) || null,
    unitType,
    area,
    price,
    priceRaw,
    furniture,
    direction: oneOf(LISTING_DIRECTION_OPTIONS, body.direction),
    legalStatus: cleanLine(body.legalStatus, 160) || null,
    title: cleanLine(body.title, 140) || null,
    description,
    images,
    ownerName,
    ownerPhone,
    ownerEmail: ownerEmail || null,
    ownerRole,
    contactTime: cleanLine(body.contactTime, 120) || null,
    pageUrl: cleanLine(body.pageUrl, 500) || null,
    ipHash,
  });
  return json({ ok: true, code: submissionCode(seq) });
}

function oneOf<T extends string>(options: readonly T[], value: unknown): T | null {
  const text = cleanLine(value, 60);
  return options.find((option) => option === text) ?? null;
}

function fail(message: string) {
  return json({ message }, 400);
}
