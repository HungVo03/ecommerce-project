import { HttpException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { AccessService } from '../modules/access/access.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';
import { PricingService } from '../modules/pricing/pricing.service';

export type ModifierInput = {expectedVersion:number; groups:{id:string;name:string;minSelections:number;maxSelections:number;options:{id:string;name:string;surcharge:number;isDefault:boolean;active:boolean}[]}[]};

@Injectable()
export class SaveModifiersWorkflow {
  constructor(private readonly access:AccessService,private readonly catalog:CatalogRepository,private readonly pricing:PricingService) {}

  /** Replaces the active modifier configuration and stores option prices in one transaction. */
  async execute(token:string,csrf:string,productId:string,input:ModifierInput,requestId:string,ip:string|undefined):Promise<object> {
    const invalid = () => new HttpException({error:{code:'VALIDATION_ERROR',message:'Tùy chọn thuộc món hoặc nhóm khác.'}},400);
    const res = await this.catalog.transaction(async client => {
      const actor = await this.access.authorizeWrite(client,token,csrf,'catalog.write');
      const product = await client.query<{version:number}>('SELECT version FROM catalog_products WHERE id=$1 FOR UPDATE',[productId]);
      if (!product.rows[0] || product.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}},409);
      const version = product.rows[0].version+1;
      await client.query('UPDATE catalog_modifier_groups SET active=false WHERE product_id=$1',[productId]);
      for (const [index,group] of input.groups.entries()) {
        const saved = await client.query(`INSERT INTO catalog_modifier_groups(id,product_id,name,min_selections,max_selections,sort_order)
          VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,min_selections=EXCLUDED.min_selections,
          max_selections=EXCLUDED.max_selections,sort_order=EXCLUDED.sort_order,active=true
          WHERE catalog_modifier_groups.product_id=EXCLUDED.product_id RETURNING id`,
          [group.id,productId,group.name,group.minSelections,group.maxSelections,index]);
        if (!saved.rowCount) throw invalid();
        await client.query('UPDATE catalog_modifier_options SET active=false WHERE group_id=$1',[group.id]);
        for (const option of group.options) {
          const savedOption = await client.query(`INSERT INTO catalog_modifier_options(id,group_id,name,is_default,active) VALUES($1,$2,$3,$4,$5)
            ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,is_default=EXCLUDED.is_default,active=EXCLUDED.active
            WHERE catalog_modifier_options.group_id=EXCLUDED.group_id RETURNING id`,[option.id,group.id,option.name,option.isDefault,option.active]);
          if (!savedOption.rowCount) throw invalid();
          await this.pricing.saveModifierPrice(client,option.id,option.surcharge);
        }
      }
      await client.query('UPDATE catalog_products SET version=$2 WHERE id=$1',[productId,version]);
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'),actor,'catalog.modifiers.save',productId,requestId,{version:input.expectedVersion},{version,groups:input.groups},ip ?? null]);
      return {id:productId,version};
    });
    this.catalog.notifyInvalidate();
    return res;
  }
}
