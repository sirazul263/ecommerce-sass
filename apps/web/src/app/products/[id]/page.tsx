import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import Image from 'next/image';
import { AddToCartButton } from '@/components/products/add-to-cart-button';
import { ProductImageGallery } from '@/components/products/product-image-gallery';
import { RelatedProducts } from '@/components/products/related-products';
import { formatCurrency } from '@/lib/utils';
import { ProductDto } from '@ecommerce/shared-types';
import { Badge } from '@/components/ui/badge';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/v1`;

async function getProduct(id: string): Promise<ProductDto | null> {
  try {
    const res = await fetch(`${API_BASE}/products/${id}`, {
      next: { revalidate: 300, tags: [`product-${id}`] },
    });
    if (!res.ok) return null;
    const body = await res.json();
    return body.data as ProductDto;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) return { title: 'Product Not Found' };
  return {
    title: product.name,
    description: product.description.slice(0, 160),
    openGraph: {
      title: product.name,
      description: product.description.slice(0, 160),
      images: product.images?.[0]?.url ? [product.images[0].url] : [],
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProduct(id);
  if (!product) notFound();

  const inStock = product.stock > 0 && product.status === 'ACTIVE';

  return (
    <div className="container mx-auto px-4 py-10">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
        {/* Image Gallery */}
        <ProductImageGallery images={product.images} name={product.name} />

        {/* Product Details */}
        <div className="flex flex-col gap-6">
          {product.category && (
            <span className="text-sm text-muted-foreground uppercase tracking-wider">
              {product.category.name}
            </span>
          )}

          <h1 className="text-3xl font-bold tracking-tight">{product.name}</h1>

          <div className="flex items-center gap-3">
            <span className="text-3xl font-bold text-primary">
              {formatCurrency(product.price)}
            </span>
            {product.comparePrice && product.comparePrice > product.price && (
              <span className="text-xl text-muted-foreground line-through">
                {formatCurrency(product.comparePrice)}
              </span>
            )}
            {product.comparePrice && product.comparePrice > product.price && (
              <Badge variant="destructive" className="ml-2">
                {Math.round(
                  ((product.comparePrice - product.price) / product.comparePrice) * 100,
                )}% OFF
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Badge variant={inStock ? 'default' : 'secondary'}>
              {inStock ? `In Stock (${product.stock})` : 'Out of Stock'}
            </Badge>
            <span className="text-sm text-muted-foreground">SKU: {product.sku}</span>
          </div>

          <p className="text-muted-foreground leading-relaxed">{product.description}</p>

          {product.tags?.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {product.tags.map((tag) => (
                <Badge key={tag} variant="outline">
                  {tag}
                </Badge>
              ))}
            </div>
          )}

          <AddToCartButton product={product} disabled={!inStock} />
        </div>
      </div>

      <Suspense fallback={null}>
        <RelatedProducts
          categoryId={product.categoryId}
          excludeId={product.id}
        />
      </Suspense>
    </div>
  );
}
