import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions, isFirebaseConfigured } from "./client";
import { normalizePhoneNumber } from "@/lib/customers/analytics";
import type { AdminAuditLog, Order, UserProfile } from "@/types/ecommerce";

const LOCAL_CUSTOMERS_KEY = "wb_customers_v1";
const LOCAL_OTP_KEY = "wb_otp_sessions_v1";
const LOCAL_AUDIT_KEY = "wb_audit_logs_v1";
const LOCAL_ORDERS_KEY = "wb_orders_v1";

interface LocalOtpSession {
  normalizedPhone: string;
  mode: "signup" | "login" | "change_phone";
  code: string;
  attempts: number;
  used: boolean;
  expiresAt: number;
  lastSentAt: number;
  lockedUntil: number | null;
  pendingProfile?: Record<string, string>;
}

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export async function appendLocalAuditLog(
  entry: Omit<AdminAuditLog, "id" | "timestamp">
): Promise<void> {
  const full: AdminAuditLog = {
    ...entry,
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    timestamp: new Date().toISOString(),
  };
  const current = readLocal<AdminAuditLog[]>(LOCAL_AUDIT_KEY, []);
  writeLocal(LOCAL_AUDIT_KEY, [full, ...current]);
}

export interface PaginatedSlice<T> {
  items: T[];
  lastDoc: QueryDocumentSnapshot | DocumentSnapshot | null;
  hasMore: boolean;
}

export async function fetchAuditLogsPage(
  pageSize = 30,
  cursor: QueryDocumentSnapshot | DocumentSnapshot | null = null
): Promise<PaginatedSlice<AdminAuditLog>> {
  if (isFirebaseConfigured && db) {
    try {
      const constraints = [
        orderBy("timestamp", "desc"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize + 1),
      ];
      const snap = await getDocs(query(collection(db, "admin_audit_logs"), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      return {
        items: pageDocs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AdminAuditLog, "id">),
        })),
        lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
        hasMore,
      };
    } catch {
      // fallback
    }
  }
  return {
    items: readLocal<AdminAuditLog[]>(LOCAL_AUDIT_KEY, []).slice(0, pageSize),
    lastDoc: null,
    hasMore: false,
  };
}

export async function fetchAdminAuditLogs(maxItems = 50): Promise<AdminAuditLog[]> {
  const res = await fetchAuditLogsPage(maxItems, null);
  return res.items;
}

export async function fetchCustomersPage(
  pageSize = 30,
  cursor: QueryDocumentSnapshot | DocumentSnapshot | null = null
): Promise<PaginatedSlice<UserProfile>> {
  if (isFirebaseConfigured && db) {
    try {
      const constraints = [
        orderBy("createdAt", "desc"),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(pageSize + 1),
      ];
      const snap = await getDocs(query(collection(db, "users"), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      return {
        items: pageDocs
          .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, "uid">) }))
          .filter((u) => u.role !== "admin"),
        lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
        hasMore,
      };
    } catch {
      // Fallback if some legacy user docs lack createdAt index
      try {
        const snap = await getDocs(query(collection(db, "users"), limit(pageSize)));
        return {
          items: snap.docs
            .map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, "uid">) }))
            .filter((u) => u.role !== "admin")
            .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || "")),
          lastDoc: null,
          hasMore: false,
        };
      } catch {
        // fallback to local
      }
    }
  }
  return {
    items: readLocal<UserProfile[]>(LOCAL_CUSTOMERS_KEY, [])
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""))
      .slice(0, pageSize),
    lastDoc: null,
    hasMore: false,
  };
}

export async function fetchAllCustomers(maxItems = 100): Promise<UserProfile[]> {
  const res = await fetchCustomersPage(maxItems, null);
  return res.items;
}

export async function updateCustomerProfile(
  profile: UserProfile
): Promise<UserProfile> {
  const updated: UserProfile = {
    ...profile,
    updatedAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured && db) {
    await setDoc(doc(db, "users", updated.uid), updated, { merge: true });
  }
  const current = readLocal<UserProfile[]>(LOCAL_CUSTOMERS_KEY, []);
  const exists = current.some((c) => c.uid === updated.uid);
  writeLocal(
    LOCAL_CUSTOMERS_KEY,
    exists
      ? current.map((c) => (c.uid === updated.uid ? updated : c))
      : [updated, ...current]
  );
  return updated;
}

/** Step 1: Request WhatsApp OTP (Signup / Login / Change Phone) */
export async function requestWhatsAppOtpClient(params: {
  mode: "signup" | "login" | "change_phone";
  countryCode: string;
  phoneNumber: string;
  profile?: Record<string, string>;
  currentUid?: string;
}): Promise<{
  sent: boolean;
  normalizedPhone: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  previewOtp?: string; // ONLY populated in local preview mode without Firebase
}> {
  const normalizedPhone = normalizePhoneNumber(
    params.countryCode,
    params.phoneNumber
  );
  if (!normalizedPhone || normalizedPhone.length < 9) {
    throw new Error("Please enter a valid mobile number.");
  }

  if (isFirebaseConfigured) {
    const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : "";
    const res = await fetch("/api/auth/whatsapp-otp/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        action: "request",
        mode: params.mode,
        countryCode: params.countryCode,
        phoneNumber: params.phoneNumber,
        profile: params.profile,
      }),
    });
    const rawText = await res.text();
    let data: {
      sent?: boolean;
      normalizedPhone?: string;
      expiresInSec?: number;
      resendCooldownSec?: number;
      error?: string;
    } = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      throw new Error(
        data.error ||
          `Server error (${res.status}) while sending WhatsApp OTP. Please try again.`
      );
    }
    return {
      sent: Boolean(data.sent),
      normalizedPhone: data.normalizedPhone || normalizedPhone,
      expiresInSeconds: data.expiresInSec || 300,
      resendCooldownSeconds: data.resendCooldownSec || 30,
    };
  }

  // Local preview mode mirror with identical validation & security rules
  const customers = readLocal<UserProfile[]>(LOCAL_CUSTOMERS_KEY, []);
  const existing = customers.find(
    (c) => c.normalizedPhone === normalizedPhone && c.accountStatus !== "deleted"
  );

  if (params.mode === "signup" && existing) {
    throw new Error("This mobile number is already registered. Please sign in instead.");
  }
  if (
    params.mode === "change_phone" &&
    existing &&
    existing.uid !== params.currentUid
  ) {
    throw new Error("This mobile number is already linked to another account.");
  }
  if (params.mode === "login") {
    if (!existing) {
      throw new Error("No account found with this mobile number. Please register first.");
    }
    if (existing.accountStatus === "blocked") {
      throw new Error(
        `Your account is blocked.${
          existing.blockedReason ? ` Reason: ${existing.blockedReason}` : ""
        }`
      );
    }
  }

  const sessions = readLocal<Record<string, LocalOtpSession>>(LOCAL_OTP_KEY, {});
  const prev = sessions[normalizedPhone];
  const now = Date.now();
  if (prev?.lockedUntil && now < prev.lockedUntil) {
    throw new Error("Too many failed attempts. Please wait 15 minutes.");
  }
  if (prev?.lastSentAt && now - prev.lastSentAt < 30_000) {
    const wait = Math.ceil((30_000 - (now - prev.lastSentAt)) / 1000);
    throw new Error(`Please wait ${wait}s before resending OTP.`);
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  sessions[normalizedPhone] = {
    normalizedPhone,
    mode: params.mode,
    code,
    attempts: 0,
    used: false,
    expiresAt: now + 5 * 60 * 1000,
    lastSentAt: now,
    lockedUntil: null,
    pendingProfile: params.profile,
  };
  writeLocal(LOCAL_OTP_KEY, sessions);

  return {
    sent: true,
    normalizedPhone,
    expiresInSeconds: 300,
    resendCooldownSeconds: 30,
    previewOtp: code,
  };
}

/** Step 2: Verify WhatsApp OTP & Return Authenticated Profile / Custom Token */
export async function verifyWhatsAppOtpClient(params: {
  mode: "signup" | "login" | "change_phone";
  normalizedPhone: string;
  otp: string;
  profile?: Record<string, string>;
  currentUser?: UserProfile | null;
}): Promise<{
  verified: boolean;
  customToken?: string;
  profile?: UserProfile;
}> {
  const cleanOtp = params.otp.replace(/\D/g, "");
  if (cleanOtp.length !== 6) {
    throw new Error("Please enter the 6-digit OTP.");
  }

  if (isFirebaseConfigured) {
    const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : "";
    const res = await fetch("/api/auth/whatsapp-otp/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
      body: JSON.stringify({
        action: "verify",
        mode: params.mode,
        countryCode: "",
        phoneNumber: params.normalizedPhone,
        otp: cleanOtp,
        fullName: params.profile?.fullName || params.profile?.displayName,
        email: params.profile?.email,
      }),
    });
    const rawText = await res.text();
    let data: {
      verified?: boolean;
      customToken?: string;
      profile?: UserProfile;
      error?: string;
    } = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }
    if (!res.ok) {
      throw new Error(
        data.error ||
          `Server error (${res.status}) while verifying OTP. Please try again.`
      );
    }
    return {
      verified: Boolean(data.verified),
      customToken: data.customToken,
      profile: data.profile,
    };
  }

  const sessions = readLocal<Record<string, LocalOtpSession>>(LOCAL_OTP_KEY, {});
  const session = sessions[params.normalizedPhone];
  const now = Date.now();

  if (!session) throw new Error("OTP session not found. Please request a new code.");
  if (session.used) throw new Error("This OTP has already been used.");
  if (session.lockedUntil && now < session.lockedUntil) {
    throw new Error("Too many failed attempts. Locked for 15 minutes.");
  }
  if (now > session.expiresAt) {
    throw new Error("OTP has expired. Please request a new code.");
  }

  if (session.code !== cleanOtp) {
    session.attempts += 1;
    if (session.attempts >= 5) {
      session.lockedUntil = now + 15 * 60 * 1000;
    }
    sessions[params.normalizedPhone] = session;
    writeLocal(LOCAL_OTP_KEY, sessions);
    throw new Error(
      session.attempts >= 5
        ? "Maximum attempts exceeded. Locked for 15 minutes."
        : `Invalid OTP. ${5 - session.attempts} attempt(s) remaining.`
    );
  }

  session.used = true;
  sessions[params.normalizedPhone] = session;
  writeLocal(LOCAL_OTP_KEY, sessions);

  const customers = readLocal<UserProfile[]>(LOCAL_CUSTOMERS_KEY, []);
  const nowIso = new Date().toISOString();

  if (params.mode === "change_phone") {
    if (!params.currentUser) throw new Error("Login required.");
    const updated: UserProfile = {
      ...params.currentUser,
      phone: params.normalizedPhone,
      normalizedPhone: params.normalizedPhone,
      phoneVerified: true,
      updatedAt: nowIso,
    };
    await updateCustomerProfile(updated);
    return { verified: true, profile: updated };
  }

  if (params.mode === "signup") {
    const p = session.pendingProfile || params.profile || {};
    const fullName = (p.fullName || "WildBeaver Member").trim();
    const email = (p.email || "").trim().toLowerCase();
    const newProfile: UserProfile = {
      uid: `cust-${Date.now()}`,
      displayName: fullName,
      phone: params.normalizedPhone,
      normalizedPhone: params.normalizedPhone,
      phoneVerified: true,
      email,
      emailVerified: false,
      gender: p.gender || "",
      dateOfBirth: p.dateOfBirth || "",
      addressLine: p.addressLine || "",
      city: p.city || "",
      state: p.state || "",
      pinCode: p.pinCode || "",
      country: p.country || "India",
      role: "customer",
      accountStatus: "active",
      addresses: p.addressLine
        ? [
            {
              id: `addr-${Date.now()}`,
              label: "Primary",
              fullName,
              phone: params.normalizedPhone,
              email,
              line1: p.addressLine,
              city: p.city || "",
              state: p.state || "",
              postalCode: p.pinCode || "",
              country: p.country || "India",
            },
          ]
        : [],
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };
    writeLocal(LOCAL_CUSTOMERS_KEY, [newProfile, ...customers]);
    return { verified: true, profile: newProfile };
  }

  const found = customers.find(
    (c) => c.normalizedPhone === params.normalizedPhone
  );
  if (!found) throw new Error("Account not found.");
  if (found.accountStatus === "blocked") {
    throw new Error("Account is currently blocked.");
  }
  const loggedIn: UserProfile = { ...found, lastLoginAt: nowIso };
  await updateCustomerProfile(loggedIn);
  return { verified: true, profile: loggedIn };
}

/** Admin: Block / Unblock / Permanently Delete Customer */
export async function adminManageCustomerClient(params: {
  uid: string;
  action: "block" | "unblock" | "delete";
  reason?: string;
  adminUid: string;
}): Promise<void> {
  if (isFirebaseConfigured && auth?.currentUser) {
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch("/api/admin/customers/", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        uid: params.uid,
        action: params.action,
        reason: params.reason || "",
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || `Failed to ${params.action} customer.`);
    }
    return;
  }

  const customers = readLocal<UserProfile[]>(LOCAL_CUSTOMERS_KEY, []);
  const target = customers.find((c) => c.uid === params.uid);
  const nowIso = new Date().toISOString();

  if (params.action === "block") {
    const next = customers.map((c) =>
      c.uid === params.uid
        ? {
            ...c,
            accountStatus: "blocked" as const,
            blockedReason: params.reason || "Blocked by admin",
            blockedAt: nowIso,
            updatedAt: nowIso,
          }
        : c
    );
    writeLocal(LOCAL_CUSTOMERS_KEY, next);
    await appendLocalAuditLog({
      action: "customer_blocked",
      adminUid: params.adminUid,
      targetId: params.uid,
      targetType: "customer",
      previousValue: target?.accountStatus || "active",
      newValue: "blocked",
      remarks: params.reason,
    });
    return;
  }

  if (params.action === "unblock") {
    const next = customers.map((c) =>
      c.uid === params.uid
        ? {
            ...c,
            accountStatus: "active" as const,
            blockedReason: "",
            blockedAt: "",
            updatedAt: nowIso,
          }
        : c
    );
    writeLocal(LOCAL_CUSTOMERS_KEY, next);
    await appendLocalAuditLog({
      action: "customer_unblocked",
      adminUid: params.adminUid,
      targetId: params.uid,
      targetType: "customer",
      previousValue: target?.accountStatus || "blocked",
      newValue: "active",
      remarks: params.reason || "Account unblocked",
    });
    return;
  }

  if (params.action === "delete") {
    // Anonymize personal data while preserving historical orders/financial records
    const next = customers.map((c) =>
      c.uid === params.uid
        ? {
            ...c,
            displayName: "[Deleted Customer]",
            email: "",
            phone: "",
            normalizedPhone: "",
            addressLine: "",
            city: "",
            state: "",
            pinCode: "",
            addresses: [],
            accountStatus: "deleted" as const,
            updatedAt: nowIso,
          }
        : c
    );
    writeLocal(LOCAL_CUSTOMERS_KEY, next);

    const orders = readLocal<Order[]>(LOCAL_ORDERS_KEY, []);
    const anonymizedOrders = orders.map((o) =>
      o.userId === params.uid
        ? {
            ...o,
            shippingAddress: {
              ...o.shippingAddress,
              fullName: "[Deleted Customer]",
              email: "",
              phone: "",
            },
          }
        : o
    );
    writeLocal(LOCAL_ORDERS_KEY, anonymizedOrders);

    await appendLocalAuditLog({
      action: "customer_deleted",
      adminUid: params.adminUid,
      targetId: params.uid,
      targetType: "customer",
      previousValue: target?.accountStatus || "active",
      newValue: "deleted",
      remarks: params.reason || "Permanent deletion & PII anonymization",
    });
  }
}
