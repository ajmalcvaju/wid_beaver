import * as crypto from "crypto";
import { NextResponse } from "next/server";
import { verifyBearerToken } from "@/lib/server/firebaseAdmin";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      purpose?: string;
      mediaType?: string;
    };
    const purpose = String(body.purpose || "review");
    const isVideo = body.mediaType === "video" || purpose === "videos";

    const adminOnlyPurposes = new Set(["promo", "products", "banners", "videos"]);
    if (adminOnlyPurposes.has(purpose) && !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const cloudName =
      process.env.CLOUDINARY_CLOUD_NAME || process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
      return NextResponse.json(
        { error: "Cloudinary server credentials are not configured." },
        { status: 500 }
      );
    }

    const folderMap: Record<string, string> = {
      products: "ecommerce/products",
      banners: "ecommerce/banners",
      videos: "ecommerce/videos",
      promo: "ecommerce/whatsapp-promos/images",
      review: isVideo
        ? "ecommerce/product-reviews/videos"
        : "ecommerce/product-reviews/images",
    };
    const folder = folderMap[purpose] || "ecommerce/uploads";
    const resourceType: "image" | "video" = isVideo ? "video" : "image";

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
    const signature = crypto
      .createHash("sha1")
      .update(paramsToSign + apiSecret)
      .digest("hex");

    return NextResponse.json({
      cloudName,
      apiKey,
      timestamp,
      folder,
      signature,
      resourceType,
    });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to generate Cloudinary signature." },
      { status: 500 }
    );
  }
}
