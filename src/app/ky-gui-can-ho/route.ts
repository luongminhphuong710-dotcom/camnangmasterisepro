import { eq } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/lib/db/client";
import { siteSettings } from "@/lib/db/schema";

// "Ký gửi căn hộ" buttons point here. The BĐS Apps Script stores the Google
// Form link in site_settings ("bds-consign-form-url") when it creates the Form,
// so the Form can be replaced without changing the site. Until then, visitors
// land on the contact page.

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  let target = "";
  try {
    const row = (await db.select().from(siteSettings).where(eq(siteSettings.key, "bds-consign-form-url")))[0];
    const url = (row?.value as { url?: unknown } | undefined)?.url;
    if (typeof url === "string" && /^https:\/\/(forms\.gle|docs\.google\.com\/forms)\//.test(url)) target = url;
  } catch (error) {
    console.error("ky-gui-can-ho", error);
  }
  return NextResponse.redirect(target || new URL("/contact", request.url), { status: 302, headers: { "Cache-Control": "no-store" } });
}
