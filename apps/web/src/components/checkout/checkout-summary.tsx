'use client';

import Image from 'next/image';
import { useCartStore } from '@/store/cart.store';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

export function CheckoutSummary() {
  const items = useCartStore((s) => s.items);
  const subtotal = useCartStore((s) => s.subtotal());
  const tax = subtotal * 0.1;
  const shippingCost = subtotal > 100 ? 0 : 10;

  return (
    <Card className="sticky top-20">
      <CardHeader>
        <CardTitle className="text-lg">Cart ({items.length} items)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-3 max-h-64 overflow-y-auto">
          {items.map((item) => (
            <div key={item.product.id} className="flex gap-3">
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                {item.product.images?.[0]?.url ? (
                  <Image
                    src={item.product.images[0].url}
                    alt={item.product.name}
                    fill
                    className="object-cover"
                    sizes="48px"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-lg">📦</div>
                )}
              </div>
              <div className="flex flex-1 justify-between text-sm">
                <div>
                  <p className="font-medium line-clamp-1">{item.product.name}</p>
                  <p className="text-muted-foreground">×{item.quantity}</p>
                </div>
                <p className="font-medium">
                  {formatCurrency(item.product.price * item.quantity)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <Separator />

        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span>{formatCurrency(subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax (10%)</span>
            <span>{formatCurrency(tax)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Shipping</span>
            <span>{shippingCost === 0 ? 'Free' : formatCurrency(shippingCost)}</span>
          </div>
        </div>

        <Separator />

        <div className="flex justify-between font-bold text-base">
          <span>Total</span>
          <span className="text-primary">
            {formatCurrency(subtotal + tax + shippingCost)}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
