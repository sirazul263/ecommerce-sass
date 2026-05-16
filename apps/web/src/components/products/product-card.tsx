'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ShoppingCart, Eye } from 'lucide-react';
import { ProductDto } from '@ecommerce/shared-types';
import { useCartStore } from '@/store/cart.store';
import { formatCurrency, cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';

interface ProductCardProps {
  product: ProductDto;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const hasItem = useCartStore((s) => s.hasItem);

  const primaryImage = product.images?.[0];
  const inStock = product.stock > 0 && product.status === 'ACTIVE';
  const discount =
    product.comparePrice && product.comparePrice > product.price
      ? Math.round(
          ((product.comparePrice - product.price) / product.comparePrice) * 100,
        )
      : null;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!inStock) return;
    addItem(product);
    toast.success(`${product.name} added to cart`);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2 }}
      className="group relative"
    >
      <Link href={`/products/${product.slug}`}>
        <div
          className={cn(
            'overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-lg',
            !inStock && 'opacity-75',
          )}
        >
          {/* Image */}
          <div className="relative aspect-square overflow-hidden bg-muted">
            {primaryImage ? (
              <Image
                src={primaryImage.url}
                alt={primaryImage.alt || product.name}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                className="object-cover transition-transform duration-300 group-hover:scale-105"
                priority={priority}
              />
            ) : (
              <div className="flex h-full items-center justify-center bg-muted">
                <span className="text-4xl text-muted-foreground">📦</span>
              </div>
            )}

            {/* Badges */}
            <div className="absolute left-2 top-2 flex flex-col gap-1">
              {discount && (
                <Badge variant="destructive" className="text-xs">
                  -{discount}%
                </Badge>
              )}
              {!inStock && (
                <Badge variant="secondary" className="text-xs">
                  Out of stock
                </Badge>
              )}
              {product.isFeatured && (
                <Badge className="text-xs">Featured</Badge>
              )}
            </div>

            {/* Quick actions */}
            <div className="absolute bottom-2 right-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
              <Button
                size="icon"
                variant="secondary"
                className="h-8 w-8 rounded-full shadow-sm"
                onClick={handleAddToCart}
                disabled={!inStock}
                aria-label={`Add ${product.name} to cart`}
              >
                <ShoppingCart className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Info */}
          <div className="p-4">
            {product.category && (
              <p className="mb-1 text-xs text-muted-foreground uppercase tracking-wider">
                {product.category.name}
              </p>
            )}
            <h3 className="line-clamp-2 font-medium leading-tight">
              {product.name}
            </h3>
            <div className="mt-2 flex items-center gap-2">
              <span className="font-bold text-primary">
                {formatCurrency(product.price)}
              </span>
              {product.comparePrice && product.comparePrice > product.price && (
                <span className="text-sm text-muted-foreground line-through">
                  {formatCurrency(product.comparePrice)}
                </span>
              )}
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
