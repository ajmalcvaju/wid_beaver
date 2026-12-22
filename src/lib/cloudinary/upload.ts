import { httpsCallable } from "firebase/functions";
import { auth, functions, isFirebaseConfigured } from "@/lib/firebase/client";
import { compressImageFile } from "@/lib/media/compress";
import {
  readVideoDuration,
  validateReviewImageFile,
  validateReviewVideoFile,
} from "@/lib/reviews/validation";
import type {
  ReviewImageMedia,
  ReviewSettings,
  ReviewVideoMedia,
} from "@/types/review";

interface SignedUploadResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  transformation?: string;
  resourceType: "image" | "video";
}

/** Generate optimized Cloudinary image URL (f_auto,q_auto) */
export function getOptimizedCloudinaryImageUrl(url: string, width = 800): string {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  if (url.includes("/upload/f_auto")) {
    return url;
  }
  return url.replace("/upload/", `/upload/f_auto,q_auto,w_${width}/`);
}

/** Generate optimized Cloudinary video URL (q_auto,f_auto) */
export function getOptimizedCloudinaryVideoUrl(url: string): string {
  if (!url || !url.includes("res.cloudinary.com") || !url.includes("/upload/")) {
    return url;
  }
  if (url.includes("/upload/f_auto") || url.includes("/upload/q_auto")) {
    return url;
  }
  return url.replace("/upload/", "/upload/f_auto,q_auto/");
}

/** Generate Cloudinary video thumbnail JPG from secure video URL */
export function getCloudinaryVideoThumbnail(videoUrl: string): string | undefined {
  if (!videoUrl.includes("res.cloudinary.com") || !videoUrl.includes("/upload/")) {
    return undefined;
  }
  return videoUrl
    .replace("/upload/", "/upload/so_0,f_jpg,q_auto,w_480/")
    .replace(/\.(mp4|webm|mov)$/i, ".jpg");
}

function uploadWithXhr(
  endpoint: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        onProgress(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(json);
        } else {
          reject(
            new Error(json?.error?.message || `Cloudinary upload failed (${xhr.status})`)
          );
        }
      } catch {
        reject(new Error("Invalid response from Cloudinary."));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(formData);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

/** Upload a verified review image to Cloudinary (ecommerce/product-reviews/images/) */
export async function uploadReviewImage(
  file: File,
  productId: string,
  settings: ReviewSettings,
  onProgress?: (percent: number) => void
): Promise<ReviewImageMedia> {
  const err = validateReviewImageFile(file, settings);
  if (err) throw new Error(err);

  const compressedFile = await compressImageFile(file, {
    maxWidth: 1280,
    maxHeight: 1280,
    quality: 0.85,
    outputType: "image/webp",
  });

  if (isFirebaseConfigured && auth?.currentUser) {
    const idToken = await auth.currentUser.getIdToken();
    const signRes = await fetch("/api/cloudinary/sign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ purpose: "review", mediaType: "image", productId }),
    });
    if (!signRes.ok) {
      const errData = (await signRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Failed to sign Cloudinary image upload.");
    }
    const signed = (await signRes.json()) as SignedUploadResponse;

    const formData = new FormData();
    formData.append("file", compressedFile);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);
    if (signed.transformation) {
      formData.append("transformation", signed.transformation);
    }

    const res = await uploadWithXhr(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`,
      formData,
      onProgress
    );

    return {
      url: String(res.secure_url),
      publicId: String(res.public_id),
      fileName: file.name,
      fileSize: Number(res.bytes || file.size),
      format: String(res.format || file.type.split("/")[1] || "jpg"),
    };
  }

  // Local preview mode fallback (no secret exposed; persists in browser)
  onProgress?.(35);
  const dataUrl = await fileToDataUrl(file);
  onProgress?.(100);
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  return {
    url: dataUrl,
    publicId: `ecommerce/product-reviews/images/local-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    fileName: file.name,
    fileSize: file.size,
    format: ext,
  };
}

/** Upload a verified review video to Cloudinary (ecommerce/product-reviews/videos/) */
export async function uploadReviewVideo(
  file: File,
  productId: string,
  settings: ReviewSettings,
  onProgress?: (percent: number) => void
): Promise<ReviewVideoMedia> {
  const duration = await readVideoDuration(file);
  const err = validateReviewVideoFile(file, duration, settings);
  if (err) throw new Error(err);

  if (isFirebaseConfigured && auth?.currentUser) {
    const idToken = await auth.currentUser.getIdToken();
    const signRes = await fetch("/api/cloudinary/sign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ purpose: "review", mediaType: "video", productId }),
    });
    if (!signRes.ok) {
      const errData = (await signRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Failed to sign Cloudinary video upload.");
    }
    const signed = (await signRes.json()) as SignedUploadResponse;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("signature", signed.signature);
    formData.append("folder", signed.folder);
    if (signed.transformation) {
      formData.append("transformation", signed.transformation);
    }

    const res = await uploadWithXhr(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/video/upload`,
      formData,
      onProgress
    );

    const secureUrl = String(res.secure_url);
    return {
      url: secureUrl,
      publicId: String(res.public_id),
      thumbnailUrl: getCloudinaryVideoThumbnail(secureUrl),
      fileName: file.name,
      fileSize: Number(res.bytes || file.size),
      duration: Number(res.duration || duration || 0),
      format: String(res.format || "mp4"),
    };
  }

  // Local preview mode fallback
  onProgress?.(40);
  const objectUrl = URL.createObjectURL(file);
  onProgress?.(100);
  return {
    url: objectUrl,
    publicId: `ecommerce/product-reviews/videos/local-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    fileName: file.name,
    fileSize: file.size,
    duration: Math.round(duration),
    format: file.name.split(".").pop()?.toLowerCase() || "mp4",
  };
}

/** Request trusted backend deletion of a Cloudinary asset */
export async function deleteCloudinaryReviewMedia(
  publicId: string,
  resourceType: "image" | "video"
): Promise<boolean> {
  if (!publicId) return true;
  if (isFirebaseConfigured && functions) {
    try {
      const delFn = httpsCallable<
        { publicId: string; resourceType: "image" | "video" },
        { deleted: boolean }
      >(functions, "deleteCloudinaryAsset");
      const { data } = await delFn({ publicId, resourceType });
      return data.deleted;
    } catch {
      return false;
    }
  }
  return true;
}
