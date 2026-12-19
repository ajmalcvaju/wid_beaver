const SHIPROCKET_BASE = "https://apiv2.shiprocket.in/v1/external";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

export async function getShiprocketToken(): Promise<string> {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) {
    return cachedToken;
  }

  const email = process.env.SHIPROCKET_EMAIL?.trim();
  const password = process.env.SHIPROCKET_PASSWORD?.trim();
  if (!email || !password) {
    throw new Error(
      "Shiprocket credentials missing. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in .env.local."
    );
  }

  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Shiprocket auth failed (${res.status}): ${txt.slice(0, 200)}`);
  }

  const data = (await res.json()) as { token?: string };
  if (!data.token) {
    throw new Error("Shiprocket auth did not return a token.");
  }

  cachedToken = data.token;
  // Shiprocket tokens are valid for 10 days; refresh every 6 days to be safe
  tokenExpiresAt = now + 6 * 24 * 60 * 60 * 1000;
  return cachedToken;
}

async function srFetch<T>(
  path: string,
  options: { method?: "GET" | "POST"; body?: Record<string, unknown> } = {}
): Promise<T> {
  const token = await getShiprocketToken();
  const res = await fetch(`${SHIPROCKET_BASE}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const text = await res.text();
  let json: unknown = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }

  if (!res.ok) {
    const msg =
      (json as { message?: string })?.message ||
      text.slice(0, 220) ||
      `HTTP ${res.status}`;
    throw new Error(`Shiprocket API error (${path}): ${msg}`);
  }

  return json as T;
}

export interface CreateShiprocketOrderInput {
  orderNumber: string;
  orderDateIso: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country?: string;
  paymentMethod: "Prepaid" | "COD";
  subtotal: number;
  items: Array<{
    name: string;
    sku: string;
    units: number;
    selling_price: number;
  }>;
  weightKg?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
}

export interface ShiprocketDispatchResult {
  shiprocketOrderId: number;
  shiprocketShipmentId: number;
  awbCode: string;
  courierName: string;
  labelUrl: string;
  pickupScheduled: boolean;
  warnings: string[];
}

/**
 * Full 1-click Shiprocket dispatch:
 * 1. Create adhoc order
 * 2. Assign AWB (auto-selects recommended courier)
 * 3. Schedule pickup
 * 4. Generate printable PDF shipping label
 */
export async function createAndDispatchShiprocketOrder(
  input: CreateShiprocketOrderInput
): Promise<ShiprocketDispatchResult> {
  const pickupLocation =
    process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || "WildBeaver";
  const warnings: string[] = [];

  const orderDate = new Date(input.orderDateIso);
  const formattedDate = `${orderDate.getFullYear()}-${String(
    orderDate.getMonth() + 1
  ).padStart(2, "0")}-${String(orderDate.getDate()).padStart(2, "0")} ${String(
    orderDate.getHours()
  ).padStart(2, "0")}:${String(orderDate.getMinutes()).padStart(2, "0")}`;

  const cleanPhone = input.customerPhone.replace(/\D/g, "").slice(-10);
  const nameParts = input.customerName.trim().split(/\s+/);
  const firstName = nameParts[0] || "Customer";
  const lastName = nameParts.slice(1).join(" ") || ".";

  const totalUnits = input.items.reduce((sum, i) => sum + i.units, 0);
  const weightKg = input.weightKg ?? Math.max(0.35, Number((totalUnits * 0.35).toFixed(2)));

  // Step 1: Create Adhoc Order
  const createRes = await srFetch<{
    order_id?: number;
    shipment_id?: number;
    status?: string;
    status_code?: number;
    message?: string;
  }>("/orders/create/adhoc", {
    method: "POST",
    body: {
      order_id: input.orderNumber,
      order_date: formattedDate,
      pickup_location: pickupLocation,
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: input.addressLine1,
      billing_address_2: input.addressLine2 || "",
      billing_city: input.city,
      billing_pincode: input.postalCode.replace(/\D/g, ""),
      billing_state: input.state,
      billing_country: input.country || "India",
      billing_email: input.customerEmail || "support@wildbeaver.in",
      billing_phone: cleanPhone,
      shipping_is_billing: true,
      order_items: input.items.map((i) => ({
        name: i.name,
        sku: i.sku || "WB-TEE",
        units: i.units,
        selling_price: i.selling_price,
        discount: 0,
        tax: 0,
        hsn: 6109,
      })),
      payment_method: input.paymentMethod,
      sub_total: input.subtotal,
      length: input.lengthCm ?? 30,
      breadth: input.breadthCm ?? 24,
      height: input.heightCm ?? 4,
      weight: weightKg,
    },
  });

  if (!createRes.order_id || !createRes.shipment_id) {
    throw new Error(
      createRes.message ||
        "Shiprocket created no shipment_id. Check pickup location name & address details."
    );
  }

  const shiprocketOrderId = createRes.order_id;
  const shiprocketShipmentId = createRes.shipment_id;

  // Step 2: Assign AWB (auto courier)
  let awbCode = "";
  let courierName = "";
  try {
    const awbRes = await srFetch<{
      awb_assign_status?: number;
      response?: {
        data?: {
          awb_code?: string;
          courier_name?: string;
          awb_assign_error?: string;
        };
      };
      message?: string;
    }>("/courier/assign/awb", {
      method: "POST",
      body: { shipment_id: shiprocketShipmentId },
    });

    awbCode = awbRes?.response?.data?.awb_code || "";
    courierName = awbRes?.response?.data?.courier_name || "";
    if (!awbCode) {
      warnings.push(
        awbRes?.response?.data?.awb_assign_error ||
          awbRes?.message ||
          "Order created in Shiprocket, but AWB was not auto-assigned (check Shiprocket wallet balance)."
      );
    }
  } catch (err) {
    warnings.push(
      `Order created in Shiprocket (#${shiprocketOrderId}), but AWB assignment failed: ${
        (err as Error).message
      }`
    );
  }

  // Step 3: Schedule Pickup (only if AWB assigned)
  let pickupScheduled = false;
  if (awbCode) {
    try {
      await srFetch("/courier/generate/pickup", {
        method: "POST",
        body: { shipment_id: [shiprocketShipmentId] },
      });
      pickupScheduled = true;
    } catch (err) {
      warnings.push(`Pickup scheduling note: ${(err as Error).message}`);
    }
  }

  // Step 4: Generate Printable PDF Label (only if AWB assigned)
  let labelUrl = "";
  if (awbCode) {
    try {
      const labelRes = await srFetch<{ label_url?: string }>(
        "/courier/generate/label",
        {
          method: "POST",
          body: { shipment_id: [shiprocketShipmentId] },
        }
      );
      labelUrl = labelRes?.label_url || "";
    } catch (err) {
      warnings.push(`Label generation note: ${(err as Error).message}`);
    }
  }

  return {
    shiprocketOrderId,
    shiprocketShipmentId,
    awbCode,
    courierName,
    labelUrl,
    pickupScheduled,
    warnings,
  };
}

export async function generateShiprocketLabelUrl(
  shipmentId: number
): Promise<string> {
  const res = await srFetch<{ label_url?: string }>(
    "/courier/generate/label",
    {
      method: "POST",
      body: { shipment_id: [shipmentId] },
    }
  );
  if (!res.label_url) {
    throw new Error("Shiprocket did not return a label URL for this shipment.");
  }
  return res.label_url;
}
