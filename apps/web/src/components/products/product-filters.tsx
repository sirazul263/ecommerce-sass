'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { CategoryDto } from '@ecommerce/shared-types';
import { Search, X, SlidersHorizontal } from 'lucide-react';

export function ProductFilters() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [priceRange, setPriceRange] = useState<[number, number]>([
    Number(searchParams.get('minPrice') ?? 0),
    Number(searchParams.get('maxPrice') ?? 1000),
  ]);

  const { data: categories } = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: async () => {
      const { data } = await apiClient.get('/categories');
      return data.data as CategoryDto[];
    },
    staleTime: 10 * 60 * 1000,
  });

  const applyFilters = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('page');

      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === '') {
          params.delete(key);
        } else {
          params.set(key, value);
        }
      }
      router.push(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const clearAll = () => {
    setSearch('');
    setPriceRange([0, 1000]);
    router.push('/');
  };

  const hasActiveFilters = searchParams.size > 0;

  return (
    <div className="rounded-xl border bg-card p-6 space-y-6 sticky top-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <SlidersHorizontal className="h-4 w-4" />
          Filters
        </div>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearAll}
            className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="mr-1 h-3 w-3" /> Clear all
          </Button>
        )}
      </div>

      <Separator />

      {/* Search */}
      <div className="space-y-2">
        <Label>Search</Label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search products..."
            value={search}
            className="pl-9"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyFilters({ search: search || null });
            }}
          />
        </div>
        {search && (
          <Button
            size="sm"
            className="w-full"
            onClick={() => applyFilters({ search })}
          >
            Search
          </Button>
        )}
      </div>

      <Separator />

      {/* Categories */}
      {categories && categories.length > 0 && (
        <>
          <div className="space-y-3">
            <Label>Category</Label>
            <div className="space-y-1">
              <button
                onClick={() => applyFilters({ categoryId: null })}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${!searchParams.get('categoryId') ? 'bg-primary/10 font-medium text-primary' : ''}`}
              >
                All Categories
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => applyFilters({ categoryId: cat.id })}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${searchParams.get('categoryId') === cat.id ? 'bg-primary/10 font-medium text-primary' : ''}`}
                >
                  {cat.name}
                  {cat.productCount !== undefined && (
                    <span className="ml-auto float-right text-muted-foreground">
                      {cat.productCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <Separator />
        </>
      )}

      {/* Price Range */}
      <div className="space-y-4">
        <Label>
          Price Range: ${priceRange[0]} — ${priceRange[1]}
        </Label>
        <Slider
          min={0}
          max={1000}
          step={10}
          value={priceRange}
          onValueChange={(v) => setPriceRange(v as [number, number])}
          onValueCommit={(v) => {
            const [min, max] = v as [number, number];
            applyFilters({
              minPrice: min > 0 ? String(min) : null,
              maxPrice: max < 1000 ? String(max) : null,
            });
          }}
          className="mt-2"
        />
      </div>

      <Separator />

      {/* Sort */}
      <div className="space-y-2">
        <Label>Sort By</Label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'Newest', value: 'createdAt-desc' },
            { label: 'Price ↑', value: 'price-asc' },
            { label: 'Price ↓', value: 'price-desc' },
            { label: 'Name', value: 'name-asc' },
          ].map(({ label, value }) => {
            const [sortBy, sortOrder] = value.split('-');
            const isActive =
              searchParams.get('sortBy') === sortBy &&
              searchParams.get('sortOrder') === sortOrder;
            return (
              <Button
                key={value}
                variant={isActive ? 'default' : 'outline'}
                size="sm"
                onClick={() => applyFilters({ sortBy, sortOrder })}
              >
                {label}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
