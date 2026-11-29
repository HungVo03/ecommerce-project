import { HttpException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AccessService } from '../access/access.service';
import { InventoryRepository } from './inventory.repository';

export interface IngredientInput {
  ingredientId: string | null;
  expectedVersion: number | null;
  name: string;
  unit: string;
  lowStockThreshold: string;
  supplierId: string | null;
  active?: boolean;
}

export interface SupplierInput {
  supplierId: string | null;
  expectedVersion: number | null;
  name: string;
  active: boolean;
}

export interface RecipeVersionInput {
  variantId: string;
  expectedActiveVersion: number;
  updateRecipeId?: string;
  effectiveAt: string;
  baseIngredients: { ingredientId: string; quantity: string }[];
  modifierDeltas: { optionId: string; ingredients: { ingredientId: string; quantity: string }[] }[];
}

export interface StockAdjustmentInput {
  ingredientId: string;
  expectedVersion: number;
  countedOnHand: string;
  reason: string;
  reference: string;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly access: AccessService,
    private readonly repository: InventoryRepository
  ) {}

  /** I01: Lists ingredients and suppliers. */
  async listIngredients(
    token: string,
    filters: { q?: string; supplierId?: string; active?: boolean; lowStockOnly?: boolean; cursor?: string; limit: number }
  ): Promise<object> {
    await this.access.requirePermission(token, 'inventory.read');
    return this.repository.listIngredients(filters);
  }

  /** I02: Saves or creates an ingredient. */
  async saveIngredient(token: string, csrf: string, input: IngredientInput, requestId: string, ip: string | undefined): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);
    const conflict = () => new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'inventory.write');

      if (input.supplierId) {
        const sup = await client.query('SELECT id FROM suppliers WHERE id=$1', [input.supplierId]);
        if (!sup.rowCount) throw invalid('Nhà cung cấp không tồn tại.');
      }

      let id = input.ingredientId;
      let version = 1;
      let before: object | null = null;

      if (id) {
        const old = await client.query<{ version: number; active: boolean }>(
          'SELECT * FROM ingredients WHERE id=$1 FOR UPDATE',
          [id]
        );
        if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw conflict();
        before = old.rows[0];
        version = input.expectedVersion! + 1;
        const nextActive = input.active !== undefined ? input.active : old.rows[0].active;
        await client.query(
          'UPDATE ingredients SET name=$2, unit=$3, low_stock_threshold=$4, supplier_id=$5, active=$6, version=$7 WHERE id=$1',
          [id, input.name, input.unit, input.lowStockThreshold, input.supplierId, nextActive, version]
        );
      } else {
        id = 'ing_' + randomBytes(8).toString('hex');
        const nextActive = input.active !== undefined ? input.active : true;
        await client.query(
          'INSERT INTO ingredients(id, name, unit, low_stock_threshold, supplier_id, on_hand, reserved, version, active) VALUES($1, $2, $3, $4, $5, 0, 0, 1, $6)',
          [id, input.name, input.unit, input.lowStockThreshold, input.supplierId, nextActive]
        );
      }

      const after = { id, version, name: input.name, unit: input.unit, lowStockThreshold: input.lowStockThreshold, supplierId: input.supplierId };
      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'ingredient.save', id, requestId, before, after, ip ?? null]
      );
      return { id, version };
    });
  }

  /** I03: Creates a new BOM recipe version. */
  async createRecipeVersion(token: string, csrf: string, input: RecipeVersionInput, requestId: string, ip: string | undefined): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'inventory.write');

      const variant = await client.query('SELECT id FROM catalog_variants WHERE id=$1', [input.variantId]);
      if (!variant.rowCount) throw invalid('Biến thể không tồn tại.');

      if (input.updateRecipeId) {
        // In-place update of an existing recipe version (no new version created).
        const existing = await client.query<{ version: number }>(
          'SELECT version FROM recipe_versions WHERE id=$1 AND variant_id=$2 FOR UPDATE',
          [input.updateRecipeId, input.variantId]
        );
        if (!existing.rowCount) throw invalid('Công thức cần cập nhật không tồn tại.');
        const recipeId = input.updateRecipeId;
        await client.query('UPDATE recipe_versions SET effective_at=$2 WHERE id=$1', [recipeId, input.effectiveAt]);
        await client.query('DELETE FROM recipe_ingredients WHERE recipe_id=$1', [recipeId]);
        await client.query('DELETE FROM recipe_modifier_ingredients WHERE recipe_id=$1', [recipeId]);
        for (const base of input.baseIngredients) {
          await client.query(
            'INSERT INTO recipe_ingredients(recipe_id, ingredient_id, quantity) VALUES($1, $2, $3)',
            [recipeId, base.ingredientId, base.quantity]
          );
        }
        for (const mod of input.modifierDeltas) {
          for (const ing of mod.ingredients) {
            await client.query(
              'INSERT INTO recipe_modifier_ingredients(recipe_id, option_id, ingredient_id, quantity_delta) VALUES($1, $2, $3, $4)',
              [recipeId, mod.optionId, ing.ingredientId, ing.quantity]
            );
          }
        }
        const updState = new Date(input.effectiveAt) <= new Date() ? 'ACTIVE' : 'SCHEDULED';
        await client.query(
          'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
          ['aud_' + randomBytes(16).toString('hex'), actorId, 'recipe.update', recipeId, requestId, null, { recipeId, version: existing.rows[0].version, state: updState }, ip ?? null]
        );
        return { recipeId, version: existing.rows[0].version, state: updState };
      }

      const latestVer = await client.query<{ version: number }>(
        'SELECT COALESCE(MAX(version), 0) AS version FROM recipe_versions WHERE variant_id=$1',
        [input.variantId]
      );
      const nextVersion = (latestVer.rows[0]?.version ?? 0) + 1;

      const recipeId = 'bom_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO recipe_versions(id, variant_id, version, effective_at) VALUES($1, $2, $3, $4)',
        [recipeId, input.variantId, nextVersion, input.effectiveAt]
      );

      for (const base of input.baseIngredients) {
        const qty = parseFloat(base.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw invalid('Định lượng nguyên liệu nền phải lớn hơn 0.');
        }
        await client.query(
          'INSERT INTO recipe_ingredients(recipe_id, ingredient_id, quantity) VALUES($1, $2, $3)',
          [recipeId, base.ingredientId, base.quantity]
        );
      }

      for (const mod of input.modifierDeltas) {
        if (!mod.optionId) continue;
        const optExists = await client.query('SELECT id FROM catalog_modifier_options WHERE id=$1', [mod.optionId]);
        if (!optExists.rowCount) {
          throw invalid(`Tùy chọn Topping "${mod.optionId}" không tồn tại trong thực đơn.`);
        }
        for (const ing of mod.ingredients) {
          await client.query(
            'INSERT INTO recipe_modifier_ingredients(recipe_id, option_id, ingredient_id, quantity_delta) VALUES($1, $2, $3, $4)',
            [recipeId, mod.optionId, ing.ingredientId, ing.quantity]
          );
        }
      }

      const state = new Date(input.effectiveAt) <= new Date() ? 'ACTIVE' : 'SCHEDULED';

      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'recipe.create', recipeId, requestId, null, { recipeId, version: nextVersion, state }, ip ?? null]
      );

      return {
        recipeId,
        version: nextVersion,
        state,
      };
    });
  }

  /** I04: Reads stock ledger movements and reservations. */
  async readStockLedger(token: string, filters: { ingredientId?: string; cursor?: string; limit: number }): Promise<object> {
    await this.access.requirePermission(token, 'inventory.read');
    return this.repository.readStockLedger(filters);
  }

  /** I05: Counts and adjusts on-hand stock. */
  async applyStockCount(
    token: string,
    csrf: string,
    key: string,
    input: StockAdjustmentInput,
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify(input)).digest('hex');

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'inventory.write');
      const scope = 'staff:' + actorId;
      const cmd = 'inventory.applyStockCount';

      const inserted = await client.query(
        'INSERT INTO idempotency_records(actor_scope, command_type, idempotency_key, request_hash) VALUES($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING request_hash',
        [scope, cmd, key, hash]
      );
      if (!inserted.rowCount) {
        const existing = await client.query<{ request_hash: string; response_body: object }>(
          'SELECT request_hash, response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',
          [scope, cmd, key]
        );
        if (existing.rows[0].request_hash !== hash) {
          throw new HttpException({ error: { code: 'IDEMPOTENCY_CONFLICT', message: 'Khóa đã dùng cho yêu cầu khác.' } }, 409);
        }
        return existing.rows[0].response_body;
      }

      const ingRes = await client.query<{ on_hand: string; reserved: string; version: number }>(
        'SELECT on_hand::text, reserved::text, version FROM ingredients WHERE id=$1 FOR UPDATE',
        [input.ingredientId]
      );
      if (!ingRes.rows[0] || ingRes.rows[0].version !== input.expectedVersion) {
        throw new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);
      }

      const currentOnHand = parseFloat(ingRes.rows[0].on_hand) || 0;
      const countedOnHand = Number(input.countedOnHand);
      if (!Number.isFinite(countedOnHand) || countedOnHand < 0) {
        throw new HttpException({ error: { code: 'VALIDATION_ERROR', message: 'Số lượng kiểm kê không hợp lệ.' } }, 400);
      }
      const reserved = parseFloat(ingRes.rows[0].reserved) || 0;
      const delta = countedOnHand - currentOnHand;
      const newVersion = ingRes.rows[0].version + 1;

      const movementId = 'mov_' + randomBytes(8).toString('hex');
      await client.query(
        'INSERT INTO stock_ledger_entries(id, ingredient_id, movement_type, quantity_delta, dedup_key, reason, reference, actor_id) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        [movementId, input.ingredientId, 'STOCK_COUNT', delta, key, input.reason, input.reference, actorId]
      );

      await client.query(
        'UPDATE ingredients SET on_hand=$2, version=$3 WHERE id=$1',
        [input.ingredientId, countedOnHand, newVersion]
      );

      const affectedOrderIds = countedOnHand < reserved
        ? await this.repository.findAffectedOpenOrdersForIngredient(client, input.ingredientId)
        : [];

      const available = (countedOnHand - reserved).toFixed(3);
      const result = {
        movementId,
        onHand: countedOnHand.toFixed(3),
        reserved: reserved.toFixed(3),
        available,
        affectedOrderIds,
        version: newVersion,
      };

      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'inventory.stockCount', input.ingredientId, requestId, ingRes.rows[0], result, ip ?? null]
      );

      await client.query(
        'UPDATE idempotency_records SET response_status=201, response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',
        [scope, cmd, key, result]
      );

      return result;
    });
  }

  /** I06: Saves or creates an inventory supplier. */
  async saveSupplier(token: string, csrf: string, input: SupplierInput, requestId: string, ip: string | undefined): Promise<object> {
    const conflict = () => new HttpException({ error: { code: 'VERSION_CONFLICT', message: 'Phiên bản không hợp lệ.' } }, 409);

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'inventory.write');

      let id = input.supplierId;
      let version = 1;
      let before: object | null = null;

      if (id) {
        const old = await client.query<{ version: number }>(
          'SELECT * FROM suppliers WHERE id=$1 FOR UPDATE',
          [id]
        );
        if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw conflict();
        before = old.rows[0];
        version = input.expectedVersion! + 1;
        await client.query('UPDATE suppliers SET name=$2, active=$3, version=$4 WHERE id=$1', [id, input.name, input.active, version]);
      } else {
        id = 'sup_' + randomBytes(8).toString('hex');
        await client.query('INSERT INTO suppliers(id, name, active, version) VALUES($1, $2, $3, 1)', [id, input.name, input.active]);
      }

      const after = { id, version, name: input.name, active: input.active };
      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'supplier.save', id, requestId, before, after, ip ?? null]
      );
      return { id, version };
    });
  }

  /** I07: Lists recipe versions for a variant. */
  async listRecipeVersions(token: string, variantId: string): Promise<object> {
    await this.access.requirePermission(token, 'inventory.read');
    return this.repository.listRecipeVersions(variantId);
  }

  /** I07-all: Lists all recipe versions across all variants. */
  async listAllRecipes(token: string): Promise<object> {
    await this.access.requirePermission(token, 'inventory.read');
    return this.repository.listAllRecipes();
  }

  /** I03-update: Updates an existing BOM recipe version in-place. */
  async updateRecipeVersion(
    token: string,
    csrf: string,
    recipeId: string,
    input: {
      effectiveAt: string;
      baseIngredients: { ingredientId: string; quantity: string }[];
      modifierDeltas: { optionId: string; ingredients: { ingredientId: string; quantity: string }[] }[];
    },
    requestId: string,
    ip: string | undefined
  ): Promise<object> {
    const invalid = (message: string) => new HttpException({ error: { code: 'VALIDATION_ERROR', message } }, 400);

    return this.repository.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client, token, csrf, 'inventory.write');

      const existing = await client.query<{ id: string; variant_id: string; version: number }>(
        'SELECT id, variant_id, version FROM recipe_versions WHERE id=$1 FOR UPDATE',
        [recipeId]
      );
      if (!existing.rows[0]) {
        throw new HttpException({ error: { code: 'NOT_FOUND', message: 'Không tìm thấy công thức BOM cần cập nhật.' } }, 404);
      }
      if (!input.baseIngredients.length) {
        throw invalid('Công thức BOM phải có ít nhất 1 nguyên liệu nền.');
      }

      await client.query('UPDATE recipe_versions SET effective_at=$2 WHERE id=$1', [recipeId, input.effectiveAt]);
      await client.query('DELETE FROM recipe_ingredients WHERE recipe_id=$1', [recipeId]);
      await client.query('DELETE FROM recipe_modifier_ingredients WHERE recipe_id=$1', [recipeId]);

      for (const base of input.baseIngredients) {
        const qty = parseFloat(base.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw invalid('Định lượng nguyên liệu nền phải lớn hơn 0.');
        }
        await client.query(
          'INSERT INTO recipe_ingredients(recipe_id, ingredient_id, quantity) VALUES($1, $2, $3)',
          [recipeId, base.ingredientId, base.quantity]
        );
      }

      for (const mod of input.modifierDeltas) {
        if (!mod.optionId) continue;
        const optExists = await client.query('SELECT id FROM catalog_modifier_options WHERE id=$1', [mod.optionId]);
        if (!optExists.rowCount) {
          throw invalid(`Tùy chọn Topping "${mod.optionId}" không tồn tại trong thực đơn.`);
        }
        for (const ing of mod.ingredients) {
          await client.query(
            'INSERT INTO recipe_modifier_ingredients(recipe_id, option_id, ingredient_id, quantity_delta) VALUES($1, $2, $3, $4)',
            [recipeId, mod.optionId, ing.ingredientId, ing.quantity]
          );
        }
      }

      const state = new Date(input.effectiveAt) <= new Date() ? 'ACTIVE' : 'SCHEDULED';
      await client.query(
        'INSERT INTO audit_entries(id, actor_id, action, resource_id, request_id, before_data, after_data, ip_address) VALUES($1, $2, $3, $4, $5, $6, $7, $8)',
        ['aud_' + randomBytes(16).toString('hex'), actorId, 'recipe.update', recipeId, requestId, existing.rows[0], { recipeId, effectiveAt: input.effectiveAt, state }, ip ?? null]
      );

      return {
        recipeId,
        version: existing.rows[0].version,
        state,
      };
    });
  }
}
