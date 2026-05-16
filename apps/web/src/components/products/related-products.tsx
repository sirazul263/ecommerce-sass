import { ProductCard } from './product-card';
import { ProductDto } from '@ecommerce/shared-types';

const API_BASE = `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'}/api/v1`;

async function getRelatedProducts(categoryId: string, excludeId: string): Promise<ProductDto[]> {
  try {
    const res = await fetch(
      `${API_BASE}/products?categoryId=${categoryId}&limit=4`,
      { next: { revalidate: 300, tags: [`category-${categoryId}`] } },
    );
    if (!res.ok) return [];
    const body = await res.json();
    return (body.data?.data ?? []).filter((p: ProductDto) => p.id !== excludeId);
  } catch {
    return [];
  }
}

export async function RelatedProducts({
  categoryId,
  excludeId,
}: {
  categoryId: string;
  excludeId: string;
}) {
  const products = await getRelatedProducts(categoryId, excludeId);
  if (!products.length) return null;

  return (
    <section className="mt-16">
      <h2 className="mb-6 text-2xl font-bold">Related Products</h2>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {products.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
  );
}
