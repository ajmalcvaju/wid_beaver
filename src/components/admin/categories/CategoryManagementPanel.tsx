"use client";

import React, { useMemo, useState } from "react";
import {
  LayoutGrid,
  Plus,
  Pencil,
  Trash2,
  X,
  Upload,
  Home,
  Check,
  Loader2,
  ExternalLink,
} from "lucide-react";
import type { Product, ProductCategoryOption } from "@/types/ecommerce";
import { uploadMediaAsset } from "@/lib/firebase/storage";
import { DEFAULT_PRODUCT_CATEGORIES } from "@/data/seed";

interface CategoryManagementPanelProps {
  categories: ProductCategoryOption[];
  products: Product[];
  onSaveCategories: (next: ProductCategoryOption[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

const HOME_SLOTS = [1, 2, 3, 4] as const;

function slugify(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function getNextAvailableSlot(
  categories: ProductCategoryOption[],
  ignoreSlug?: string
): 1 | 2 | 3 | 4 {
  const used = new Set(
    categories
      .filter((c) => c.slug !== ignoreSlug && c.showInHome && c.homeOrder)
      .map((c) => c.homeOrder)
  );
  for (const slot of HOME_SLOTS) {
    if (!used.has(slot)) return slot;
  }
  return 4;
}

export function CategoryManagementPanel({
  categories,
  products,
  onSaveCategories,
  onNotify,
}: CategoryManagementPanelProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [badge, setBadge] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [href, setHref] = useState("");
  const [showInHome, setShowInHome] = useState(false);
  const [homeOrder, setHomeOrder] = useState<1 | 2 | 3 | 4>(1);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ProductCategoryOption | null>(
    null
  );

  // Merge missing default metadata for legacy categories that only had { slug, name }
  const normalizedCategories = useMemo(() => {
    const defaultBySlug = new Map(
      DEFAULT_PRODUCT_CATEGORIES.map((d) => [d.slug, d])
    );
    return categories.map((c) => {
      const def = defaultBySlug.get(c.slug);
      return {
        ...c,
        badge: c.badge ?? def?.badge ?? "",
        description: c.description ?? def?.description ?? "",
        image: c.image ?? def?.image ?? "",
        href: c.href ?? def?.href ?? `/shop/${c.slug}`,
        showInHome: c.showInHome ?? false,
        homeOrder: c.homeOrder,
      };
    });
  }, [categories]);

  const productCountBySlug = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      const key = (p.category || "").toLowerCase();
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [products]);

  const homeCategories = useMemo(() => {
    return normalizedCategories
      .filter((c) => c.showInHome && c.homeOrder)
      .sort((a, b) => (a.homeOrder || 99) - (b.homeOrder || 99));
  }, [normalizedCategories]);

  function openCreateModal() {
    setEditingSlug(null);
    setName("");
    setSlug("");
    setBadge("");
    setDescription("");
    setImage("");
    setHref("");
    setShowInHome(false);
    setHomeOrder(getNextAvailableSlot(normalizedCategories));
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(cat: ProductCategoryOption) {
    setEditingSlug(cat.slug);
    setName(cat.name);
    setSlug(cat.slug);
    setBadge(cat.badge || "");
    setDescription(cat.description || "");
    setImage(cat.image || "");
    setHref(cat.href || `/shop/${cat.slug}`);
    setShowInHome(Boolean(cat.showInHome));
    setHomeOrder(cat.homeOrder || getNextAvailableSlot(normalizedCategories, cat.slug));
    setFormError("");
    setModalOpen(true);
  }

  async function handleImageUpload(file: File) {
    setUploadingImage(true);
    setFormError("");
    try {
      const url = await uploadMediaAsset(file, "banners");
      setImage(url);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Image upload failed. Try again."
      );
    } finally {
      setUploadingImage(false);
    }
  }

  /** Assigns a category to Home slot 1..4, clearing that slot from any previous holder */
  async function handleSetHomeSlot(
    targetSlug: string,
    slot: 1 | 2 | 3 | 4 | null
  ) {
    const next: ProductCategoryOption[] = normalizedCategories.map((c) => {
      if (c.slug === targetSlug) {
        if (slot === null) {
          const { homeOrder: _removed, ...rest } = c;
          void _removed;
          return { ...rest, showInHome: false };
        }
        return { ...c, showInHome: true, homeOrder: slot };
      }
      // If another category occupied this exact slot, unassign its slot so 1-4 stay unique
      if (slot !== null && c.showInHome && c.homeOrder === slot) {
        const { homeOrder: _removed, ...rest } = c;
        void _removed;
        return { ...rest, showInHome: false };
      }
      return c;
    });

    await onSaveCategories(next);
    const targetName =
      normalizedCategories.find((c) => c.slug === targetSlug)?.name ||
      targetSlug;
    onNotify(
      slot
        ? `"${targetName}" assigned to Home Slot #${slot}`
        : `"${targetName}" removed from Home`
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError("Category name is required.");
      return;
    }

    const cleanSlug = slugify(slug || trimmedName);
    if (!cleanSlug) {
      setFormError("Enter a valid category name or slug.");
      return;
    }

    const duplicate = normalizedCategories.find(
      (c) =>
        (c.slug === cleanSlug ||
          c.name.toLowerCase() === trimmedName.toLowerCase()) &&
        c.slug !== editingSlug
    );
    if (duplicate) {
      setFormError(`Category "${trimmedName}" (${cleanSlug}) already exists.`);
      return;
    }

    const entry: ProductCategoryOption = {
      slug: cleanSlug,
      name: trimmedName,
      ...(badge.trim() ? { badge: badge.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
      ...(image.trim() ? { image: image.trim() } : {}),
      href: href.trim() || `/shop/${cleanSlug}`,
      showInHome,
      ...(showInHome ? { homeOrder } : {}),
    };

    let next: ProductCategoryOption[];
    if (editingSlug) {
      next = normalizedCategories.map((c) => {
        if (c.slug === editingSlug) return entry;
        if (showInHome && c.showInHome && c.homeOrder === homeOrder) {
          const { homeOrder: _removed, ...rest } = c;
          void _removed;
          return { ...rest, showInHome: false };
        }
        return c;
      });
    } else {
      const cleanedExisting = normalizedCategories.map((c) => {
        if (showInHome && c.showInHome && c.homeOrder === homeOrder) {
          const { homeOrder: _removed, ...rest } = c;
          void _removed;
          return { ...rest, showInHome: false };
        }
        return c;
      });
      next = [...cleanedExisting, entry];
    }

    setSaving(true);
    try {
      await onSaveCategories(next);
      setModalOpen(false);
      onNotify(
        editingSlug
          ? `Updated category "${trimmedName}"`
          : `Added category "${trimmedName}"`
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Could not save category."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    const next = normalizedCategories.filter((c) => c.slug !== deleteTarget.slug);
    await onSaveCategories(next);
    onNotify(`Deleted category "${deleteTarget.name}"`);
    setDeleteTarget(null);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-xl border border-neutral-200 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#211A16] flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#A98B5E]" />
            Category Management
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Create, edit, and choose which categories appear in the Homepage &ldquo;T-Shirt Categories&rdquo; section (Slots 1, 2, 3, 4).
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider hover:bg-neutral-800 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      {/* Homepage 4-Slot Preview Strip */}
      <div className="bg-white rounded-xl border border-neutral-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#211A16] flex items-center gap-1.5">
            <Home className="w-3.5 h-3.5 text-[#A98B5E]" />
            Homepage &ldquo;T-Shirt Categories&rdquo; Slots (1 – 4)
          </p>
          <span className="text-[11px] text-neutral-500">
            {homeCategories.length} / 4 slots active
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {HOME_SLOTS.map((slot) => {
            const assigned = homeCategories.find((c) => c.homeOrder === slot);
            return (
              <div
                key={slot}
                className={`rounded-xl border p-3 flex items-center gap-3 ${
                  assigned
                    ? "border-[#D8C5A3] bg-[#FBF7EF]"
                    : "border-dashed border-neutral-300 bg-neutral-50"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                    assigned
                      ? "bg-[#211A16] text-white"
                      : "bg-neutral-200 text-neutral-500"
                  }`}
                >
                  {slot}
                </span>
                {assigned ? (
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#211A16] truncate">
                      {assigned.name}
                    </p>
                    <p className="text-[10px] text-neutral-500 truncate">
                      {assigned.badge || assigned.slug}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-neutral-400 italic">
                    Slot {slot} empty
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-xl border border-neutral-200 overflow-hidden">
        {normalizedCategories.length === 0 ? (
          <div className="py-14 text-center text-sm text-neutral-500">
            <LayoutGrid className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
            No categories yet. Click &ldquo;Add Category&rdquo; to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b text-[10px] uppercase tracking-wider text-neutral-500">
                <tr>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Slug / Link</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Show in Home (Position 1–4)</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {normalizedCategories.map((cat) => {
                  const count = productCountBySlug.get(cat.slug.toLowerCase()) || 0;
                  return (
                    <tr key={cat.slug} className="hover:bg-neutral-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {cat.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={cat.image}
                              alt={cat.name}
                              className="w-11 h-11 rounded-lg object-cover border border-neutral-200 shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-400 shrink-0">
                              <LayoutGrid className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-[#211A16]">
                                {cat.name}
                              </p>
                              {cat.badge && (
                                <span className="px-1.5 py-0.5 rounded bg-[#211A16] text-white text-[9px] font-semibold uppercase tracking-wider">
                                  {cat.badge}
                                </span>
                              )}
                            </div>
                            {cat.description && (
                              <p className="text-[11px] text-neutral-500 max-w-[260px] truncate mt-0.5">
                                {cat.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <code className="text-[11px] bg-neutral-100 px-1.5 py-0.5 rounded text-neutral-700">
                          {cat.slug}
                        </code>
                        <p className="text-[10.5px] text-neutral-400 mt-0.5 flex items-center gap-1">
                          <ExternalLink className="w-2.5 h-2.5" />
                          {cat.href || `/shop/${cat.slug}`}
                        </p>
                      </td>

                      <td className="px-4 py-3 font-medium text-[#211A16]">
                        {count}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              void handleSetHomeSlot(
                                cat.slug,
                                cat.showInHome
                                  ? null
                                  : getNextAvailableSlot(normalizedCategories, cat.slug)
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border cursor-pointer transition-colors ${
                              cat.showInHome
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-neutral-100 text-neutral-500 border-neutral-200 hover:bg-neutral-200"
                            }`}
                          >
                            {cat.showInHome ? (
                              <>
                                <Check className="w-3 h-3" /> Home ON
                              </>
                            ) : (
                              "Home OFF"
                            )}
                          </button>

                          <div className="inline-flex items-center gap-1 ml-1">
                            {HOME_SLOTS.map((slot) => {
                              const isSelected =
                                cat.showInHome && cat.homeOrder === slot;
                              return (
                                <button
                                  key={slot}
                                  type="button"
                                  title={`Show in Home Position ${slot}`}
                                  onClick={() =>
                                    void handleSetHomeSlot(
                                      cat.slug,
                                      isSelected ? null : slot
                                    )
                                  }
                                  className={`w-6 h-6 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                                    isSelected
                                      ? "bg-[#211A16] text-white border-[#211A16]"
                                      : "bg-white text-neutral-600 border-neutral-300 hover:border-[#211A16]"
                                  }`}
                                >
                                  {slot}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(cat)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-200 rounded-md text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cat)}
                            className="p-1.5 border border-neutral-200 rounded-md text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete category"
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
      </div>

      {/* Add / Edit Category Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => !saving && setModalOpen(false)}
          />
          <form
            onSubmit={handleSubmit}
            noValidate
            className="relative w-full max-w-[540px] bg-white rounded-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-semibold text-base text-[#211A16]">
                  {editingSlug ? "Edit Category" : "Add New Category"}
                </h3>
                <p className="text-xs text-neutral-500">
                  Configure category name, card image, and Homepage visibility (1, 2, 3, 4).
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-600 mb-1">
                  Category Name *
                </label>
                <input
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!editingSlug) {
                      const nextSlug = slugify(e.target.value);
                      setSlug(nextSlug);
                      setHref(nextSlug ? `/shop/${nextSlug}` : "");
                    }
                  }}
                  placeholder="e.g. Heavyweight Tees"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Slug *
                </label>
                <input
                  value={slug}
                  onChange={(e) => setSlug(slugify(e.target.value))}
                  disabled={Boolean(editingSlug)}
                  placeholder="e.g. t-shirts"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg font-mono disabled:bg-neutral-100"
                />
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Card Badge (Optional)
                </label>
                <input
                  value={badge}
                  onChange={(e) => setBadge(e.target.value)}
                  placeholder="e.g. 240 GSM, LIMITED, VALUE SETS"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-neutral-600 mb-1">
                  Link URL
                </label>
                <input
                  value={href}
                  onChange={(e) => setHref(e.target.value)}
                  placeholder="/shop/t-shirts"
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-neutral-600 mb-1">
                  Description (Shown on Homepage Card)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description for this category..."
                  className="w-full px-3 py-2 border border-neutral-300 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2 space-y-2">
                <label className="block text-neutral-600">
                  Category Card Image
                </label>
                <div className="flex items-center gap-3">
                  {image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={image}
                      alt="Preview"
                      className="w-16 h-12 rounded-lg object-cover border border-neutral-200 shrink-0"
                    />
                  )}
                  <input
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    placeholder="Paste image URL or upload →"
                    className="flex-1 px-3 py-2 border border-neutral-300 rounded-lg"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-neutral-700 font-medium cursor-pointer shrink-0">
                    {uploadingImage ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImageUpload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>

              {/* Show in Home + Position 1, 2, 3, 4 */}
              <div className="sm:col-span-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 space-y-3">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showInHome}
                    onChange={(e) => setShowInHome(e.target.checked)}
                    className="w-4 h-4 accent-[#211A16]"
                  />
                  <span className="font-semibold text-[#211A16]">
                    Show in Home (&ldquo;T-Shirt Categories&rdquo; section)
                  </span>
                </label>

                {showInHome && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-neutral-600">
                      Choose Homepage Display Order (1 = First card, 4 = Last card):
                    </p>
                    <div className="grid grid-cols-4 gap-2">
                      {HOME_SLOTS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => setHomeOrder(slot)}
                          className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            homeOrder === slot
                              ? "bg-[#211A16] text-white border-[#211A16]"
                              : "bg-white text-neutral-700 border-neutral-300 hover:border-[#211A16]"
                          }`}
                        >
                          Position {slot}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploadingImage}
                className="px-5 py-2 bg-[#211A16] text-white rounded-lg text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60"
              >
                {saving
                  ? "Saving..."
                  : editingSlug
                  ? "Update Category"
                  : "Create Category"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setDeleteTarget(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl p-6 shadow-2xl space-y-4">
            <h3 className="font-semibold text-base text-[#211A16]">
              Delete Category &ldquo;{deleteTarget.name}&rdquo;?
            </h3>
            <p className="text-xs text-neutral-600">
              This will remove the category from the catalog filter and Homepage. Existing products will not be deleted.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 border rounded-lg text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 cursor-pointer"
              >
                Delete Category
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
