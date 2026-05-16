import { OrderStatus, PaymentStatus, ProductStatus, UserRole } from './enums';

// ─── API Response Wrapper ────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  meta: PaginationMeta;
  timestamp: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

// ─── Auth DTOs ───────────────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface UserDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  createdAt: string;
}

// ─── Product DTOs ─────────────────────────────────────────────────────────────

export interface ProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  comparePrice?: number;
  sku: string;
  stock: number;
  status: ProductStatus;
  categoryId: string;
  category?: CategoryDto;
  images: ProductImageDto[];
  tags: string[];
  weight?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductImageDto {
  id: string;
  url: string;
  alt: string;
  order: number;
}

export interface CategoryDto {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parentId?: string;
  parent?: CategoryDto;
  children?: CategoryDto[];
  productCount?: number;
  createdAt: string;
}

// ─── Order DTOs ───────────────────────────────────────────────────────────────

export interface OrderDto {
  id: string;
  userId: string;
  status: OrderStatus;
  items: OrderItemDto[];
  subtotal: number;
  tax: number;
  shippingCost: number;
  total: number;
  currency: string;
  shippingAddress: ShippingAddressDto;
  payment?: PaymentDto;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemDto {
  id: string;
  productId: string;
  productName: string;
  productSku: string;
  productImage?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface ShippingAddressDto {
  fullName: string;
  street: string;
  city: string;
  state: string;
  country: string;
  zipCode: string;
  phone?: string;
}

// ─── Payment DTOs ─────────────────────────────────────────────────────────────

export interface PaymentDto {
  id: string;
  orderId: string;
  userId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  provider: string;
  providerPaymentId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}
