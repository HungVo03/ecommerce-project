import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../modules/access/access.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';
import { PricingService } from '../modules/pricing/pricing.service';

export type ProductInput = {productId:string|null;expectedVersion:number|null;name:string;slug:string;categoryId:string;active:boolean;imageId:string|null;imageUrl?:string|null;variants:{id:string;name:string;price:number}[]};

@Injectable()
export class SaveProductWorkflow {
  constructor(private readonly access:AccessService, private readonly catalog:CatalogRepository, private readonly pricing:PricingService) {}

  /** Saves catalog, variant prices and audit together, preserving archived variant IDs. */
  async execute(token:string,csrf:string,input:ProductInput,requestId:string,ip:string|undefined):Promise<object> {
    const invalid = (message:string) => new HttpException({error:{code:'VALIDATION_ERROR',message}},400);
    const conflict = () => new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}},409);
    try {
      const res = await this.catalog.transaction(async client => {
        const actorId = await this.access.authorizeWrite(client,token,csrf,'catalog.write');
        const category = await client.query('SELECT id FROM catalog_categories WHERE id=$1',[input.categoryId]);
        if (!category.rowCount) throw invalid('Danh mục không tồn tại.');
        let resolvedImageUrl = input.imageUrl ?? null;
        if (input.imageId) {
          const media = await client.query<{ id: string; image_url: string | null }>("SELECT id, image_url FROM media_assets WHERE id=$1 AND status='READY'",[input.imageId]);
          if (!media.rowCount) throw invalid('Ảnh không hợp lệ hoặc chưa sẵn sàng.');
          if (!resolvedImageUrl && media.rows[0]?.image_url) {
            resolvedImageUrl = media.rows[0].image_url;
          }
        }
        let id = input.productId; let version = 1; let before:object|null = null;
        if (id) {
          const old = await client.query('SELECT id,name,slug,category_id,active,image_id,image_url,version FROM catalog_products WHERE id=$1 FOR UPDATE',[id]);
          if (!old.rows[0] || old.rows[0].version !== input.expectedVersion) throw conflict();
          before = old.rows[0]; version = input.expectedVersion! + 1;
          await client.query('UPDATE catalog_products SET name=$2,slug=$3,category_id=$4,active=$5,image_id=$6,version=$7,image_url=$8 WHERE id=$1',
            [id,input.name,input.slug,input.categoryId,input.active,input.imageId,version,resolvedImageUrl]);
        } else {
          id = 'prd_'+randomBytes(16).toString('hex');
          await client.query('INSERT INTO catalog_products(id,name,slug,category_id,active,image_id,image_url) VALUES($1,$2,$3,$4,$5,$6,$7)',
            [id,input.name,input.slug,input.categoryId,input.active,input.imageId,resolvedImageUrl]);
        }
        const existing = await client.query<{id:string;product_id:string}>('SELECT id,product_id FROM catalog_variants WHERE id=ANY($1::text[])',[input.variants.map(v=>v.id)]);
        if (existing.rows.some(row=>row.product_id !== id)) throw invalid('Biến thể thuộc món khác.');
        await client.query('UPDATE catalog_variants SET active=false,version=version+1 WHERE product_id=$1 AND NOT(id=ANY($2::text[])) AND active', [id,input.variants.map(v=>v.id)]);
        for (const variant of input.variants) {
          const saved = await client.query(`INSERT INTO catalog_variants(id,product_id,name) VALUES($1,$2,$3)
            ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,active=true,version=catalog_variants.version+1
            WHERE catalog_variants.product_id=EXCLUDED.product_id RETURNING id`,[variant.id,id,variant.name]);
          if (!saved.rowCount) throw invalid('Biến thể thuộc món khác.');
          await this.pricing.saveVariantPrice(client,variant.id,variant.price);
        }
        const after = {id,version,name:input.name,slug:input.slug,categoryId:input.categoryId,active:input.active,imageId:input.imageId,imageUrl:resolvedImageUrl,variants:input.variants};
        await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
          ['aud_'+randomBytes(16).toString('hex'),actorId,'catalog.save',id,requestId,before,after,ip ?? null]);
        return {id,version};
      });
      this.catalog.notifyInvalidate();
      return res;
    } catch (error) {
      if ((error as {code?:string}).code === '23505') throw invalid('Slug hoặc biến thể đã tồn tại.');
      throw error;
    }
  }
}
