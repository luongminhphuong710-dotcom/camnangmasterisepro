"use client";

import Link from "next/link";
import Image from "next/image";
import { BedDouble, Building2, Clock3, Eye, MapPin, Ruler, Star } from "lucide-react";
import { fallbackImage as staticFallbackImage, storeCategories as staticStoreCategories } from "@/lib/data";
import type { Project, Store, StoreCategory } from "@/lib/site-types";
import { StorePhoneContact } from "@/components/StorePhoneContact";
import { getCategoryFromList, shortText } from "@/lib/site-utils";
import { formatListingArea, formatListingPrice, isListingCategory } from "@/lib/listings";

type StoreCardProps = {
  store: Store;
  project?: Project;
  distance?: number | null;
  fallbackImage?: string;
  storeCategories?: readonly StoreCategory[];
};

export function StoreCard({
  store,
  project,
  distance,
  fallbackImage = staticFallbackImage,
  storeCategories = staticStoreCategories,
}: StoreCardProps) {
  const category = getCategoryFromList(storeCategories, store.category);
  const distanceLabel = typeof distance === "number" ? `${distance.toFixed(1)} km` : null;
  const reviewStats = getStoreReviewStats(store);
  const isListing = isListingCategory(store.category);
  const areaLabel = isListing ? formatListingArea(store.area) : "";

  return (
    <article className="store-card group relative flex h-full flex-col">
      <Link className="absolute inset-0 z-10" href={`/gian-hang/${store.id}`} prefetch={true} aria-label={`Xem chi tiết ${store.name}`} />
      <figure>
        <Image
          src={store.image || project?.image || fallbackImage}
          alt={store.name}
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 640px) 50vw, 100vw"
        />
      </figure>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <span className="tag mb-2">{category.label}</span>
          <h3 className="store-card-title">{store.name}</h3>
          {isListing ? <p className="mt-2 text-lg font-semibold leading-tight text-masterise-primary">{formatListingPrice(store)}</p> : null}
          {project ? (
            <span className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-masterise-muted">
              <Building2 size={14} aria-hidden />
              {project.name}
            </span>
          ) : null}
        </div>
        <p className="store-card-note body-text text-sm">{shortText(store.note, 120)}</p>
        <div className="mt-auto grid gap-3">
          <div className="meta-grid">
            {distanceLabel ? (
              <span>
                <MapPin size={14} aria-hidden />
                {distanceLabel}
              </span>
            ) : null}
            {isListing ? (
              <>
                {store.unitType ? (
                  <span>
                    <BedDouble size={14} aria-hidden />
                    {store.unitType}
                  </span>
                ) : null}
                {areaLabel ? (
                  <span>
                    <Ruler size={14} aria-hidden />
                    {areaLabel}
                  </span>
                ) : null}
              </>
            ) : store.hours ? (
              <span>
                <Clock3 size={14} aria-hidden />
                {store.hours}
              </span>
            ) : null}
            {!isListing && reviewStats.count > 0 ? (
              <strong>
                <Star size={14} aria-hidden />
                {reviewStats.rating.toFixed(1)}/5 ({reviewStats.count})
              </strong>
            ) : null}
          </div>
          <div className="action-row relative z-20">
            <Link className="primary-button" href={`/gian-hang/${store.id}`} prefetch={true}>
              <Eye size={15} aria-hidden />
              Xem chi tiết
            </Link>
            <StorePhoneContact className="secondary-button" storeName={store.name} phone={store.phone} />

          </div>
        </div>
      </div>
    </article>
  );
}

function getStoreReviewStats(store: Store) {
  const reviews = "reviews" in store && Array.isArray(store.reviews) ? store.reviews : [];
  if (!reviews.length) return { rating: Number(store.rating || 0), count: Number(store.reviewCount || 0) };
  const rating = reviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviews.length;
  return { rating, count: reviews.length };
}