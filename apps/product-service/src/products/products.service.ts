import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { FilterProductsDto } from './dto/filter-products.dto';
import { PaginatedResponse } from '@ecommerce/shared-types';

type ProductWithCategory = Prisma.ProductGetPayload<{
  include: { category: true; images: true };
}>;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(filter: FilterProductsDto): Promise<PaginatedResponse<ProductWithCategory>> {
    const {
      page = 1,
      limit = 20,
      search,
      categoryId,
      minPrice,
      maxPrice,
      status,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      isFeatured,
      tags,
    } = filter;

    const skip = (page - 1) * limit;

    const where: Prisma.ProductWhereInput = {
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { sku: { contains: search, mode: 'insensitive' } },
          { tags: { has: search } },
        ],
      }),
      ...(categoryId && { categoryId }),
      ...(status ? { status } : { status: { not: 'ARCHIVED' } }),
      ...(minPrice !== undefined || maxPrice !== undefined
        ? {
            price: {
              ...(minPrice !== undefined && { gte: new Prisma.Decimal(minPrice) }),
              ...(maxPrice !== undefined && { lte: new Prisma.Decimal(maxPrice) }),
            },
          }
        : {}),
      ...(isFeatured !== undefined && { isFeatured }),
      ...(tags?.length && { tags: { hasSome: tags } }),
    };

    const orderBy = this.buildOrderBy(sortBy, sortOrder);

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: { category: true, images: { orderBy: { order: 'asc' } } },
      }),
      this.prisma.product.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);
    return {
      success: true,
      data: items,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      timestamp: new Date().toISOString(),
    };
  }

  async findOne(idOrSlug: string): Promise<ProductWithCategory> {
    const product = await this.prisma.product.findFirst({
      where: {
        OR: [{ id: idOrSlug }, { slug: idOrSlug }],
        status: { not: 'ARCHIVED' },
      },
      include: { category: true, images: { orderBy: { order: 'asc' } } },
    });

    if (!product) throw new NotFoundException(`Product not found: ${idOrSlug}`);
    return product;
  }

  async create(dto: CreateProductDto): Promise<ProductWithCategory> {
    const [slugExists, skuExists] = await Promise.all([
      this.prisma.product.findUnique({ where: { slug: dto.slug } }),
      this.prisma.product.findUnique({ where: { sku: dto.sku } }),
    ]);

    if (slugExists) throw new ConflictException('Slug already exists');
    if (skuExists) throw new ConflictException('SKU already exists');

    const categoryExists = await this.prisma.category.findUnique({
      where: { id: dto.categoryId },
    });
    if (!categoryExists) throw new NotFoundException('Category not found');

    return this.prisma.product.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        description: dto.description,
        price: new Prisma.Decimal(dto.price),
        comparePrice: dto.comparePrice
          ? new Prisma.Decimal(dto.comparePrice)
          : undefined,
        sku: dto.sku,
        stock: dto.stock ?? 0,
        categoryId: dto.categoryId,
        tags: dto.tags ?? [],
        weight: dto.weight ? new Prisma.Decimal(dto.weight) : undefined,
        isFeatured: dto.isFeatured ?? false,
        images: dto.images?.length
          ? {
              create: dto.images.map((img, idx) => ({
                url: img.url,
                alt: img.alt ?? dto.name,
                order: img.order ?? idx,
              })),
            }
          : undefined,
      },
      include: { category: true, images: { orderBy: { order: 'asc' } } },
    });
  }

  async update(id: string, dto: UpdateProductDto): Promise<ProductWithCategory> {
    await this.findOne(id);

    return this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name && { name: dto.name }),
        ...(dto.slug && { slug: dto.slug }),
        ...(dto.description && { description: dto.description }),
        ...(dto.price !== undefined && { price: new Prisma.Decimal(dto.price) }),
        ...(dto.comparePrice !== undefined && {
          comparePrice: dto.comparePrice
            ? new Prisma.Decimal(dto.comparePrice)
            : null,
        }),
        ...(dto.sku && { sku: dto.sku }),
        ...(dto.stock !== undefined && { stock: dto.stock }),
        ...(dto.categoryId && { categoryId: dto.categoryId }),
        ...(dto.status && { status: dto.status }),
        ...(dto.tags && { tags: dto.tags }),
        ...(dto.isFeatured !== undefined && { isFeatured: dto.isFeatured }),
      },
      include: { category: true, images: { orderBy: { order: 'asc' } } },
    });
  }

  async adjustStock(productId: string, delta: number): Promise<void> {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { stock: true },
    });

    if (!product) throw new NotFoundException('Product not found');

    const newStock = product.stock + delta;
    if (newStock < 0) {
      throw new BadRequestException(`Insufficient stock for product ${productId}`);
    }

    await this.prisma.product.update({
      where: { id: productId },
      data: {
        stock: newStock,
        status: newStock === 0 ? 'OUT_OF_STOCK' : 'ACTIVE',
      },
    });
  }

  async reserveStock(
    items: Array<{ productId: string; quantity: number }>,
  ): Promise<void> {
    await this.prisma.$transaction(
      items.map(({ productId, quantity }) =>
        this.prisma.product.update({
          where: { id: productId },
          data: {
            stock: { decrement: quantity },
            reservedStock: { increment: quantity },
          },
        }),
      ),
    );
  }

  async validateStock(
    items: Array<{ productId: string; quantity: number }>,
  ): Promise<Product[]> {
    const products = await this.prisma.product.findMany({
      where: { id: { in: items.map((i) => i.productId) } },
    });

    for (const item of items) {
      const product = products.find((p) => p.id === item.productId);
      if (!product) throw new NotFoundException(`Product ${item.productId} not found`);
      if (product.status !== 'ACTIVE') {
        throw new BadRequestException(`Product ${product.name} is not available`);
      }
      if (product.stock < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for ${product.name}. Available: ${product.stock}`,
        );
      }
    }
    return products;
  }

  async remove(id: string): Promise<void> {
    await this.findOne(id);
    await this.prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  private buildOrderBy(
    sortBy: string,
    sortOrder: 'asc' | 'desc',
  ): Prisma.ProductOrderByWithRelationInput {
    const validFields = ['price', 'createdAt', 'name', 'stock'];
    const field = validFields.includes(sortBy) ? sortBy : 'createdAt';
    return { [field]: sortOrder };
  }
}
