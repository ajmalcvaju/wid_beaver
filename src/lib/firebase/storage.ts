import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { storage, isFirebaseConfigured } from "./client";

/**
 * Uploads an image or hero video to Firebase Storage.
 * Falls back to a local object URL when Firebase Storage env vars are not yet configured.
 */
export async function uploadMediaAsset(
  file: File,
  folder: "products" | "banners" | "videos"
): Promise<string> {
  if (isFirebaseConfigured && storage) {
    const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const storageRef = ref(storage, `${folder}/${safeName}`);
    await uploadBytes(storageRef, file, {
      contentType: file.type,
      cacheControl: "public, max-age=31536000",
    });
    return getDownloadURL(storageRef);
  }
  return URL.createObjectURL(file);
}
