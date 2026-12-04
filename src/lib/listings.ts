// Rental ("Cho thuê") and resale ("Chuyển nhượng") listings are stores in two
// dedicated categories, with extra fields: unit type, price (VND), area (m²),
// furniture, direction and legal status. Safe to import from client components.

export const RENT_CATEGORY_ID = "cho-thue";
export const TRANSFER_CATEGORY_ID = "chuyen-nhuong";

export const LISTING_CATEGORIES = [
  { id: RENT_CATEGORY_ID, label: "Cho thuê", icon: "key-round" },
  { id: TRANSFER_CATEGORY_ID, label: "Chuyển nhượng", icon: "arrow-left-right" },
] as const;

export const LISTING_UNIT_TYPES = [
  "Studio",
  "1PN",
  "1PN+1",
  "2PN",
  "2PN+1",
  "3PN",
  "4PN",
  "Duplex",
  "Penthouse",
  "Shophouse",
  "Nhà phố",
  "Biệt thự",
] as const;

export const LISTING_FURNITURE_OPTIONS = ["Nhà trống", "Cơ bản", "Đầy đủ", "Cao cấp"] as const;

export const LISTING_DIRECTION_OPTIONS = ["Đông", "Tây", "Nam", "Bắc", "Đông Nam", "Đông Bắc", "Tây Nam", "Tây Bắc"] as const;

export const LISTING_SORT_OPTIONS = [
  { value: "newest", label: "Mới đăng" },
  { value: "price-asc", label: "Giá thấp → cao" },
  { value: "price-desc", label: "Giá cao → thấp" },
] as const;

export type ListingSort = (typeof LISTING_SORT_OPTIONS)[number]["value"];

export type ListingFields = {
  category: string;
  unitType?: string | null;
  price?: number | null;
  area?: number | null;
  furniture?: string | null;
  direction?: string | null;
  legalStatus?: string | null;
};

export function isListingCategory(categoryId: string | undefined | null) {
  return categoryId === RENT_CATEGORY_ID || categoryId === TRANSFER_CATEGORY_ID;
}

export function isListingSort(value: string | null | undefined): value is ListingSort {
  return LISTING_SORT_OPTIONS.some((option) => option.value === value);
}

export function listingPrice(item: { price?: number | null }) {
  const price = Number(item.price);
  return Number.isFinite(price) && price > 0 ? price : null;
}

const decimalFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

// 15000000 → "15 triệu/tháng" (rent); 5200000000 → "5,2 tỷ" (resale).
export function formatListingPrice(item: ListingFields) {
  const price = listingPrice(item);
  if (price === null) return "Giá liên hệ";
  const amount =
    price >= 1_000_000_000
      ? `${decimalFormat.format(price / 1_000_000_000)} tỷ`
      : price >= 1_000_000
        ? `${decimalFormat.format(price / 1_000_000)} triệu`
        : `${decimalFormat.format(price)} đ`;
  return item.category === RENT_CATEGORY_ID ? `${amount}/tháng` : amount;
}

export function formatListingArea(area: number | null | undefined) {
  const value = Number(area);
  return Number.isFinite(value) && value > 0 ? `${decimalFormat.format(value)} m²` : "";
}

// Order of unit types for the filter chips: the standard list first, then any
// custom type typed in the CMS.
export function sortUnitTypes(types: Iterable<string>) {
  const known = LISTING_UNIT_TYPES as readonly string[];
  return [...new Set(types)]
    .filter(Boolean)
    .sort((a, b) => {
      const ai = known.indexOf(a);
      const bi = known.indexOf(b);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? Infinity : ai) - (bi === -1 ? Infinity : bi);
      return a.localeCompare(b, "vi");
    });
}
