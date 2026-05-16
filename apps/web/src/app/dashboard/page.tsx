import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getServerUser } from '@/actions/auth.actions';
import { getServerOrders } from '@/actions/order.actions';
import { OrdersList } from '@/components/dashboard/orders-list';
import { UserProfile } from '@/components/dashboard/user-profile';
import { OrdersListSkeleton } from '@/components/dashboard/orders-list-skeleton';

export const metadata = { title: 'My Dashboard' };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await getServerUser();
  if (!user) redirect('/auth/login?redirect=/dashboard');

  const { page: pageStr } = await searchParams;
  const page = Number(pageStr) || 1;
  const orders = await getServerOrders(page, 10);

  return (
    <div className="container mx-auto px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">My Dashboard</h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-4">
        <div className="lg:col-span-1">
          <UserProfile user={user} />
        </div>

        <div className="lg:col-span-3">
          <h2 className="mb-4 text-xl font-semibold">My Orders</h2>
          <Suspense fallback={<OrdersListSkeleton />}>
            <OrdersList initialData={orders} page={page} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
