export type TeeSize = "S" | "M" | "L" | "XL" | "XXL";

export interface ProductVariant {
  id: string;
  size: TeeSize;
  color: string;
  colorHex: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  inventory: number;
  reservedStock?: number;
  committedStock?: number;
  lowStockThreshold?: number;
  weightGrams?: number;
  images?: string[];
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  shortDescription: string;
  category: string;
  collections: string[];
  price: number;
  compareAtPrice?: number;
  images: string[];
  /** Optional per-colour gallery images keyed by colour name (e.g. { "Jet Black": [url1, url2] }) */
  colorImages?: Record<string, string[]>;
  sizes: TeeSize[];
  colors: { name: string; hex: string }[];
  variants: ProductVariant[];
  fabric: string;
  fit: string;
  careInstructions: string[];
  featured: boolean;
  bestSeller: boolean;
  rating: number;
  reviewCount: number;
  createdAt: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  image?: string;
}

export interface Collection {
  id: string;
  slug: string;
  name: string;
  description: string;
  bannerImage?: string;
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  subtitle: string;
  image: string;
  variantId: string;
  size: TeeSize;
  color: string;
  sku: string;
  price: number;
  quantity: number;
}

export interface Address {
  id?: string;
  label?: string;
  addressType?: "Home" | "Office" | "Other";
  isDefault?: boolean;
  fullName: string;
  phone: string;
  alternatePhone?: string;
  email: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  district?: string;
  state: string;
  postalCode: string;
  country: string;
}

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "packed"
  | "shipped"
  | "out_for_delivery"
  | "delivered"
  | "cancellation_requested"
  | "cancelled"
  | "return_requested"
  | "return_approved"
  | "return_rejected"
  | "pickup_scheduled"
  | "return_in_transit"
  | "return_received"
  | "returned"
  | "partially_refunded"
  | "refunded"
  | "payment_failed"
  | "delivery_failed"
  | "rto_initiated"
  | "rto_delivered";

export type PaymentStatus =
  | "pending"
  | "processing"
  | "authorized"
  | "paid"
  | "successful"
  | "failed"
  | "partially_paid"
  | "partially_refunded"
  | "refunded"
  | "cancelled";

export interface OrderStatusHistoryEntry {
  previousStatus: OrderStatus | "none";
  newStatus: OrderStatus;
  changedBy: string;
  changedAt: string;
  remarks?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  items: CartItem[];
  shippingAddress: Address;
  billingAddress?: Address;
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingCost: number;
  codCharge?: number;
  tax?: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  total: number;
  amountPaid?: number;
  amountPending?: number;
  refundAmount?: number;
  paymentMethod: "cod" | "online";
  paymentGateway?: string;
  paymentProviderOrderId?: string;
  paymentTransactionId?: string;
  paymentReferenceId?: string;
  paymentDate?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  statusHistory?: OrderStatusHistoryEntry[];
  invoiceNumber?: string;
  shipmentId?: string;
  shiprocketOrderId?: number;
  shiprocketShipmentId?: number;
  shippingLabelUrl?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  shippingCarrier?: string;
  estimatedDeliveryDate?: string;
  deliveredAt?: string;
  cancellationReason?: string;
  internalNotes?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  paymentId: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  transactionId: string;
  gatewayReference?: string;
  paymentMethod: "cod" | "online";
  paymentGateway: string;
  amount: number;
  amountPaid: number;
  refundAmount: number;
  currency: string;
  paymentStatus: PaymentStatus;
  paymentDate: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type CouponProductScope = "all" | "selected" | "exclude";

export interface Coupon {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrderAmount?: number;
  maxDiscount?: number;
  usageLimit?: number;
  description?: string;
  firstOrderOnly?: boolean;
  repeatCustomersOnly?: boolean;
  productScope?: CouponProductScope;
  applicableProductIds?: string[];
  active: boolean;
  expiresAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Review {
  id: string;
  productId: string;
  userName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export type AccountStatus = "active" | "blocked" | "deleted";

export interface UserProfile {
  uid: string;
  email: string;
  emailVerified?: boolean;
  displayName: string;
  phone?: string;
  normalizedPhone?: string;
  phoneVerified?: boolean;
  photoUrl?: string;
  gender?: string;
  dateOfBirth?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  pinCode?: string;
  country?: string;
  role: "customer" | "admin";
  accountStatus?: AccountStatus;
  blockedReason?: string;
  blockedAt?: string;
  addresses: Address[];
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
}

export interface AdminAuditLog {
  id: string;
  action:
    | "customer_blocked"
    | "customer_unblocked"
    | "customer_deleted"
    | "customer_updated"
    | "order_status_changed"
    | "payment_updated"
    | "refund_processed";
  adminUid: string;
  targetId: string;
  targetType: "customer" | "order" | "payment";
  previousValue?: string;
  newValue?: string;
  remarks?: string;
  timestamp: string;
}

export interface WhatsAppNotificationSettings {
  enabled: boolean;
  notifyConfirmed: boolean;
  notifyProcessing: boolean;
  notifyShipped: boolean;
  notifyOutForDelivery: boolean;
  notifyDelivered: boolean;
  notifyCancelled: boolean;
  notifyReturnApproved: boolean;
  notifyRefundProcessed: boolean;
}

export interface ProductCategoryOption {
  slug: string;
  name: string;
  badge?: string;
  description?: string;
  image?: string;
  href?: string;
  showInHome?: boolean;
  homeOrder?: 1 | 2 | 3 | 4;
}

export interface StoreSettings {
  heroVideoMp4: string;
  heroVideoWebm: string;
  heroPoster: string;
  heroHeadlineLine1: string;
  heroHeadlineLine2: string;
  heroSubtitle: string;
  announcementText: string;
  productCategories?: ProductCategoryOption[];
  codEnabled: boolean;
  codCharge?: number;
  freeShippingThreshold: number;
  flatShippingRate: number;
  gstEnabled?: boolean;
  gstin?: string;
  legalBusinessName?: string;
  businessState?: string;
  businessAddress?: string;
  hsnCode?: string;
  gstRateLow?: number; // e.g. 5% for apparel <= 1000
  gstRateHigh?: number; // e.g. 12% for apparel > 1000
  returnWindowDays?: number;
  allowCancelBeforeShip?: boolean;
  reservationMinutes?: number;
  lowStockDefaultThreshold?: number;
  paymentProvider?: "razorpay" | "cashfree" | "phonepe" | "manual";
  shippingProvider?: "shiprocket" | "delhivery" | "manual";
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  metaPixelId?: string;
  whatsappNotifications?: WhatsAppNotificationSettings;
}

export type InventoryMovementType =
  | "initial_stock"
  | "restock"
  | "order_reserved"
  | "order_confirmed"
  | "reservation_expired"
  | "order_cancelled"
  | "return_received"
  | "return_restocked"
  | "damaged"
  | "manual_adjustment";

export interface InventoryMovement {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  sku: string;
  size: TeeSize;
  type: InventoryMovementType;
  quantityDelta: number;
  previousAvailable: number;
  newAvailable: number;
  orderId?: string;
  reason?: string;
  actorUid: string;
  createdAt: string;
}

export type ReturnExchangeType = "return" | "exchange";

export type ReturnExchangeStatus =
  | "requested"
  | "approved"
  | "rejected"
  | "pickup_scheduled"
  | "in_transit"
  | "received"
  | "inspected_resellable"
  | "inspected_damaged"
  | "refunded"
  | "exchanged";

export interface ReturnExchangeRequest {
  id: string;
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  type: ReturnExchangeType;
  items: {
    productId: string;
    variantId: string;
    sku: string;
    name: string;
    size: TeeSize;
    quantity: number;
    unitPrice: number;
    exchangeSize?: TeeSize;
  }[];
  reason: string;
  comments?: string;
  photoUrls?: string[];
  status: ReturnExchangeStatus;
  inspectionCondition?: "resellable" | "damaged";
  restocked?: boolean;
  refundAmount?: number;
  refundTransactionId?: string;
  pickupAwb?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceabilityResult {
  serviceable: boolean;
  pinCode: string;
  city?: string;
  state?: string;
  codAvailable: boolean;
  estimatedDays: number;
  estimatedDeliveryDate: string;
  shippingCharge: number;
  codCharge: number;
  courierName: string;
  message?: string;
}

export interface NotificationLogRecord {
  id: string;
  eventType: string;
  channel: "whatsapp";
  templateName: string;
  recipientPhone: string;
  orderId?: string;
  status: "queued" | "sent" | "delivered" | "read" | "failed" | "suppressed";
  attempts: number;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
}
