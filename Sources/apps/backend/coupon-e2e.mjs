import EmbeddedPostgres from 'embedded-postgres';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { hash } from 'argon2';
import assert from 'node:assert/strict';
const dir = await mkdtemp(join(tmpdir(), 'coupon-e2e-'));
const pg = new EmbeddedPostgres({ databaseDir: join(dir, 'db'), user: 'postgres', password: 'test-local-only', port: 55467, persistent: true, autoRehydrateSymlinks: true, initdbFlags: ['--encoding=UTF8','--locale=C'], onLog: () => {} });
let client, api;
try {
  await pg.initialise();
  await pg.start();
  client = pg.getPgClient();
  await client.connect();
  for (const f of ['001-access.sql','002-staff-management.sql','003-store-settings.sql','004-audit-ip.sql','005-catalog.sql','006-p0-core.sql','007-availability.sql','008-availability-scheduler.sql','009-promotions-rule-engine.sql','010-performance-indexes.sql','011-google-drive-media.sql','012-account.sql','013-role-management.sql']) await client.query(await readFile(new URL('../../database/'+f, import.meta.url),'utf8'));
  await client.query('INSERT INTO "Account"(id,username,display_name,password_hash,role,permissions) VALUES($1,$2,$3,$4,\'manager\',$5)', ['admin','admin_test','Test',await hash('test-password'),['pos.sell','pricing.manage','staff.manage','cash.manage']]);
  const hours=Array.from({length:7},(_,dayOfWeek)=>({dayOfWeek,opensAt:'00:00',closesAt:'23:59'}));
  await client.query("INSERT INTO store_settings(id,display_name,time_zone,pickup_enabled,delivery_enabled,hotline,delivery_fee_vnd,delivery_radius_km,overload_order_limit,hours) VALUES('store_test','Test','Asia/Ho_Chi_Minh',true,true,'0900000000',15000,5,30,$1)",[JSON.stringify(hours)]);
  await client.query("INSERT INTO catalog_categories(id,name) VALUES('cat','Tea'); INSERT INTO catalog_products(id,name,category_id,slug) VALUES('product','Tea','cat','test-tea'); INSERT INTO catalog_variants(id,product_id,name) VALUES('variant','product','M'); INSERT INTO variant_prices(variant_id,amount_vnd) VALUES('variant',100000)");
  const backendDir = fileURLToPath(new URL('.', import.meta.url));
  const apiPath = fileURLToPath(new URL('dist/api.js', import.meta.url));
  api=spawn(process.execPath,[apiPath],{cwd:backendDir,env:{...process.env,DATABASE_URL:'postgres://postgres:test-local-only@127.0.0.1:55467/postgres',STORE_ID:'store_test',MFA_ENCRYPTION_KEY:'00'.repeat(32),PORT:'55468'},stdio:['ignore','ignore','inherit']});
  const base='http://127.0.0.1:55468/api/v1';
  for(let i=0;i<100;i++){try {await fetch(base);break;} catch {await delay(100)}}
  async function call(path, {method='GET',body,token,csrf,cart,key}={}) {
    const headers={};if(body){headers['content-type']='application/json'};if(token) headers.authorization=`Bearer ${token}`;if(csrf)headers['x-csrf-token']=csrf;if(cart)headers['x-cart-id']=cart;if(key)headers['idempotency-key']=key;
    const res=await fetch(base+path,{method,headers,body:body?JSON.stringify(body):undefined});const data=await res.json();return {status:res.status,...data};
  }
  const admin=(await call('/staff/sessions',{method:'POST',body:{username:'admin_test',password:'test-password'}})).data;
  assert.equal(admin.state,'AUTHENTICATED');
  const a={token:admin.sessionToken,csrf:admin.csrfToken};
  const couponBody={code:'MEMBER10',title:'Member',targetConfig:{audience:'ALL'},conditionRules:{channels:['WEB','POS']},rewardRules:{rewardType:'PERCENT',percentBasisPoints:1000},maxUsagePerCustomer:10,usageLimit:30,active:true};
  let result=await call('/pricing/admin/coupons',{method:'POST',...a,body:couponBody});assert.equal(result.status,200,JSON.stringify(result));
  const couponId=result.data.id;
  result=await call('/pricing/admin/coupons',{token:a.token});assert.equal(result.status,200);assert.ok(result.data.items.some(c=>c.id===couponId));
  result=await call('/staff/customer-registrations',{method:'POST',body:{username:'member_test',password:'test-password',displayName:'Member Test',phone:'0901234567'}});assert.equal(result.status,201,JSON.stringify(result));
  const member=(await call('/staff/sessions',{method:'POST',body:{username:'member_test',password:'test-password'}})).data;
  assert.equal(member.state,'AUTHENTICATED');assert.ok(member.actor.roleIds.includes('role_customer'));const m={token:member.sessionToken,csrf:member.csrfToken};
  result=await call('/pricing/admin/coupons',{token:m.token});assert.equal(result.status,403);
  async function cart() {let c=(await call('/cart')).data;let r=await call('/cart/lines',{method:'POST',cart:c.id,body:{expectedVersion:c.version,productId:'product',variantId:'variant',quantity:1}});assert.equal(r.status,201,JSON.stringify(r));return {id:c.id,version:r.data.version};}
  const guest=await cart();result=await call('/quotes',{method:'POST',body:{cartId:guest.id,cartVersion:guest.version,couponCode:'MEMBER10',fulfillment:{kind:'PICKUP'}}});assert.equal(result.status,403);assert.equal(result.error.code,'COUPON_MEMBER_REQUIRED');
  const web=await cart();result=await call('/cart/member',{method:'POST',...m,cart:web.id,body:{expectedVersion:web.version}});assert.equal(result.status,200,JSON.stringify(result));web.version=result.data.version;
  result=await call('/quotes',{method:'POST',body:{cartId:web.id,cartVersion:web.version,couponCode:'MEMBER10',fulfillment:{kind:'PICKUP'},channel:'WEB'}});assert.equal(result.status,201,JSON.stringify(result));assert.equal(result.data.totals.total,90000);const webQuote=result.data;
  result=await call('/orders',{method:'POST',key:'stolen-quote',body:{quoteId:webQuote.id,quoteVersion:1,channel:'WEB',paymentMethod:'CASH'}});assert.equal(result.status,401,JSON.stringify(result));
  result=await call('/orders',{method:'POST',...m,key:'web-member',body:{quoteId:webQuote.id,quoteVersion:1,channel:'WEB',paymentMethod:'CASH'}});assert.equal(result.status,201,JSON.stringify(result));assert.equal(result.data.amountDue,90000);
  const pos=await cart();result=await call('/cart/member',{method:'POST',...a,cart:pos.id,body:{expectedVersion:pos.version,phone:'0901234567'}});assert.equal(result.status,200,JSON.stringify(result));pos.version=result.data.version;
  result=await call('/quotes',{method:'POST',body:{cartId:pos.id,cartVersion:pos.version,couponCode:'MEMBER10',fulfillment:{kind:'PICKUP'},channel:'POS'}});assert.equal(result.status,201,JSON.stringify(result));assert.equal(result.data.totals.total,90000);const posQuote=result.data;
  result=await call('/orders',{method:'POST',...a,key:'pos-member',body:{quoteId:posQuote.id,quoteVersion:1,channel:'POS',paymentMethod:'CASH'}});assert.equal(result.status,201,JSON.stringify(result));assert.equal(result.data.amountDue,90000);
  assert.equal((await client.query('SELECT times_used FROM coupons WHERE id=$1',[couponId])).rows[0].times_used,2);
  result=await call('/pricing/admin/coupons',{method:'POST',...a,body:{...couponBody,couponId,expectedVersion:1,active:false}});assert.equal(result.status,200,JSON.stringify(result));
  const disabled=await cart(); result=await call('/cart/member',{method:'POST',...m,cart:disabled.id,body:{expectedVersion:disabled.version}});disabled.version=result.data.version;
  result=await call('/quotes',{method:'POST',body:{cartId:disabled.id,cartVersion:disabled.version,couponCode:'MEMBER10',fulfillment:{kind:'PICKUP'}}});assert.equal(result.status,400,JSON.stringify(result));
  result=await call('/pricing/admin/coupons/'+couponId,{method:'DELETE',...a});assert.equal(result.status,409,JSON.stringify(result));
  result=await call('/pricing/admin/coupons',{method:'POST',...a,body:{...couponBody,couponId,expectedVersion:2,active:true}});assert.equal(result.status,200,JSON.stringify(result));
  console.log('PASS: account migration, registration, login, admin create/list, guest rejection, WEB and POS coupon orders, usage count');
  if (process.env.COUPON_TEST_KEEP === '1') { console.log('ISOLATED API READY AT 55448'); await new Promise(resolve => process.once('SIGINT', resolve)); }
} catch (err) {
  console.error('E2E ERROR CAUGHT:', err);
  throw err;
} finally {
  if (api) api.kill();
  if (client) await client.end().catch(() => {});
  await pg.stop().catch(() => {});
  await delay(1000);
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }).catch(() => {});
}


