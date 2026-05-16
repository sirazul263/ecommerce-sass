import { OrderStatus, PaymentProvider, PaymentStatus } from './enums';

export interface KafkaEventBase {
  eventId: string;
  timestamp: string;
  version: string;
}

export interface ShippingAddress {
  fullName: string;
  street: string;
  city: string;
  state: string;
  country: string;
  zipCode: string;
  phone?: string;
}

export interface OrderItemEvent {
  productId: string;
  productName: string;
  productSku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

// ─── Order Events ────────────────────────────────────────────────────────────

export interface OrderCreatedEvent extends KafkaEventBase {
  orderId: string;
  userId: string;
  userEmail: string;
  items: OrderItemEvent[];
  subtotal: number;
  tax: number;
  shippingCost: number;
  total: number;
  currency: string;
  shippingAddress: ShippingAddress;
}

export interface OrderConfirmedEvent extends KafkaEventBase {
  orderId: string;
  userId: string;
  userEmail: string;
  total: number;
  currency: string;
  shippingAddress: ShippingAddress;
  items: OrderItemEvent[];
}

export interface OrderCancelledEvent extends KafkaEventBase {
  orderId: string;
  userId: string;
  reason: string;
  refundRequired: boolean;
  paymentId?: string;
}

export interface OrderStatusUpdatedEvent extends KafkaEventBase {
  orderId: string;
  userId: string;
  previousStatus: OrderStatus;
  newStatus: OrderStatus;
  reason?: string;
}

// ─── Payment Events ──────────────────────────────────────────────────────────

export interface PaymentSuccessEvent extends KafkaEventBase {
  paymentId: string;
  orderId: string;
  userId: string;
  userEmail: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  providerPaymentId: string;
  providerPaymentIntentId?: string;
  status: PaymentStatus;
  paidAt: string;
}

export interface PaymentFailedEvent extends KafkaEventBase {
  paymentId: string;
  orderId: string;
  userId: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  reason: string;
  errorCode: string;
  failedAt: string;
}

// ─── Notification Events ─────────────────────────────────────────────────────

export interface NotificationEmailEvent extends KafkaEventBase {
  to: string;
  subject: string;
  template: EmailTemplate;
  data: Record<string, unknown>;
}

export enum EmailTemplate {
  ORDER_PLACED = 'order-placed',
  ORDER_CONFIRMED = 'order-confirmed',
  ORDER_SHIPPED = 'order-shipped',
  ORDER_DELIVERED = 'order-delivered',
  PAYMENT_SUCCESS = 'payment-success',
  PAYMENT_FAILED = 'payment-failed',
  WELCOME = 'welcome',
  PASSWORD_RESET = 'password-reset',
}

// ─── Inventory Events ────────────────────────────────────────────────────────

export interface InventoryReservedEvent extends KafkaEventBase {
  orderId: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
}

export interface InventoryReleasedEvent extends KafkaEventBase {
  orderId: string;
  items: Array<{
    productId: string;
    quantity: number;
  }>;
  reason: string;
}
