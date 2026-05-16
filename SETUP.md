# eCommerce Platform — Setup Guide

## Prerequisites

- Node.js >= 22
- pnpm >= 9
- Docker + Docker Compose
- Git

---

## Quick Start (Docker — Recommended)

```bash
# 1. Clone and enter the project
cd ecommerce-platform

# 2. Copy environment config
cp .env.example .env
# Edit .env — set STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, email creds

# 3. Start all infrastructure + services
docker compose up -d

# 4. Access the app
# Frontend:   http://localhost:3100
# API Gateway:  http://localhost:3000
# Kafka UI:   http://localhost:8080
```

---

## Local Development

### 1. Install dependencies

```bash
pnpm install
```

### 2. Start infrastructure only

```bash
docker compose -f docker-compose.dev.yml up -d
# Starts: PostgreSQL x5, Kafka, Zookeeper, Redis, Kafka UI
```

### 3. Set up environment

```bash
# Copy root env
cp .env.example .env

# Copy per-service envs
for service in auth product order payment admin notification; do
  cp apps/$service-service/.env.example apps/$service-service/.env
done
```

### 4. Run DB migrations & generate Prisma clients

```bash
# Auth service
cd apps/auth-service && pnpm db:generate && pnpm db:migrate && cd ../..

# Product service
cd apps/product-service && pnpm db:generate && pnpm db:migrate && cd ../..

# Order service
cd apps/order-service && pnpm db:generate && pnpm db:migrate && cd ../..

# Payment service
cd apps/payment-service && pnpm db:generate && pnpm db:migrate && cd ../..

# Admin service
cd apps/admin-service && pnpm db:generate && pnpm db:migrate && cd ../..
```

### 5. Start all services in dev mode

```bash
pnpm dev
```

This starts (via Turborepo in parallel):
- `apps/web` → http://localhost:3100
- `apps/api-gateway` → http://localhost:3000
- `apps/auth-service` → http://localhost:3001
- `apps/product-service` → http://localhost:3002
- `apps/order-service` → http://localhost:3003
- `apps/payment-service` → http://localhost:3004
- `apps/admin-service` → http://localhost:3005
- `apps/notification-service` → http://localhost:3006

---

## Architecture Overview

```
Browser / Mobile
      │
      ▼
 Next.js (SSR/SSG)
      │
      ▼
 API Gateway :3000
  ├── JWT validation
  ├── Rate limiting (100 req/min)
  └── Reverse proxy
        ├── /auth      → Auth Service      :3001
        ├── /products  → Product Service   :3002
        ├── /orders    → Order Service     :3003
        ├── /payments  → Payment Service   :3004
        └── /admin     → Admin Service     :3005
```

## Event Flow (Kafka)

```
User places order
      │
      ▼
Order Service ──► [order.created] ──► Notification Service (email)
      │
      │  Admin reviews
      ▼
Admin Service ──► [order.confirmed] ──► Payment Service
                                              │
                                     Stripe PaymentIntent
                                              │
                                   ┌──────────┴──────────┐
                                   ▼                     ▼
                           [payment.success]    [payment.failed]
                                   │                     │
                          Order Service          Order Service
                        (status: PROCESSING)   (status: CANCELLED)
                                   │
                          Notification Service
                              (email sent)
```

---

## API Contract (Key Endpoints)

### Auth Service
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/auth/register | None | Register user |
| POST | /api/v1/auth/login | None | Login |
| POST | /api/v1/auth/logout | JWT | Logout |
| POST | /api/v1/auth/refresh | Refresh cookie | Refresh tokens |
| GET | /api/v1/auth/me | JWT | Get current user |

### Product Service
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /api/v1/products | None | List products (filterable) |
| GET | /api/v1/products/:id | None | Get product |
| POST | /api/v1/products | Admin | Create product |
| PATCH | /api/v1/products/:id | Admin | Update product |
| DELETE | /api/v1/products/:id | Admin | Archive product |

### Order Service
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/orders | User | Create order |
| GET | /api/v1/orders | User | My orders |
| GET | /api/v1/orders/:id | User | Get order |
| DELETE | /api/v1/orders/:id/cancel | User | Cancel order |
| GET | /api/v1/orders/admin/all | Admin | All orders |

### Payment Service
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/payments/intent | User | Create payment intent |
| GET | /api/v1/payments/order/:id | User | Get payment for order |
| POST | /api/v1/payments/webhook/stripe | None (webhook) | Stripe webhook |

### Admin Service
| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/admin/orders/:id/confirm | Admin | Confirm order → triggers payment |
| POST | /api/v1/admin/orders/:id/cancel | Admin | Cancel order |
| GET | /api/v1/admin/dashboard | Admin | Dashboard stats |

---

## Kafka Topics

| Topic | Publisher | Consumer | Payload |
|-------|-----------|----------|---------|
| `order.created` | Order Service | Notification Service | OrderCreatedEvent |
| `order.confirmed` | Admin Service | Payment Service | OrderConfirmedEvent |
| `order.cancelled` | Admin/Order Service | Inventory, Notification | OrderCancelledEvent |
| `order.status.updated` | Order Service | Notification Service | OrderStatusUpdatedEvent |
| `payment.success` | Payment Service | Order Service, Notification | PaymentSuccessEvent |
| `payment.failed` | Payment Service | Order Service, Notification | PaymentFailedEvent |
| `notification.email` | All services | Notification Service | NotificationEmailEvent |

---

## Database Schema Summary

### Auth DB
- **users**: id, email, password (bcrypt), firstName, lastName, role, refreshToken, isActive

### Product DB
- **products**: id, name, slug, description, price, comparePrice, sku, stock, reservedStock, status, categoryId, tags, isFeatured
- **categories**: id, name, slug, parentId (self-referential), isActive
- **product_images**: id, productId, url, alt, order

### Order DB
- **orders**: id, userId, userEmail, status, subtotal, tax, shippingCost, total, currency, shippingAddress (JSON), paymentId
- **order_items**: id, orderId, productId, productName, productSku, quantity, unitPrice, subtotal

### Payment DB
- **payments**: id, orderId, userId, amount, currency, status, provider, providerPaymentId, providerPaymentIntentId, failureCode
- **webhook_events**: id, provider, eventType, providerEventId (unique), payload, processed (idempotency)

### Admin DB
- **admin_logs**: id, adminId, action, entityType, entityId, details (JSON)

---

## Stripe Test Cards

```
Success: 4242 4242 4242 4242
Decline: 4000 0000 0000 0002
Auth:    4000 0025 0000 3155
Exp: any future date, CVC: any 3 digits
```

## Stripe Webhook (local dev)

```bash
stripe listen --forward-to http://localhost:3004/api/v1/payments/webhook/stripe
```

---

## Production Checklist

- [ ] Replace all JWT secrets with cryptographically secure values
- [ ] Set `NODE_ENV=production`  
- [ ] Configure real Stripe keys (not test keys)
- [ ] Set up real SMTP credentials (SendGrid / SES)
- [ ] Configure CORS `ALLOWED_ORIGINS` to your domain
- [ ] Set up SSL/TLS (nginx reverse proxy or cloud load balancer)
- [ ] Configure Kafka with replication factor > 1 for HA
- [ ] Set up Kafka DLQ (dead-letter queue) topics
- [ ] Configure PostgreSQL connection pooling (PgBouncer)
- [ ] Add monitoring (Prometheus + Grafana)
- [ ] Add distributed tracing (OpenTelemetry + Jaeger)
- [ ] Set up log aggregation (ELK stack or Grafana Loki)
- [ ] Configure Kubernetes HPA for auto-scaling
- [ ] Set up Redis for distributed rate limiting
