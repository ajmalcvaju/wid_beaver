import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb, verifyBearerToken } from "@/lib/server/firebaseAdmin";
import {
  DEFAULT_WALLET_SETTINGS,
  META_GST_RATE,
  normalizePricingCategory,
  type WhatsAppWalletSettings,
} from "@/lib/server/whatsappBilling";

export const runtime = "nodejs";

interface MetaPricingDataPoint {
  start?: number;
  end?: number;
  pricing_type?: string;
  pricing_category?: string;
  volume?: number;
  cost?: number;
}

interface MetaWabaResponse {
  id?: string;
  name?: string;
  currency?: string;
  account_review_status?: string;
  pricing_analytics?: {
    data?: Array<{
      data_points?: MetaPricingDataPoint[];
    }>;
  };
  error?: {
    message?: string;
    code?: number;
  };
}

async function fetchMetaPricingAnalytics(
  wabaId: string,
  accessToken: string,
  apiVersion: string,
  startSec: number,
  endSec: number,
  includeWabaInfo: boolean
): Promise<{
  waba: { id: string; name: string; currency: string; accountReviewStatus: string } | null;
  dataPoints: MetaPricingDataPoint[];
  error: string | null;
}> {
  const safeStart = Math.max(1, Math.floor(startSec));
  const safeEnd = Math.max(safeStart + 60, Math.floor(endSec));
  const analyticsField = `pricing_analytics.start(${safeStart}).end(${safeEnd}).granularity(DAILY).dimensions(PRICING_CATEGORY,PRICING_TYPE)`;
  const fields = includeWabaInfo
    ? `id,name,currency,account_review_status,${analyticsField}`
    : analyticsField;

  const url = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(
    wabaId
  )}?fields=${encodeURIComponent(fields)}`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const json = (await res.json()) as MetaWabaResponse;

    if (!res.ok || json.error) {
      return {
        waba: null,
        dataPoints: [],
        error: json.error?.message || `Meta Graph API returned HTTP ${res.status}`,
      };
    }

    const waba = includeWabaInfo
      ? {
          id: json.id || wabaId,
          name: json.name || "WhatsApp Business Account",
          currency: json.currency || "INR",
          accountReviewStatus: json.account_review_status || "UNKNOWN",
        }
      : null;

    const points = json.pricing_analytics?.data?.[0]?.data_points || [];
    return { waba, dataPoints: points, error: null };
  } catch (err) {
    return {
      waba: null,
      dataPoints: [],
      error: (err as Error).message || "Failed to connect to Meta Graph API.",
    };
  }
}

export async function GET(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const rawDays = Number(searchParams.get("days") || 30);
    const days = [7, 30, 90, 365].includes(rawDays) ? rawDays : 30;

    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
    const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() || "";
    const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || "v25.0";

    const db = getAdminDb();

    // 1. Load Firestore wallet settings, manual transactions, and webhook message events
    const [walletSnap, txSnap, eventsSnap] = await Promise.all([
      db.doc("settings/whatsapp_wallet").get(),
      db
        .collection("whatsapp_wallet_transactions")
        .orderBy("createdAt", "desc")
        .limit(50)
        .get(),
      db
        .collection("whatsapp_billing_events")
        .orderBy("updatedAt", "desc")
        .limit(60)
        .get(),
    ]);

    const walletSettings: WhatsAppWalletSettings = {
      ...DEFAULT_WALLET_SETTINGS,
      ...(walletSnap.exists ? (walletSnap.data() as Partial<WhatsAppWalletSettings>) : {}),
    };

    interface WalletTxDoc {
      id: string;
      type?: string;
      amountInr?: number;
      note?: string;
      referenceId?: string | null;
      createdBy?: string;
      createdAt?: string;
    }

    const walletTransactions: WalletTxDoc[] = txSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WalletTxDoc, "id">),
    }));

    const messageEvents = eventsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));

    // 2. Fetch live Meta pricing_analytics for selected period
    const nowSec = Math.floor(Date.now() / 1000);
    const periodStartSec = nowSec - days * 86400;

    let waba: { id: string; name: string; currency: string; accountReviewStatus: string } | null =
      null;
    let periodPoints: MetaPricingDataPoint[] = [];
    let metaApiError: string | null = null;
    let metaSpendSinceSyncBaseInr = 0;

    if (!accessToken || !wabaId) {
      metaApiError =
        "WHATSAPP_ACCESS_TOKEN or WHATSAPP_BUSINESS_ACCOUNT_ID is not configured in .env.local.";
    } else {
      const periodRes = await fetchMetaPricingAnalytics(
        wabaId,
        accessToken,
        apiVersion,
        periodStartSec,
        nowSec,
        true
      );
      waba = periodRes.waba;
      periodPoints = periodRes.dataPoints;
      metaApiError = periodRes.error;

      // Also fetch Meta spend since last wallet balance sync (if configured)
      if (walletSettings.syncedAt && !metaApiError) {
        const syncedMs = Date.parse(walletSettings.syncedAt);
        if (Number.isFinite(syncedMs) && syncedMs < Date.now() - 60_000) {
          const syncedSec = Math.floor(syncedMs / 1000);
          // Clamp to max 365 days lookback allowed by Meta
          const clampedStart = Math.max(nowSec - 364 * 86400, syncedSec);
          const sinceSyncRes = await fetchMetaPricingAnalytics(
            wabaId,
            accessToken,
            apiVersion,
            clampedStart,
            nowSec,
            false
          );
          if (!sinceSyncRes.error) {
            metaSpendSinceSyncBaseInr = sinceSyncRes.dataPoints.reduce(
              (sum, pt) => sum + Number(pt.cost || 0),
              0
            );
          }
        }
      }
    }

    // 3. Aggregate period summary & daily breakdown
    const byCategory: Record<
      string,
      { volume: number; baseCostInr: number; totalWithGstInr: number }
    > = {
      MARKETING: { volume: 0, baseCostInr: 0, totalWithGstInr: 0 },
      UTILITY: { volume: 0, baseCostInr: 0, totalWithGstInr: 0 },
      AUTHENTICATION: { volume: 0, baseCostInr: 0, totalWithGstInr: 0 },
      SERVICE: { volume: 0, baseCostInr: 0, totalWithGstInr: 0 },
    };

    let totalBaseCostInr = 0;
    let totalBillableMessages = 0;
    let totalFreeMessages = 0;

    const dailyBreakdown = periodPoints
      .map((pt) => {
        const cat = normalizePricingCategory(pt.pricing_category);
        const pricingType = String(pt.pricing_type || "REGULAR").toUpperCase();
        const volume = Number(pt.volume || 0);
        const baseCostInr = Number(pt.cost || 0);
        const totalWithGstInr = Number((baseCostInr * (1 + META_GST_RATE)).toFixed(4));

        totalBaseCostInr += baseCostInr;
        if (pricingType.startsWith("FREE") || baseCostInr === 0) {
          totalFreeMessages += volume;
        } else {
          totalBillableMessages += volume;
        }

        const bucketKey = cat === "AUTHENTICATION_INTERNATIONAL" ? "AUTHENTICATION" : cat;
        if (!byCategory[bucketKey]) {
          byCategory[bucketKey] = { volume: 0, baseCostInr: 0, totalWithGstInr: 0 };
        }
        byCategory[bucketKey].volume += volume;
        byCategory[bucketKey].baseCostInr = Number(
          (byCategory[bucketKey].baseCostInr + baseCostInr).toFixed(4)
        );
        byCategory[bucketKey].totalWithGstInr = Number(
          (byCategory[bucketKey].totalWithGstInr + totalWithGstInr).toFixed(4)
        );

        const dateIso = pt.start
          ? new Date(pt.start * 1000).toISOString().split("T")[0]
          : "Unknown";

        return {
          date: dateIso,
          startTs: pt.start || 0,
          category: cat,
          pricingType,
          volume,
          baseCostInr: Number(baseCostInr.toFixed(4)),
          totalWithGstInr,
        };
      })
      .sort((a, b) => b.startTs - a.startTs || b.baseCostInr - a.baseCostInr);

    const totalGstInr = Number((totalBaseCostInr * META_GST_RATE).toFixed(4));
    const totalWithGstInr = Number((totalBaseCostInr + totalGstInr).toFixed(4));

    // 4. Compute estimated live wallet balance
    const syncedAtMs = walletSettings.syncedAt ? Date.parse(walletSettings.syncedAt) : 0;
    const topUpsSinceSyncInr = walletTransactions.reduce((sum, tx) => {
      if (tx.type !== "topup") return sum;
      const txMs = Date.parse(String(tx.createdAt || ""));
      if (syncedAtMs && Number.isFinite(txMs) && txMs <= syncedAtMs) return sum;
      return sum + Number(tx.amountInr || 0);
    }, 0);

    const metaSpendSinceSyncWithGstInr = Number(
      (metaSpendSinceSyncBaseInr * (1 + META_GST_RATE)).toFixed(4)
    );
    const effectiveDeduction = walletSettings.includeGstInDeduction
      ? metaSpendSinceSyncWithGstInr
      : metaSpendSinceSyncBaseInr;

    const estimatedBalanceInr = Number(
      (
        Number(walletSettings.openingBalanceInr || 0) +
        topUpsSinceSyncInr -
        effectiveDeduction
      ).toFixed(2)
    );

    const lowBalanceThresholdInr = Number(walletSettings.lowBalanceThresholdInr ?? 100);
    const isLowBalance =
      walletSettings.syncedAt !== null && estimatedBalanceInr <= lowBalanceThresholdInr;

    return NextResponse.json({
      waba,
      metaApiError,
      wallet: {
        openingBalanceInr: Number(walletSettings.openingBalanceInr || 0),
        syncedAt: walletSettings.syncedAt,
        topUpsSinceSyncInr: Number(topUpsSinceSyncInr.toFixed(2)),
        metaSpendSinceSyncBaseInr: Number(metaSpendSinceSyncBaseInr.toFixed(4)),
        metaSpendSinceSyncWithGstInr,
        includeGstInDeduction: walletSettings.includeGstInDeduction !== false,
        estimatedBalanceInr,
        lowBalanceThresholdInr,
        isLowBalance,
        lastBillingError: walletSettings.lastBillingError || null,
      },
      summary: {
        days,
        totalBaseCostInr: Number(totalBaseCostInr.toFixed(4)),
        totalGstInr,
        totalWithGstInr,
        totalBillableMessages,
        totalFreeMessages,
        byCategory,
      },
      dailyBreakdown,
      walletTransactions,
      messageEvents,
    });
  } catch (err) {
    console.error("[whatsapp/billing GET] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to fetch WhatsApp billing data." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const caller = await verifyBearerToken(req);
    if (!caller || !caller.isAdmin) {
      return NextResponse.json({ error: "Admin privileges required." }, { status: 403 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || "");
    const db = getAdminDb();
    const nowIso = new Date().toISOString();
    const actor = caller.email || caller.uid;

    if (action === "topup") {
      const amountInr = Number(body.amountInr);
      if (!Number.isFinite(amountInr) || amountInr <= 0) {
        return NextResponse.json(
          { error: "Top-up amount must be a positive number." },
          { status: 400 }
        );
      }
      const note = String(body.note || "Meta WhatsApp Wallet Recharge").trim();
      const referenceId = String(body.referenceId || "").trim();

      const ref = await db.collection("whatsapp_wallet_transactions").add({
        type: "topup",
        amountInr: Number(amountInr.toFixed(2)),
        note,
        referenceId: referenceId || null,
        createdBy: actor,
        createdAt: nowIso,
        serverTimestamp: FieldValue.serverTimestamp(),
      });

      // Clear low-balance error if admin just topped up
      await db.doc("settings/whatsapp_wallet").set(
        {
          lastBillingError: null,
          updatedBy: actor,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      return NextResponse.json({ ok: true, transactionId: ref.id });
    }

    if (action === "sync_balance") {
      const balanceInr = Number(body.balanceInr);
      if (!Number.isFinite(balanceInr) || balanceInr < 0) {
        return NextResponse.json(
          { error: "Wallet balance must be 0 or greater." },
          { status: 400 }
        );
      }
      const lowBalanceThresholdInr = Number(body.lowBalanceThresholdInr ?? 100);
      const includeGstInDeduction = body.includeGstInDeduction !== false;
      const note =
        String(body.note || "Synced current balance from Meta Billing Hub").trim();

      await db.doc("settings/whatsapp_wallet").set(
        {
          openingBalanceInr: Number(balanceInr.toFixed(2)),
          syncedAt: nowIso,
          lowBalanceThresholdInr: Number.isFinite(lowBalanceThresholdInr)
            ? Math.max(0, lowBalanceThresholdInr)
            : 100,
          includeGstInDeduction,
          lastBillingError: null,
          updatedBy: actor,
          updatedAt: nowIso,
        },
        { merge: true }
      );

      await db.collection("whatsapp_wallet_transactions").add({
        type: "sync",
        amountInr: Number(balanceInr.toFixed(2)),
        note,
        referenceId: null,
        createdBy: actor,
        createdAt: nowIso,
        serverTimestamp: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "clear_error") {
      await db.doc("settings/whatsapp_wallet").set(
        {
          lastBillingError: null,
          updatedBy: actor,
          updatedAt: nowIso,
        },
        { merge: true }
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("[whatsapp/billing POST] error:", err);
    return NextResponse.json(
      { error: (err as Error).message || "Failed to update WhatsApp wallet." },
      { status: 500 }
    );
  }
}
