import { Suspense } from 'react';
import { dehydrate, HydrationBoundary } from '@tanstack/react-query';
import { getQueryClient, queryKeys } from '@/lib/query-client';
import { ProductGrid } from '@/components/products/product-grid';
import { ProductFilters } from '@/components/products/product-filters';
import { ProductGridSkeleton } from '@/components/products/product-grid-skeleton';
import { HeroSection } from '@/components/layout/hero-section';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/v1`;

async function prefetchProducts(searchParams: Record<string, string>) {
  const queryClient = getQueryClient();
  const params = new URLSearchParams(searchParams).toString();

  await queryClient.prefetchQuery({
    queryKey: queryKeys.products.list(searchParams),
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/products?${params}`, {
        next: { revalidate: 60, tags: ['products'] },
      });
      if (!res.ok) throw new Error('Failed to fetch products');
      return res.json();
    },
  });

  return dehydrate(queryClient);
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const dehydratedState = await prefetchProducts(params);

  return (
    <HydrationBoundary state={dehydratedState}>
      <div className="min-h-screen">
        <HeroSection />
        <section className="container mx-auto px-4 py-12">
          <div className="flex flex-col gap-8 lg:flex-row">
            <aside className="w-full lg:w-64 shrink-0">
              <ProductFilters />
            </aside>
            <div className="flex-1">
              <Suspense fallback={<ProductGridSkeleton />}>
                <ProductGrid filters={params} />
              </Suspense>
            </div>
          </div>
        </section>
      </div>
    </HydrationBoundary>
  );
}
