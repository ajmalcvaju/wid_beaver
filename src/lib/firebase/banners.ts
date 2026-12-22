import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db, isFirebaseConfigured } from "./client";
import { uploadMediaAsset } from "./storage";
import {
  getEligibleBannersForPage,
  validateBannerImageFile,
} from "@/lib/banners/utils";
import type { Banner, BannerPageType, BannerStatus } from "@/types/banner";

const LOCAL_BANNERS_KEY = "wb_banners_v1";
const BANNERS_EVENT = "wb:banners-updated";

function readLocalBanners(): Banner[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_BANNERS_KEY);
    return raw ? (JSON.parse(raw) as Banner[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBanners(banners: Banner[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(banners));
    window.dispatchEvent(new CustomEvent(BANNERS_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getCachedBanners(): Banner[] {
  return readLocalBanners();
}

/** Real-time subscription to all banners (Firestore onSnapshot + localStorage sync) */
export function subscribeBanners(
  onUpdate: (banners: Banner[]) => void
): Unsubscribe {
  if (isFirebaseConfigured && db) {
    return onSnapshot(
      collection(db, "banners"),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, "id">) }))
          .sort((a, b) => a.displayOrder - b.displayOrder);
        // Write-through cache so next page load renders banners immediately with 0ms flash
        try {
          if (typeof window !== "undefined") {
            window.localStorage.setItem(LOCAL_BANNERS_KEY, JSON.stringify(list));
          }
        } catch {
          // ignore storage quota
        }
        onUpdate(list);
      },
      () => {
        onUpdate(readLocalBanners());
      }
    );
  }

  onUpdate(readLocalBanners());
  if (typeof window === "undefined") return () => {};

  const handler = () => onUpdate(readLocalBanners());
  window.addEventListener(BANNERS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(BANNERS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** Upload banner image (Firebase Storage when configured, persistent base64 DataURL in local preview mode) */
export async function uploadBannerImage(file: File): Promise<string> {
  const err = validateBannerImageFile(file);
  if (err) throw new Error(err);

  if (isFirebaseConfigured) {
    return uploadMediaAsset(file, "banners");
  }

  // Convert to compressed DataURL so it survives page reloads in local preview mode
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

/** Upload banner image or video (MP4 / WebM / MOV) */
export async function uploadBannerMedia(
  file: File,
  mediaType: "image" | "video"
): Promise<string> {
  if (mediaType === "image") {
    return uploadBannerImage(file);
  }
  const maxBytes = 50 * 1024 * 1024; // 50 MB
  if (file.size > maxBytes) {
    throw new Error("Video file is too large (max 50 MB).");
  }
  if (!file.type.startsWith("video/")) {
    throw new Error("Please select a valid MP4, WebM, or MOV video file.");
  }
  return uploadMediaAsset(file, "videos");
}

/** GET All Banners */
export async function getAllBanners(): Promise<Banner[]> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDocs(collection(db, "banners"));
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, "id">) }))
        .sort((a, b) => a.displayOrder - b.displayOrder);
    } catch {
      // fallback
    }
  }
  return readLocalBanners().sort((a, b) => a.displayOrder - b.displayOrder);
}

/** GET Single Banner */
export async function getBannerById(id: string): Promise<Banner | null> {
  if (isFirebaseConfigured && db) {
    try {
      const snap = await getDoc(doc(db, "banners", id));
      if (snap.exists()) {
        return { id: snap.id, ...(snap.data() as Omit<Banner, "id">) };
      }
    } catch {
      // fallback
    }
  }
  return readLocalBanners().find((b) => b.id === id) ?? null;
}

function stripUndefined<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

/** CREATE Banner */
export async function createBanner(
  input: Omit<Banner, "id" | "createdAt" | "updatedAt">
): Promise<Banner> {
  const now = new Date().toISOString();
  const banner: Banner = stripUndefined({
    ...input,
    id: `bnr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    updatedAt: now,
  });

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "banners", banner.id), banner);
  }
  const current = readLocalBanners();
  writeLocalBanners([...current, banner]);
  return banner;
}

/** UPDATE Banner */
export async function updateBanner(banner: Banner): Promise<Banner> {
  const updated: Banner = stripUndefined({
    ...banner,
    updatedAt: new Date().toISOString(),
  });

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "banners", updated.id), updated, { merge: true });
  }
  const current = readLocalBanners();
  writeLocalBanners(current.map((b) => (b.id === updated.id ? updated : b)));
  return updated;
}

/** DELETE Banner */
export async function deleteBanner(id: string): Promise<void> {
  if (isFirebaseConfigured && db) {
    await deleteDoc(doc(db, "banners", id));
  }
  const current = readLocalBanners();
  writeLocalBanners(current.filter((b) => b.id !== id));
}

/** DUPLICATE Banner */
export async function duplicateBanner(id: string): Promise<Banner | null> {
  const original = await getBannerById(id);
  if (!original) return null;

  const { id: _oldId, createdAt: _c, updatedAt: _u, ...rest } = original;
  void _oldId;
  void _c;
  void _u;

  return createBanner({
    ...rest,
    bannerName: `${original.bannerName} (Copy)`,
    status: "draft",
    displayOrder: original.displayOrder + 1,
  });
}

/** UPDATE Banner Status */
export async function updateBannerStatus(
  id: string,
  status: BannerStatus
): Promise<void> {
  const updatedAt = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    await updateDoc(doc(db, "banners", id), { status, updatedAt });
  }
  const current = readLocalBanners();
  writeLocalBanners(
    current.map((b) => (b.id === id ? { ...b, status, updatedAt } : b))
  );
}

/** UPDATE Banner Order (for drag-and-drop sorting) */
export async function updateBannerOrder(orderedIds: string[]): Promise<void> {
  const updatedAt = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    const firestore = db;
    const batch = writeBatch(firestore);
    orderedIds.forEach((id, idx) => {
      batch.update(doc(firestore, "banners", id), {
        displayOrder: idx + 1,
        updatedAt,
      });
    });
    await batch.commit();
  }

  const current = readLocalBanners();
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  writeLocalBanners(
    current
      .map((b) =>
        orderMap.has(b.id)
          ? { ...b, displayOrder: orderMap.get(b.id)!, updatedAt }
          : b
      )
      .sort((a, b) => a.displayOrder - b.displayOrder)
  );
}

/** BULK Update Status */
export async function bulkUpdateBannerStatus(
  ids: string[],
  status: BannerStatus
): Promise<void> {
  const updatedAt = new Date().toISOString();
  if (isFirebaseConfigured && db) {
    const firestore = db;
    const batch = writeBatch(firestore);
    ids.forEach((id) => {
      batch.update(doc(firestore, "banners", id), { status, updatedAt });
    });
    await batch.commit();
  }
  const idSet = new Set(ids);
  const current = readLocalBanners();
  writeLocalBanners(
    current.map((b) => (idSet.has(b.id) ? { ...b, status, updatedAt } : b))
  );
}

/** BULK Delete */
export async function bulkDeleteBanners(ids: string[]): Promise<void> {
  if (isFirebaseConfigured && db) {
    const firestore = db;
    const batch = writeBatch(firestore);
    ids.forEach((id) => {
      batch.delete(doc(firestore, "banners", id));
    });
    await batch.commit();
  }
  const idSet = new Set(ids);
  const current = readLocalBanners();
  writeLocalBanners(current.filter((b) => !idSet.has(b.id)));
}

/** PUBLIC: Get Published & Eligible Banners by Page */
export async function getPublishedBannersByPage(
  pageType: BannerPageType
): Promise<Banner[]> {
  const all = await getAllBanners();
  return getEligibleBannersForPage(all, pageType);
}

/** PUBLIC: Get Published & Eligible Banners by Product Details Page */
export async function getPublishedBannersByProduct(
  productId: string
): Promise<Banner[]> {
  const all = await getAllBanners();
  return getEligibleBannersForPage(all, "PRODUCT_DETAILS", productId);
}
