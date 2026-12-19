"use client";

import React, { useMemo, useState } from "react";
import {
  X,
  Upload,
  Trash2,
  Image as ImageIcon,
  Type,
  Link2,
  Eye,
  Search,
  Video,
  Plus,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import {
  BANNER_PAGES,
  DESTINATION_OPTIONS,
  type Banner,
  type BannerButtonStyle,
  type BannerDestinationType,
  type BannerDisplayPosition,
  type BannerDisplayType,
  type BannerHeadingSize,
  type BannerMediaSlide,
  type BannerMediaType,
  type BannerPageType,
  type BannerProductVisibilityMode,
  type BannerStatus,
  type BannerSubtitleSize,
  type BannerTextAlignment,
  type BannerTextPosition,
  type BannerVisibilityMode,
} from "@/types/banner";
import type { Product } from "@/types/ecommerce";
import { uploadBannerMedia } from "@/lib/firebase/banners";
import {
  getEffectiveBannerStatus,
  getPageLabel,
  sanitizeBannerUrl,
} from "@/lib/banners/utils";
import { BannerPreview } from "./BannerPreview";

interface BannerFormModalProps {
  initialBanner?: Banner | null;
  defaultOrder: number;
  products: Product[];
  onClose: () => void;
  onSave: (
    data: Omit<Banner, "id" | "createdAt" | "updatedAt">,
    existingId?: string
  ) => Promise<void>;
}

type FormTab = "media" | "text" | "button" | "visibility";

function isoToDateTimeLocal(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function dateTimeLocalToIso(val: string): string | undefined {
  if (!val) return undefined;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function BannerFormModal({
  initialBanner,
  defaultOrder,
  products,
  onClose,
  onSave,
}: BannerFormModalProps) {
  const [activeTab, setActiveTab] = useState<FormTab>("media");
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  // A. Basic & Media Slides (Image or Video Slider)
  const [bannerName, setBannerName] = useState(initialBanner?.bannerName || "");
  const [description, setDescription] = useState(initialBanner?.description || "");
  const [mediaSlides, setMediaSlides] = useState<BannerMediaSlide[]>(() => {
    if (initialBanner?.mediaSlides && initialBanner.mediaSlides.length > 0) {
      return initialBanner.mediaSlides;
    }
    return [
      {
        id: `slide-${Date.now()}`,
        mediaType: initialBanner?.mediaType || "image",
        desktopUrl: initialBanner?.desktopImage || "",
        mobileUrl: initialBanner?.mobileImage || "",
      },
    ];
  });
  const [altText, setAltText] = useState(initialBanner?.altText || "");

  const primarySlide = mediaSlides[0];
  const desktopImage = primarySlide?.desktopUrl || "";
  const mobileImage = primarySlide?.mobileUrl || "";

  // B. Text & Style
  const [heading, setHeading] = useState(initialBanner?.heading || "");
  const [subtitle, setSubtitle] = useState(initialBanner?.subtitle || "");
  const [textAlignment, setTextAlignment] = useState<BannerTextAlignment>(
    initialBanner?.textAlignment || "center"
  );
  const [textPosition, setTextPosition] = useState<BannerTextPosition>(
    initialBanner?.textPosition || "center"
  );
  const [textColor, setTextColor] = useState(initialBanner?.textColor || "#FFFFFF");
  const [headingSize, setHeadingSize] = useState<BannerHeadingSize>(
    initialBanner?.headingSize || "lg"
  );
  const [subtitleSize, setSubtitleSize] = useState<BannerSubtitleSize>(
    initialBanner?.subtitleSize || "md"
  );
  const [buttonStyle, setButtonStyle] = useState<BannerButtonStyle>(
    initialBanner?.buttonStyle || "light"
  );
  const [overlayOpacity, setOverlayOpacity] = useState<number>(
    initialBanner?.overlayOpacity ?? 35
  );

  // C. Button & Destination
  const [buttonText, setButtonText] = useState(initialBanner?.buttonText || "");
  const [destinationType, setDestinationType] = useState<BannerDestinationType>(
    initialBanner?.destinationType || "SHOP_ALL"
  );
  const [destinationUrl, setDestinationUrl] = useState(
    initialBanner?.destinationUrl || ""
  );
  const [destinationProductId, setDestinationProductId] = useState(
    initialBanner?.destinationProductId || products[0]?.id || ""
  );
  const [buttonTarget, setButtonTarget] = useState<"_self" | "_blank">(
    initialBanner?.buttonTarget || "_self"
  );
  const [ctaProductSearch, setCtaProductSearch] = useState("");

  // D. Visibility, Order & Schedule
  const [selectedPages, setSelectedPages] = useState<BannerPageType[]>(
    initialBanner?.selectedPages || ["HOME"]
  );
  const [visibilityMode, setVisibilityMode] = useState<BannerVisibilityMode>(
    initialBanner?.visibilityMode || "selected"
  );
  const [productVisibilityMode, setProductVisibilityMode] =
    useState<BannerProductVisibilityMode>(
      initialBanner?.productVisibilityMode || "all"
    );
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    initialBanner?.selectedProductIds || []
  );
  const [visibilityProductSearch, setVisibilityProductSearch] = useState("");

  const [displayType, setDisplayType] = useState<BannerDisplayType>(
    initialBanner?.displayType || "carousel"
  );
  const [displayPosition, setDisplayPosition] = useState<BannerDisplayPosition>(
    initialBanner?.displayPosition || "top"
  );
  const [displayOrder, setDisplayOrder] = useState<number>(
    initialBanner?.displayOrder ?? defaultOrder
  );
  const [carouselAutoSlide, setCarouselAutoSlide] = useState<boolean>(
    initialBanner?.carouselAutoSlide ?? true
  );
  const [carouselIntervalSec, setCarouselIntervalSec] = useState<number>(
    Math.round((initialBanner?.carouselIntervalMs || 5000) / 1000)
  );

  const [status, setStatus] = useState<BannerStatus>(
    initialBanner?.status === "scheduled" || initialBanner?.status === "expired"
      ? "active"
      : initialBanner?.status || "active"
  );
  const [startLocal, setStartLocal] = useState(
    isoToDateTimeLocal(initialBanner?.startDate)
  );
  const [endLocal, setEndLocal] = useState(
    isoToDateTimeLocal(initialBanner?.endDate)
  );

  const previewBanner: Banner = useMemo(
    () => {
      const cleanedSlides = mediaSlides
        .filter((s) => Boolean(s.desktopUrl.trim()))
        .map((s) => ({
          id: s.id,
          mediaType: s.mediaType,
          desktopUrl: s.desktopUrl.trim(),
          ...(s.mobileUrl?.trim() ? { mobileUrl: s.mobileUrl.trim() } : {}),
        }));
      const firstValid = cleanedSlides[0];
      return {
        id: initialBanner?.id || "preview",
        bannerName: bannerName || "Untitled Banner",
        description,
        mediaType: firstValid?.mediaType || primarySlide?.mediaType || "image",
        desktopImage: firstValid?.desktopUrl || desktopImage,
        mobileImage: firstValid?.mobileUrl || mobileImage || undefined,
        mediaSlides: cleanedSlides.length > 0 ? cleanedSlides : undefined,
        altText: altText || bannerName || "Promotional Banner",
        heading: heading || undefined,
        subtitle: subtitle || undefined,
        textAlignment,
        textPosition,
        textColor,
        headingSize,
        subtitleSize,
        buttonStyle,
        overlayOpacity,
        buttonText: buttonText || undefined,
        destinationType,
        destinationUrl: destinationUrl || undefined,
        destinationProductId: destinationProductId || undefined,
        buttonTarget,
        selectedPages,
        visibilityMode,
        productVisibilityMode,
        selectedProductIds,
        displayType,
        displayPosition,
        displayOrder,
        carouselAutoSlide,
        carouselIntervalMs: Math.max(2, carouselIntervalSec) * 1000,
        status,
        startDate: dateTimeLocalToIso(startLocal),
        endDate: dateTimeLocalToIso(endLocal),
        createdAt: initialBanner?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    },
    [
      initialBanner,
      bannerName,
      description,
      mediaSlides,
      primarySlide,
      desktopImage,
      mobileImage,
      altText,
      heading,
      subtitle,
      textAlignment,
      textPosition,
      textColor,
      headingSize,
      subtitleSize,
      buttonStyle,
      overlayOpacity,
      buttonText,
      destinationType,
      destinationUrl,
      destinationProductId,
      buttonTarget,
      selectedPages,
      visibilityMode,
      productVisibilityMode,
      selectedProductIds,
      displayType,
      displayPosition,
      displayOrder,
      carouselAutoSlide,
      carouselIntervalSec,
      status,
      startLocal,
      endLocal,
    ]
  );

  const effectiveStatus = getEffectiveBannerStatus(previewBanner);

  const filteredCtaProducts = useMemo(() => {
    const q = ctaProductSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
  }, [products, ctaProductSearch]);

  const filteredVisibilityProducts = useMemo(() => {
    const q = visibilityProductSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q)
    );
  }, [products, visibilityProductSearch]);

  const showProductDetailsRules =
    (visibilityMode === "selected" && selectedPages.includes("PRODUCT_DETAILS")) ||
    (visibilityMode === "except" && !selectedPages.includes("PRODUCT_DETAILS"));

  function updateSlide(
    slideId: string,
    patch: Partial<BannerMediaSlide>
  ) {
    setMediaSlides((prev) =>
      prev.map((s) => (s.id === slideId ? { ...s, ...patch } : s))
    );
  }

  function addSlide(mediaType: BannerMediaType = "image") {
    setMediaSlides((prev) => [
      ...prev,
      {
        id: `slide-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        mediaType,
        desktopUrl: "",
        mobileUrl: "",
      },
    ]);
  }

  function removeSlide(slideId: string) {
    setMediaSlides((prev) => {
      if (prev.length <= 1) {
        return [{ ...prev[0], desktopUrl: "", mobileUrl: "" }];
      }
      return prev.filter((s) => s.id !== slideId);
    });
  }

  function moveSlide(index: number, direction: -1 | 1) {
    setMediaSlides((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  async function handleSlideFile(
    e: React.ChangeEvent<HTMLInputElement>,
    slideId: string,
    target: "desktop" | "mobile",
    mediaType: BannerMediaType
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    const key = `${slideId}-${target}`;
    setUploadingKey(key);
    try {
      const url = await uploadBannerMedia(file, mediaType);
      updateSlide(
        slideId,
        target === "desktop" ? { desktopUrl: url } : { mobileUrl: url }
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : `${mediaType === "video" ? "Video" : "Image"} upload failed.`
      );
    } finally {
      setUploadingKey(null);
      e.target.value = "";
    }
  }

  function togglePage(page: BannerPageType) {
    setSelectedPages((prev) =>
      prev.includes(page) ? prev.filter((p) => p !== page) : [...prev, page]
    );
  }

  function toggleSelectedProduct(productId: string) {
    setSelectedProductIds((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!bannerName.trim()) {
      setActiveTab("media");
      setError("Banner Name is required.");
      return;
    }
    if (!mediaSlides.some((s) => Boolean(s.desktopUrl.trim()))) {
      setActiveTab("media");
      setError("Please upload or enter at least one Desktop Image or Video slide.");
      return;
    }

    if (
      buttonText.trim() &&
      (destinationType === "EXTERNAL_URL" || destinationType === "CUSTOM_URL")
    ) {
      const safe = sanitizeBannerUrl(destinationUrl);
      if (!safe) {
        setActiveTab("button");
        setError(
          "Please enter a valid safe URL (starting with https://, http://, or /)."
        );
        return;
      }
    }

    if (visibilityMode === "selected" && selectedPages.length === 0) {
      setActiveTab("visibility");
      setError("Select at least one page where this banner should appear.");
      return;
    }

    if (
      showProductDetailsRules &&
      productVisibilityMode === "selected" &&
      selectedProductIds.length === 0
    ) {
      setActiveTab("visibility");
      setError(
        "Select at least one product for Product Details Page visibility, or choose All Products."
      );
      return;
    }

    const startIso = dateTimeLocalToIso(startLocal);
    const endIso = dateTimeLocalToIso(endLocal);
    if (startIso && endIso && Date.parse(endIso) <= Date.parse(startIso)) {
      setActiveTab("visibility");
      setError("End Date & Time must be after Start Date & Time.");
      return;
    }

    setSaving(true);
    try {
      const { id: _id, createdAt: _c, updatedAt: _u, ...payload } = previewBanner;
      void _id;
      void _c;
      void _u;
      await onSave(payload, initialBanner?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save banner.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative w-full max-w-[1160px] max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">
              {initialBanner ? `Edit Banner — ${initialBanner.bannerName}` : "Create New Banner"}
            </h2>
            <p className="text-xs text-neutral-500">
              Configure media, text, CTA link, multi-page visibility, and schedule with live preview.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: Form Left + Live Preview Right */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-neutral-200"
        >
          {/* Left Form Column */}
          <div className="lg:col-span-7 p-6 space-y-5">
            {/* Section Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3">
              {[
                { id: "media" as const, label: "1. Media & Info", icon: ImageIcon },
                { id: "text" as const, label: "2. Text & Style", icon: Type },
                { id: "button" as const, label: "3. Button & Link", icon: Link2 },
                { id: "visibility" as const, label: "4. Visibility & Schedule", icon: Eye },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      activeTab === t.id
                        ? "bg-[#211A16] text-white"
                        : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* TAB 1: MEDIA & INFO */}
            {activeTab === "media" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Banner Name (Internal) *
                    </label>
                    <input
                      required
                      value={bannerName}
                      onChange={(e) => setBannerName(e.target.value)}
                      placeholder="e.g. Winter Drop Hero Offer"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Image Alt Text (SEO)
                    </label>
                    <input
                      value={altText}
                      onChange={(e) => setAltText(e.target.value)}
                      placeholder="e.g. WildBeaver Winter Heavyweight Tees"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Internal Description (Optional)
                  </label>
                  <input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Notes for team about this campaign..."
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                  />
                </div>

                {/* Media Slides (Image or Video Slider) */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-neutral-800">
                        Banner Media &amp; Slider ({mediaSlides.length} slide
                        {mediaSlides.length === 1 ? "" : "s"})
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Add an image or video — add 2+ slides to automatically enable a banner slider.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => addSlide("image")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-[11px] font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Image Slide
                      </button>
                      <button
                        type="button"
                        onClick={() => addSlide("video")}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#211A16] text-white text-[11px] font-medium hover:bg-neutral-800 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5 text-[#A98B5E]" />
                        Add Video Slide
                      </button>
                    </div>
                  </div>

                  {/* Prominent Auto-Slide Choice (Yes / Manual Only) when 2+ slides exist */}
                  {mediaSlides.length > 1 && (
                    <div className="p-3.5 rounded-xl border border-[#E7D5B4] bg-[#FAF6EE] space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#211A16]">
                          Auto-Slide Required?
                        </span>
                        <div className="inline-flex rounded-lg border border-[#D8C5A0] bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => setCarouselAutoSlide(true)}
                            className={`px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              carouselAutoSlide
                                ? "bg-[#211A16] text-white"
                                : "text-neutral-600 hover:text-neutral-900"
                            }`}
                          >
                            Yes — Auto-Slide
                          </button>
                          <button
                            type="button"
                            onClick={() => setCarouselAutoSlide(false)}
                            className={`px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                              !carouselAutoSlide
                                ? "bg-[#211A16] text-white"
                                : "text-neutral-600 hover:text-neutral-900"
                            }`}
                          >
                            No — Manual Only
                          </button>
                        </div>
                      </div>

                      {carouselAutoSlide ? (
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#E7D5B4]/60">
                          <span className="text-[11px] text-neutral-600">
                            Slides change automatically every:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={2}
                              max={20}
                              value={carouselIntervalSec}
                              onChange={(e) =>
                                setCarouselIntervalSec(
                                  Math.max(2, Number(e.target.value) || 5)
                                )
                              }
                              className="w-16 px-2 py-1 border border-neutral-300 rounded bg-white text-center font-semibold"
                            />
                            <span className="text-[11px] text-neutral-600">
                              seconds
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-neutral-600">
                          Manual mode — slides only change when the visitor clicks the arrows, dots, or swipes.
                        </p>
                      )}
                    </div>
                  )}

                  {mediaSlides.map((slide, idx) => {
                    const isVideo = slide.mediaType === "video";
                    const deskUploading = uploadingKey === `${slide.id}-desktop`;
                    const mobUploading = uploadingKey === `${slide.id}-mobile`;
                    return (
                      <div
                        key={slide.id}
                        className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#211A16] bg-white border border-neutral-200 px-2 py-0.5 rounded">
                              Slide {idx + 1}
                            </span>
                            <div className="inline-flex rounded-lg border border-neutral-300 bg-white p-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateSlide(slide.id, { mediaType: "image" })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                                  !isVideo
                                    ? "bg-[#211A16] text-white"
                                    : "text-neutral-600 hover:text-neutral-900"
                                }`}
                              >
                                <ImageIcon className="w-3 h-3" />
                                Image
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSlide(slide.id, { mediaType: "video" })
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                                  isVideo
                                    ? "bg-[#211A16] text-white"
                                    : "text-neutral-600 hover:text-neutral-900"
                                }`}
                              >
                                <Video className="w-3 h-3" />
                                Video
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            {mediaSlides.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => moveSlide(idx, -1)}
                                  title="Move slide up"
                                  className="p-1.5 rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === mediaSlides.length - 1}
                                  onClick={() => moveSlide(idx, 1)}
                                  title="Move slide down"
                                  className="p-1.5 rounded border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => removeSlide(slide.id)}
                              title={
                                mediaSlides.length > 1
                                  ? "Delete slide"
                                  : "Clear media"
                              }
                              className="p-1.5 rounded border border-red-200 bg-white text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {/* Desktop Media */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-medium text-neutral-700">
                              Desktop {isVideo ? "Video (MP4 / WebM)" : "Image"} *
                            </label>
                            <span className="text-[10px] text-neutral-500">
                              {isVideo
                                ? "Recommended: 16:9 MP4 (max 50 MB)"
                                : "Recommended: 1920 × 650 px (max 5 MB)"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              value={slide.desktopUrl}
                              onChange={(e) =>
                                updateSlide(slide.id, {
                                  desktopUrl: e.target.value,
                                })
                              }
                              placeholder={
                                isVideo
                                  ? "https://... .mp4 or upload video"
                                  : "/images/hero-poster.jpg or https://..."
                              }
                              className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs font-medium cursor-pointer hover:bg-neutral-100">
                              <Upload className="w-3.5 h-3.5" />
                              {deskUploading
                                ? "Uploading..."
                                : slide.desktopUrl
                                ? "Replace"
                                : isVideo
                                ? "Upload Video"
                                : "Upload Image"}
                              <input
                                type="file"
                                accept={
                                  isVideo
                                    ? "video/mp4,video/webm,video/quicktime"
                                    : "image/jpeg,image/png,image/webp,image/avif"
                                }
                                className="hidden"
                                onChange={(e) =>
                                  handleSlideFile(
                                    e,
                                    slide.id,
                                    "desktop",
                                    slide.mediaType
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>

                        {/* Mobile Media (Optional) */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-medium text-neutral-700">
                              Mobile {isVideo ? "Video" : "Image"} (Optional)
                            </label>
                            <span className="text-[10px] text-neutral-500">
                              {isVideo
                                ? "Portrait 9:16 MP4 (optional)"
                                : "Recommended: 768 × 900 px"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <input
                              value={slide.mobileUrl || ""}
                              onChange={(e) =>
                                updateSlide(slide.id, {
                                  mobileUrl: e.target.value,
                                })
                              }
                              placeholder={`Leave empty to use desktop ${
                                isVideo ? "video" : "image"
                              } on mobile`}
                              className="flex-1 min-w-[200px] px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-neutral-300 rounded-lg text-xs font-medium cursor-pointer hover:bg-neutral-100">
                              <Upload className="w-3.5 h-3.5" />
                              {mobUploading
                                ? "Uploading..."
                                : slide.mobileUrl
                                ? "Replace"
                                : "Upload"}
                              <input
                                type="file"
                                accept={
                                  isVideo
                                    ? "video/mp4,video/webm,video/quicktime"
                                    : "image/jpeg,image/png,image/webp,image/avif"
                                }
                                className="hidden"
                                onChange={(e) =>
                                  handleSlideFile(
                                    e,
                                    slide.id,
                                    "mobile",
                                    slide.mediaType
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: TEXT & STYLE */}
            {activeTab === "text" && (
              <div className="space-y-4">
                <p className="text-xs text-neutral-500">
                  Leave heading, subtitle, and button blank for a clean image-only banner.
                </p>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Main Heading (Optional)
                  </label>
                  <input
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder="e.g. WINTER HEAVYWEIGHT DROP"
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Subtitle / Description (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="e.g. Flat 15% off on all 240 GSM monochrome combo packs."
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Text Alignment
                    </label>
                    <select
                      value={textAlignment}
                      onChange={(e) =>
                        setTextAlignment(e.target.value as BannerTextAlignment)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Vertical Position
                    </label>
                    <select
                      value={textPosition}
                      onChange={(e) =>
                        setTextPosition(e.target.value as BannerTextPosition)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Text Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="w-9 h-9 rounded border border-neutral-300 cursor-pointer"
                      />
                      <input
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="w-full px-2 py-2 border border-neutral-300 rounded-lg text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Heading Size
                    </label>
                    <select
                      value={headingSize}
                      onChange={(e) =>
                        setHeadingSize(e.target.value as BannerHeadingSize)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="sm">Small</option>
                      <option value="md">Medium</option>
                      <option value="lg">Large</option>
                      <option value="xl">Extra Large</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Subtitle Size
                    </label>
                    <select
                      value={subtitleSize}
                      onChange={(e) =>
                        setSubtitleSize(e.target.value as BannerSubtitleSize)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="sm">Small</option>
                      <option value="md">Medium</option>
                      <option value="lg">Large</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Button Style
                    </label>
                    <select
                      value={buttonStyle}
                      onChange={(e) =>
                        setButtonStyle(e.target.value as BannerButtonStyle)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="dark">Espresso Dark</option>
                      <option value="light">Pure White</option>
                      <option value="outline">White Outline</option>
                      <option value="gold">Warm Gold</option>
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-medium text-neutral-700 mb-1">
                    <span>Image Overlay Darkness</span>
                    <span>{overlayOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    step={5}
                    value={overlayOpacity}
                    onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                    className="w-full accent-[#211A16]"
                  />
                </div>
              </div>
            )}

            {/* TAB 3: BUTTON & LINK */}
            {activeTab === "button" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Button Text (Leave empty to hide button)
                    </label>
                    <input
                      value={buttonText}
                      onChange={(e) => setButtonText(e.target.value)}
                      placeholder="e.g. SHOP COMBOS"
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Open Link In
                    </label>
                    <select
                      value={buttonTarget}
                      onChange={(e) =>
                        setButtonTarget(e.target.value as "_self" | "_blank")
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                    >
                      <option value="_self">Same Tab</option>
                      <option value="_blank">New Tab</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-neutral-700 mb-1">
                    Destination Type
                  </label>
                  <select
                    value={destinationType}
                    onChange={(e) =>
                      setDestinationType(e.target.value as BannerDestinationType)
                    }
                    className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                  >
                    {DESTINATION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                        {opt.defaultRoute ? ` (${opt.defaultRoute})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                {destinationType === "PRODUCT_DETAILS" && (
                  <div className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50 space-y-2.5">
                    <label className="block text-xs font-semibold text-neutral-800">
                      Select Destination Product
                    </label>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        value={ctaProductSearch}
                        onChange={(e) => setCtaProductSearch(e.target.value)}
                        placeholder="Search products by name or ID..."
                        className="w-full pl-8 pr-3 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs"
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto space-y-1.5">
                      {filteredCtaProducts.map((p) => (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2.5 p-2 rounded-lg border cursor-pointer text-xs ${
                            destinationProductId === p.id
                              ? "border-[#211A16] bg-white"
                              : "border-transparent hover:bg-white"
                          }`}
                        >
                          <input
                            type="radio"
                            name="ctaProduct"
                            checked={destinationProductId === p.id}
                            onChange={() => setDestinationProductId(p.id)}
                            className="accent-[#211A16]"
                          />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="w-8 h-9 rounded object-cover bg-neutral-200 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-neutral-900 truncate">
                              {p.name}
                            </p>
                            <p className="text-[10px] text-neutral-500">
                              {p.id}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {(destinationType === "EXTERNAL_URL" ||
                  destinationType === "CUSTOM_URL") && (
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Destination URL *
                    </label>
                    <input
                      value={destinationUrl}
                      onChange={(e) => setDestinationUrl(e.target.value)}
                      placeholder={
                        destinationType === "EXTERNAL_URL"
                          ? "https://instagram.com/wildbeaver.in"
                          : "/collections/new-arrivals"
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: VISIBILITY, DISPLAY & SCHEDULE */}
            {activeTab === "visibility" && (
              <div className="space-y-5">
                {/* Visibility Mode */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-neutral-800">
                    Page Visibility Mode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label
                      className={`p-3 rounded-lg border cursor-pointer text-xs flex items-start gap-2 ${
                        visibilityMode === "selected"
                          ? "border-[#211A16] bg-neutral-50"
                          : "border-neutral-200"
                      }`}
                    >
                      <input
                        type="radio"
                        name="visMode"
                        checked={visibilityMode === "selected"}
                        onChange={() => setVisibilityMode("selected")}
                        className="mt-0.5 accent-[#211A16]"
                      />
                      <span>
                        <strong className="block text-neutral-900">
                          Show on Selected Pages
                        </strong>
                        Display only on checked pages below.
                      </span>
                    </label>
                    <label
                      className={`p-3 rounded-lg border cursor-pointer text-xs flex items-start gap-2 ${
                        visibilityMode === "except"
                          ? "border-[#211A16] bg-neutral-50"
                          : "border-neutral-200"
                      }`}
                    >
                      <input
                        type="radio"
                        name="visMode"
                        checked={visibilityMode === "except"}
                        onChange={() => setVisibilityMode("except")}
                        className="mt-0.5 accent-[#211A16]"
                      />
                      <span>
                        <strong className="block text-neutral-900">
                          All Pages Except Selected
                        </strong>
                        Display everywhere except checked pages.
                      </span>
                    </label>
                  </div>
                </div>

                {/* Multi-select Existing Website Pages */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-neutral-800">
                    {visibilityMode === "selected"
                      ? "Select Pages to Display Banner"
                      : "Select Pages to Exclude"}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BANNER_PAGES.map((page) => {
                      const checked = selectedPages.includes(page.id);
                      return (
                        <label
                          key={page.id}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? "border-[#211A16] bg-[#211A16]/5 font-medium text-neutral-900"
                              : "border-neutral-200 text-neutral-700 hover:bg-neutral-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePage(page.id)}
                            className="accent-[#211A16]"
                          />
                          <span className="truncate">{page.label}</span>
                        </label>
                      );
                    })}
                  </div>
                  {selectedPages.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedPages.map((p) => (
                        <span
                          key={p}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neutral-900 text-white text-[10px] tracking-wider uppercase"
                        >
                          {getPageLabel(p)}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Special Product Details Page Visibility */}
                {showProductDetailsRules && (
                  <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
                    <p className="text-xs font-semibold text-neutral-900">
                      Product Details Page Visibility
                    </p>
                    <div className="flex flex-wrap gap-4 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="prodVis"
                          checked={productVisibilityMode === "all"}
                          onChange={() => setProductVisibilityMode("all")}
                          className="accent-[#211A16]"
                        />
                        All Products
                      </label>
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="prodVis"
                          checked={productVisibilityMode === "selected"}
                          onChange={() => setProductVisibilityMode("selected")}
                          className="accent-[#211A16]"
                        />
                        Selected Products Only ({selectedProductIds.length})
                      </label>
                    </div>

                    {productVisibilityMode === "selected" && (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            value={visibilityProductSearch}
                            onChange={(e) =>
                              setVisibilityProductSearch(e.target.value)
                            }
                            placeholder="Search products by name or ID..."
                            className="w-full pl-8 pr-3 py-1.5 bg-white border border-neutral-300 rounded-lg text-xs"
                          />
                        </div>
                        <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {filteredVisibilityProducts.map((p) => {
                            const picked = selectedProductIds.includes(p.id);
                            return (
                              <label
                                key={p.id}
                                className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-xs bg-white ${
                                  picked
                                    ? "border-[#211A16] ring-1 ring-[#211A16]"
                                    : "border-neutral-200"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={picked}
                                  onChange={() => toggleSelectedProduct(p.id)}
                                  className="accent-[#211A16]"
                                />
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={p.images[0]}
                                  alt={p.name}
                                  className="w-8 h-9 rounded object-cover shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-medium text-neutral-900 truncate">
                                    {p.name}
                                  </p>
                                  <p className="text-[10px] text-neutral-500 truncate">
                                    {p.id}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Display Mode, Position & Priority */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Display Type
                    </label>
                    <select
                      value={displayType}
                      onChange={(e) =>
                        setDisplayType(e.target.value as BannerDisplayType)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="carousel">Carousel / Slider</option>
                      <option value="sections">Individual Banner Section</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Page Position
                    </label>
                    <select
                      value={displayPosition}
                      onChange={(e) =>
                        setDisplayPosition(e.target.value as BannerDisplayPosition)
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="top">Top of Page</option>
                      <option value="middle">Middle of Page</option>
                      <option value="bottom">Bottom of Page</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Display Priority (1 = first)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={displayOrder}
                      onChange={(e) =>
                        setDisplayOrder(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                {displayType === "carousel" && (
                  <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-neutral-50 border border-neutral-200 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer font-medium">
                      <input
                        type="checkbox"
                        checked={carouselAutoSlide}
                        onChange={(e) => setCarouselAutoSlide(e.target.checked)}
                        className="accent-[#211A16]"
                      />
                      Auto-Slide Carousel
                    </label>
                    {carouselAutoSlide && (
                      <label className="inline-flex items-center gap-2">
                        Interval (sec):
                        <input
                          type="number"
                          min={2}
                          max={30}
                          value={carouselIntervalSec}
                          onChange={(e) =>
                            setCarouselIntervalSec(
                              Math.max(2, Number(e.target.value) || 5)
                            )
                          }
                          className="w-16 px-2 py-1 bg-white border border-neutral-300 rounded text-xs"
                        />
                      </label>
                    )}
                  </div>
                )}

                {/* Status & Scheduling */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-200">
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Publish Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as BannerStatus)}
                      className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-xs"
                    >
                      <option value="active">Active (Published)</option>
                      <option value="draft">Draft (Hidden)</option>
                      <option value="inactive">Inactive (Paused)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Start Date &amp; Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={startLocal}
                      onChange={(e) => setStartLocal(e.target.value)}
                      className="w-full px-2.5 py-2 border border-neutral-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-700 mb-1">
                      Expiry Date &amp; Time (Optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={endLocal}
                      onChange={(e) => setEndLocal(e.target.value)}
                      className="w-full px-2.5 py-2 border border-neutral-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-neutral-500">
                  Effective live status right now:{" "}
                  <strong className="uppercase text-neutral-900">
                    {effectiveStatus}
                  </strong>
                </p>
              </div>
            )}
          </div>

          {/* Right Live Preview Column */}
          <div className="lg:col-span-5 p-6 bg-neutral-50/70">
            <BannerPreview banner={previewBanner} products={products} />
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between gap-3">
          <p className="text-xs text-neutral-500 hidden sm:block">
            Changes sync immediately to eligible storefront pages.
          </p>
          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-neutral-300 bg-white rounded-lg text-xs font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="px-6 py-2 bg-[#211A16] text-white rounded-lg text-xs font-medium uppercase tracking-wider hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : initialBanner
                ? "Save Banner Changes"
                : "Create Banner"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
