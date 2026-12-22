import { auth, isFirebaseConfigured } from "./client";
import { compressImageFile } from "@/lib/media/compress";

/**
 * Uploads product images, promotional banners, or hero videos directly to Cloudinary
 * using our signed Vercel API Route (`/api/cloudinary/sign`).
 * - Images are compressed client-side (WebP, visually lossless) before upload.
 * - Videos are compressed server-side by Cloudinary (`q_auto:good`, max 1080p).
 */
export async function uploadMediaAsset(
  file: File,
  folder: "products" | "banners" | "videos"
): Promise<string> {
  const isVideo = folder === "videos" || file.type.startsWith("video/");

  // Compress images client-side before uploading (faster upload + smaller storage, zero visible quality loss)
  const fileToUpload = isVideo
    ? file
    : await compressImageFile(file, {
        maxWidth: folder === "banners" ? 1920 : 1600,
        maxHeight: folder === "banners" ? 1920 : 1600,
        quality: 0.86,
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
      body: JSON.stringify({
        purpose: folder,
        mediaType: isVideo ? "video" : "image",
      }),
    });

    if (!signRes.ok) {
      const errData = (await signRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errData.error || "Failed to authorize Cloudinary upload.");
    }

    const signed = (await signRes.json()) as {
      cloudName: string;
      apiKey: string;
      timestamp: number;
      folder: string;
      transformation?: string;
      signature: string;
      resourceType: "image" | "video";
    };

    const formData = new FormData();
    formData.append("file", fileToUpload);
    formData.append("api_key", signed.apiKey);
    formData.append("timestamp", String(signed.timestamp));
    formData.append("folder", signed.folder);
    if (signed.transformation) {
      formData.append("transformation", signed.transformation);
    }
    formData.append("signature", signed.signature);

    const uploadRes = await fetch(
      `https://api.cloudinary.com/v1_1/${signed.cloudName}/${signed.resourceType}/upload`,
      { method: "POST", body: formData }
    );
    const uploaded = (await uploadRes.json()) as {
      secure_url?: string;
      error?: { message?: string };
    };
    if (!uploadRes.ok || !uploaded.secure_url) {
      throw new Error(
        uploaded?.error?.message || "Cloudinary upload failed."
      );
    }
    return uploaded.secure_url;
  }

  return URL.createObjectURL(fileToUpload);
}
