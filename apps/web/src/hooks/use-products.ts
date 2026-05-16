'use client';

import { useQuery, useInfiniteQuery } from '@tanstack/react-query';
import { productsApi } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-client';
import { PaginatedResponse, ProductDto } from '@ecommerce/shared-types';

interface ProductFilters {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  isFeatured?: boolean;
}

export function useProducts(filters: ProductFilters = {}) {
  return useQuery({
    queryKey: queryKeys.products.list(filters as Record<string, unknown>),
    queryFn: async () => {
      const { data } = await productsApi.getAll(filters as Record<string, unknown>);
      return data as { data: { success: boolean; data: ProductDto[]; meta: { total: number; page: number; limit: number; totalPages: number; hasNextPage: boolean; hasPrevPage: boolean } } };
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}

export function useInfiniteProducts(filters: Omit<ProductFilters, 'page'> = {}) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.products.lists(), 'infinite', filters],
    queryFn: async ({ pageParam = 1 }) => {
      const { data } = await productsApi.getAll({ ...filters, page: pageParam });
      return data.data as PaginatedResponse<ProductDto>;
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.hasNextPage ? lastPage.meta.page + 1 : undefined,
    staleTime: 2 * 60 * 1000,
  });
}

export function useProduct(idOrSlug: string) {
  return useQuery({
    queryKey: queryKeys.products.detail(idOrSlug),
    queryFn: async () => {
      const { data } = await productsApi.getOne(idOrSlug);
      return data.data as ProductDto;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes — product details change less often
    enabled: !!idOrSlug,
  });
}
