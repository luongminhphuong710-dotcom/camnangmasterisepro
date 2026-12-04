import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  Building2,
  Clock3,
  FileText,
  Info,
  Map,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Star,
  TicketPercent,
  type LucideIcon,
} from "lucide-react";
import { ListingLeadDialog } from "@/components/ListingLeadDialog";
import { StoreBreadcrumb } from "@/components/StoreBreadcrumb";
import { StoreCard } from "@/components/StoreCard";
import { StorePhoneContact } from "@/components/StorePhoneContact";
import { StoreReviewBox } from "@/components/StoreReviewBox";
import { StoreHeroGallery } from "@/components/StoreHeroGallery";
import { StoreVoucherTickets } from "@/components/StoreVoucherTickets";
import { getSiteData } from "@/lib/runtime-data";
import { jsonLd, seoMetadata, siteName, siteUrl } from "@/lib/seo";
import type { Store as StoreItem } from "@/lib/site-types";
import { getCategoryFromList, getProjectFromData, shortText, slugify } from "@/lib/site-utils";
import { formatListingArea, formatListingPrice, isListingCategory } from "@/lib/listings";

type StorePageProps = {
  params: Promise<{ id: string }>;
};

type CmsStoreReview = {
  name: string;
  rating: number;
  comment: string;
  images?: Array<{ id: string; name: string; url: string }>;
  isAnonymous?: boolean;
};

type CmsStoreVoucher = {
  code: string;
  title: string;
  description: string;
  expires: string;
  redeemCount?: number;
};

export const revalidate = 300;

export async function generateStaticParams() {
  const data = await getSiteData();
  return data.stores.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: StorePageProps): Promise<Metadata> {
  const { id } = await params;
  const data = await getSiteData();
  const store = findStoreByPath(data.stores, id);
  return seoMetadata({
    title: store ? store.name : "Gian hàng",
    description: store?.note || "Thông tin gian hàng, dịch vụ, ưu đãi và đánh giá cư dân Masterise.",
    path: `/gian-hang/${id}`,
    image: store?.image,
  });
}

export default async function StoreDetailPage({ params }: StorePageProps) {
  const { id } = await params;
  const data = await getSiteData();
  const { fallbackImage, stores, storeCategories } = data;
  const store = findStoreByPath(stores, id);

  if (!store) {
    return (
      <main className="detail-shell store-detail-page">
        <div className="rounded-lg border border-masterise-line bg-white p-8">Không tìm thấy gian hàng.</div>
      </main>
    );
  }

  const project = getProjectFromData(data, store.projectId);
  const category = getCategoryFromList(storeCategories, store.category);
  const isListing = isListingCategory(store.category);
  const listingFacts = isListing
    ? [
        { label: "Loại căn", value: store.unitType },
        { label: "Diện tích", value: formatListingArea(store.area) },
        { label: "Nội thất", value: store.furniture },
        { label: "Hướng ban công", value: store.direction },
        { label: "Pháp lý", value: store.legalStatus },
      ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value))
    : [];
  const cmsStore = store as typeof store & {
    detailContent?: string;
    mapEmbedUrl?: string;
    reviews?: CmsStoreReview[];
    vouchers?: CmsStoreVoucher[];
  };
  // Visitors browsing a store care about the project they are in, so related
  // stores come from the same project first (same category, then rating). Only
  // when the project has no other store do we fall back to the same region.
  // Rental / resale listings only suggest other listings of the same kind, and
  // shops never suggest listings.
  const byRelevance = (a: StoreItem, b: StoreItem) => {
    const aSameCategory = a.category === store.category ? 0 : 1;
    const bSameCategory = b.category === store.category ? 0 : 1;
    return aSameCategory - bSameCategory || storeRating(b) - storeRating(a);
  };
  const isRelatedKind = (item: StoreItem) =>
    item.id !== store.id && (isListing ? item.category === store.category : !isListingCategory(item.category));
  const sameProjectStores = stores.filter((item) => isRelatedKind(item) && item.projectId === store.projectId).sort(byRelevance);
  const showsSameProject = sameProjectStores.length > 0;
  const relatedStores = (
    showsSameProject
      ? sameProjectStores
      : stores
          .filter((item) => isRelatedKind(item) && getProjectFromData(data, item.projectId)?.region === project?.region)
          .sort(byRelevance)
  ).slice(0, 8);
  const projectStoresUrl = project
    ? `/gian-hang?project=${encodeURIComponent(project.id)}${isListing ? `&category=${encodeURIComponent(store.category)}` : ""}`
    : "/gian-hang";
  const relatedLabel = isListing ? `tin ${category.label.toLowerCase()}` : "gian hàng";
  const storeImages = "images" in store && Array.isArray(store.images) ? store.images.map(String) : [];
  const gallery = Array.from(new Set([...storeImages, store.image].flatMap((image) => (image ? [String(image)] : []))));
  const address = [store.floor, project?.name, project?.location, project?.city].filter(Boolean).join(", ");
  const mapQuery = `${store.name} ${address}`;
  const mapSearchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const mapEmbedSrc = googleMapsEmbedSrc(cmsStore.mapEmbedUrl) || `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`;
  const detailContent = sanitizeRichTextHtml(cmsStore.detailContent || "");
  const shortDescription = shortText(store.note, 220);
  const demoReviews = [
    {
      name: "EmpatheticCarrot1687",
      rating: 5,
      isAnonymous: true,
      comment: "Thông tin vị trí rõ ràng, dễ liên hệ và phù hợp để cư dân tra cứu nhanh trước khi đến.",
      images: [
        { id: "demo-review-minh-anh-1", name: "review-demo-1.webp", url: gallery[0] },
        { id: "demo-review-minh-anh-2", name: "review-demo-2.webp", url: gallery[1] ?? gallery[0] },
      ],
    },
    {
      name: "BrightLotus4308",
      rating: 4,
      isAnonymous: true,
      comment: "Dịch vụ thuận tiện trong khu dự án, giờ hoạt động và số điện thoại hiển thị rất dễ nhìn.",
      images: [{ id: "demo-review-gia-huy-1", name: "review-demo-3.webp", url: gallery[2] ?? gallery[0] }],
    },
    {
      name: "UrbanPearl9251",
      rating: 5,
      isAnonymous: true,
      comment: "Mình thích phần hình ảnh và bản đồ, xem trước khá nhanh để biết nên đi lối nào.",
    },
  ];
  const cmsReviews = Array.isArray(cmsStore.reviews) ? cmsStore.reviews.filter((review) => review.name && review.comment) : [];
  const displayReviews = cmsReviews.length ? cmsReviews : demoReviews.filter(() => false);
  const displayRating = displayReviews.length
    ? displayReviews.reduce((total, review) => total + review.rating, 0) / displayReviews.length
    : null;
  const storeVouchers = Array.isArray(cmsStore.vouchers)
    ? cmsStore.vouchers.filter((voucher) => voucher.code.trim() && voucher.description.trim())
    : [];
  const hasVouchers = storeVouchers.length > 0;
  const navItems = [
    { href: "#details", label: "Thông tin chi tiết", icon: FileText },
    ...(hasVouchers ? [{ href: "#offers", label: "Ưu đãi", icon: TicketPercent }] : []),
    { href: "#map", label: "Liên hệ", icon: Phone },
    ...(isListing ? [] : [{ href: "#reviews", label: "Đánh giá", icon: Star }]),
  ];
  const storeJsonLd = {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    name: store.name,
    description: shortDescription,
    image: gallery[0] || fallbackImage,
    url: `${siteUrl}/gian-hang/${store.id}`,
    telephone: store.phone.trim() || undefined,
    address,
    openingHours: isListing ? undefined : store.hours,
    aggregateRating:
      displayRating !== null
        ? {
            "@type": "AggregateRating",
            ratingValue: displayRating.toFixed(1),
            reviewCount: displayReviews.length,
          }
        : undefined,
    isPartOf: {
      "@type": "WebSite",
      name: siteName,
      url: siteUrl,
    },
  };

  return (
    <main className="detail-shell store-detail-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(storeJsonLd) }} />
      <section className="grid gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(320px,3fr)]">
        <div className="grid gap-6">
          <section className="order-2 rounded-lg border border-masterise-line bg-white p-5 shadow-masterise lg:hidden">
            <span className="tag mb-2">
              {category.label}
            </span>
            <h1 className="text-2xl font-semibold leading-[1.22] tracking-normal text-masterise-ink">{store.name}</h1>
            <p className="body-text mt-3 text-sm">{shortDescription}</p>

            {isListing ? <p className="mt-3 text-2xl font-semibold leading-tight text-masterise-primary">{formatListingPrice(store)}</p> : null}
            {listingFacts.length ? (
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                {listingFacts.map((fact) => (
                  <div key={fact.label} className="rounded-md bg-masterise-surface px-3 py-2">
                    <dt className="text-xs font-semibold uppercase text-masterise-primary">{fact.label}</dt>
                    <dd className="mt-0.5 font-semibold text-masterise-ink">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <div className="mt-5 grid gap-3 text-sm text-masterise-muted">
              <span className="flex items-center gap-2">
                <MapPin size={17} aria-hidden className="text-masterise-primary" />
                {[store.floor, project?.name ?? "Khu vực dự án"].filter(Boolean).join(" - ")}
              </span>
              {!isListing && store.hours ? (
                <span className="flex items-center gap-2">
                  <Clock3 size={17} aria-hidden className="text-masterise-primary" />
                  {store.hours}
                </span>
              ) : null}
              {!isListing && displayRating !== null ? (
                <span className="flex items-center gap-2">
                  <Star size={17} aria-hidden className="text-masterise-primary" />
                  {displayRating.toFixed(1)}/5 đánh giá cư dân
                </span>
              ) : null}
            </div>

            {isListing ? (
              <div className="mt-5 grid gap-2">
                <ListingLeadDialog
                  triggerClassName="primary-button w-full"
                  triggerLabel={
                    <>
                      <MessageCircle size={17} aria-hidden />
                      Nhận thông tin căn này
                    </>
                  }
                  title="Nhận thông tin căn này"
                  description={`${store.name} · ${formatListingPrice(store)}. Để lại số điện thoại, Cẩm nang Masterise sẽ liên hệ và kết nối bạn với chủ nhà.`}
                  storeId={store.id}
                />
                <p className="text-xs leading-5 text-masterise-muted">Thông tin chủ nhà được bảo mật. Cẩm nang Masterise kết nối trực tiếp cho bạn.</p>
              </div>
            ) : null}

            <div className={`mt-5 grid gap-3 ${store.phone.trim() ? "grid-cols-2" : "grid-cols-1"}`}>
              <StorePhoneContact storeName={store.name} phone={store.phone} />

              <a
                className="secondary-button"
                href={mapSearchUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Map size={17} aria-hidden />
                Chỉ đường
              </a>
            </div>
          </section>

          <div className="order-1 lg:order-none">
            <StoreBreadcrumb
              storeId={store.id}
              storeName={store.name}
              projectId={project?.id}
              projectName={project?.name}
              categoryId={store.category}
              categoryLabel={category.label}
              isListing={isListing}
            />
            <StoreHeroGallery images={gallery} storeName={store.name} />
          </div>

          <nav
            className="sticky top-0 z-[60] order-4 -mx-[14px] flex min-h-[60px] w-[calc(100%+28px)] items-center self-start overflow-x-auto overflow-y-hidden border border-masterise-line bg-white p-2 shadow-masterise [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:top-[72px] md:mx-0 md:w-auto md:rounded-lg md:gap-2 lg:order-none gap-1"
            aria-label="Điều hướng nội dung gian hàng"
          >
            {navItems.map((item) => {
              const Icon = item.icon;

              return (
              <a
                key={item.href}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold text-masterise-muted transition hover:bg-masterise-soft hover:text-masterise-dark sm:text-sm md:gap-2 md:px-4"
                href={item.href}
              >
                <Icon size={15} aria-hidden className="shrink-0" />
                {item.label}
              </a>
              );
            })}
          </nav>

          <div className="order-6 lg:order-none">
            <ContentBlock id="details" eyebrow="Thông tin chi tiết" title={`Chi tiết ${store.name}`}>
              {detailContent ? (
                <div className="rich-text-content" dangerouslySetInnerHTML={{ __html: detailContent }} />
              ) : (
                <p className="body-text">Thông tin chi tiết của gian hàng đang được cập nhật.</p>
              )}
            </ContentBlock>
          </div>

          {hasVouchers ? (
            <div className="order-7 lg:order-none">
              <ContentBlock id="offers" eyebrow="Ưu đãi" title="Thông tin ưu đãi">
                <StoreVoucherTickets storeName={store.name} vouchers={storeVouchers} />
              </ContentBlock>
            </div>
          ) : null}

          <div className="order-8 lg:order-none">
            <ContentBlock id="map" eyebrow="Liên hệ" title="Chỉ đường đến gian hàng">
              <div className={`mb-4 grid gap-3 ${store.phone.trim() ? "md:grid-cols-2" : ""}`}>
                {store.phone.trim() ? (
                  <p className="flex items-start gap-3 rounded-lg bg-masterise-surface p-4 text-sm font-semibold text-masterise-muted">
                    <Phone className="mt-0.5 shrink-0 text-masterise-primary" size={18} aria-hidden />
                    <span>
                      <span className="mb-1.5 block text-xs font-semibold uppercase text-masterise-primary">Số điện thoại</span>
                      {store.phone}
                    </span>
                  </p>
                ) : null}
                <p className="flex items-start gap-3 rounded-lg bg-masterise-surface p-4 text-sm font-semibold text-masterise-muted">
                  <MapPin className="mt-0.5 shrink-0 text-masterise-primary" size={18} aria-hidden />
                  <span className="leading-[1.45]">
                    <span className="mb-1.5 block text-xs font-semibold uppercase text-masterise-primary">Địa chỉ</span>
                    {address}
                  </span>
                </p>
              </div>
              <div className="overflow-hidden rounded-lg border border-masterise-line bg-masterise-surface">
                <iframe
                  className="h-[320px] w-full"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  src={mapEmbedSrc}
                  title={`Bản đồ ${store.name}`}
                />
              </div>
              <a
                className="secondary-button mt-4 w-fit"
                href={mapSearchUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Navigation size={17} aria-hidden />
                Mở Google Maps
              </a>
            </ContentBlock>
          </div>

          {isListing ? null : (
            <div id="reviews" className="order-9 scroll-mt-[168px] lg:order-none">
              <StoreReviewBox initialReviews={displayReviews} storeId={store.id} />
            </div>
          )}
        </div>

        <aside className="hidden h-fit gap-5 lg:sticky lg:top-[96px] lg:grid">
          <section className="rounded-lg border border-masterise-line bg-white p-5 shadow-masterise">
            <span className="tag mb-2">
              {category.label}
            </span>
            <h1 className="text-2xl font-semibold leading-[1.22] tracking-normal text-masterise-ink">{store.name}</h1>
            <p className="body-text mt-3 text-sm">{shortDescription}</p>

            {isListing ? <p className="mt-3 text-2xl font-semibold leading-tight text-masterise-primary">{formatListingPrice(store)}</p> : null}
            {listingFacts.length ? (
              <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                {listingFacts.map((fact) => (
                  <div key={fact.label} className="rounded-md bg-masterise-surface px-3 py-2">
                    <dt className="text-xs font-semibold uppercase text-masterise-primary">{fact.label}</dt>
                    <dd className="mt-0.5 font-semibold text-masterise-ink">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <div className="mt-5 grid gap-3 text-sm text-masterise-muted">
              <span className="flex items-center gap-2">
                <MapPin size={17} aria-hidden className="text-masterise-primary" />
                {[store.floor, project?.name ?? "Khu vực dự án"].filter(Boolean).join(" - ")}
              </span>
              {!isListing && store.hours ? (
                <span className="flex items-center gap-2">
                  <Clock3 size={17} aria-hidden className="text-masterise-primary" />
                  {store.hours}
                </span>
              ) : null}
              {!isListing && displayRating !== null ? (
                <span className="flex items-center gap-2">
                  <Star size={17} aria-hidden className="text-masterise-primary" />
                  {displayRating.toFixed(1)}/5 đánh giá cư dân
                </span>
              ) : null}
            </div>

            {isListing ? (
              <div className="mt-5 grid gap-2">
                <ListingLeadDialog
                  triggerClassName="primary-button w-full"
                  triggerLabel={
                    <>
                      <MessageCircle size={17} aria-hidden />
                      Nhận thông tin căn này
                    </>
                  }
                  title="Nhận thông tin căn này"
                  description={`${store.name} · ${formatListingPrice(store)}. Để lại số điện thoại, Cẩm nang Masterise sẽ liên hệ và kết nối bạn với chủ nhà.`}
                  storeId={store.id}
                />
                <p className="text-xs leading-5 text-masterise-muted">Thông tin chủ nhà được bảo mật. Cẩm nang Masterise kết nối trực tiếp cho bạn.</p>
              </div>
            ) : null}

            <div className={`mt-5 grid gap-3 ${store.phone.trim() ? "grid-cols-2" : "grid-cols-1"}`}>
              <StorePhoneContact storeName={store.name} phone={store.phone} />

              <a
                className="secondary-button"
                href={mapSearchUrl}
                target="_blank"
                rel="noreferrer"
              >
                <Map size={17} aria-hidden />
                Chỉ đường
              </a>
            </div>
          </section>
        </aside>
      </section>

      {relatedStores.length ? (
        <section className="mt-12 border-t border-masterise-line pt-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xl font-semibold uppercase tracking-normal text-masterise-primary">
              <Building2 size={22} aria-hidden className="shrink-0" />
              {showsSameProject && project ? `${isListing ? category.label : "Gian hàng"} khác tại ${project.name}` : `${isListing ? `Tin ${category.label.toLowerCase()}` : "Gian hàng"} cùng khu vực`}
            </div>
            {showsSameProject && project ? (
              <Link className="secondary-button" href={projectStoresUrl}>
                Xem tất cả {relatedLabel} tại {project.name}
              </Link>
            ) : null}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {relatedStores.map((relatedStore) => (
              <StoreCard
                key={relatedStore.id}
                store={relatedStore}
                project={getProjectFromData(data, relatedStore.projectId)}
                fallbackImage={fallbackImage}
                storeCategories={storeCategories}
              />
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}

function storeRating(store: StoreItem) {
  const reviews = "reviews" in store && Array.isArray(store.reviews) ? store.reviews : [];
  if (!reviews.length) return 0;
  return reviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviews.length;
}

function findStoreByPath(stores: readonly StoreItem[], pathValue: string) {
  const decodedValue = decodeURIComponent(pathValue);
  const slugValue = slugify(decodedValue);
  return stores.find((item) => item.id === decodedValue) ?? stores.find((item) => slugify(item.name) === slugValue);
}

function googleMapsEmbedSrc(value?: string) {
  const rawValue = value?.trim();
  if (!rawValue) return "";
  const iframeSrc = (rawValue.match(/src=["']([^"']+)["']/i)?.[1] || rawValue).replace(/&amp;/g, "&");

  try {
    const url = new URL(iframeSrc);
    const host = url.hostname.replace(/^www\./, "");
    return host === "google.com" || host.endsWith(".google.com") ? url.toString() : "";
  } catch {
    return "";
  }
}

function sanitizeRichTextHtml(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/\s(?:on\w+|style)=("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(href|src)=("|\')\s*javascript:[^"\']*\2/gi, "")
    .trim();
}

function ContentBlock({
  id,
  eyebrow,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  const Icon = sectionIconById[id] ?? Info;

  return (
    <section id={id} className="scroll-mt-[168px] rounded-lg border border-masterise-line bg-white p-5 md:p-6">
      <p className="mb-4 flex items-center gap-2 text-lg font-semibold uppercase tracking-normal text-masterise-primary md:text-xl">
        <Icon size={22} aria-hidden className="shrink-0" />
        {eyebrow}
      </p>
      {children}
    </section>
  );
}

const sectionIconById: Record<string, LucideIcon> = {
  details: FileText,
  offers: TicketPercent,
  map: Phone,
};
