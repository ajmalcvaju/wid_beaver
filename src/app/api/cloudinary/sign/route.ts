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

    const body = (await req.json().catch(() => ({}))) as { purpose?: string; mediaType?: string };
    const purpose = body.purpose === "promo" ? "promo" : "review";

    if (purpose === "promo" && !caller.isAdmin) {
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

    const folder =
      purpose === "promo"
        ? "ecommerce/whatsapp-promos/images"
        : body.mediaType === "video"
          ? "ecommerce/product-reviews/videos"
          : "ecommerce/product-reviews/images";

    const timestamp = Math.floor(Date.now() / 1000);
    const paramsToSign = `folder=${folder}&timestamp=${timestamp}`;
    const signature = crypto
      .createHash("sha1")
      .update(paramsToSign + apiSecret)
      .digest("hex");

    return NextResponse.json({ cloudName, apiKey, timestamp, folder, signature });
  } catch (err) {
    return NextResponse.json(
      { error: (err as Error).message || "Failed to generate Cloudinary signature." },
      { status: 500 }
    );
  }
}
