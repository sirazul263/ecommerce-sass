'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ordersApi } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import { useCartStore } from '@/store/cart.store';
import { OrderDto } from '@ecommerce/shared-types';
import { toast } from 'sonner';

export function useMyOrders(page = 1, limit = 10) {
  return useQuery({
    queryKey: queryKeys.orders.list(`me-${page}`),
    queryFn: async () => {
      const { data } = await ordersApi.getMyOrders({ page, limit });
      return data.data as {
        data: OrderDto[];
        meta: { total: number; page: number; totalPages: number };
      };
    },
    staleTime: 30 * 1000, // 30 seconds — orders change more frequently
  });
}

export function useOrder(id: string) {
  return useQuery({
    queryKey: queryKeys.orders.detail(id),
    queryFn: async () => {
      const { data } = await ordersApi.getOne(id);
      return data.data as OrderDto;
    },
    enabled: !!id,
    staleTime: 15 * 1000,
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();
  const clearCart = useCartStore((s) => s.clearCart);

  return useMutation({
    mutationFn: async (orderData: {
      items: Array<{ productId: string; quantity: number }>;
      shippingAddress: {
        fullName: string;
        street: string;
        city: string;
        state: string;
        country: string;
        zipCode: string;
        phone?: string;
      };
      shippingCost?: number;
      currency?: string;
      notes?: string;
    }) => {
      const { data } = await ordersApi.create(orderData);
      return data.data as OrderDto;
    },
    onSuccess: (order) => {
      clearCart();
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      toast.success(`Order #${order.id} placed successfully!`);
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      toast.error(error.response?.data?.message ?? 'Failed to place order');
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (orderId: string) => ordersApi.cancel(orderId),
    onSuccess: (_data, orderId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.lists() });
      toast.success('Order cancelled successfully');
    },
    onError: () => {
      toast.error('Failed to cancel order');
    },
  });
}
