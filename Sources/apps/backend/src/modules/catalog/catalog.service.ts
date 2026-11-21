import { HttpException, Injectable } from '@nestjs/common';
import { AccessService } from '../access/access.service';
import { CatalogRepository } from './catalog.repository';

@Injectable()
export class CatalogService {
  constructor(private readonly access: AccessService, private readonly repository: CatalogRepository) {}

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

  /** Returns the public customer-facing menu. */
  async listPublicMenu(filters: { q?: string; categoryId?: string; sort?: string; cursor?: string; limit: number }): Promise<object> {
    return this.repository.listPublicMenu(filters);
  }

  /** Returns a single customer-facing menu item by slug. */
  async getPublicMenuItem(slug: string): Promise<object> {
    const item = await this.repository.getPublicMenuItem(slug);
    if (!item) {
      throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Món không tồn tại.' } }, 404);
    }
    return item;
  }
}
