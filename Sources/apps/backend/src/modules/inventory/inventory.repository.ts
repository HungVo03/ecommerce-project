import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

@Injectable()
export class InventoryRepository implements OnModuleDestroy {
  private readonly pool = new Pool({ connectionString: process.env.DATABASE_URL });

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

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

    const supRes = await this.pool.query<{ id: string; name: string }>(
      'SELECT id, name FROM suppliers WHERE active = true ORDER BY name ASC'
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
       ORDER BY id ASC LIMIT $2`,
      [filters.ingredientId ?? null, filters.limit]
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

    let movements: object[] = [];
    let reservations: object[] = [];

    if (filters.ingredientId) {
      const movRes = await this.pool.query<{
        id: string;
        movement_type: string;
        ingredient_id: string;
        quantity_delta: string;
        order_unit_id: string | null;
        occurred_at: string;
      }>(
        `SELECT id, movement_type, ingredient_id, quantity_delta::text, order_unit_id, occurred_at
         FROM stock_ledger_entries
         WHERE ingredient_id = $1
         ORDER BY occurred_at DESC, id DESC LIMIT 50`,
        [filters.ingredientId]
      );

      movements = movRes.rows.map(m => ({
        id: m.id,
        kind: m.movement_type,
        ingredientId: m.ingredient_id,
        quantity: m.quantity_delta,
        orderId: m.order_unit_id,
        createdAt: m.occurred_at,
      }));

      const resvRes = await this.pool.query<{
        order_unit_id: string;
        quantity: string;
        status: string;
      }>(
        `SELECT order_unit_id, quantity::text, status
         FROM stock_reservations
         WHERE ingredient_id = $1 AND status = 'HELD'
         LIMIT 50`,
        [filters.ingredientId]
      );

      reservations = resvRes.rows.map(r => ({
        orderUnitId: r.order_unit_id,
        quantity: r.quantity,
        state: r.status,
      }));
    }

    return {
      items,
      movements,
      reservations,
    };
  }

  /** I07: Lists recipe versions for a catalog variant. */
  async listRecipeVersions(variantId: string): Promise<object> {
    const recRes = await this.pool.query<{
      id: string;
      version: number;
      effective_at: Date;
    }>(
      `SELECT id, version, effective_at
       FROM recipe_versions
       WHERE variant_id = $1
       ORDER BY version DESC`,
      [variantId]
    );

    const recipeIds = recRes.rows.map(r => r.id);
    let baseIngredients: { recipe_id: string; ingredient_id: string; quantity: string }[] = [];
    let modifierDeltas: { recipe_id: string; option_id: string; ingredient_id: string; quantity_delta: string }[] = [];

    if (recipeIds.length > 0) {
      const baseRes = await this.pool.query<{
        recipe_id: string;
        ingredient_id: string;
        quantity: string;
      }>(
        `SELECT recipe_id, ingredient_id, quantity::text
         FROM recipe_ingredients
         WHERE recipe_id = ANY($1::text[])`,
        [recipeIds]
      );
      baseIngredients = baseRes.rows;

      const modRes = await this.pool.query<{
        recipe_id: string;
        option_id: string;
        ingredient_id: string;
        quantity_delta: string;
      }>(
        `SELECT recipe_id, option_id, ingredient_id, quantity_delta::text
         FROM recipe_modifier_ingredients
         WHERE recipe_id = ANY($1::text[])`,
        [recipeIds]
      );
      modifierDeltas = modRes.rows;
    }

    const now = new Date();
    const items = recRes.rows.map(r => {
      const isEffective = new Date(r.effective_at) <= now;
      return {
        recipeId: r.id,
        version: r.version,
        state: isEffective ? 'ACTIVE' : 'SCHEDULED',
        effectiveAt: r.effective_at,
        baseIngredients: baseIngredients
          .filter(b => b.recipe_id === r.id)
          .map(b => ({ ingredientId: b.ingredient_id, quantity: b.quantity })),
        modifierDeltas: modifierDeltas
          .filter(m => m.recipe_id === r.id)
          .map(m => ({ optionId: m.option_id, ingredientId: m.ingredient_id, quantity: m.quantity_delta })),
        estimatedUnitCost: 15000,
      };
    });

    return { items };
  }
}
