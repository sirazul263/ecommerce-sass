import Link from 'next/link';
import { Package } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="container mx-auto px-4 py-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-bold">
              <Package className="h-5 w-5 text-primary" />
              eCommerce
            </div>
            <p className="text-sm text-muted-foreground">
              Production-grade eCommerce built with Next.js, NestJS microservices, and Kafka.
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold">Shop</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/" className="hover:text-foreground">All Products</Link></li>
              <li><Link href="/?isFeatured=true" className="hover:text-foreground">Featured</Link></li>
              <li><Link href="/cart" className="hover:text-foreground">Cart</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold">Account</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/dashboard" className="hover:text-foreground">Dashboard</Link></li>
              <li><Link href="/auth/login" className="hover:text-foreground">Sign In</Link></li>
              <li><Link href="/auth/register" className="hover:text-foreground">Create Account</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold">Tech Stack</h3>
            <ul className="space-y-1 text-sm text-muted-foreground">
              <li>Next.js 15 (App Router)</li>
              <li>NestJS Microservices</li>
              <li>Apache Kafka</li>
              <li>PostgreSQL + Prisma</li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t pt-6 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} eCommerce Platform. Built for scale.
        </div>
      </div>
    </footer>
  );
}
