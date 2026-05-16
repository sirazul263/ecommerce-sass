import { ProductGridSkeleton } from '@/components/products/product-grid-skeleton';

export default function Loading() {
  return (
    <div className="container mx-auto px-4 py-12">
      <div className="flex flex-col gap-8 lg:flex-row">
        <div className="w-full lg:w-64 h-96 animate-pulse rounded-xl bg-muted" />
        <div className="flex-1">
          <ProductGridSkeleton count={9} />
        </div>
      </div>
    </div>
  );
}
