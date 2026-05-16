import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getServerUser } from '@/actions/auth.actions';
import { AdminOrdersTable } from '@/components/admin/orders-table';
import { AdminStats } from '@/components/admin/admin-stats';
import { AdminTableSkeleton } from '@/components/admin/admin-table-skeleton';

export const metadata = { title: 'Admin Dashboard' };

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/v1`;

async function getAdminOrders(token: string, page: number, status?: string) {
  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (status) params.set('status', status);

  const res = await fetch(
    `${API_BASE}/orders/admin/all?${params}`,
    {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 10, tags: ['admin-orders'] },
    },
  );
  if (!res.ok) return null;
  const body = await res.json();
  return body.data;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; status?: string }>;
}) {
  const user = await getServerUser();

  if (!user) redirect('/auth/login?redirect=/admin');
  if (user.role !== 'ADMIN') redirect('/');

  const { page: pageStr, status } = await searchParams;
  const page = Number(pageStr) || 1;

  // We pass the token via cookie; in production use server-side token
  const orders = await getAdminOrders('', page, status);

  return (
    <div className="container mx-auto px-4 py-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-3xl font-bold">Admin Dashboard</h1>
        <span className="text-sm text-muted-foreground">
          Logged in as {user.firstName} {user.lastName}
        </span>
      </div>

      <Suspense fallback={<div className="h-32 animate-pulse rounded-lg bg-muted" />}>
        <AdminStats />
      </Suspense>

      <div className="mt-8">
        <h2 className="mb-4 text-xl font-semibold">Orders Management</h2>
        <Suspense fallback={<AdminTableSkeleton />}>
          <AdminOrdersTable initialData={orders} page={page} status={status} />
        </Suspense>
      </div>
    </div>
  );
}
