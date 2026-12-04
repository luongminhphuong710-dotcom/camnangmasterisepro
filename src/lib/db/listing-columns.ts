import { sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { LISTING_CATEGORIES } from "@/lib/listings";

// Columns for rental / resale listings live on the stores table. Every code path
// that selects from `stores` must run this first, because Drizzle selects every
// column declared in the schema.
let listingColumnsPromise: Promise<void> | null = null;

export function ensureStoreListingColumns() {
  listingColumnsPromise ??= addListingColumns().catch((error) => {
    listingColumnsPromise = null;
    throw error;
  });
  return listingColumnsPromise;
}

async function addListingColumns() {
  await db.execute(sql`
    ALTER TABLE stores
      ADD COLUMN IF NOT EXISTS unit_type text,
      ADD COLUMN IF NOT EXISTS price double precision,
      ADD COLUMN IF NOT EXISTS area real,
      ADD COLUMN IF NOT EXISTS furniture text,
      ADD COLUMN IF NOT EXISTS direction text,
      ADD COLUMN IF NOT EXISTS legal_status text
  `);
  await addListingCategoriesOnce();
}

// Adds the "Cho thuê" and "Chuyển nhượng" categories once. The marker row means
// a category later renamed or deleted in the CMS is left alone.
const LISTING_CATEGORIES_MARKER = "migration:listing-categories";

async function addListingCategoriesOnce() {
  try {
    const done = await db.execute(sql`SELECT 1 FROM site_settings WHERE key = ${LISTING_CATEGORIES_MARKER} LIMIT 1`);
    if (done.rows.length > 0) return;
    for (const category of LISTING_CATEGORIES) {
      await db.execute(sql`
        INSERT INTO store_categories (id, label, icon)
        VALUES (${category.id}, ${category.label}, ${category.icon})
        ON CONFLICT (id) DO NOTHING
      `);
    }
    const now = new Date().toISOString();
    await db.execute(sql`
      INSERT INTO site_settings (key, value, updated_at)
      VALUES (${LISTING_CATEGORIES_MARKER}, ${JSON.stringify({ ranAt: now })}::jsonb, ${now})
      ON CONFLICT (key) DO NOTHING
    `);
  } catch (error) {
    console.error("addListingCategoriesOnce failed", error);
  }
}
