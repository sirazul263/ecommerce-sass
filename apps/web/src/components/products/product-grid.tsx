'use client';

import { useProducts } from '@/hooks/use-products';
import { ProductCard } from './product-card';
import { ProductGridSkeleton } from './product-grid-skeleton';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, PackageX } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

interface ProductGridProps {
  filters: Record<string, string>;
}

export function ProductGrid({ filters }: ProductGridProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const page = Number(filters.page) || 1;
  const { data, isLoading, isError } = useProducts({
    ...filters,
    page,
  });

  const navigateTo = useCallback(
    (newPage: number) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('page', String(newPage));
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  if (isLoading) return <ProductGridSkeleton />;

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <PackageX className="mb-4 h-16 w-16 text-muted-foreground" />
        <h3 className="text-lg font-semibold">Failed to load products</h3>
        <p className="text-muted-foreground">Please try again later.</p>
      </div>
    );
  }

  const products = data?.data?.data ?? [];
  const meta = data?.data?.meta;

  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <PackageX className="mb-4 h-16 w-16 text-muted-foreground" />
        <h3 className="text-lg font-semibold">No products found</h3>
        <p className="text-muted-foreground">
          Try adjusting your filters or search terms.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {meta && (
        <p className="text-sm text-muted-foreground">
          Showing {(page - 1) * (meta.limit) + 1}–
          {Math.min(page * meta.limit, meta.total)} of {meta.total} products
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {products.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            priority={index < 6}
          />
        ))}
      </div>

      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateTo(page - 1)}
            disabled={!meta.hasPrevPage}
          >
            <ChevronLeft className="h-4 w-4" />
            Previous
          </Button>

          <div className="flex items-center gap-1">
            {Array.from({ length: Math.min(5, meta.totalPages) }, (_, i) => {
              const p = Math.max(1, Math.min(page - 2, meta.totalPages - 4)) + i;
              return (
                <Button
                  key={p}
                  variant={p === page ? 'default' : 'outline'}
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => navigateTo(p)}
                >
                  {p}
                </Button>
              );
            })}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateTo(page + 1)}
            disabled={!meta.hasNextPage}
          >
            Next
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
