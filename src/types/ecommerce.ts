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
  fullName: string;
  phone: string;
  email: string;
  line1: string;
  line2?: string;
  city: string;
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
  | "cancelled"
  | "return_requested"
  | "returned"
  | "refunded";

export type PaymentStatus =
  | "pending"
  | "processing"
  | "paid"
  | "successful"
  | "failed"
  | "partially_paid"
  | "partially_refunded"
  | "refunded";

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
  tax?: number;
  total: number;
  amountPaid?: number;
  amountPending?: number;
  refundAmount?: number;
  paymentMethod: "cod" | "online";
  paymentGateway?: string;
  paymentTransactionId?: string;
  paymentReferenceId?: string;
  paymentDate?: string;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  statusHistory?: OrderStatusHistoryEntry[];
  trackingNumber?: string;
  shippingCarrier?: string;
  estimatedDeliveryDate?: string;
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

export interface Coupon {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrderAmount?: number;
  active: boolean;
  expiresAt?: string;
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

export interface StoreSettings {
  heroVideoMp4: string;
  heroVideoWebm: string;
  heroPoster: string;
  heroHeadlineLine1: string;
  heroHeadlineLine2: string;
  heroSubtitle: string;
  announcementText: string;
  codEnabled: boolean;
  freeShippingThreshold: number;
  flatShippingRate: number;
  whatsappNotifications?: WhatsAppNotificationSettings;
}
