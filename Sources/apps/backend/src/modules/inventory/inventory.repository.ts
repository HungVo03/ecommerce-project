import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { getDatabasePool } from '../../platform/database';

@Injectable()
export class InventoryRepository implements OnModuleDestroy {
  private readonly pool = getDatabasePool();

  async onModuleDestroy(): Promise<void> {}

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

  /** I01: Lists ingredients and active suppliers. */
  async listIngredients(filters: {
    q?: string;
    supplierId?: string;
    active?: boolean;
    lowStockOnly?: boolean;
    cursor?: string;
    limit: number;
  }): Promise<object> {
    const res = await this.pool.query<{
      id: string;
      name: string;
      unit: string;
      low_stock_threshold: string;
      on_hand: string;
      reserved: string;
      supplier_id: string | null;
      active: boolean;
      version: number;
    }>(
      `SELECT id, name, unit, low_stock_threshold::text, on_hand::text, reserved::text, supplier_id, active, version
       FROM ingredients
       WHERE ($1::text IS NULL OR strpos(lower(name), lower($1)) > 0)
         AND ($2::text IS NULL OR supplier_id = $2)
         AND ($3::boolean IS NULL OR active = $3)
         AND ($4::boolean IS FALSE OR on_hand <= low_stock_threshold)
         AND ($5::text IS NULL OR id > $5)
       ORDER BY id ASC LIMIT $6`,
      [filters.q ?? null, filters.supplierId ?? null, filters.active ?? null, filters.lowStockOnly ?? false, filters.cursor ?? null, filters.limit + 1]
    );

    const supRes = await this.pool.query<{ id: string; name: string; active: boolean; version: number }>(
      'SELECT id, name, active, version FROM suppliers ORDER BY name ASC'
    );

    const page = res.rows.slice(0, filters.limit);
    const items = page.map(r => {
      const onHandNum = parseFloat(r.on_hand) || 0;
      const reservedNum = parseFloat(r.reserved) || 0;
      return {
        id: r.id,
        name: r.name,
        unit: r.unit,
        lowStockThreshold: r.low_stock_threshold,
        onHand: r.on_hand,
        reserved: r.reserved,
        available: (onHandNum - reservedNum).toFixed(3),
        supplierId: r.supplier_id,
        active: r.active,
        version: r.version,
      };
    });

    return {
      items,
      suppliers: supRes.rows,
      nextCursor: res.rows.length > filters.limit ? page[page.length - 1].id : null,
    };
  }

  /** Finds open orders holding stock reservations on the given ingredient. */
  async findAffectedOpenOrdersForIngredient(client: PoolClient, ingredientId: string): Promise<string[]> {
    const res = await client.query<{ order_id: string }>(
      `SELECT DISTINCT o.id AS order_id
       FROM orders o
       JOIN order_units u ON u.order_id = o.id
       JOIN stock_reservations sr ON sr.order_unit_id = u.id
       WHERE sr.ingredient_id = $1
         AND sr.status = 'HELD'
         AND o.status NOT IN ('COMPLETED', 'CANCELLED')
       ORDER BY o.id ASC`,
      [ingredientId]
    );
    return res.rows.map(r => r.order_id);
  }

  /** I04: Reads stock levels, ledger movements and reservations. */
  async readStockLedger(filters: { ingredientId?: string; cursor?: string; limit: number }): Promise<object> {
    const stockRes = await this.pool.query<{
      id: string;
      unit: string;
      on_hand: string;
      reserved: string;
      version: number;
    }>(
      `SELECT id, unit, on_hand::text, reserved::text, version
       FROM ingredients
       WHERE ($1::text IS NULL OR id = $1)
         AND ($2::text IS NULL OR id > $2)
       ORDER BY id ASC LIMIT $3`,
      [filters.ingredientId ?? null, filters.cursor ?? null, filters.limit]
    );

    const items = stockRes.rows.map(r => {
      const onHandNum = parseFloat(r.on_hand) || 0;
      const reservedNum = parseFloat(r.reserved) || 0;
      return {
        ingredientId: r.id,
        unit: r.unit,
        onHand: r.on_hand,
        reserved: r.reserved,
        available: (onHandNum - reservedNum).toFixed(3),
        version: r.version,
        affectedOrderCount: 0,
      };
    });

    const movLimit = Math.min(Math.max(filters.limit || 50, 1), 200);
    const movRes = await this.pool.query<{
      id: string;
      movement_type: string;
      ingredient_id: string;
      ingredient_name: string;
      unit: string;
      quantity_delta: string;
      order_unit_id: string | null;
      reason: string | null;
      reference: string | null;
      actor_id: string | null;
      occurred_at: string;
    }>(
      `SELECT l.id, l.movement_type, l.ingredient_id, i.name AS ingredient_name, i.unit,
              l.quantity_delta::text, l.order_unit_id, l.reason, l.reference, l.actor_id, l.occurred_at
       FROM stock_ledger_entries l
       JOIN ingredients i ON i.id = l.ingredient_id
       WHERE ($1::text IS NULL OR l.ingredient_id = $1)
       ORDER BY l.occurred_at DESC, l.id DESC LIMIT $2`,
      [filters.ingredientId ?? null, movLimit]
    );

    const movements = movRes.rows.map(m => ({
      id: m.id,
      kind: m.movement_type,
      ingredientId: m.ingredient_id,
      ingredientName: m.ingredient_name,
      unit: m.unit,
      quantity: m.quantity_delta,
      orderId: m.order_unit_id,
      reason: m.reason ?? '',
      reference: m.reference ?? '',
      actorId: m.actor_id ?? '',
      createdAt: m.occurred_at,
    }));

    const resvRes = await this.pool.query<{
      order_unit_id: string;
      ingredient_id: string;
      quantity: string;
      status: string;
    }>(
      `SELECT order_unit_id, ingredient_id, quantity::text, status
       FROM stock_reservations
       WHERE ($1::text IS NULL OR ingredient_id = $1) AND status = 'HELD'
       LIMIT 50`,
      [filters.ingredientId ?? null]
    );

    const reservations = resvRes.rows.map(r => ({
      orderUnitId: r.order_unit_id,
      ingredientId: r.ingredient_id,
      quantity: r.quantity,
      state: r.status,
    }));

    return {
      items,
      movements,
      reservations,
    };
  }

  /** Hydrates recipe versions with base ingredients, modifier deltas, and derived state. */
  private async hydrateRecipes(
    recRows: {
      id: string;
      variant_id: string;
      product_name: string;
      variant_name: string;
      version: number;
      effective_at: Date;
    }[]
  ): Promise<{ items: object[] }> {
    const recipeIds = recRows.map(r => r.id);
    let baseIngredients: {
      recipe_id: string;
      ingredient_id: string;
      ingredient_name: string;
      unit: string;
      quantity: string;
    }[] = [];
    let modifierDeltas: {
      recipe_id: string;
      option_id: string;
      option_name: string;
      ingredient_id: string;
      ingredient_name: string;
      unit: string;
      quantity_delta: string;
    }[] = [];

    if (recipeIds.length > 0) {
      const baseRes = await this.pool.query<{
        recipe_id: string;
        ingredient_id: string;
        ingredient_name: string;
        unit: string;
        quantity: string;
      }>(
        `SELECT ri.recipe_id, ri.ingredient_id, i.name AS ingredient_name, i.unit, ri.quantity::text
         FROM recipe_ingredients ri
         JOIN ingredients i ON i.id = ri.ingredient_id
         WHERE ri.recipe_id = ANY($1::text[])`,
        [recipeIds]
      );
      baseIngredients = baseRes.rows;

      const modRes = await this.pool.query<{
        recipe_id: string;
        option_id: string;
        option_name: string;
        ingredient_id: string;
        ingredient_name: string;
        unit: string;
        quantity_delta: string;
      }>(
        `SELECT rmi.recipe_id, rmi.option_id, COALESCE(mo.name, rmi.option_id) AS option_name,
                rmi.ingredient_id, i.name AS ingredient_name, i.unit, rmi.quantity_delta::text
         FROM recipe_modifier_ingredients rmi
         JOIN ingredients i ON i.id = rmi.ingredient_id
         LEFT JOIN catalog_modifier_options mo ON mo.id = rmi.option_id
         WHERE rmi.recipe_id = ANY($1::text[])`,
        [recipeIds]
      );
      modifierDeltas = modRes.rows;
    }

    const now = new Date();
    // Track highest effective version per variant so superseded versions are ARCHIVED
    const activeByVariant = new Map<string, number>();
    for (const r of recRows) {
      if (new Date(r.effective_at) <= now) {
        const cur = activeByVariant.get(r.variant_id) ?? 0;
        if (r.version > cur) activeByVariant.set(r.variant_id, r.version);
      }
    }

    const items = recRows.map(r => {
      const isEffective = new Date(r.effective_at) <= now;
      const activeVer = activeByVariant.get(r.variant_id);
      const state = !isEffective ? 'SCHEDULED' : activeVer === r.version ? 'ACTIVE' : 'ARCHIVED';
      return {
        recipeId: r.id,
        variantId: r.variant_id,
        productName: r.product_name,
        variantName: r.variant_name,
        version: r.version,
        state,
        effectiveAt: r.effective_at,
        baseIngredients: baseIngredients
          .filter(b => b.recipe_id === r.id)
          .map(b => ({
            ingredientId: b.ingredient_id,
            ingredientName: b.ingredient_name,
            unit: b.unit,
            quantity: b.quantity,
          })),
        modifierDeltas: modifierDeltas
          .filter(m => m.recipe_id === r.id)
          .map(m => ({
            optionId: m.option_id,
            optionName: m.option_name,
            ingredientId: m.ingredient_id,
            ingredientName: m.ingredient_name,
            unit: m.unit,
            quantity: m.quantity_delta,
          })),
        estimatedUnitCost: 0,
      };
    });

    return { items };
  }

  /** I07: Lists recipe versions for a catalog variant. */
  async listRecipeVersions(variantId: string): Promise<object> {
    const recRes = await this.pool.query<{
      id: string;
      variant_id: string;
      product_name: string;
      variant_name: string;
      version: number;
      effective_at: Date;
    }>(
      `SELECT rv.id, rv.variant_id, COALESCE(cp.name, 'Sản phẩm') AS product_name,
              COALESCE(cv.name, rv.variant_id) AS variant_name, rv.version, rv.effective_at
       FROM recipe_versions rv
       LEFT JOIN catalog_variants cv ON cv.id = rv.variant_id
       LEFT JOIN catalog_products cp ON cp.id = cv.product_id
       WHERE rv.variant_id = $1
       ORDER BY rv.version DESC`,
      [variantId]
    );
    return this.hydrateRecipes(recRes.rows);
  }

  /** I07-all: Lists all recipe versions across all catalog variants, plus available variants and modifier options. */
  async listAllRecipes(): Promise<object> {
    const recRes = await this.pool.query<{
      id: string;
      variant_id: string;
      product_name: string;
      variant_name: string;
      version: number;
      effective_at: Date;
    }>(
      `SELECT rv.id, rv.variant_id, COALESCE(cp.name, 'Sản phẩm') AS product_name,
              COALESCE(cv.name, rv.variant_id) AS variant_name, rv.version, rv.effective_at
       FROM recipe_versions rv
       LEFT JOIN catalog_variants cv ON cv.id = rv.variant_id
       LEFT JOIN catalog_products cp ON cp.id = cv.product_id
       ORDER BY cp.name ASC, cv.name ASC, rv.version DESC
       LIMIT 200`
    );
    const hydrated = await this.hydrateRecipes(recRes.rows);

    const varRes = await this.pool.query<{
      variant_id: string;
      variant_name: string;
      product_id: string;
      product_name: string;
    }>(
      `SELECT cv.id AS variant_id, cv.name AS variant_name, cp.id AS product_id, cp.name AS product_name
       FROM catalog_variants cv
       JOIN catalog_products cp ON cp.id = cv.product_id
       WHERE cv.active = true AND cp.active = true
       ORDER BY cp.name ASC, cv.name ASC`
    );

    const optRes = await this.pool.query<{
      option_id: string;
      option_name: string;
      group_name: string;
    }>(
      `SELECT mo.id AS option_id, mo.name AS option_name, mg.name AS group_name
       FROM catalog_modifier_options mo
       JOIN catalog_modifier_groups mg ON mg.id = mo.group_id
       WHERE mo.active = true AND mg.active = true
       ORDER BY mg.name ASC, mo.name ASC`
    );

    return {
      ...hydrated,
      variants: varRes.rows.map(v => ({
        variantId: v.variant_id,
        variantName: v.variant_name,
        productId: v.product_id,
        productName: v.product_name,
      })),
      modifierOptions: optRes.rows.map(o => ({
        optionId: o.option_id,
        optionName: o.option_name,
        groupName: o.group_name,
      })),
    };
  }
}
