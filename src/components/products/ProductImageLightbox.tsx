"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";

interface ProductImageLightboxProps {
  images: string[];
  activeIndex: number;
  productName: string;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}

const ZOOM_STEPS = [1, 1.75, 2.5, 3.5];

export function ProductImageLightbox({
  images,
  activeIndex,
  productName,
  onChangeIndex,
  onClose,
}: ProductImageLightboxProps) {
  const [zoomStepIdx, setZoomStepIdx] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const startRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  const scale = ZOOM_STEPS[zoomStepIdx];
  const canZoomOut = zoomStepIdx > 0;
  const canZoomIn = zoomStepIdx < ZOOM_STEPS.length - 1;
  const hasMultiple = images.length > 1;

  const resetZoom = () => {
    setZoomStepIdx(0);
    setOffset({ x: 0, y: 0 });
  };

  const handleZoomIn = () => {
    setZoomStepIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
  };

  const handleZoomOut = () => {
    setZoomStepIdx((i) => {
      const next = Math.max(0, i - 1);
      if (next === 0) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handlePrev = () => {
    resetZoom();
    onChangeIndex(activeIndex === 0 ? images.length - 1 : activeIndex - 1);
  };

  const handleNext = () => {
    resetZoom();
    onChangeIndex(activeIndex === images.length - 1 ? 0 : activeIndex + 1);
  };

  // Lock body scroll & keyboard navigation
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && images.length > 1) {
        setZoomStepIdx(0);
        setOffset({ x: 0, y: 0 });
        onChangeIndex(activeIndex === 0 ? images.length - 1 : activeIndex - 1);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        setZoomStepIdx(0);
        setOffset({ x: 0, y: 0 });
        onChangeIndex(activeIndex === images.length - 1 ? 0 : activeIndex + 1);
      } else if (e.key === "+" || e.key === "=") {
        setZoomStepIdx((i) => Math.min(ZOOM_STEPS.length - 1, i + 1));
      } else if (e.key === "-") {
        setZoomStepIdx((i) => {
          const next = Math.max(0, i - 1);
          if (next === 0) setOffset({ x: 0, y: 0 });
          return next;
        });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, images.length, onChangeIndex, onClose]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scale <= 1) return;
    draggingRef.current = true;
    movedRef.current = false;
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - startRef.current.x;
    const dy = e.clientY - startRef.current.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedRef.current = true;
    setOffset({
      x: startRef.current.ox + dx,
      y: startRef.current.oy + dy,
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleImageClick = () => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if (scale === 1) {
      setZoomStepIdx(1);
    } else {
      resetZoom();
    }
  };

  const currentSrc = images[activeIndex] || images[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${productName} image viewer`}
      className="fixed inset-0 z-[110] bg-[#121212] flex flex-col justify-between select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Top-Right Controls: Zoom Out, Zoom In, Close */}
      <div className="fixed top-4 right-4 sm:top-5 sm:right-6 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={handleZoomOut}
          disabled={!canZoomOut}
          aria-label="Zoom out"
          title="Zoom out (-)"
          className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors shadow-md ${
            canZoomOut
              ? "bg-white text-[#141414] hover:bg-neutral-200 cursor-pointer"
              : "bg-white/35 text-[#141414]/60 cursor-not-allowed"
          }`}
        >
          <ZoomOut className="w-4 h-4 stroke-[2]" />
        </button>

        <button
          type="button"
          onClick={handleZoomIn}
          disabled={!canZoomIn}
          aria-label="Zoom in"
          title="Zoom in (+)"
          className={`w-9 h-9 rounded-md flex items-center justify-center transition-colors shadow-md ${
            canZoomIn
              ? "bg-white text-[#141414] hover:bg-neutral-200 cursor-pointer"
              : "bg-white/35 text-[#141414]/60 cursor-not-allowed"
          }`}
        >
          <ZoomIn className="w-4 h-4 stroke-[2]" />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close viewer"
          title="Close (Esc)"
          className="w-9 h-9 rounded-md bg-white text-[#141414] hover:bg-neutral-200 flex items-center justify-center transition-colors shadow-md cursor-pointer"
        >
          <X className="w-4 h-4 stroke-[2.2]" />
        </button>
      </div>

      {/* Center Stage with Left/Right Arrows + Zoomable Image */}
      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden px-4 sm:px-16 pt-14 pb-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        onWheel={(e) => {
          if (e.deltaY < 0) handleZoomIn();
          else if (e.deltaY > 0) handleZoomOut();
        }}
      >
        {/* Previous Arrow */}
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            aria-label="Previous image"
            className="absolute left-3 sm:left-8 md:left-[18%] lg:left-[24%] z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-white text-[#211A16] shadow-lg flex items-center justify-center hover:bg-neutral-100 transition-transform active:scale-95 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5 stroke-[2]" />
          </button>
        )}

        {/* Zoomable / Pannable Image */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={(e) => {
            e.stopPropagation();
            handleImageClick();
          }}
          className={`relative flex items-center justify-center max-h-[75vh] max-w-[85vw] ${
            scale > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"
          }`}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: draggingRef.current ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentSrc}
            alt={`${productName} — view ${activeIndex + 1}`}
            draggable={false}
            className="max-h-[74vh] max-w-[82vw] w-auto h-auto object-contain rounded-[2px] shadow-2xl"
          />
        </div>

        {/* Next Arrow */}
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            aria-label="Next image"
            className="absolute right-3 sm:right-8 md:right-[18%] lg:right-[24%] z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-white text-[#211A16] shadow-lg flex items-center justify-center hover:bg-neutral-100 transition-transform active:scale-95 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5 stroke-[2]" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip */}
      {hasMultiple && (
        <div
          className="relative z-20 pb-5 pt-2 px-4 flex items-center justify-center"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1 px-1">
            {images.map((img, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => {
                    resetZoom();
                    onChangeIndex(idx);
                  }}
                  aria-label={`View image ${idx + 1}`}
                  className={`relative w-14 h-16 sm:w-16 sm:h-[74px] shrink-0 overflow-hidden rounded-[3px] border-2 transition-all cursor-pointer ${
                    isActive
                      ? "border-white opacity-100 ring-1 ring-white/40"
                      : "border-transparent opacity-55 hover:opacity-90"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt={`${productName} thumbnail ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
