import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";

// Customers who ask about a rental / resale listing (or ask us to find one).
// Rows are only read by the BĐS Apps Script (with the sync secret), which copies
// them into the "Khách hàng" tab; they never appear in public site data.
let leadsTablePromise: Promise<void> | null = null;

export function ensureListingLeadsTable() {
  leadsTablePromise ??= db
    .execute(sql`
      CREATE TABLE IF NOT EXISTS listing_leads (
        seq bigserial PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now(),
        store_id text,
        store_name text,
        category text,
        project_id text,
        project_name text,
        unit_type text,
        price double precision,
        need text,
        budget text,
        name text NOT NULL,
        phone text NOT NULL,
        message text,
        page_url text,
        ip_hash text
      )
    `)
    .then(() => undefined)
    .catch((error) => {
      leadsTablePromise = null;
      throw error;
    });
  return leadsTablePromise;
}

export type ListingLeadInput = {
  storeId: string | null;
  storeName: string | null;
  category: string | null;
  projectId: string | null;
  projectName: string | null;
  unitType: string | null;
  price: number | null;
  need: string | null;
  budget: string | null;
  name: string;
  phone: string;
  message: string | null;
  pageUrl: string | null;
  ipHash: string | null;
};

export async function insertListingLead(lead: ListingLeadInput) {
  await ensureListingLeadsTable();
  const result = await db.execute(sql`
    INSERT INTO listing_leads
      (store_id, store_name, category, project_id, project_name, unit_type, price, need, budget, name, phone, message, page_url, ip_hash)
    VALUES
      (${lead.storeId}, ${lead.storeName}, ${lead.category}, ${lead.projectId}, ${lead.projectName}, ${lead.unitType}, ${lead.price},
       ${lead.need}, ${lead.budget}, ${lead.name}, ${lead.phone}, ${lead.message}, ${lead.pageUrl}, ${lead.ipHash})
    RETURNING seq
  `);
  return Number((result.rows[0] as { seq: string | number } | undefined)?.seq ?? 0);
}

// Same phone asking about the same listing within a few minutes = double submit.
export async function hasRecentDuplicateLead(phone: string, storeId: string | null) {
  await ensureListingLeadsTable();
  const result = await db.execute(sql`
    SELECT 1 FROM listing_leads
    WHERE phone = ${phone} AND store_id IS NOT DISTINCT FROM ${storeId} AND created_at > now() - interval '5 minutes'
    LIMIT 1
  `);
  return result.rows.length > 0;
}

export async function countRecentLeadsFromIp(ipHash: string) {
  await ensureListingLeadsTable();
  const result = await db.execute(sql`
    SELECT count(*)::int AS total FROM listing_leads WHERE ip_hash = ${ipHash} AND created_at > now() - interval '10 minutes'
  `);
  return Number((result.rows[0] as { total: number } | undefined)?.total ?? 0);
}

export type ListingLeadRow = {
  seq: string | number;
  created_at: string;
  store_id: string | null;
  store_name: string | null;
  category: string | null;
  project_id: string | null;
  project_name: string | null;
  unit_type: string | null;
  price: number | null;
  need: string | null;
  budget: string | null;
  name: string;
  phone: string;
  message: string | null;
  page_url: string | null;
};

export async function listLeadsAfter(afterSeq: number, limit = 200) {
  await ensureListingLeadsTable();
  const result = await db.execute(sql`
    SELECT seq, created_at, store_id, store_name, category, project_id, project_name, unit_type, price,
           need, budget, name, phone, message, page_url
    FROM listing_leads
    WHERE seq > ${afterSeq}
    ORDER BY seq
    LIMIT ${limit}
  `);
  return result.rows as ListingLeadRow[];
}
