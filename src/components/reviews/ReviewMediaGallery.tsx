"use client";

import React, { useState } from "react";
import { Play, X, Star, BadgeCheck } from "lucide-react";
import type { ProductReview } from "@/types/review";
import { getOptimizedCloudinaryImageUrl } from "@/lib/cloudinary/upload";

interface ReviewMediaGalleryProps {
  reviews: ProductReview[];
}

interface GalleryMediaItem {
  type: "image" | "video";
  url: string;
  thumbnailUrl?: string;
  review: ProductReview;
}

export function ReviewMediaGallery({ reviews }: ReviewMediaGalleryProps) {
  const [activeMedia, setActiveMedia] = useState<GalleryMediaItem | null>(null);

  const imageItems: GalleryMediaItem[] = [];
  const videoItems: GalleryMediaItem[] = [];

  for (const rev of reviews) {
    if (rev.status !== "approved") continue;
    for (const img of rev.images || []) {
      imageItems.push({ type: "image", url: img.url, review: rev });
    }
    for (const vid of rev.videos || []) {
      videoItems.push({
        type: "video",
        url: vid.url,
        thumbnailUrl: vid.thumbnailUrl,
        review: rev,
      });
    }
  }

  if (imageItems.length === 0 && videoItems.length === 0) return null;

  return (
    <div className="space-y-6 pt-6 border-t border-[#E5DDD3]">
      {/* Customer Images Grid */}
      {imageItems.length > 0 && (
        <div>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-[#6B5F56] font-semibold mb-3">
            CUSTOMER PHOTOS ({imageItems.length})
          </h3>
          <div className="grid grid-cols-3 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
            {imageItems.map((item, idx) => (
              <button
                key={item.url + idx}
                type="button"
                onClick={() => setActiveMedia(item)}
                className="relative aspect-square rounded-[6px] overflow-hidden bg-[#EAE3DA] border border-[#D8CFC4] hover:opacity-90 transition-opacity cursor-pointer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getOptimizedCloudinaryImageUrl(item.url, 320)}
                  alt={`Photo by ${item.review.customerName}`}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Customer Videos Grid */}
      {videoItems.length > 0 && (
        <div>
          <h3 className="text-[11px] uppercase tracking-[0.14em] text-[#6B5F56] font-semibold mb-3">
            CUSTOMER VIDEOS ({videoItems.length})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {videoItems.map((item, idx) => (
              <button
                key={item.url + idx}
                type="button"
                onClick={() => setActiveMedia(item)}
                className="relative aspect-video rounded-[6px] overflow-hidden bg-[#14100D] border border-[#D8CFC4] group cursor-pointer"
              >
                {item.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumbnailUrl}
                    alt={`Video by ${item.review.customerName}`}
                    loading="lazy"
                    className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition-opacity"
                  />
                ) : (
                  <video
                    src={item.url}
                    muted
                    preload="metadata"
                    className="w-full h-full object-cover opacity-80"
                  />
                )}
                <span className="absolute inset-0 flex items-center justify-center">
                  <span className="w-9 h-9 rounded-full bg-[#211A16]/85 text-[#FFFFFF] flex items-center justify-center">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                </span>
                <span className="absolute bottom-1.5 left-2 text-[10px] text-white/90 truncate max-w-[85%] drop-shadow">
                  {item.review.customerName}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox / Video Modal */}
      {activeMedia && (
        <div
          className="fixed inset-0 z-50 bg-[#211A16]/90 flex items-center justify-center p-4"
          onClick={() => setActiveMedia(null)}
        >
          <div
            className="relative w-full max-w-[840px] bg-[#FFFFFF] rounded-[12px] overflow-hidden shadow-2xl grid grid-cols-1 md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setActiveMedia(null)}
              aria-label="Close media viewer"
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-[#211A16]/80 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="md:col-span-7 bg-[#0E0B09] flex items-center justify-center min-h-[300px] max-h-[72vh]">
              {activeMedia.type === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={getOptimizedCloudinaryImageUrl(activeMedia.url, 1200)}
                  alt={`Review by ${activeMedia.review.customerName}`}
                  className="max-h-[72vh] w-auto object-contain"
                />
              ) : (
                <video
                  src={activeMedia.url}
                  controls
                  autoPlay
                  className="max-h-[72vh] w-full"
                />
              )}
            </div>

            <div className="md:col-span-5 p-6 flex flex-col justify-between bg-[#F8F5F0]">
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-[#A98B5E]">
                  {Array.from({ length: activeMedia.review.rating }).map(
                    (_, i) => (
                      <Star
                        key={i}
                        className="w-3.5 h-3.5 fill-[#A98B5E] text-[#A98B5E]"
                      />
                    )
                  )}
                </div>
                {activeMedia.review.reviewTitle && (
                  <h4 className="font-serif text-[18px] text-[#211A16]">
                    {activeMedia.review.reviewTitle}
                  </h4>
                )}
                <p className="text-[13px] leading-[1.65] text-[#4A403A]">
                  {activeMedia.review.reviewText}
                </p>
              </div>
              <div className="pt-4 mt-4 border-t border-[#E5DDD3] text-[11px] text-[#6B5F56]">
                <p className="font-semibold text-[#211A16] flex items-center gap-1.5">
                  {activeMedia.review.customerName}
                  {activeMedia.review.verifiedPurchase && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-[#A98B5E] font-medium">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      Verified Purchase
                    </span>
                  )}
                </p>
                <p className="mt-0.5">
                  {new Date(activeMedia.review.createdAt).toLocaleDateString(
                    "en-IN"
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
