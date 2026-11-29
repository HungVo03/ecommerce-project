import { HttpException, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { AccessService } from '../modules/access/access.service';
import { CatalogRepository } from '../modules/catalog/catalog.repository';

export type AvailabilityInput = {command:'SUSPEND'|'RESUME';targetType:'PRODUCT'|'VARIANT'|'OPTION';targetId:string;expectedVersion:number;reason:string;resumeAt:string|null};

@Injectable()
export class ChangeAvailabilityWorkflow {
  constructor(private readonly access:AccessService,private readonly catalog:CatalogRepository) {}

  /** Applies a deduplicated availability command and returns affected live orders. */
  async execute(token:string,csrf:string,key:string,input:AvailabilityInput,requestId:string,ip:string|undefined):Promise<object> {
    const hash = createHash('sha256').update(JSON.stringify({command:input.command,targetType:input.targetType,targetId:input.targetId,expectedVersion:input.expectedVersion,reason:input.reason,resumeAt:input.resumeAt})).digest('hex');
    const res = await this.catalog.transaction(async client => {
      const actorId = await this.access.authorizeWrite(client,token,csrf,'catalog.write');
      const scope = 'staff:'+actorId; const command = 'catalog.changeAvailability';
      const inserted = await client.query(`INSERT INTO idempotency_records(actor_scope,command_type,idempotency_key,request_hash)
        VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING request_hash`,[scope,command,key,hash]);
      if (!inserted.rowCount) {
        const existing = await client.query<{request_hash:string;response_body:object}>(
          'SELECT request_hash,response_body FROM idempotency_records WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3 FOR UPDATE',[scope,command,key]);
        if (existing.rows[0].request_hash !== hash) throw new HttpException({error:{code:'IDEMPOTENCY_CONFLICT',message:'Khóa đã dùng cho yêu cầu khác.'}},409);
        return existing.rows[0].response_body;
      }
      const table = {PRODUCT:'catalog_products',VARIANT:'catalog_variants',OPTION:'catalog_modifier_options'}[input.targetType];
      const target = await client.query<{version:number;suspended:boolean}>(`SELECT version,suspended FROM ${table} WHERE id=$1 FOR UPDATE`,[input.targetId]);
      if (!target.rows[0] || target.rows[0].version !== input.expectedVersion) throw new HttpException({error:{code:'VERSION_CONFLICT',message:'Phiên bản không hợp lệ.'}},409);
      const version = input.expectedVersion+1; const suspended = input.command === 'SUSPEND';
      await client.query(`UPDATE ${table} SET suspended=$2,resume_at=$3,version=$4,resume_requested_by=$5 WHERE id=$1`,[input.targetId,suspended,input.resumeAt,version,input.resumeAt ? actorId : null]);
      const condition = {PRODUCT:'u.product_id=$1',VARIANT:'u.variant_id=$1',OPTION:'EXISTS (SELECT 1 FROM order_unit_options o WHERE o.unit_id=u.id AND o.option_id=$1)'}[input.targetType];
      const affected = suspended ? await client.query<{order_id:string}>(`SELECT DISTINCT u.order_id FROM order_units u JOIN orders o ON o.id=u.order_id
        WHERE ${condition} AND o.status NOT IN ('CANCELLED','COMPLETED') AND u.status NOT IN ('CANCELLED','COMPLETED') ORDER BY u.order_id`,[input.targetId]) : {rows:[]};
      const result = {targetId:input.targetId,suspended,version,affectedOrderIds:affected.rows.map(r=>r.order_id)};
      await client.query('INSERT INTO audit_entries(id,actor_id,action,resource_id,request_id,before_data,after_data,ip_address) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        ['aud_'+randomBytes(16).toString('hex'),actorId,'catalog.availability',input.targetId,requestId,target.rows[0],{...result,reason:input.reason,resumeAt:input.resumeAt},ip ?? null]);
      await client.query('UPDATE idempotency_records SET response_status=200,response_body=$4 WHERE actor_scope=$1 AND command_type=$2 AND idempotency_key=$3',[scope,command,key,result]);
      return result;
    });
    this.catalog.notifyInvalidate();
    return res;
  }
}
