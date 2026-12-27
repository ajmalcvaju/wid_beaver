import type { Order, StoreSettings } from "@/types/ecommerce";
import { calculateGstBreakdown } from "@/lib/firebase/commerce";

/**
 * Opens a clean, print-ready Indian GST Tax Invoice (saveable as PDF via browser Print → Save as PDF).
 * Includes BV&J CO. legal entity, GSTIN 32ABHFB8691E1ZE, HSN 6109, CGST/SGST vs IGST breakdown.
 */
export function openGstInvoicePrintView(order: Order, settings?: StoreSettings) {
  if (typeof window === "undefined") return;

  const legalName = settings?.legalBusinessName || "BV&J CO.";
  const gstin = settings?.gstin || "32ABHFB8691E1ZE";
  const businessAddress =
    settings?.businessAddress ||
    "1st Floor, 17/373 A (New No.-20/586), Kolakkattil Building, Parambil Bazar, Poloor West, Kozhikode, Kerala 673012";
  const businessPhone = "+91 99473 66977";
  const hsn = settings?.hsnCode || "6109";

  const netMerch = Math.max(0, order.subtotal - (order.discount || 0));
  const gst = calculateGstBreakdown(netMerch, order.shippingAddress.state || "", settings);
  const cgst = order.cgst ?? gst.cgst;
  const sgst = order.sgst ?? gst.sgst;
  const igst = order.igst ?? gst.igst;
  const invoiceNo = order.invoiceNumber || `WB-INV-${order.orderNumber}`;
  const invoiceDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const rowsHtml = order.items
    .map(
      (item, idx) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;">${idx + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;">
          <strong>${item.name}</strong><br/>
          <span style="color:#666;font-size:11px;">Size: ${item.size} · Color: ${item.color} · SKU: ${item.sku}</span>
        </td>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;text-align:center;">${hsn}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;text-align:center;">${item.quantity}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;text-align:right;">₹${item.price.toFixed(2)}</td>
        <td style="padding:8px;border-bottom:1px solid #e5e0d8;text-align:right;">₹${(item.price * item.quantity).toFixed(2)}</td>
      </tr>`
    )
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Tax Invoice ${invoiceNo} — WildBeaver</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #211A16; margin: 0; padding: 32px; background: #fff; }
    .box { max-width: 820px; margin: 0 auto; border: 1px solid #ded7cc; padding: 32px; }
    .header { display: flex; justify-content: space-between; border-bottom: 2px solid #211A16; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 24px; font-weight: 700; letter-spacing: 0.14em; }
    .muted { color: #6B5F56; font-size: 12px; line-height: 1.5; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; font-size: 12.5px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-bottom: 20px; }
    th { background: #F8F5F0; text-align: left; padding: 9px 8px; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid #d5cdc0; }
    .totals { width: 320px; margin-left: auto; font-size: 13px; }
    .totals-row { display: flex; justify-content: space-between; padding: 5px 0; }
    .grand { border-top: 2px solid #211A16; margin-top: 6px; padding-top: 10px; font-weight: 700; font-size: 15px; }
    .footer { margin-top: 32px; padding-top: 14px; border-top: 1px solid #e5e0d8; font-size: 11px; color: #6B5F56; display: flex; justify-content: space-between; }
    @media print { .no-print { display: none; } body { padding: 0; } .box { border: none; } }
  </style>
</head>
<body>
  <div class="box">
    <div class="header">
      <div>
        <div class="brand">WILDBEAVER</div>
        <div class="muted">
          <strong>${legalName}</strong> · GSTIN: ${gstin}<br/>
          ${businessAddress}<br/>
          Phone: ${businessPhone} · support@wildbeaver.in · https://wildbeaver.in
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:18px;font-weight:700;letter-spacing:0.08em;">TAX INVOICE</div>
        <div class="muted">
          Invoice #: <strong>${invoiceNo}</strong><br/>
          Order #: <strong>${order.orderNumber}</strong><br/>
          Date: ${invoiceDate}
        </div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:#8A7E74;margin-bottom:4px;">Billed &amp; Shipped To</div>
        <strong>${order.shippingAddress.fullName}</strong><br/>
        ${order.shippingAddress.line1}${order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ""}<br/>
        ${order.shippingAddress.city}, ${order.shippingAddress.state} — ${order.shippingAddress.postalCode}<br/>
        India · Phone: ${order.shippingAddress.phone}
      </div>
      <div style="text-align:right;">
        <div style="font-size:10px;text-transform:uppercase;letter-spacing:0.12em;color:#8A7E74;margin-bottom:4px;">Payment Details</div>
        Method: <strong>${order.paymentMethod === "cod" ? "Cash on Delivery" : "Online Prepaid"}</strong><br/>
        Status: <strong style="text-transform:uppercase;">${order.paymentStatus}</strong><br/>
        ${order.paymentTransactionId ? `Txn ID: ${order.paymentTransactionId}<br/>` : ""}
        Place of Supply: ${order.shippingAddress.state || "India"}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Item Description</th>
          <th style="text-align:center;">HSN</th>
          <th style="text-align:center;">Qty</th>
          <th style="text-align:right;">Unit Price</th>
          <th style="text-align:right;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="totals-row"><span>Subtotal (Incl. GST)</span><span>₹${order.subtotal.toFixed(2)}</span></div>
      ${order.discount > 0 ? `<div class="totals-row"><span>Discount ${order.couponCode ? `(${order.couponCode})` : ""}</span><span>-₹${order.discount.toFixed(2)}</span></div>` : ""}
      <div class="totals-row"><span>Taxable Value</span><span>₹${gst.taxableValue.toFixed(2)}</span></div>
      ${cgst > 0 ? `<div class="totals-row"><span>CGST (${(gst.gstRate / 2).toFixed(1)}%)</span><span>₹${cgst.toFixed(2)}</span></div>` : ""}
      ${sgst > 0 ? `<div class="totals-row"><span>SGST (${(gst.gstRate / 2).toFixed(1)}%)</span><span>₹${sgst.toFixed(2)}</span></div>` : ""}
      ${igst > 0 ? `<div class="totals-row"><span>IGST (${gst.gstRate}%)</span><span>₹${igst.toFixed(2)}</span></div>` : ""}
      <div class="totals-row"><span>Shipping</span><span>${order.shippingCost > 0 ? `₹${order.shippingCost.toFixed(2)}` : "FREE"}</span></div>
      ${(order.codCharge || 0) > 0 ? `<div class="totals-row"><span>COD Handling Fee</span><span>₹${Number(order.codCharge).toFixed(2)}</span></div>` : ""}
      <div class="totals-row grand"><span>Grand Total</span><span>₹${order.total.toFixed(2)}</span></div>
    </div>

    <div class="footer">
      <span>This is a computer-generated GST tax invoice and does not require a physical signature.</span>
      <span>Built Wild Live Free</span>
    </div>

    <div class="no-print" style="margin-top:24px;text-align:center;">
      <button onclick="window.print()" style="background:#211A16;color:#fff;border:none;padding:10px 24px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;cursor:pointer;">
        Print / Save as PDF
      </button>
    </div>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=780");
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
