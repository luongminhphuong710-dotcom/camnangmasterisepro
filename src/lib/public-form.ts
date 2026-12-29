import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

// Shared helpers for the public forms (listing leads, apartment consignments).

// Vietnamese mobile / landline: 0xxxxxxxxx (10–11 digits) or +84 / 84 prefix.
export function normalizePhone(value: string) {
  let digits = value.replace(/[^\d+]/g, "");
  if (digits.startsWith("+84")) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith("84") && digits.length >= 11) digits = `0${digits.slice(2)}`;
  return /^0\d{9,10}$/.test(digits) ? digits : "";
}

// Visitor IP, hashed so rate limits work without storing the address itself.
export function hashIp(request: NextRequest) {
  const ip = (request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "").split(",")[0].trim();
  if (!ip) return null;
  return crypto.createHash("sha256").update(`${ip}|${process.env.STORE_SYNC_SECRET || "camnang"}`).digest("hex").slice(0, 32);
}

// One line of text: whitespace collapsed, trimmed, cut to maxLength.
export function cleanLine(value: unknown, maxLength: number) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

// Multi-line text: keeps line breaks, drops runs of blank lines.
export function cleanParagraphs(value: unknown, maxLength: number) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, maxLength);
}

export function noStoreJson(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
