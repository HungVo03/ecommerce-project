import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../modules/access/access.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';

export interface CategoryInput {
  categoryId: string | null;
  expectedVersion: number | null;
  name: string;
  slug: string;
  active: boolean;
  sortOrder: number;
}

@Injectable()
export class SaveCategoryWorkflow {
  constructor(
    private readonly access: AccessService,
    private readonly catalog: CatalogRepository
  ) {}

  /** Saves a category with optimistic concurrency control and records an audit log. */
  async execute(token: string, csrf: string, input: CategoryInput, requestId: string, ip: string | undefined): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);
    const conflict = () => new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);

    try {
      const res = await this.catalog.transaction(async client => {
        const actorId = await this.access.authorizeWrite(client, token, csrf, 'catalog.write');

        let id = input.categoryId;
        let version = 1;
        let before: object | null = null;

        if (id) {
          const old = await client.query(
            'SELECT id, name, slug, active, sort_order, version FROM catalog_categories WHERE id=$1 FOR UPDATE',
            [id]
          );
          if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw conflict();
          before = old.rows[0];
          version = input.expectedVersion! + 1;
          await client.query(
            'UPDATE catalog_categories SET name=$2, slug=$3, active=$4, sort_order=$5, version=$6 WHERE id=$1',
            [id, input.name, input.slug, input.active, input.sortOrder, version]
          );
        } else {
          id = 'cat_' + randomBytes(16).toString('hex');
          await client.query(
            'INSERT INTO catalog_categories(id, name, slug, active, sort_order, version) VALUES($1, $2, $3, $4, $5, 1)',
            [id, input.name, input.slug, input.active, input.sortOrder]
          );
        }

        const after = { id, version, name: input.name, slug: input.slug, active: input.active, sortOrder: input.sortOrder };
        await client.query(
          'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
          ['aud_' + randomBytes(16).toString('hex'), actorId, 'category.save', id, requestId, before, after, ip ?? null]
        );

        return { id, version };
      });
      this.catalog.notifyInvalidate();
      return res;
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw invalid('Slug danh mục đã tồn tại.');
      throw error;
    }
  }
}
