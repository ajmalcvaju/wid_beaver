"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image as ImageIcon,
  Upload,
  Send,
  Trash2,
  Check,
  Users,
  Sparkles,
  ExternalLink,
  MessageSquare,
  AlertCircle,
  Loader2,
  Search,
  FileSpreadsheet,
  Download,
  X,
  Bold,
  Italic,
  Strikethrough,
  Code,
} from "lucide-react";
import * as XLSX from "xlsx";
import type { Coupon, Order, UserProfile } from "@/types/ecommerce";
import {
  deleteImportedContactList,
  fetchImportedContactLists,
  fetchWhatsAppCampaigns,
  saveImportedContactList,
  sendWhatsAppPromoCampaign,
  uploadPromoImage,
  type ImportedContact,
  type ImportedContactList,
  type PromoAudience,
  type WhatsAppCampaignRecord,
} from "@/lib/firebase/whatsapp";
import { isFirebaseConfigured } from "@/lib/firebase/client";

interface WhatsAppPromoPanelProps {
  customers: UserProfile[];
  orders: Order[];
  coupons: Coupon[];
  adminEmail: string;
  onNotify: (msg: string) => void;
}

const PROMO_EMOJIS = ["🔥", "✨", "🎉", "🏷️", "👕", "⚡", "💥", "🛒", "🎁", "💯"];

/** Renders native WhatsApp formatting (*bold*, _italic_, ~strike~, `mono`) in the live preview */
function renderWhatsAppFormatted(text: string): React.ReactNode {
  const tokenRegex = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(1, -1)}
        </strong>
      );
    }
    if (part.startsWith("_") && part.endsWith("_") && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("~") && part.endsWith("~") && part.length > 2) {
      return (
        <s key={idx} className="line-through">
          {part.slice(1, -1)}
        </s>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-[#F0F2F5] px-1 py-0.5 font-mono text-[11.5px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function WhatsAppPromoPanel({
  customers,
  orders,
  coupons,
  adminEmail,
  onNotify,
}: WhatsAppPromoPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messageTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Composer state
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [message, setMessage] = useState(
    "Our new 240 GSM heavyweight drop is live now! Built for everyday comfort."
  );
  const [offerDetails, setOfferDetails] = useState("Flat 20% OFF on orders above ₹1,499");
  const [couponCode, setCouponCode] = useState(coupons[0]?.code || "WILD20");
  const [includeOfferSection, setIncludeOfferSection] = useState(true);

  // Audience state
  const [audience, setAudience] = useState<Exclude<PromoAudience, "test">>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [testPhone, setTestPhone] = useState("+91");

  // External Excel / CSV Contact Lists state
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [importedLists, setImportedLists] = useState<ImportedContactList[]>([]);
  const [activeListId, setActiveListId] = useState<string>("");
  const [newListName, setNewListName] = useState("");
  const [importingExcel, setImportingExcel] = useState(false);
  const [importedSearch, setImportedSearch] = useState("");

  // Sending & history state
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [error, setError] = useState("");
  const [campaigns, setCampaigns] = useState<WhatsAppCampaignRecord[]>([]);

  useEffect(() => {
    fetchWhatsAppCampaigns().then(setCampaigns).catch(() => {});
    fetchImportedContactLists()
      .then((lists) => {
        setImportedLists(lists);
        if (lists.length > 0) setActiveListId(lists[0].id);
      })
      .catch(() => {});
  }, []);

  const activeImportedList = useMemo(
    () => importedLists.find((l) => l.id === activeListId) || null,
    [importedLists, activeListId]
  );

  const filteredImportedContacts = useMemo(() => {
    const list = activeImportedList?.contacts || [];
    const q = importedSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [activeImportedList, importedSearch]);

  // Eligible active customers with phone numbers
  const eligibleCustomers = useMemo(() => {
    return customers.filter(
      (c) =>
        c.role !== "admin" &&
        c.accountStatus !== "blocked" &&
        c.accountStatus !== "deleted" &&
        Boolean(c.phone && c.phone.trim().length >= 8)
    );
  }, [customers]);

  const orderCountByUser = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((o) => {
      if (o.userId) map.set(o.userId, (map.get(o.userId) || 0) + 1);
    });
    return map;
  }, [orders]);

  const targetedCustomers = useMemo(() => {
    if (audience === "all") return eligibleCustomers;
    if (audience === "with_orders") {
      return eligibleCustomers.filter((c) => (orderCountByUser.get(c.uid) || 0) >= 1);
    }
    if (audience === "repeat") {
      return eligibleCustomers.filter((c) => (orderCountByUser.get(c.uid) || 0) >= 2);
    }
    return eligibleCustomers.filter((c) => selectedIds.includes(c.uid));
  }, [audience, eligibleCustomers, orderCountByUser, selectedIds]);

  const filteredPickerCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return eligibleCustomers;
    return eligibleCustomers.filter(
      (c) =>
        (c.displayName || "").toLowerCase().includes(q) ||
        (c.phone || "").toLowerCase().includes(q) ||
        (c.email || "").toLowerCase().includes(q)
    );
  }, [eligibleCustomers, customerSearch]);

  const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setUploadingImage(true);
    try {
      const url = await uploadPromoImage(file);
      setImageUrl(url);
      onNotify("Promo image uploaded!");
    } catch (err) {
      setError((err as Error).message || "Failed to upload promo image.");
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const toggleCustomerSelection = (uid: string) => {
    setSelectedIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const normalizeImportedPhone = (raw: unknown): string | null => {
    const str =
      typeof raw === "number" && Number.isFinite(raw)
        ? Math.trunc(raw).toString()
        : String(raw ?? "").trim();
    if (!str) return null;
    const digits = str.replace(/\D/g, "");
    if (digits.length === 10) return `+91${digits}`;
    if (digits.length === 11 && digits.startsWith("0")) return `+91${digits.slice(1)}`;
    if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
    if (digits.length >= 10 && digits.length <= 15) return `+${digits}`;
    return null;
  };

  const handleDownloadSampleExcel = () => {
    const sampleRows = [
      { Name: "Aarav Nair", "Mobile Number": "9876543210" },
      { Name: "Meera Menon", "Mobile Number": "+919123456789" },
    ];
    const sheet = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, "Contacts");
    XLSX.writeFile(wb, "wildbeaver-contacts-template.xlsx");
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setImportingExcel(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
        defval: "",
      });

      const parsed: ImportedContact[] = [];
      const seenPhones = new Set<string>();

      for (const row of rows) {
        const entries = Object.entries(row);
        if (entries.length === 0) continue;

        let nameVal = "";
        let phoneVal: unknown = "";

        for (const [k, v] of entries) {
          const key = k.trim().toLowerCase();
          if (
            !nameVal &&
            (key.includes("name") || key.includes("customer") || key === "full_name")
          ) {
            nameVal = String(v ?? "").trim();
          }
          if (
            !phoneVal &&
            (key.includes("mobile") ||
              key.includes("phone") ||
              key.includes("whatsapp") ||
              key.includes("contact") ||
              key.includes("number"))
          ) {
            phoneVal = v;
          }
        }

        // Fallback if headers weren't standard: scan cells for a valid phone number
        if (!phoneVal) {
          for (const [, v] of entries) {
            if (normalizeImportedPhone(v)) {
              phoneVal = v;
            } else if (!nameVal && String(v ?? "").trim()) {
              nameVal = String(v ?? "").trim();
            }
          }
        }

        const normalized = normalizeImportedPhone(phoneVal);
        if (!normalized || seenPhones.has(normalized)) continue;
        seenPhones.add(normalized);
        parsed.push({
          name: nameVal || "Friend",
          phone: normalized,
        });
      }

      if (parsed.length === 0) {
        setError(
          "No valid mobile numbers found in that file. Make sure it has 'Name' and 'Mobile Number' columns."
        );
        return;
      }

      const fallbackName = file.name.replace(/\.(xlsx|xls|csv)$/i, "");
      const listRecord: ImportedContactList = {
        id: `list_${Date.now()}`,
        listName: newListName.trim() || fallbackName || "Imported Contacts",
        contacts: parsed,
        createdAt: new Date().toISOString(),
      };

      await saveImportedContactList(listRecord);
      setImportedLists((prev) => [listRecord, ...prev]);
      setActiveListId(listRecord.id);
      setNewListName("");
      onNotify(
        `Imported ${parsed.length} contact${parsed.length === 1 ? "" : "s"} into "${listRecord.listName}"!`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read Excel/CSV file. Please upload a valid .xlsx, .xls, or .csv file."
      );
    } finally {
      setImportingExcel(false);
      if (excelInputRef.current) excelInputRef.current.value = "";
    }
  };

  const handleRemoveImportedContact = async (phoneToRemove: string) => {
    if (!activeImportedList) return;
    const updated: ImportedContactList = {
      ...activeImportedList,
      contacts: activeImportedList.contacts.filter(
        (c) => c.phone !== phoneToRemove
      ),
    };
    await saveImportedContactList(updated);
    setImportedLists((prev) =>
      prev.map((l) => (l.id === updated.id ? updated : l))
    );
  };

  const handleDeleteContactList = async (id: string) => {
    await deleteImportedContactList(id);
    setImportedLists((prev) => {
      const next = prev.filter((l) => l.id !== id);
      if (activeListId === id) setActiveListId(next[0]?.id || "");
      return next;
    });
    onNotify("Deleted imported contact list.");
  };

  const effectiveTargetCount =
    audience === "imported"
      ? activeImportedList?.contacts.length || 0
      : targetedCustomers.length;

  const applyMessageFormat = (marker: "*" | "_" | "~" | "`", sample: string) => {
    const el = messageTextareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prev ? " " : ""}${marker}${sample}${marker}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const selected = message.slice(start, end);
    const inner = selected || sample;
    const wrapped = `${marker}${inner}${marker}`;
    const next = message.slice(0, start) + wrapped + message.slice(end);
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + marker.length;
      el.setSelectionRange(cursorStart, cursorStart + inner.length);
    });
  };

  const insertMessageEmoji = (emoji: string) => {
    const el = messageTextareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const next = message.slice(0, start) + emoji + message.slice(end);
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const handleSend = async (isTest: boolean) => {
    setError("");
    if (!includeOfferSection && !message.trim()) {
      setError("Please fill in the Promo Message.");
      return;
    }
    if (includeOfferSection && !message.trim() && !offerDetails.trim() && !couponCode.trim()) {
      setError("Please fill in at least a Promo Message or Offer Details.");
      return;
    }
    if (isTest && testPhone.replace(/\D/g, "").length < 10) {
      setError("Enter a valid WhatsApp number with country code (e.g. +918891256151).");
      return;
    }
    if (!isTest && effectiveTargetCount === 0) {
      setError(
        audience === "imported"
          ? "Upload or select an External Contacts Excel list with at least 1 valid number."
          : "No eligible customers with WhatsApp numbers match the selected audience."
      );
      return;
    }

    if (isTest) setSendingTest(true);
    else setSending(true);

    try {
      const result = await sendWhatsAppPromoCampaign(
        {
          imageUrl: imageUrl.trim() || undefined,
          message: message.trim(),
          offerDetails: includeOfferSection ? offerDetails.trim() : "",
          couponCode: includeOfferSection ? couponCode.trim().toUpperCase() : "",
          includeOfferSection,
          audience,
          customerIds: audience === "selected" ? selectedIds : undefined,
          customRecipients:
            audience === "imported"
              ? activeImportedList?.contacts || []
              : undefined,
          importedListName:
            audience === "imported" ? activeImportedList?.listName : undefined,
          testPhone: isTest ? testPhone.trim() : undefined,
        },
        effectiveTargetCount,
        adminEmail
      );

      if (result.simulated) {
        onNotify(
          `Preview mode: Logged campaign (${result.sentCount} recipient${
            result.sentCount === 1 ? "" : "s"
          }). Deploy Cloud Functions to send live WhatsApp messages.`
        );
      } else if (result.failedCount > 0) {
        onNotify(
          `Sent ${result.sentCount}/${result.totalTargeted} WhatsApp promos (${result.failedCount} failed).`
        );
        if (result.errors[0]) setError(result.errors[0]);
      } else {
        onNotify(
          isTest
            ? `Test WhatsApp promo sent to ${testPhone}!`
            : `WhatsApp promo sent to ${result.sentCount} customer${
                result.sentCount === 1 ? "" : "s"
              }!`
        );
      }

      const updated = await fetchWhatsAppCampaigns();
      setCampaigns(updated);
    } catch (err) {
      setError((err as Error).message || "Failed to send WhatsApp promo.");
    } finally {
      setSending(false);
      setSendingTest(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DED4] pb-5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A98B5E]">
            WhatsApp Business Cloud API
          </p>
          <h2 className="mt-1 font-serif text-2xl text-[#211A16]">
            Custom Promo Offer Broadcast
          </h2>
          <p className="mt-1 text-xs text-[#6B5D52]">
            Upload a promo banner image, customize your offer &amp; coupon code, and broadcast via template{" "}
            <code className="rounded bg-[#F0EAE1] px-1.5 py-0.5 text-[11px] text-[#211A16]">
              wildbeaver_promo_offer
            </code>
            .
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[#E5DED4] bg-white px-3.5 py-1.5 text-[11px] text-[#5B4F46]">
          <span
            className={`h-2 w-2 rounded-full ${
              isFirebaseConfigured ? "bg-emerald-500" : "bg-amber-500"
            }`}
          />
          {isFirebaseConfigured ? "Live Cloud API Ready" : "Local Preview Mode"}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Composer + Live Preview Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Composer Form */}
        <div className="space-y-6 lg:col-span-7">
          {/* 1. Image Upload */}
          <div className="rounded-xl border border-[#E5DED4] bg-white p-5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#211A16]">
                <ImageIcon className="h-4 w-4 text-[#A98B5E]" />
                1. Promo Banner Image (Optional)
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm("Remove this promo banner image?")) {
                      setImageUrl("");
                    }
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:underline"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Image
                </button>
              )}
            </div>

            <div className="mt-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleImageSelect}
                className="hidden"
              />

              {imageUrl ? (
                <div className="relative overflow-hidden rounded-lg border border-[#E5DED4] bg-[#F8F5F0]">
                  <img
                    src={imageUrl}
                    alt="WhatsApp Promo Banner"
                    className="h-48 w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingImage}
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-md bg-[#211A16]/90 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur hover:bg-[#211A16]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingImage ? "Uploading..." : "Change Image"}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#D8CEC0] bg-[#FAF8F5] px-4 py-8 text-center transition hover:border-[#A98B5E] hover:bg-[#F5F0E8]"
                >
                  {uploadingImage ? (
                    <Loader2 className="h-7 w-7 animate-spin text-[#A98B5E]" />
                  ) : (
                    <Upload className="h-7 w-7 text-[#A98B5E]" />
                  )}
                  <span className="mt-2 text-xs font-medium text-[#211A16]">
                    {uploadingImage
                      ? "Uploading image..."
                      : "Click to upload promo image from your computer"}
                  </span>
                  <span className="mt-1 text-[11px] text-[#7A6B5F]">
                    JPG, PNG, or WebP · Max 5 MB · Recommended 1200×630
                  </span>
                </button>
              )}

              <div className="mt-3">
                <input
                  type="url"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Or paste a public HTTPS image URL (https://...)"
                  className="w-full rounded-lg border border-[#E0D7CB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#211A16] placeholder:text-[#9A8C80] focus:border-[#A98B5E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Message Content */}
          <div className="space-y-4 rounded-xl border border-[#E5DED4] bg-white p-5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#211A16]">
              <Sparkles className="h-4 w-4 text-[#A98B5E]" />
              2. Custom Promo Offer Content
            </h3>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-[11px] font-medium text-[#5B4F46]">
                  Promo Message <span className="text-[#9A8C80]">(Optional · Variable {"{{2}}"})</span>
                </label>
                <span className="text-[10px] text-[#8B7D70]">
                  Select text &amp; click B / I / S to style for WhatsApp
                </span>
              </div>

              {/* WhatsApp Styling Toolbar */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1 rounded-t-lg border border-b-0 border-[#E0D7CB] bg-[#F6F1EA] px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => applyMessageFormat("*", "bold text")}
                  title="Bold (*text*)"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-[#211A16] hover:bg-white cursor-pointer"
                >
                  <Bold className="h-3.5 w-3.5" />
                  Bold
                </button>
                <button
                  type="button"
                  onClick={() => applyMessageFormat("_", "italic text")}
                  title="Italic (_text_)"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#211A16] hover:bg-white cursor-pointer"
                >
                  <Italic className="h-3.5 w-3.5" />
                  Italic
                </button>
                <button
                  type="button"
                  onClick={() => applyMessageFormat("~", "old price")}
                  title="Strikethrough (~text~)"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#211A16] hover:bg-white cursor-pointer"
                >
                  <Strikethrough className="h-3.5 w-3.5" />
                  Strike
                </button>
                <button
                  type="button"
                  onClick={() => applyMessageFormat("`", "CODE")}
                  title="Monospace (`text`)"
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-[#211A16] hover:bg-white cursor-pointer"
                >
                  <Code className="h-3.5 w-3.5" />
                  Mono
                </button>

                <span className="mx-1 h-4 w-px bg-[#DFD5C8]" />

                <div className="flex flex-wrap items-center gap-0.5">
                  {PROMO_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => insertMessageEmoji(em)}
                      title={`Insert ${em}`}
                      className="rounded px-1.5 py-0.5 text-sm leading-none hover:bg-white cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                ref={messageTextareaRef}
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your custom announcement or drop message..."
                className="w-full rounded-b-lg border border-[#E0D7CB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#211A16] focus:border-[#A98B5E] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-[#E5DED4] bg-[#FAF8F5] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-semibold text-[#211A16]">
                  Show Offer Details &amp; Promo Code
                </p>
                <p className="text-[10.5px] text-[#7A6B5F]">
                  {includeOfferSection
                    ? "Includes Offer Details & Promo Code lines in the WhatsApp message."
                    : "Hidden — sends only Banner Image + Message (uses wildbeaver_announcement template)."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeOfferSection}
                onClick={() => setIncludeOfferSection((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  includeOfferSection ? "bg-[#211A16]" : "bg-[#D2C7BA]"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    includeOfferSection ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            {includeOfferSection && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-medium text-[#5B4F46]">
                      Offer Details <span className="text-[#9A8C80]">(Optional · Variable {"{{3}}"})</span>
                    </label>
                    <input
                      type="text"
                      value={offerDetails}
                      onChange={(e) => setOfferDetails(e.target.value)}
                      placeholder="e.g. Flat 20% OFF on orders above ₹1,499"
                      className="mt-1.5 w-full rounded-lg border border-[#E0D7CB] bg-[#FAF8F5] px-3 py-2 text-xs text-[#211A16] focus:border-[#A98B5E] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-[#5B4F46]">
                      Promo / Coupon Code <span className="text-[#9A8C80]">(Optional · Variable {"{{4}}"})</span>
                    </label>
                    <input
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="e.g. WILD20"
                      className="mt-1.5 w-full rounded-lg border border-[#E0D7CB] bg-[#FAF8F5] px-3 py-2 font-mono text-xs uppercase text-[#211A16] focus:border-[#A98B5E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                {coupons.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-[#8B7D70]">
                      Quick fill coupon:
                    </span>
                    {coupons.slice(0, 6).map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCouponCode(c.code);
                          setOfferDetails(
                            c.type === "percentage"
                              ? `Flat ${c.value}% OFF at WildBeaver`
                              : `Flat ₹${c.value} OFF at WildBeaver`
                          );
                        }}
                        className="rounded-full border border-[#E0D7CB] bg-[#FAF8F5] px-2.5 py-0.5 text-[10px] font-semibold text-[#211A16] transition hover:border-[#A98B5E] hover:bg-[#F1E8DC]"
                      >
                        {c.code}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* 3. Audience & Send */}
          <div className="space-y-4 rounded-xl border border-[#E5DED4] bg-white p-5">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#211A16]">
              <Users className="h-4 w-4 text-[#A98B5E]" />
              3. Select Target Audience
            </h3>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {(
                [
                  { id: "all", label: "All Active" },
                  { id: "with_orders", label: "With Orders" },
                  { id: "repeat", label: "Repeat Buyers" },
                  { id: "selected", label: "Pick Customers" },
                  { id: "imported", label: "External Contacts" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAudience(opt.id)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                    audience === opt.id
                      ? "border-[#211A16] bg-[#211A16] text-white"
                      : "border-[#E0D7CB] bg-[#FAF8F5] text-[#4A3F37] hover:border-[#A98B5E]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {audience === "imported" && (
              <div className="space-y-3 rounded-xl border border-[#E5DED4] bg-[#FAF8F5] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#211A16] flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-[#A98B5E]" />
                      External Contact Lists (Excel / CSV)
                    </p>
                    <p className="text-[11px] text-[#6B5D52]">
                      Import an Excel (.xlsx / .xls) or CSV file with <strong>Name</strong> &amp; <strong>Mobile Number</strong> columns.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadSampleExcel}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8CFC4] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#211A16] hover:border-[#211A16] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#A98B5E]" />
                    Sample Excel
                  </button>
                </div>

                {/* Upload New Excel List */}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="List name (e.g. Kozhikode VIP, Offline Buyers)"
                    className="flex-1 rounded-lg border border-[#E0D7CB] bg-white px-3 py-2 text-xs text-[#211A16] focus:border-[#A98B5E] focus:outline-none"
                  />
                  <label className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#211A16] px-4 py-2 text-xs font-medium text-white hover:bg-[#3A2E27] cursor-pointer shrink-0">
                    {importingExcel ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Importing...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5 text-[#A98B5E]" />
                        Import Excel / CSV
                      </>
                    )}
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={handleExcelUpload}
                    />
                  </label>
                </div>

                {/* Saved External Lists Pills */}
                {importedLists.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A6B5F]">
                      Saved External Lists ({importedLists.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {importedLists.map((list) => {
                        const isActive = list.id === activeListId;
                        return (
                          <div
                            key={list.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                              isActive
                                ? "border-[#211A16] bg-[#211A16] text-white"
                                : "border-[#DFD6CB] bg-white text-[#211A16]"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setActiveListId(list.id)}
                              className="font-medium cursor-pointer"
                            >
                              {list.listName}{" "}
                              <span
                                className={
                                  isActive ? "text-[#D8B986]" : "text-[#7A6B5F]"
                                }
                              >
                                ({list.contacts.length})
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteContactList(list.id)}
                              title="Delete list"
                              className={`p-0.5 rounded hover:text-red-400 cursor-pointer ${
                                isActive ? "text-white/70" : "text-neutral-400"
                              }`}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Active List Contacts Preview */}
                {activeImportedList && (
                  <div className="rounded-lg border border-[#E0D7CB] bg-white p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#211A16]">
                        {activeImportedList.listName} —{" "}
                        {activeImportedList.contacts.length} contact
                        {activeImportedList.contacts.length === 1 ? "" : "s"}
                      </span>
                      <div className="relative w-48">
                        <Search className="pointer-events-none absolute left-2 top-2 h-3 w-3 text-[#8B7D70]" />
                        <input
                          type="text"
                          value={importedSearch}
                          onChange={(e) => setImportedSearch(e.target.value)}
                          placeholder="Filter contacts..."
                          className="w-full rounded border border-[#E0D7CB] py-1 pl-6 pr-2 text-[11px]"
                        />
                      </div>
                    </div>

                    <div className="max-h-40 divide-y divide-neutral-100 overflow-y-auto">
                      {filteredImportedContacts.map((c) => (
                        <div
                          key={c.phone}
                          className="flex items-center justify-between py-1.5 text-xs"
                        >
                          <span className="font-medium text-[#211A16]">
                            {c.name}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#6B5D52]">
                              {c.phone}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRemoveImportedContact(c.phone)
                              }
                              title="Remove contact"
                              className="text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {audience === "selected" && (
              <div className="rounded-lg border border-[#E5DED4] bg-[#FAF8F5] p-3">
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#8B7D70]" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customers by name or phone..."
                    className="w-full rounded-md border border-[#E0D7CB] bg-white py-1.5 pl-8 pr-3 text-xs text-[#211A16] focus:border-[#A98B5E] focus:outline-none"
                  />
                </div>
                <div className="max-h-40 space-y-1 overflow-y-auto">
                  {filteredPickerCustomers.length === 0 ? (
                    <p className="py-3 text-center text-[11px] text-[#8B7D70]">
                      No customers with WhatsApp numbers found.
                    </p>
                  ) : (
                    filteredPickerCustomers.map((c) => {
                      const checked = selectedIds.includes(c.uid);
                      return (
                        <label
                          key={c.uid}
                          className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs hover:bg-white"
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCustomerSelection(c.uid)}
                              className="accent-[#211A16]"
                            />
                            <span className="font-medium text-[#211A16]">
                              {c.displayName || "Customer"}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-[#6B5D52]">
                            {c.phone}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Send Test to Own Phone */}
            <div className="rounded-lg border border-[#E8DFD3] bg-[#FAF8F5] p-3.5">
              <p className="text-[11px] font-semibold text-[#211A16]">
                Test on Your Own WhatsApp First
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  type="tel"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="+918891256151"
                  className="flex-1 rounded-lg border border-[#E0D7CB] bg-white px-3 py-2 font-mono text-xs text-[#211A16] focus:border-[#A98B5E] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleSend(true)}
                  disabled={sendingTest || sending}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#211A16] bg-white px-4 py-2 text-xs font-semibold text-[#211A16] transition hover:bg-[#211A16] hover:text-white disabled:opacity-50"
                >
                  {sendingTest ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageSquare className="h-3.5 w-3.5" />
                  )}
                  Send Test
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Broadcast Button */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <p className="text-xs text-[#5B4F46]">
                Ready to send to{" "}
                <span className="font-semibold text-[#211A16]">
                  {effectiveTargetCount}
                </span>{" "}
                eligible WhatsApp{" "}
                {audience === "imported"
                  ? `external contact${effectiveTargetCount === 1 ? "" : "s"}${
                      activeImportedList
                        ? ` (${activeImportedList.listName})`
                        : ""
                    }`
                  : `customer${effectiveTargetCount === 1 ? "" : "s"}`}
                .
              </p>
              <button
                type="button"
                onClick={() => handleSend(false)}
                disabled={sending || sendingTest || effectiveTargetCount === 0}
                className="inline-flex items-center gap-2 rounded-lg bg-[#211A16] px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#3A2E27] cursor-pointer disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                {sending ? "Sending Broadcast..." : "Send Promo Broadcast"}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live WhatsApp Preview */}
        <div className="lg:col-span-5">
          <div className="sticky top-6 rounded-xl border border-[#E5DED4] bg-white p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#211A16]">
              Live WhatsApp Preview
            </p>
            <p className="mt-0.5 text-[11px] text-[#7A6B5F]">
              How your customer sees the message on WhatsApp
            </p>

            {/* WhatsApp Wallpaper Container */}
            <div className="mt-4 rounded-xl bg-[#ECE5DD] p-4">
              {/* Header Bar */}
              <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-[#075E54] px-3 py-2 text-white">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 font-serif text-xs font-bold">
                  W
                </div>
                <div>
                  <p className="text-xs font-semibold leading-tight">WildBeaver</p>
                  <p className="text-[10px] text-white/75">Official Business Account</p>
                </div>
              </div>

              {/* Message Bubble */}
              <div className="overflow-hidden rounded-lg bg-white shadow-sm">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Promo Preview"
                    className="h-44 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-32 items-center justify-center bg-[#F4F1EC] text-[11px] text-[#8B7D70]">
                    Upload an image to preview banner here
                  </div>
                )}

                <div className="space-y-2 p-3 text-[12.5px] leading-relaxed text-[#111B21]">
                  <p>Hi Jithin,</p>
                  <p className="whitespace-pre-line">
                    {renderWhatsAppFormatted(
                      message || "Your custom promo message appears here..."
                    )}
                  </p>
                  {includeOfferSection && (
                    <div className="space-y-0.5 pt-1">
                      <p>
                        Offer Details:{" "}
                        <span className="font-semibold">
                          {renderWhatsAppFormatted(offerDetails || "Flat 20% OFF")}
                        </span>
                      </p>
                      <p>
                        Promo Code:{" "}
                        <span className="font-semibold">{couponCode || "WILD20"}</span>
                      </p>
                    </div>
                  )}
                  <div className="flex justify-end pt-1">
                    <span className="text-[10px] text-[#667781]">Just now</span>
                  </div>
                </div>

                {/* Visit Website Button Preview */}
                <div className="flex items-center justify-center gap-1.5 border-t border-gray-100 py-2.5 text-xs font-medium text-[#00A5F4]">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Shop Now
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Campaign History */}
      <div className="rounded-xl border border-[#E5DED4] bg-white p-5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[#211A16]">
          Recent Promo Broadcasts ({campaigns.length})
        </h3>
        {campaigns.length === 0 ? (
          <p className="mt-4 py-6 text-center text-xs text-[#8B7D70]">
            No WhatsApp promo campaigns sent yet. Send a test to your phone above to verify!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EAE3DA] text-[10px] uppercase tracking-wider text-[#7A6B5F]">
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Banner</th>
                  <th className="py-2.5 pr-4">Offer &amp; Code</th>
                  <th className="py-2.5 pr-4">Audience</th>
                  <th className="py-2.5 text-right">Delivered</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2ECE3]">
                {campaigns.map((camp) => (
                  <tr key={camp.id}>
                    <td className="py-3 pr-4 whitespace-nowrap text-[#5B4F46]">
                      {new Date(camp.createdAt).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="py-3 pr-4">
                      {camp.imageUrl ? (
                        <img
                          src={camp.imageUrl}
                          alt="Campaign"
                          className="h-9 w-14 rounded object-cover"
                        />
                      ) : (
                        <span className="text-[11px] text-[#9A8C80]">Text only</span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-[#211A16]">{camp.offerDetails}</p>
                      <p className="mt-0.5 text-[11px] text-[#6B5D52]">
                        Code: <span className="font-mono font-semibold">{camp.couponCode}</span>
                      </p>
                    </td>
                    <td className="py-3 pr-4 capitalize text-[#5B4F46]">
                      {camp.audience === "test"
                        ? `Test (${camp.testPhone})`
                        : camp.audience.replace("_", " ")}
                    </td>
                    <td className="py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                        <Check className="h-3 w-3" />
                        {camp.sentCount}/{camp.totalTargeted}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
