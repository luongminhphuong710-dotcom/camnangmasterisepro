import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

// Apartments owners post themselves on /ky-gui-can-ho. Nothing here is public:
// each row waits for approval. The BĐS Apps Script copies new rows into the
// "Nguồn hàng" tab (status "Chờ duyệt") and emails the admin; setting the row to
// OK there publishes the listing through /api/store-submissions?action=publish.
let tablesPromise: Promise<void> | null = null;

export function ensureListingSubmissionTables() {
  tablesPromise ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS listing_submissions (
        seq bigserial PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        category text NOT NULL,
        project_id text,
        project_name text,
        floor text,
        unit_code text,
        unit_type text,
        area real,
        price double precision,
        price_raw text,
        furniture text,
        direction text,
        legal_status text,
        title text,
        description text,
        images jsonb NOT NULL DEFAULT '[]'::jsonb,
        owner_name text NOT NULL,
        owner_phone text NOT NULL,
        owner_email text,
        owner_role text,
        contact_time text,
        page_url text,
        ip_hash text
      )
    `);
    // One row per photo-upload signature handed out, only to rate-limit uploads.
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS listing_upload_signatures (
        id bigserial PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        ip_hash text
      )
    `);
  })().catch((error) => {
    tablesPromise = null;
    throw error;
  });
  return tablesPromise;
}

export type ListingSubmissionInput = {
  category: string;
  projectId: string | null;
  projectName: string | null;
  floor: string | null;
  unitCode: string | null;
  unitType: string | null;
  area: number | null;
  price: number | null;
  priceRaw: string | null;
  furniture: string | null;
  direction: string | null;
  legalStatus: string | null;
  title: string | null;
  description: string | null;
  images: string[];
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string | null;
  ownerRole: string | null;
  contactTime: string | null;
  pageUrl: string | null;
  ipHash: string | null;
};

export async function insertListingSubmission(item: ListingSubmissionInput) {
  await ensureListingSubmissionTables();
  const result = await db.execute(sql`
    INSERT INTO listing_submissions
      (category, project_id, project_name, floor, unit_code, unit_type, area, price, price_raw, furniture, direction,
       legal_status, title, description, images, owner_name, owner_phone, owner_email, owner_role, contact_time, page_url, ip_hash)
    VALUES
      (${item.category}, ${item.projectId}, ${item.projectName}, ${item.floor}, ${item.unitCode}, ${item.unitType}, ${item.area},
       ${item.price}, ${item.priceRaw}, ${item.furniture}, ${item.direction}, ${item.legalStatus}, ${item.title}, ${item.description},
       ${JSON.stringify(item.images)}::jsonb, ${item.ownerName}, ${item.ownerPhone}, ${item.ownerEmail}, ${item.ownerRole},
       ${item.contactTime}, ${item.pageUrl}, ${item.ipHash})
    RETURNING seq
  `);
  return Number((result.rows[0] as { seq: string | number } | undefined)?.seq ?? 0);
}

export async function countRecentSubmissionsFromIp(ipHash: string) {
  await ensureListingSubmissionTables();
  const result = await db.execute(sql`
    SELECT count(*)::int AS total FROM listing_submissions WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'
  `);
  return Number((result.rows[0] as { total: number } | undefined)?.total ?? 0);
}

// Same phone posting again within two minutes = double click on "Gửi tin".
export async function findRecentDuplicateSubmission(phone: string) {
  await ensureListingSubmissionTables();
  const result = await db.execute(sql`
    SELECT seq FROM listing_submissions
    WHERE owner_phone = ${phone} AND created_at > now() - interval '2 minutes'
    ORDER BY seq DESC LIMIT 1
  `);
  const row = result.rows[0] as { seq: string | number } | undefined;
  return row ? Number(row.seq) : 0;
}

// Records a signature request and returns how many this IP had in the last hour.
export async function recordUploadSignature(ipHash: string | null) {
  await ensureListingSubmissionTables();
  await db.execute(sql`DELETE FROM listing_upload_signatures WHERE created_at < now() - interval '1 day'`);
  await db.execute(sql`INSERT INTO listing_upload_signatures (ip_hash) VALUES (${ipHash})`);
  if (!ipHash) return 1;
  const result = await db.execute(sql`
    SELECT count(*)::int AS total FROM listing_upload_signatures WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'
  `);
  return Number((result.rows[0] as { total: number } | undefined)?.total ?? 0);
}

export type ListingSubmissionRow = {
  seq: string | number;
  created_at: string;
  category: string;
  project_id: string | null;
  project_name: string | null;
  floor: string | null;
  unit_code: string | null;
  unit_type: string | null;
  area: number | null;
  price: number | null;
  price_raw: string | null;
  furniture: string | null;
  direction: string | null;
  legal_status: string | null;
  title: string | null;
  description: string | null;
  images: unknown;
  owner_name: string;
  owner_phone: string;
  owner_email: string | null;
  owner_role: string | null;
  contact_time: string | null;
};

export async function listSubmissionsAfter(afterSeq: number, limit = 100) {
  await ensureListingSubmissionTables();
  const result = await db.execute(sql`
    SELECT seq, created_at, category, project_id, project_name, floor, unit_code, unit_type, area, price, price_raw,
           furniture, direction, legal_status, title, description, images, owner_name, owner_phone, owner_email,
           owner_role, contact_time
    FROM listing_submissions
    WHERE seq > ${afterSeq}
    ORDER BY seq
    LIMIT ${limit}
  `);
  return result.rows as ListingSubmissionRow[];
}
