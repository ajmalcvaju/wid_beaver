"use client";

import React, { useEffect, useState } from "react";
import { Upload, X } from "lucide-react";

interface ColorOption {
  name: string;
  hex: string;
}

interface ColorImagesEditorProps {
  colors: ColorOption[];
  colorImages: Record<string, string[]>;
  commonImages: string[];
  uploading: boolean;
  onUploadFiles: (
    e: React.ChangeEvent<HTMLInputElement>,
    onUploaded: (urls: string[]) => void
  ) => void;
  onChangeColorImages: (next: Record<string, string[]>) => void;
  onChangeCommonImages: (next: string[]) => void;
}

const COMMON_TAB = "__COMMON__";

export function ColorImagesEditor({
  colors,
  colorImages,
  commonImages,
  uploading,
  onUploadFiles,
  onChangeColorImages,
  onChangeCommonImages,
}: ColorImagesEditorProps) {
  const [activeKey, setActiveKey] = useState<string>(
    colors[0]?.name || COMMON_TAB
  );
  const [urlInput, setUrlInput] = useState("");

  // Keep active tab valid if colors are added/removed
  useEffect(() => {
    if (
      activeKey !== COMMON_TAB &&
      !colors.some((c) => c.name === activeKey)
    ) {
      setActiveKey(colors[0]?.name || COMMON_TAB);
    }
  }, [colors, activeKey]);

  const isCommon = activeKey === COMMON_TAB;
  const activeList = isCommon ? commonImages : colorImages[activeKey] || [];

  const updateActiveList = (updater: (prev: string[]) => string[]) => {
    if (isCommon) {
      onChangeCommonImages(updater(commonImages));
    } else {
      const prev = colorImages[activeKey] || [];
      const nextList = updater(prev);
      onChangeColorImages({
        ...colorImages,
        [activeKey]: nextList,
      });
    }
  };

  const handleAddUrl = () => {
    const url = urlInput.trim();
    if (!url) return;
    updateActiveList((prev) => [...prev, url]);
    setUrlInput("");
  };

  return (
    <div className="space-y-3 pt-2 border-t border-neutral-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-xs font-medium text-neutral-700">
            Images by Colour
          </label>
          <p className="text-[11px] text-neutral-400">
            Upload multiple images for each colour. Shoppers will see that colour&apos;s gallery when they select it.
          </p>
        </div>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 rounded-md text-xs font-medium cursor-pointer hover:bg-neutral-50 bg-white">
          <Upload className="w-3.5 h-3.5" />
          {uploading
            ? "Uploading..."
            : isCommon
            ? "Upload Common Images"
            : `Upload for ${activeKey}`}
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) =>
              onUploadFiles(e, (urls) =>
                updateActiveList((prev) => {
                  const cleaned = prev.filter(
                    (u) =>
                      u !== "/images/products/untamed-black.jpg" || prev.length > 1
                  );
                  return [...cleaned, ...urls];
                })
              )
            }
          />
        </label>
      </div>

      {/* Colour Selector Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c) => {
          const count = (colorImages[c.name] || []).length;
          const selected = activeKey === c.name;
          return (
            <button
              key={c.name}
              type="button"
              onClick={() => setActiveKey(c.name)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                selected
                  ? "bg-[#211A16] text-white border-[#211A16]"
                  : "bg-white text-neutral-700 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <span
                className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                style={{ backgroundColor: c.hex }}
              />
              <span>{c.name}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  selected
                    ? "bg-white/20 text-white"
                    : "bg-neutral-100 text-neutral-500"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveKey(COMMON_TAB)}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
            isCommon
              ? "bg-[#211A16] text-white border-[#211A16]"
              : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
          }`}
        >
          <span>Common / Fallback</span>
          <span
            className={`text-[10px] px-1.5 py-0.2 rounded-full ${
              isCommon
                ? "bg-white/20 text-white"
                : "bg-neutral-100 text-neutral-500"
            }`}
          >
            {commonImages.length}
          </span>
        </button>
      </div>

      {/* Active Colour Image Grid */}
      {activeList.length > 0 ? (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
          {activeList.map((imgUrl, idx) => (
            <div
              key={`${activeKey}-${imgUrl}-${idx}`}
              className="group relative rounded-lg border border-neutral-200 overflow-hidden bg-neutral-50 aspect-[4/5]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imgUrl}
                alt={`${isCommon ? "Product" : activeKey} image ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#211A16] text-white text-[9px] font-semibold uppercase tracking-wider">
                  Main
                </span>
              )}
              <button
                type="button"
                onClick={() =>
                  updateActiveList((prev) => prev.filter((_, i) => i !== idx))
                }
                title="Remove image"
                className="absolute top-1.5 right-1.5 p-1 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
              {idx > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    updateActiveList((prev) => [
                      prev[idx],
                      ...prev.filter((_, i) => i !== idx),
                    ])
                  }
                  className="absolute bottom-1.5 inset-x-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-medium hover:bg-[#211A16] cursor-pointer"
                >
                  Set as Main
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-neutral-200 bg-neutral-50/70 px-4 py-5 text-center text-xs text-neutral-500">
          {isCommon
            ? "No common fallback images yet."
            : `No images uploaded for "${activeKey}" yet — click "Upload for ${activeKey}" above (or it will fall back to Common images).`}
        </div>
      )}

      {/* Paste URL input */}
      <div className="flex items-center gap-2">
        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAddUrl();
            }
          }}
          placeholder={
            isCommon
              ? "Or paste common image URL and click Add..."
              : `Or paste image URL for ${activeKey} and click Add...`
          }
          className="flex-1 px-3 py-2 border rounded-md text-xs"
        />
        <button
          type="button"
          onClick={handleAddUrl}
          className="px-3 py-2 border border-neutral-300 rounded-md text-xs font-medium hover:bg-neutral-50 cursor-pointer shrink-0"
        >
          + Add URL
        </button>
      </div>
    </div>
  );
}
