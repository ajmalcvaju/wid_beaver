"use client";

import React, { useMemo, useState } from "react";
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Copy,
  Trash2,
  Power,
  GripVertical,
  Image as ImageIcon,
  X,
} from "lucide-react";
import {
  BANNER_PAGES,
  type Banner,
  type BannerPageType,
  type BannerStatus,
} from "@/types/banner";
import type { Product } from "@/types/ecommerce";
import {
  bulkDeleteBanners,
  bulkUpdateBannerStatus,
  createBanner,
  deleteBanner,
  duplicateBanner,
  updateBanner,
  updateBannerOrder,
  updateBannerStatus,
} from "@/lib/firebase/banners";
import { getEffectiveBannerStatus, getPageLabel } from "@/lib/banners/utils";
import { BannerFormModal } from "./BannerFormModal";
import { BannerPreview } from "./BannerPreview";

interface BannerManagementPanelProps {
  banners: Banner[];
  products: Product[];
  onNotify: (msg: string) => void;
}

const STATUS_BADGE: Record<BannerStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  scheduled: "bg-blue-50 text-blue-700 border-blue-200",
  draft: "bg-neutral-100 text-neutral-600 border-neutral-200",
  inactive: "bg-amber-50 text-amber-700 border-amber-200",
  expired: "bg-red-50 text-red-700 border-red-200",
};

const PAGE_SIZE = 8;

export function BannerManagementPanel({
  banners,
  products,
  onNotify,
}: BannerManagementPanelProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BannerStatus | "ALL">("ALL");
  const [pageFilter, setPageFilter] = useState<BannerPageType | "ALL">("ALL");
  const [sortBy, setSortBy] = useState<"priority" | "created">("priority");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [previewBanner, setPreviewBanner] = useState<Banner | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const now = new Date();
    let list = [...banners];

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (b) =>
          b.bannerName.toLowerCase().includes(q) ||
          (b.heading || "").toLowerCase().includes(q)
      );
    }

    if (statusFilter !== "ALL") {
      list = list.filter(
        (b) => getEffectiveBannerStatus(b, now) === statusFilter
      );
    }

    if (pageFilter !== "ALL") {
      list = list.filter((b) =>
        b.visibilityMode === "selected"
          ? b.selectedPages.includes(pageFilter)
          : !b.selectedPages.includes(pageFilter)
      );
    }

    if (sortBy === "priority") {
      list.sort((a, b) => a.displayOrder - b.displayOrder);
    } else {
      list.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
    }

    return list;
  }, [banners, search, statusFilter, pageFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = paginated.map((b) => b.id);
    const allChecked =
      visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allChecked) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async function handleSaveForm(
    payload: Omit<Banner, "id" | "createdAt" | "updatedAt">,
    existingId?: string
  ) {
    if (existingId) {
      const existing = banners.find((b) => b.id === existingId);
      if (existing) {
        await updateBanner({
          ...existing,
          ...payload,
        });
        onNotify(`Updated banner "${payload.bannerName}"`);
      }
    } else {
      await createBanner(payload);
      onNotify(`Created banner "${payload.bannerName}"`);
    }
  }

  async function handleToggleStatus(banner: Banner) {
    const next: BannerStatus =
      banner.status === "active" ? "inactive" : "active";
    await updateBannerStatus(banner.id, next);
    onNotify(
      `Banner "${banner.bannerName}" ${
        next === "active" ? "activated" : "deactivated"
      }`
    );
  }

  async function handleDuplicate(banner: Banner) {
    await duplicateBanner(banner.id);
    onNotify(`Duplicated "${banner.bannerName}" as draft`);
  }

  async function handleDeleteConfirmed(id: string) {
    await deleteBanner(id);
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    setConfirmDeleteId(null);
    onNotify("Banner deleted");
  }

  async function handleBulkStatus(status: BannerStatus) {
    if (selectedIds.length === 0) return;
    await bulkUpdateBannerStatus(selectedIds, status);
    setSelectedIds([]);
    onNotify(
      `${selectedIds.length} banner(s) ${
        status === "active" ? "activated" : "deactivated"
      }`
    );
  }

  async function handleBulkDeleteConfirmed() {
    await bulkDeleteBanners(selectedIds);
    const count = selectedIds.length;
    setSelectedIds([]);
    setConfirmBulkDelete(false);
    onNotify(`Deleted ${count} banner(s)`);
  }

  async function handleDropOnRow(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      return;
    }
    const ordered = [...banners]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((b) => b.id);
    const fromIdx = ordered.indexOf(draggedId);
    const toIdx = ordered.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      return;
    }
    ordered.splice(fromIdx, 1);
    ordered.splice(toIdx, 0, draggedId);
    setDraggedId(null);
    await updateBannerOrder(ordered);
    onNotify("Banner display order updated");
  }

  const formatShortDate = (iso?: string) =>
    iso ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "2-digit" }) : "—";

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="bg-white rounded-xl border border-neutral-200 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900">
            Banner Management ({banners.length})
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Create, schedule, drag-to-reorder, and target promotional banners across any page or product.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingBanner(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider px-4 py-2.5 rounded-lg hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Create New Banner
        </button>
      </div>

      {/* Filters, Search & Bulk Actions */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search banners by name or heading..."
              className="w-full pl-8 pr-3 py-2 border border-neutral-300 rounded-lg text-xs"
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as BannerStatus | "ALL");
              setCurrentPage(1);
            }}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="active">Active</option>
            <option value="scheduled">Scheduled</option>
            <option value="draft">Draft</option>
            <option value="inactive">Inactive</option>
            <option value="expired">Expired</option>
          </select>

          <select
            aria-label="Filter by assigned page"
            value={pageFilter}
            onChange={(e) => {
              setPageFilter(e.target.value as BannerPageType | "ALL");
              setCurrentPage(1);
            }}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="ALL">All Pages</option>
            {BANNER_PAGES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Sort banners"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "priority" | "created")}
            className="px-3 py-2 border border-neutral-300 rounded-lg text-xs"
          >
            <option value="priority">Sort: Display Priority</option>
            <option value="created">Sort: Created Date</option>
          </select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-neutral-200 bg-neutral-50 -mx-4 px-4 -mb-4 py-2.5 rounded-b-xl">
            <span className="text-xs font-medium text-neutral-700">
              {selectedIds.length} banner(s) selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleBulkStatus("active")}
                className="px-3 py-1.5 bg-emerald-600 text-white rounded-md text-xs font-medium hover:bg-emerald-700 cursor-pointer"
              >
                Bulk Activate
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus("inactive")}
                className="px-3 py-1.5 bg-amber-600 text-white rounded-md text-xs font-medium hover:bg-amber-700 cursor-pointer"
              >
                Bulk Deactivate
              </button>
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                className="px-3 py-1.5 bg-red-600 text-white rounded-md text-xs font-medium hover:bg-red-700 cursor-pointer"
              >
                Bulk Delete
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Banner Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {paginated.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <ImageIcon className="w-10 h-10 text-neutral-300 mx-auto" />
            <p className="mt-3 text-sm font-semibold text-neutral-800">
              {banners.length === 0
                ? "No banners created yet"
                : "No banners match your filters"}
            </p>
            <p className="mt-1 text-xs text-neutral-500 max-w-sm mx-auto">
              {banners.length === 0
                ? "Create your first promotional banner to display dynamic offers on HOME, COMBOS, SHOP ALL, or specific Product Details pages."
                : "Try clearing your search or status/page filters."}
            </p>
            {banners.length === 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingBanner(null);
                  setFormOpen(true);
                }}
                className="mt-5 inline-flex items-center gap-2 bg-[#211A16] text-white text-xs uppercase tracking-wider px-5 py-2.5 rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create First Banner
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-[11px] uppercase text-neutral-500">
                <tr>
                  <th className="px-3 py-3 w-8">
                    <input
                      type="checkbox"
                      aria-label="Select all visible banners"
                      checked={
                        paginated.length > 0 &&
                        paginated.every((b) => selectedIds.includes(b.id))
                      }
                      onChange={toggleSelectAllVisible}
                      className="accent-[#211A16]"
                    />
                  </th>
                  <th className="px-2 py-3 w-8" title="Drag to reorder">
                    #
                  </th>
                  <th className="px-3 py-3">Banner</th>
                  <th className="px-3 py-3">Assigned Pages</th>
                  <th className="px-3 py-3">Position / Mode</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Schedule</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {paginated.map((banner) => {
                  const effective = getEffectiveBannerStatus(banner);
                  return (
                    <tr
                      key={banner.id}
                      draggable
                      onDragStart={() => setDraggedId(banner.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnRow(banner.id)}
                      className={`hover:bg-neutral-50 transition-colors ${
                        draggedId === banner.id ? "opacity-40" : ""
                      }`}
                    >
                      <td className="px-3 py-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(banner.id)}
                          onChange={() => toggleSelect(banner.id)}
                          className="accent-[#211A16]"
                        />
                      </td>
                      <td
                        className="px-2 py-3 text-neutral-400 cursor-grab"
                        title="Drag row to change display priority"
                      >
                        <div className="flex items-center gap-1">
                          <GripVertical className="w-3.5 h-3.5" />
                          <span className="font-mono text-neutral-600">
                            {banner.displayOrder}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-[220px]">
                          {(() => {
                            const firstSlide = banner.mediaSlides?.[0];
                            const thumbUrl = firstSlide?.desktopUrl || banner.desktopImage;
                            const isVideoThumb =
                              (firstSlide ? firstSlide.mediaType === "video" : banner.mediaType === "video") ||
                              /\.(mp4|webm|mov)(\?|$)/i.test(thumbUrl || "");
                            if (isVideoThumb && thumbUrl) {
                              return (
                                <video
                                  src={thumbUrl}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-16 h-10 rounded-md object-cover bg-[#181310] border border-neutral-200 shrink-0"
                                />
                              );
                            }
                            return (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={thumbUrl}
                                alt={banner.altText || banner.bannerName}
                                className="w-16 h-10 rounded-md object-cover bg-neutral-200 border border-neutral-200 shrink-0"
                              />
                            );
                          })()}
                          <div className="min-w-0">
                            <p className="font-semibold text-neutral-900 truncate">
                              {banner.bannerName}
                            </p>
                            {banner.heading && (
                              <p className="text-[11px] text-neutral-600 truncate">
                                {banner.heading}
                              </p>
                            )}
                            {banner.buttonText && (
                              <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600">
                                CTA: {banner.buttonText}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {banner.visibilityMode === "except" && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-medium">
                              ALL EXCEPT:
                            </span>
                          )}
                          {banner.selectedPages.map((p) => (
                            <span
                              key={p}
                              className="px-2 py-0.5 rounded-full bg-neutral-100 border border-neutral-200 text-neutral-700 text-[10px]"
                            >
                              {getPageLabel(p)}
                              {p === "PRODUCT_DETAILS" &&
                              banner.productVisibilityMode === "selected"
                                ? ` (${banner.selectedProductIds.length})`
                                : ""}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-neutral-600 whitespace-nowrap">
                        <span className="capitalize font-medium text-neutral-800">
                          {banner.displayPosition}
                        </span>
                        <span className="block text-[10px] text-neutral-500 capitalize">
                          {banner.displayType}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wide ${STATUS_BADGE[effective]}`}
                        >
                          {effective}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[11px] text-neutral-600 whitespace-nowrap">
                        <p>Start: {formatShortDate(banner.startDate)}</p>
                        <p>End: {formatShortDate(banner.endDate)}</p>
                        <p className="text-[10px] text-neutral-400">
                          Created: {formatShortDate(banner.createdAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewBanner(banner)}
                            title="View Preview"
                            className="p-1.5 rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBanner(banner);
                              setFormOpen(true);
                            }}
                            title="Edit Banner"
                            className="p-1.5 rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(banner)}
                            title="Duplicate Banner"
                            className="p-1.5 rounded-md text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(banner)}
                            title={
                              banner.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            className={`p-1.5 rounded-md cursor-pointer ${
                              banner.status === "active"
                                ? "text-emerald-600 hover:bg-emerald-50"
                                : "text-neutral-400 hover:bg-neutral-100"
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(banner.id)}
                            title="Delete Banner"
                            className="p-1.5 rounded-md text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-600">
            <span>
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex gap-1.5">
              {Array.from({ length: totalPages }).map((_, idx) => {
                const p = idx + 1;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    className={`w-7 h-7 rounded border cursor-pointer ${
                      p === currentPage
                        ? "bg-[#211A16] text-white border-[#211A16]"
                        : "bg-white text-neutral-700 border-neutral-300"
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formOpen && (
        <BannerFormModal
          initialBanner={editingBanner}
          defaultOrder={banners.length + 1}
          products={products}
          onClose={() => {
            setFormOpen(false);
            setEditingBanner(null);
          }}
          onSave={handleSaveForm}
        />
      )}

      {/* Quick Preview Modal */}
      {previewBanner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setPreviewBanner(null)}
          />
          <div className="relative w-full max-w-[880px] bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-semibold text-sm">
                Banner Preview — {previewBanner.bannerName}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewBanner(null)}
                className="p-1 rounded hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <BannerPreview banner={previewBanner} products={products} />
          </div>
        </div>
      )}

      {/* Single Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setConfirmDeleteId(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="font-semibold text-sm text-neutral-900">
              Delete Banner?
            </h3>
            <p className="text-xs text-neutral-600">
              This will permanently remove the banner from all assigned pages.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteConfirmed(confirmDeleteId)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Dialog */}
      {confirmBulkDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setConfirmBulkDelete(false)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-xl p-6 shadow-xl space-y-4">
            <h3 className="font-semibold text-sm text-neutral-900">
              Delete {selectedIds.length} Selected Banners?
            </h3>
            <p className="text-xs text-neutral-600">
              This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(false)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleBulkDeleteConfirmed}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium cursor-pointer"
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
