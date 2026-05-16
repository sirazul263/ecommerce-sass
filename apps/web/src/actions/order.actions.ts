'use server';

import { cookies } from 'next/headers';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/v1`;

const shippingAddressSchema = z.object({
  fullName: z.string().min(2),
  street: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  country: z.string().min(2),
  zipCode: z.string().min(3),
  phone: z.string().optional(),
});

const createOrderSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number().int().positive(),
    }),
  ).min(1),
  shippingAddress: shippingAddressSchema,
  shippingCost: z.number().min(0).optional(),
  currency: z.string().optional(),
  notes: z.string().optional(),
});

type ActionResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function createOrderAction(
  orderData: z.infer<typeof createOrderSchema>,
): Promise<ActionResult<{ orderId: string; total: number }>> {
  const cookieStore = await cookies();
  const token = cookieStore.get('accessToken')?.value;

  if (!token) {
    return { success: false, error: 'Authentication required' };
  }

  const parsed = createOrderSchema.safeParse(orderData);
  if (!parsed.success) {
    return { success: false, error: 'Invalid order data' };
  }

  try {
    const res = await fetch(`${API_BASE}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(parsed.data),
      cache: 'no-store',
    });

    if (!res.ok) {
      const body = await res.json();
      return { success: false, error: body.message ?? 'Failed to create order' };
    }

    const body = await res.json();
    revalidateTag('orders');

    return {
      success: true,
      data: { orderId: body.data.id, total: Number(body.data.total) },
    };
  } catch {
    return { success: false, error: 'Network error. Please try again.' };
  }
}

export async function getServerOrders(page = 1, limit = 10) {
  const cookieStore = await cookies();
  const token = cookieStore.get('accessToken')?.value;
  if (!token) return null;

  try {
    const res = await fetch(
      `${API_BASE}/orders?page=${page}&limit=${limit}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        next: { revalidate: 30, tags: ['orders'] },
      },
    );
    if (!res.ok) return null;
    const body = await res.json();
    return body.data;
  } catch {
    return null;
  }
}
