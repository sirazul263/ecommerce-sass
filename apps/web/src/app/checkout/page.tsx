import { redirect } from 'next/navigation';
import { getServerUser } from '@/actions/auth.actions';
import { CheckoutForm } from '@/components/checkout/checkout-form';
import { CheckoutSummary } from '@/components/checkout/checkout-summary';

export const metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const user = await getServerUser();
  if (!user) redirect('/auth/login?redirect=/checkout');

  return (
    <div className="container mx-auto px-4 py-10">
      <h1 className="mb-8 text-3xl font-bold">Checkout</h1>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CheckoutForm user={user} />
        </div>
        <div className="lg:col-span-1">
          <CheckoutSummary />
        </div>
      </div>
    </div>
  );
}
