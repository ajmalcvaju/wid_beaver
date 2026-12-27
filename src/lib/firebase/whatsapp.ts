import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./client";
import { uploadMediaAsset } from "./storage";
import { compressImageFile } from "@/lib/media/compress";

export type PromoAudience =
  | "all"
  | "repeat"
  | "with_orders"
  | "selected"
  | "imported"
  | "test";

export interface ImportedContact {
  name: string;
  phone: string;
}

export interface ImportedContactList {
  id: string;
  listName: string;
  contacts: ImportedContact[];
  createdAt: string;
}

export interface WhatsAppCampaignRecord {
  id: string;
  imageUrl?: string | null;
  message: string;
  offerDetails: string;
  couponCode: string;
  audience: PromoAudience;
  importedListName?: string | null;
  testPhone?: string | null;
  totalTargeted: number;
  sentCount: number;
  failedCount: number;
  createdBy: string;
  createdAt: string;
}

export interface SendWhatsAppPromoInput {
  imageUrl?: string;
  message: string;
  offerDetails: string;
  couponCode: string;
  includeOfferSection?: boolean;
  audience: Exclude<PromoAudience, "test">;
  customerIds?: string[];
  customRecipients?: ImportedContact[];
  importedListName?: string;
  testPhone?: string;
}

export interface SendWhatsAppPromoResult {
  campaignId: string;
  totalTargeted: number;
  sentCount: number;
  failedCount: number;
  errors: string[];
  simulated?: boolean;
}

const LOCAL_CAMPAIGNS_KEY = "wb_whatsapp_campaigns_v1";
const LOCAL_CONTACT_LISTS_KEY = "wb_whatsapp_contact_lists_v1";

function loadLocalContactLists(): ImportedContactList[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_CONTACT_LISTS_KEY);
    return raw ? (JSON.parse(raw) as ImportedContactList[]) : [];
  } catch {
    return [];
  }
}

function saveLocalContactLists(lists: ImportedContactList[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CONTACT_LISTS_KEY, JSON.stringify(lists));
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchImportedContactLists(): Promise<ImportedContactList[]> {
  try {
    const token = await auth?.currentUser?.getIdToken();
    if (token) {
      const res = await fetch("/api/whatsapp/contacts", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as { lists?: ImportedContactList[] };
        if (Array.isArray(json.lists)) {
          saveLocalContactLists(json.lists);
          return json.lists;
        }
      }
    }
  } catch {
    // fall through to Firestore client / localStorage fallback
  }

  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "whatsapp_contact_lists"),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ImportedContactList, "id">),
      }));
    } catch {
      return loadLocalContactLists();
    }
  }
  return loadLocalContactLists();
}

export async function saveImportedContactList(
  list: ImportedContactList
): Promise<void> {
  const clean = JSON.parse(JSON.stringify(list)) as ImportedContactList;
  let savedRemotely = false;

  try {
    const token = await auth?.currentUser?.getIdToken();
    if (token) {
      const res = await fetch("/api/whatsapp/contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(clean),
      });
      if (res.ok) {
        savedRemotely = true;
      }
    }
  } catch {
    // fall through to client Firestore fallback
  }

  if (!savedRemotely && isFirebaseConfigured && db) {
    try {
      await setDoc(doc(db, "whatsapp_contact_lists", clean.id), clean);
    } catch {
      // Keep local persistence so admin isn't blocked even if Firestore rules aren't deployed yet
    }
  }

  const existing = loadLocalContactLists();
  const next = [clean, ...existing.filter((item) => item.id !== clean.id)];
  saveLocalContactLists(next);
}

export async function deleteImportedContactList(id: string): Promise<void> {
  let deletedRemotely = false;
  try {
    const token = await auth?.currentUser?.getIdToken();
    if (token) {
      const res = await fetch(
        `/api/whatsapp/contacts?id=${encodeURIComponent(id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (res.ok) deletedRemotely = true;
    }
  } catch {
    // fall through
  }

  if (!deletedRemotely && isFirebaseConfigured && db) {
    try {
      await deleteDoc(doc(db, "whatsapp_contact_lists", id));
    } catch {
      // ignore if rules not deployed
    }
  }
  const existing = loadLocalContactLists();
  saveLocalContactLists(existing.filter((item) => item.id !== id));
}

function loadLocalCampaigns(): WhatsAppCampaignRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_CAMPAIGNS_KEY);
    return raw ? (JSON.parse(raw) as WhatsAppCampaignRecord[]) : [];
  } catch {
    return [];
  }
}

function saveLocalCampaigns(list: WhatsAppCampaignRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_CAMPAIGNS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Upload a promo banner image from the Admin Dashboard.
 * 1. Tries signed Cloudinary upload (via Cloud Function `generatePromoUploadSignature`)
 *    so Meta WhatsApp Cloud API receives a fast, public HTTPS image URL.
 * 2. Falls back to Firebase Storage / local DataURL preview if Cloudinary isn't configured yet.
 */
export async function uploadPromoImage(file: File): Promise<string> {
  const validTypes = ["image/jpeg", "image/png", "image/webp"];
  if (!validTypes.includes(file.type)) {
    throw new Error("Please upload a JPG, PNG, or WebP image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("WhatsApp promo images must be 5 MB or smaller.");
  }

  // Compress to visually-lossless JPEG (max 1280px) for fast upload & guaranteed Meta WhatsApp compatibility
  const compressedFile = await compressImageFile(file, {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 0.88,
    outputType: "image/jpeg",
  });

  // Try signed Cloudinary upload via free Vercel API Route first
  if (isFirebaseConfigured && auth?.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const signRes = await fetch("/api/cloudinary/sign/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ purpose: "promo", mediaType: "image" }),
      });
      if (signRes.ok) {
        const data = (await signRes.json()) as {
          cloudName: string;
          apiKey: string;
          timestamp: number;
          folder: string;
          transformation?: string;
          signature: string;
        };
        const formData = new FormData();
        formData.append("file", compressedFile);
        formData.append("api_key", data.apiKey);
        formData.append("timestamp", String(data.timestamp));
        formData.append("folder", data.folder);
        if (data.transformation) {
          formData.append("transformation", data.transformation);
        }
        formData.append("signature", data.signature);

        const res = await fetch(
          `https://api.cloudinary.com/v1_1/${data.cloudName}/image/upload`,
          { method: "POST", body: formData }
        );
        if (res.ok) {
          const uploaded = (await res.json()) as { secure_url?: string };
          if (uploaded.secure_url) return uploaded.secure_url;
        }
      }
    } catch {
      // Fall through to local preview fallback
    }
  }

  return uploadMediaAsset(file, "banners");
}

export async function fetchWhatsAppCampaigns(maxItems = 30): Promise<WhatsAppCampaignRecord[]> {
  if (isFirebaseConfigured && db) {
    try {
      const q = query(
        collection(db, "whatsapp_campaigns"),
        orderBy("createdAt", "desc"),
        limit(maxItems)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<WhatsAppCampaignRecord, "id">),
      }));
    } catch {
      return loadLocalCampaigns();
    }
  }
  return loadLocalCampaigns();
}

export async function sendWhatsAppPromoCampaign(
  payload: SendWhatsAppPromoInput,
  fallbackTargetCount = 1,
  adminEmail = "admin@wildbeaver.in"
): Promise<SendWhatsAppPromoResult> {
  if (isFirebaseConfigured && auth?.currentUser) {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch("/api/whatsapp/promo/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as SendWhatsAppPromoResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Failed to send WhatsApp promo.");
    }
    return data;
  }

  // Local preview mode simulation
  const campaign: WhatsAppCampaignRecord = {
    id: `camp_${Date.now()}`,
    imageUrl: payload.imageUrl || null,
    message: payload.message,
    offerDetails: payload.offerDetails,
    couponCode: payload.couponCode,
    audience: payload.testPhone ? "test" : payload.audience,
    testPhone: payload.testPhone || null,
    totalTargeted: payload.testPhone ? 1 : Math.max(1, fallbackTargetCount),
    sentCount: payload.testPhone ? 1 : Math.max(1, fallbackTargetCount),
    failedCount: 0,
    createdBy: adminEmail,
    createdAt: new Date().toISOString(),
  };
  const existing = loadLocalCampaigns();
  saveLocalCampaigns([campaign, ...existing]);

  return {
    campaignId: campaign.id,
    totalTargeted: campaign.totalTargeted,
    sentCount: campaign.sentCount,
    failedCount: 0,
    errors: [],
    simulated: true,
  };
}
