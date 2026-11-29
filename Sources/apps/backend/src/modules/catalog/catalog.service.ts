import { HttpException, Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service';
import { CatalogRepository } from './catalog.repository';

export interface PublicMenuFilters {
  q?: string;
  categoryId?: string;
  sort?: string;
  cursor?: string;
  limit: number;
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  stamp: string;
}

@Injectable()
export class CatalogService {
  private static readonly TTL_MS = 60 * 1000; // 60 seconds In-Memory TTL Cache
  private readonly menuCache = new Map<string, CacheEntry<object>>();
  private readonly itemCache = new Map<string, CacheEntry<object>>();

  constructor(private readonly access: AccessService, private readonly repository: CatalogRepository) {
    this.repository.onInvalidate(() => this.invalidateMenuCache());
  }

  /** Deterministic cache key based on public menu query parameters. */
  private getMenuCacheKey(filters: PublicMenuFilters): string {
    return [
      filters.q?.trim().toLowerCase() ?? '',
      filters.categoryId?.trim() ?? '',
      filters.sort?.trim() ?? '',
      filters.cursor?.trim() ?? '',
      filters.limit,
    ].join('|');
  }

  /** Returns the catalog only to staff with catalog.read permission. */
  async listProducts(token: string, filters: { q?: string; categoryId?: string; active?: boolean; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'catalog.read');
    return this.repository.listProducts(filters);
  }

  /** Returns full product detail for admin editing. */
  async readAdminProduct(token: string, productId: string): Promise<object> {
    await this.access.requirePermission(token, 'catalog.read');
    const product = await this.repository.readAdminProduct(productId);
    if (!product) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Món không tồn tại.' } }, 404);
    }
    return product;
  }

  /** Returns the public customer-facing menu with 60-second in-memory TTL caching. */
  async listPublicMenu(filters: PublicMenuFilters): Promise<object> {
    const key = this.getMenuCacheKey(filters);
    const now = Date.now();
    const stamp = await this.repository.getCatalogVersionStamp();
    const cached = this.menuCache.get(key);

    if (cached && cached.expiresAt > now && cached.stamp === stamp) {
      return cached.data;
    }

    const data = await this.repository.listPublicMenu(filters);
    if (this.menuCache.size >= 100) {
      const oldestKey = this.menuCache.keys().next().value;
      if (oldestKey !== undefined) this.menuCache.delete(oldestKey);
    }
    this.menuCache.set(key, {
      data,
      expiresAt: now + CatalogService.TTL_MS,
      stamp,
    });
    return data;
  }

  /** Returns a single customer-facing menu item by slug with 60-second in-memory TTL caching. */
  async getPublicMenuItem(slug: string): Promise<object> {
    const now = Date.now();
    const stamp = await this.repository.getCatalogVersionStamp();
    const cached = this.itemCache.get(slug);

    if (cached && cached.expiresAt > now && cached.stamp === stamp) {
      return cached.data;
    }

    const item = await this.repository.getPublicMenuItem(slug);
    if (!item) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Món không tồn tại.' } }, 404);
    }

    if (this.itemCache.size >= 200) {
      const oldestKey = this.itemCache.keys().next().value;
      if (oldestKey !== undefined) this.itemCache.delete(oldestKey);
    }
    this.itemCache.set(slug, {
      data: item,
      expiresAt: now + CatalogService.TTL_MS,
      stamp,
    });
    return item;
  }

  /** Invalidates in-memory public menu and item cache immediately when updates occur. */
  invalidateMenuCache(): void {
    this.menuCache.clear();
    this.itemCache.clear();
  }

  /** Alias for invalidateMenuCache. */
  invalidateCache(): void {
    this.invalidateMenuCache();
  }

  /** Returns current count of cached menu queries for testing and metrics. */
  getCacheSize(): number {
    return this.menuCache.size;
  }
}
