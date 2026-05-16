'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import { formatCurrency, formatDate, getOrderStatusColor } from '@/lib/utils';
import { OrderDto } from '@ecommerce/shared-types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import {
  CheckCircle,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
} from 'lucide-react';

interface AdminOrdersTableProps {
  initialData: {
    data: OrderDto[];
    meta: { total: number; page: number; totalPages: number };
  } | null;
  page: number;
  status?: string;
}

export function AdminOrdersTable({
  initialData,
  page,
  status,
}: AdminOrdersTableProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const confirmMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.confirmOrder(orderId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.orders() });
      router.refresh();
      toast.success('Order confirmed — payment processing initiated');
    },
    onError: () => toast.error('Failed to confirm order'),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      adminApi.cancelOrder(orderId, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.admin.orders() });
      router.refresh();
      toast.success('Order cancelled');
    },
    onError: () => toast.error('Failed to cancel order'),
  });

  const orders = initialData?.data ?? [];
  const meta = initialData?.meta;

  if (orders.length === 0) {
    return (
      <div className="rounded-xl border p-12 text-center text-muted-foreground">
        No orders found.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-4 text-left font-medium">Order ID</th>
              <th className="p-4 text-left font-medium">Customer</th>
              <th className="p-4 text-left font-medium">Items</th>
              <th className="p-4 text-left font-medium">Total</th>
              <th className="p-4 text-left font-medium">Status</th>
              <th className="p-4 text-left font-medium">Date</th>
              <th className="p-4 text-left font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {orders.map((order) => (
              <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                <td className="p-4 font-mono text-xs">
                  #{order.id.slice(-8).toUpperCase()}
                </td>
                <td className="p-4">{order.userEmail}</td>
                <td className="p-4 text-muted-foreground">
                  {order.items?.length ?? 0} items
                </td>
                <td className="p-4 font-semibold">
                  {formatCurrency(Number(order.total))}
                </td>
                <td className="p-4">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getOrderStatusColor(order.status)}`}
                  >
                    {order.status}
                  </span>
                </td>
                <td className="p-4 text-muted-foreground">
                  {formatDate(order.createdAt)}
                </td>
                <td className="p-4">
                  <div className="flex items-center gap-2">
                    {order.status === 'PENDING' && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-green-600 border-green-200 hover:bg-green-50"
                          onClick={() => confirmMutation.mutate(order.id)}
                          disabled={confirmMutation.isPending}
                        >
                          <CheckCircle className="h-3.5 w-3.5" />
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 gap-1 text-red-600 border-red-200 hover:bg-red-50"
                          onClick={() =>
                            cancelMutation.mutate({
                              orderId: order.id,
                              reason: 'Admin cancellation',
                            })
                          }
                          disabled={cancelMutation.isPending}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Cancel
                        </Button>
                      </>
                    )}
                    <Button size="sm" variant="ghost" className="h-7">
                      <Eye className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {meta.totalPages} ({meta.total} orders)
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                router.push(`?page=${page - 1}${status ? `&status=${status}` : ''}`)
              }
              disabled={page <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                router.push(`?page=${page + 1}${status ? `&status=${status}` : ''}`)
              }
              disabled={page >= meta.totalPages}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
