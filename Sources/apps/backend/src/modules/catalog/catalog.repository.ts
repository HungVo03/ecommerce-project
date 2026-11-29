import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class CatalogRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();
  private readonly invalidationCallbacks: Set<() => void> = new Set();

  /** Registers a callback to be notified when catalog data is modified. */
  onInvalidate(callback: () => void): () => void {
    this.invalidationCallbacks.add(callback);
    return () => this.invalidationCallbacks.delete(callback);
  }

  /** Broadcasts invalidation event to all listeners (e.g. CatalogService cache). */
  notifyInvalidate(): void {
    for (const callback of this.invalidationCallbacks) {
      try {
        callback();
      } catch {}
    }
  }

  /** Returns a lightweight version stamp across catalog tables to detect external updates (e.g. worker auto-resume). */
  async getCatalogVersionStamp(): Promise<string> {
    const res = await this.pool.query<{ stamp: string }>(
      `SELECT concat_ws(':',
        (SELECT COALESCE(SUM(version), 0) FROM catalog_products),
        (SELECT COALESCE(SUM(version), 0) FROM catalog_variants),
        (SELECT COALESCE(SUM(version), 0) FROM catalog_modifier_options)
      ) AS stamp`
    );
    return res.rows[0]?.stamp ?? '0';
  }

  /** Closes the catalog database pool during shutdown. */
  async onModuleDestroy(): Promise<void> {}

  /** Runs the catalog and pricing workflow atomically. */
  async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /** Lists products, including inactive ones, and available categories for admin. */
  async listProducts(filters: { q?: string; categoryId?: string; active?: boolean; cursor?: string; limit: number }): Promise<object> {
    const result = await this.pool.query<{
      id: string; name: string; category_id: string; active: boolean; version: number; image_id: string | null; image_url: string | null;
    }>(
      `SELECT p.id, p.name, p.category_id, p.active, p.version, p.image_id,
              COALESCE(p.image_url, m.image_url, (CASE WHEN p.image_id IS NOT NULL THEN '/api/v1/media/' || p.image_id ELSE NULL END)) AS image_url
       FROM catalog_products p
       LEFT JOIN media_assets m ON m.id = p.image_id
       WHERE ($1::text IS NULL OR strpos(lower(p.name), lower($1)) > 0)
         AND ($2::text IS NULL OR p.category_id = $2) AND ($3::boolean IS NULL OR p.active = $3)
         AND ($4::text IS NULL OR p.id > $4) ORDER BY p.id LIMIT $5`,
      [filters.q ?? null, filters.categoryId ?? null, filters.active ?? null, filters.cursor ?? null, filters.limit + 1]
    );
    const categories = await this.pool.query<{ id: string; name: string; version: number }>(
      'SELECT id, name, version FROM catalog_categories ORDER BY sort_order, name, id'
    );
    const page = result.rows.slice(0, filters.limit);
    return {
      items: page.map(p => ({
        id: p.id,
        name: p.name,
        categoryId: p.category_id,
        active: p.active,
        version: p.version,
        imageId: p.image_id,
        imageUrl: p.image_url,
      })),
      categories: categories.rows,
      nextCursor: result.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** Reads complete product administration detail including variants and modifier groups. */
  async readAdminProduct(productId: string): Promise<object | null> {
    const prodRes = await this.pool.query<{
      id: string; name: string; slug: string; category_id: string; active: boolean; suspended: boolean; resume_at: string | null; taste_description: string | null; version: number; image_id: string | null; image_url: string | null;
    }>(
      `SELECT p.id, p.name, p.slug, p.category_id, p.active, p.suspended, p.resume_at::text, p.taste_description, p.version, p.image_id,
              COALESCE(p.image_url, m.image_url, (CASE WHEN p.image_id IS NOT NULL THEN '/api/v1/media/' || p.image_id ELSE NULL END)) AS image_url
       FROM catalog_products p
       LEFT JOIN media_assets m ON m.id = p.image_id
       WHERE p.id = $1`,
      [productId]
    );
    if (!prodRes.rows[0]) return null;
    const p = prodRes.rows[0];

    const varRes = await this.pool.query<{ id: string; name: string; price: number }>(
      `SELECT v.id, v.name, COALESCE(vp.amount_vnd, 0)::bigint AS price
       FROM catalog_variants v
       LEFT JOIN variant_prices vp ON vp.variant_id = v.id
       WHERE v.product_id = $1 AND v.active = true
       ORDER BY v.id`,
      [productId]
    );

    const grpRes = await this.pool.query<{
      id: string; name: string; min_selections: number; max_selections: number; active: boolean;
    }>(
      `SELECT id, name, min_selections, max_selections, active
       FROM catalog_modifier_groups
       WHERE product_id = $1 AND active = true
       ORDER BY sort_order, id`,
      [productId]
    );

    const groupIds = grpRes.rows.map(g => g.id);
    let options: { id: string; group_id: string; name: string; surcharge: number; is_default: boolean; active: boolean }[] = [];
    if (groupIds.length > 0) {
      const optRes = await this.pool.query<{
        id: string; group_id: string; name: string; surcharge: number; is_default: boolean; active: boolean;
      }>(
        `SELECT o.id, o.group_id, o.name, COALESCE(mp.amount_vnd, 0)::bigint AS surcharge, o.is_default, o.active
         FROM catalog_modifier_options o
         LEFT JOIN modifier_prices mp ON mp.option_id = o.id
         WHERE o.group_id = ANY($1::text[]) AND o.active = true
         ORDER BY o.id`,
        [groupIds]
      );
      options = optRes.rows;
    }

    const modifierGroups = grpRes.rows.map(g => ({
      id: g.id,
      name: g.name,
      minSelections: g.min_selections,
      maxSelections: g.max_selections,
      options: options.filter(o => o.group_id === g.id).map(o => ({
        id: o.id,
        name: o.name,
        surcharge: Number(o.surcharge),
        isDefault: o.is_default,
        active: o.active,
      })),
    }));

    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      categoryId: p.category_id,
      active: p.active,
      suspended: p.suspended,
      resumeAt: p.resume_at,
      tasteDescription: p.taste_description,
      version: p.version,
      imageId: p.image_id,
      imageUrl: p.image_url,
      variants: varRes.rows.map(v => ({ id: v.id, name: v.name, price: Number(v.price) })),
      modifierGroups,
    };
  }

  /** Lists public menu items and categories with computed fromPrice and availability. */
  async listPublicMenu(filters: { q?: string; categoryId?: string; sort?: string; cursor?: string; limit: number }): Promise<object> {
    let orderBy = 'p.id ASC';
    if (filters.sort === 'price_asc') orderBy = 'from_price ASC, p.id ASC';
    else if (filters.sort === 'price_desc') orderBy = 'from_price DESC, p.id ASC';
    else if (filters.sort === 'name') orderBy = 'p.name ASC, p.id ASC';

    const result = await this.pool.query<{
      id: string; slug: string; name: string; category_id: string; image_id: string | null; taste_description: string | null;
      from_price: number; available: boolean; image_url: string | null;
    }>(
      `SELECT p.id, p.slug, p.name, p.category_id, p.image_id, p.taste_description,
              COALESCE(p.image_url, m.image_url, (CASE WHEN p.image_id IS NOT NULL THEN '/api/v1/media/' || p.image_id ELSE NULL END)) AS image_url,
              COALESCE(min_p.from_price, 0)::bigint AS from_price,
              (NOT p.suspended AND COALESCE(min_p.active_unsuspended_count, 0) > 0) AS available
       FROM catalog_products p
       JOIN catalog_categories c ON c.id = p.category_id AND c.active = true
       LEFT JOIN media_assets m ON m.id = p.image_id
       LEFT JOIN LATERAL (
         SELECT MIN(vp.amount_vnd) AS from_price,
                COUNT(CASE WHEN v.active AND NOT v.suspended THEN 1 END) AS active_unsuspended_count
         FROM catalog_variants v
         JOIN variant_prices vp ON vp.variant_id = v.id
         WHERE v.product_id = p.id AND v.active = true
       ) min_p ON true
       WHERE p.active = true
         AND ($1::text IS NULL OR strpos(lower(p.name), lower($1)) > 0 OR strpos(lower(COALESCE(p.taste_description, '')), lower($1)) > 0)
         AND ($2::text IS NULL OR p.category_id = $2)
         AND ($3::text IS NULL OR p.id > $3)
       ORDER BY ${orderBy} LIMIT $4`,
      [filters.q ?? null, filters.categoryId ?? null, filters.cursor ?? null, filters.limit + 1]
    );

    const categories = await this.pool.query<{ id: string; name: string }>(
      'SELECT id, name FROM catalog_categories WHERE active = true ORDER BY sort_order, name, id'
    );

    const page = result.rows.slice(0, filters.limit);
    return {
      items: page.map(p => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        categoryId: p.category_id,
        imageUrl: p.image_url,
        fromPrice: Number(p.from_price),
        available: p.available,
        tasteDescription: p.taste_description,
      })),
      categories: categories.rows.map(c => ({ id: c.id, name: c.name })),
      nextCursor: result.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** Reads a single public menu item by slug with all active variants and options. */
  async getPublicMenuItem(slug: string): Promise<object | null> {
    const prodRes = await this.pool.query<{
      id: string; name: string; image_id: string | null; image_url: string | null; suspended: boolean;
    }>(
      `SELECT p.id, p.name, p.image_id, p.suspended,
              COALESCE(p.image_url, m.image_url, (CASE WHEN p.image_id IS NOT NULL THEN '/api/v1/media/' || p.image_id ELSE NULL END)) AS image_url
       FROM catalog_products p
       LEFT JOIN media_assets m ON m.id = p.image_id
       WHERE p.slug = $1 AND p.active = true`,
      [slug]
    );
    if (!prodRes.rows[0]) return null;
    const p = prodRes.rows[0];

    const varRes = await this.pool.query<{ id: string; name: string; price: number; suspended: boolean }>(
      `SELECT v.id, v.name, COALESCE(vp.amount_vnd, 0)::bigint AS price, v.suspended
       FROM catalog_variants v
       JOIN variant_prices vp ON vp.variant_id = v.id
       WHERE v.product_id = $1 AND v.active = true
       ORDER BY vp.amount_vnd ASC, v.id`,
      [p.id]
    );

    const grpRes = await this.pool.query<{
      id: string; name: string; min_selections: number; max_selections: number;
    }>(
      `SELECT id, name, min_selections, max_selections
       FROM catalog_modifier_groups
       WHERE product_id = $1 AND active = true
       ORDER BY sort_order, id`,
      [p.id]
    );

    const groupIds = grpRes.rows.map(g => g.id);
    let options: { id: string; group_id: string; name: string; surcharge: number; is_default: boolean; suspended: boolean }[] = [];
    if (groupIds.length > 0) {
      const optRes = await this.pool.query<{
        id: string; group_id: string; name: string; surcharge: number; is_default: boolean; suspended: boolean;
      }>(
        `SELECT o.id, o.group_id, o.name, COALESCE(mp.amount_vnd, 0)::bigint AS surcharge, o.is_default, o.suspended
         FROM catalog_modifier_options o
         LEFT JOIN modifier_prices mp ON mp.option_id = o.id
         WHERE o.group_id = ANY($1::text[]) AND o.active = true
         ORDER BY o.id`,
        [groupIds]
      );
      options = optRes.rows;
    }

    return {
      id: p.id,
      name: p.name,
      imageUrl: p.image_url,
      variants: varRes.rows.map(v => ({
        id: v.id,
        name: v.name,
        price: Number(v.price),
        available: !p.suspended && !v.suspended,
      })),
      modifierGroups: grpRes.rows.map(g => ({
        id: g.id,
        name: g.name,
        minSelections: g.min_selections,
        maxSelections: g.max_selections,
        options: options.filter(o => o.group_id === g.id).map(o => ({
          id: o.id,
          name: o.name,
          surcharge: Number(o.surcharge),
          isDefault: o.is_default,
          available: !o.suspended,
        })),
      })),
    };
  }
}
