import { NextResponse } from "next/server";
import { extractText } from "unpdf";
import { verifyBearerToken } from "@/lib/server/firebaseAdmin";
import { parsePurchaseBillText } from "@/lib/inventory/parsePurchaseBill";

export const runtime = "nodejs";

/**
 * POST /api/admin/inventory/parse-bill/
 * Admin-only: Accepts a purchase bill PDF (multipart FormData `file`),
 * extracts text with `unpdf`, and parses GST invoice line items (# | Item | HSN/SAC | Qty | Rate | Taxable | GST % | IGST | Amount).
 */
export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json(
        { error: "Admin privileges required." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a PDF purchase bill." },
        { status: 400 }
      );
    }

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "PDF file must be 15 MB or smaller." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(arrayBuffer);

    const extracted = await extractText(uint8, { mergePages: true });
    const rawText = Array.isArray(extracted.text)
      ? extracted.text.join("\n")
      : String(extracted.text || "");

    if (!rawText.trim()) {
      return NextResponse.json(
        {
          error:
            "This PDF appears to be a scanned image with no selectable text. Export it as a digital PDF (or Excel/CSV) from your billing software, or add the rows manually below.",
          items: [],
          rawText: "",
        },
        { status: 200 }
      );
    }

    const parsed = parsePurchaseBillText(rawText);
    return NextResponse.json({
      success: true,
      fileName: file.name,
      ...parsed,
    });
  } catch (err) {
    console.error("[inventory/parse-bill] Error:", err);
    return NextResponse.json(
      {
        error:
          (err as Error).message ||
          "Could not parse PDF purchase bill. Please try another PDF or Excel/CSV file.",
      },
      { status: 500 }
    );
  }
}
