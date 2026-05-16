'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Truck, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

const features = [
  { icon: ShieldCheck, text: 'Secure Payments' },
  { icon: Truck, text: 'Fast Shipping' },
  { icon: RefreshCw, text: 'Easy Returns' },
];

export function HeroSection() {
  return (
    <section className="bg-gradient-to-b from-primary/5 via-primary/3 to-transparent">
      <div className="container mx-auto px-4 py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="space-y-6"
        >
          <h1 className="text-4xl font-bold tracking-tight sm:text-6xl">
            Shop the Latest{' '}
            <span className="text-primary">Collections</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-muted-foreground">
            Discover thousands of products with fast delivery and secure payments.
            Built on production-grade microservices for reliability at scale.
          </p>
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
            <Button size="lg" asChild>
              <Link href="#products">
                Shop Now
                <ArrowRight className="ml-2 h-5 w-5" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/?isFeatured=true">View Featured</Link>
            </Button>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-8 pt-4">
            {features.map(({ icon: Icon, text }) => (
              <div key={text} className="flex items-center gap-2 text-sm text-muted-foreground">
                <Icon className="h-4 w-4 text-primary" />
                {text}
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
