"use client";

import React, { useEffect, useState } from "react";
import { Image as ImageIcon, Video, ShieldCheck, Save } from "lucide-react";
import {
  DEFAULT_REVIEW_SETTINGS,
  type ReviewSettings,
} from "@/types/review";
import {
  subscribeReviewSettings,
  updateReviewSettings,
} from "@/lib/firebase/reviews";

interface ReviewSettingsPanelProps {
  onNotify: (msg: string) => void;
}

export function ReviewSettingsPanel({ onNotify }: ReviewSettingsPanelProps) {
  const [settings, setSettings] = useState<ReviewSettings>(
    DEFAULT_REVIEW_SETTINGS
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsub = subscribeReviewSettings(setSettings);
    return () => unsub();
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateReviewSettings(settings);
      onNotify("Review settings saved and applied live!");
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : "Failed to update review settings."
      );
    } finally {
      setSaving(false);
    }
  }

  const mediaModeLabel =
    settings.allowImageUpload && settings.allowVideoUpload
      ? "Images & Videos Allowed"
      : settings.allowImageUpload
      ? "Images Only"
      : settings.allowVideoUpload
      ? "Videos Only"
      : "Text & Rating Only";

  const ToggleRow = ({
    label,
    description,
    checked,
    onChange,
  }: {
    label: string;
    description: string;
    checked: boolean;
    onChange: (val: boolean) => void;
  }) => (
    <label className="flex items-start justify-between gap-4 py-3 border-b border-neutral-100 last:border-b-0 cursor-pointer">
      <div>
        <p className="text-sm font-medium text-neutral-900">{label}</p>
        <p className="text-xs text-neutral-500 mt-0.5">{description}</p>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 accent-[#211A16] shrink-0 cursor-pointer"
      />
    </label>
  );

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="bg-white rounded-xl border border-neutral-200 p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#A98B5E]" />
            Review Settings
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Control verified purchase enforcement, moderation, and independent image/video upload rules.
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 bg-[#211A16] text-white text-xs font-medium uppercase tracking-wider px-5 py-2.5 rounded-lg hover:bg-neutral-800 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </div>

      {/* Main Settings */}
      <div className="bg-white rounded-xl border border-neutral-200 p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2">
          Main Review Rules
        </h3>
        <ToggleRow
          label="Enable Product Reviews"
          description="Show the Reviews & Ratings section on all product detail pages."
          checked={settings.enableReviews}
          onChange={(v) => setSettings({ ...settings, enableReviews: v })}
        />
        <ToggleRow
          label="Enable Customer Review Submission"
          description="Allow eligible customers to submit new product reviews."
          checked={settings.enableSubmission}
          onChange={(v) => setSettings({ ...settings, enableSubmission: v })}
        />
        <ToggleRow
          label="Require Verified Purchase"
          description="Strictly verify delivered orders server-side before allowing review submission."
          checked={settings.requireVerifiedPurchase}
          onChange={(v) =>
            setSettings({ ...settings, requireVerifiedPurchase: v })
          }
        />
        <ToggleRow
          label="Enable Review Title"
          description="Show optional headline/title input in the customer review form."
          checked={settings.enableReviewTitle}
          onChange={(v) => setSettings({ ...settings, enableReviewTitle: v })}
        />
        <ToggleRow
          label="Enable Written Review"
          description="Show written review description textarea with character limits."
          checked={settings.enableWrittenReview}
          onChange={(v) => setSettings({ ...settings, enableWrittenReview: v })}
        />
        <ToggleRow
          label="Require Admin Approval"
          description="New reviews enter Pending state until approved by an admin."
          checked={settings.requireAdminApproval}
          onChange={(v) =>
            setSettings({ ...settings, requireAdminApproval: v })
          }
        />
        <ToggleRow
          label="Allow Customer Review Editing"
          description="Let verified buyers edit their existing review (retains verified purchase link)."
          checked={settings.allowCustomerEdit}
          onChange={(v) => setSettings({ ...settings, allowCustomerEdit: v })}
        />
        <ToggleRow
          label="Allow Customer Review Deletion"
          description="Let customers permanently delete their own review from My Reviews."
          checked={settings.allowCustomerDelete}
          onChange={(v) => setSettings({ ...settings, allowCustomerDelete: v })}
        />
      </div>

      {/* Independent Media Toggles */}
      <div className="bg-white rounded-xl border border-neutral-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
            Cloudinary Media Upload Controls (Independent Toggles)
          </h3>
          <span className="px-2.5 py-1 rounded-full bg-neutral-900 text-white text-[11px] font-medium">
            Active Mode: {mediaModeLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label
            className={`p-4 rounded-xl border cursor-pointer flex items-start justify-between gap-3 ${
              settings.allowImageUpload
                ? "border-emerald-300 bg-emerald-50/40"
                : "border-neutral-200 bg-neutral-50"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <ImageIcon className="w-5 h-5 text-[#A98B5E] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-neutral-900">
                  Allow Image Upload with Reviews
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Folder: <code>ecommerce/product-reviews/images/</code>
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.allowImageUpload}
              onChange={(e) =>
                setSettings({ ...settings, allowImageUpload: e.target.checked })
              }
              className="mt-1 h-4 w-4 accent-[#211A16] cursor-pointer"
            />
          </label>

          <label
            className={`p-4 rounded-xl border cursor-pointer flex items-start justify-between gap-3 ${
              settings.allowVideoUpload
                ? "border-emerald-300 bg-emerald-50/40"
                : "border-neutral-200 bg-neutral-50"
            }`}
          >
            <div className="flex items-start gap-2.5">
              <Video className="w-5 h-5 text-[#A98B5E] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-neutral-900">
                  Allow Video Upload with Reviews
                </p>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Folder: <code>ecommerce/product-reviews/videos/</code>
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.allowVideoUpload}
              onChange={(e) =>
                setSettings({ ...settings, allowVideoUpload: e.target.checked })
              }
              className="mt-1 h-4 w-4 accent-[#211A16] cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Numeric Limits */}
      <div className="bg-white rounded-xl border border-neutral-200 p-6">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-4">
          Limits &amp; Validation Rules
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Images / Review
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.maxImagesPerReview}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxImagesPerReview: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Videos / Review
            </label>
            <input
              type="number"
              min={1}
              max={3}
              value={settings.maxVideosPerReview}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxVideosPerReview: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Image Size (MB)
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={settings.maxImageSizeMB}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxImageSizeMB: Math.max(1, Number(e.target.value) || 5),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Video Size (MB)
            </label>
            <input
              type="number"
              min={5}
              max={100}
              value={settings.maxVideoSizeMB}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxVideoSizeMB: Math.max(5, Number(e.target.value) || 30),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Video Duration (sec)
            </label>
            <input
              type="number"
              min={10}
              max={300}
              value={settings.maxVideoDurationSec}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxVideoDurationSec: Math.max(10, Number(e.target.value) || 60),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Min Review Length (chars)
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={settings.minReviewLength}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  minReviewLength: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-neutral-700 mb-1">
              Max Review Length (chars)
            </label>
            <input
              type="number"
              min={50}
              max={5000}
              value={settings.maxReviewLength}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  maxReviewLength: Math.max(50, Number(e.target.value) || 1500),
                })
              }
              className="w-full px-3 py-2 border border-neutral-300 rounded-lg text-sm"
            />
          </div>
        </div>
      </div>
    </form>
  );
}
