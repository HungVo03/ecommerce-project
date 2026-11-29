import EmbeddedPostgres from 'embedded-postgres';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes, createCipheriv, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { hash as hashPassword } from 'argon2';
import { authenticator } from 'otplib';
import { createRequire } from 'node:module';
import pgModule from 'pg';

const directory = await mkdtemp(join(tmpdir(), 'ecommerce-a01-'));
const pg = new EmbeddedPostgres({ databaseDir: join(directory, 'db'), user: 'postgres', password: 'test-local-only', port: 55439, persistent: true, autoRehydrateSymlinks: true, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {} });
let api; let client; let started = false;
try {
  await pg.initialise(); await pg.start(); started = true;
  client = pg.getPgClient(); await client.connect();
  await client.query(await readFile(new URL('../../database/001-access.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/002-staff-management.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/003-store-settings.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/004-audit-ip.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/005-catalog.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/006-p0-core.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/007-availability.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/008-availability-scheduler.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/009-promotions-rule-engine.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/010-performance-indexes.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/011-google-drive-media.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/012-account.sql', import.meta.url), 'utf8'));
  await client.query(await readFile(new URL('../../database/013-role-management.sql', import.meta.url), 'utf8'));
  await assert.rejects(client.query("INSERT INTO ingredients(id,name,unit,on_hand) VALUES ('bad','Bad','ML',-1)"), error => error.code === '23514');
  await assert.rejects(client.query("INSERT INTO catalog_variants(id,product_id,name) VALUES ('bad','missing','Bad')"), error => error.code === '23503');
  await client.query("INSERT INTO idempotency_records(actor_scope,command_type,idempotency_key,request_hash) VALUES ('test','place','key','hash')");
  await assert.rejects(client.query("INSERT INTO idempotency_records(actor_scope,command_type,idempotency_key,request_hash) VALUES ('test','place','key','hash2')"), error => error.code === '23505');
  const key = randomBytes(32); const iv = randomBytes(12); const secret = authenticator.generateSecret();
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const stored = [iv, cipher.getAuthTag(), encrypted].map(x => x.toString('base64')).join(':');
  await client.query('INSERT INTO \"Account\" (id,username,display_name,password_hash,permissions,mfa_secret_encrypted) VALUES ($1,$2,$3,$4,$5,$6)', ['test-user','tester','Test',await hashPassword('test-password'),['pos.sell','staff.manage','settings.write','audit.read'],stored]);
  await client.query("INSERT INTO store_settings(id,display_name,time_zone,pickup_enabled,delivery_enabled,hotline,delivery_fee_vnd,delivery_radius_km,overload_order_limit) VALUES ('store_test','Test','Asia/Ho_Chi_Minh',true,false,'0900000000',15000,5,30)");
  await client.query("INSERT INTO staff_roles(id,name,permissions) VALUES ('cashier','Cashier',ARRAY['pos.sell']), ('admin','Admin',ARRAY['admin.secret'])");
  api = spawn(process.execPath, ['dist/api.js'], { env: { ...process.env, DATABASE_URL: 'postgres://postgres:test-local-only@127.0.0.1:55439/postgres', MFA_ENCRYPTION_KEY: key.toString('hex'), STORE_ID: 'store_test', PORT: '55440' }, stdio: 'inherit' });
  const url = 'http://127.0.0.1:55440/api/v1/staff/sessions';
  async function post(body) { return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  let response;
  for (let i = 0; i < 60; i++) { try { response = await post({username:'tester',password:'test-password'}); break; } catch { await delay(200); } }
  assert.ok(response, 'API failed to start'); assert.equal(response.status, 200);
  const challenge = (await response.json()).data; assert.equal(challenge.state, 'MFA_REQUIRED');
  assert.equal(response.headers.get('set-cookie'), null);
  response = await post({mfaChallengeId:challenge.challengeId,mfaCode:'000000'});
  // An all-zero code can very rarely be correct; choose another invalid code in that case.
  if (authenticator.generate(secret) !== '000000') assert.equal(response.status, 401);
  else throw new Error('Regenerate test secret to avoid all-zero OTP');
  response = await post({mfaChallengeId:challenge.challengeId,mfaCode:authenticator.generate(secret)});
  assert.equal(response.status, 200); const data = (await response.json()).data;
  assert.equal(data.state, 'AUTHENTICATED'); assert.deepEqual(data.actor.permissions, ['pos.sell','staff.manage','settings.write','audit.read']);
  const cookie = response.headers.get('set-cookie'); assert.match(cookie, /HttpOnly/i); assert.match(cookie, /Secure/i); assert.match(cookie, /SameSite=Strict/i);
  const token = /staff_session=([^;]+)/.exec(cookie)?.[1]; assert.ok(token);
  const tokenHash = createHash('sha256').update(token).digest('hex');
  assert.equal((await client.query('SELECT count(*)::int AS n FROM staff_sessions WHERE token_hash=$1',[tokenHash])).rows[0].n, 1);
  const logoutUrl = 'http://127.0.0.1:55440/api/v1/staff/session';
  const identityUrl = 'http://127.0.0.1:55440/api/v1/staff/me';
  const identity = () => fetch(identityUrl, {headers: {cookie: `staff_session=${token}`}});
  response = await identity(); assert.equal(response.status, 200);
  const identityData = (await response.json()).data;
  assert.equal(identityData.id,'test-user'); assert.deepEqual(identityData.permissions.sort(),['audit.read','pos.sell','settings.write','staff.manage']);
  assert.equal(identityData.storeId,'store_test'); assert.equal(identityData.csrfToken,data.csrfToken);
  const settingsUrl = 'http://127.0.0.1:55440/api/v1/settings/store';
  const settings = {expectedVersion:1,displayName:'Shop',timeZone:'Asia/Ho_Chi_Minh',pickupEnabled:true,deliveryEnabled:true,hotline:'0900000000',deliveryFeeVnd:15000,deliveryRadiusKm:5,overloadOrderLimit:30,hours:[{dayOfWeek:1,opensAt:'08:00',closesAt:'21:00'}],customConfig:{address:'Test address',bankAccountNumber:'private'}};
  const saveSettings = (body,csrf=data.csrfToken) => fetch(settingsUrl,{method:'PUT',headers:{cookie:`staff_session=${token}`,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await saveSettings(settings,'wrong')).status,403);
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['staff.manage','pos.sell'] WHERE id='test-user'");
  assert.equal((await saveSettings(settings)).status,403);
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['staff.manage','pos.sell','settings.write','audit.read'] WHERE id='test-user'");
  assert.equal((await saveSettings({...settings,hours:[{dayOfWeek:1,opensAt:'25:00',closesAt:'21:00'}]})).status,400);
  assert.equal((await saveSettings({...settings,deliveryFeeVnd:-1})).status,400);
  response = await saveSettings(settings); assert.equal(response.status,200); assert.equal((await response.json()).data.version,2);
  assert.equal((await saveSettings(settings)).status,409);
  const settingsRace = await Promise.all([saveSettings({...settings,expectedVersion:2}),saveSettings({...settings,expectedVersion:2,displayName:'Shop 2'})]);
  assert.deepEqual(settingsRace.map(r=>r.status).sort(),[200,409]);
  assert.equal((await client.query("SELECT count(*)::int n FROM audit_entries WHERE action='settings.save'")).rows[0].n,2);
  const readSettings = () => fetch(settingsUrl,{headers:{cookie:`staff_session=${token}`}});
  assert.equal((await readSettings()).status,403);
  await client.query("UPDATE \"Account\" SET permissions=array_append(permissions,'settings.read') WHERE id='test-user'");
  response = await readSettings(); assert.equal(response.status,200); const loadedSettings = (await response.json()).data;
  assert.equal(loadedSettings.version,3); assert.equal(loadedSettings.deliveryFeeVnd,15000); assert.equal(loadedSettings.deliveryRadiusKm,5);
  assert.deepEqual(loadedSettings.hours,settings.hours);
  response = await fetch('http://127.0.0.1:55440/api/v1/settings/public');
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const publicData = (await response.json()).data;
  assert.equal(publicData.address, 'Test address');
  assert.equal(publicData.hotline, settings.hotline);
  assert.deepEqual(publicData.hours, settings.hours);
  assert.equal(JSON.stringify(publicData).includes('private'), false);
  // The subsequent order-flow tests must be independent of the time at which CI runs.
  await client.query('UPDATE store_settings SET hours=$1 WHERE id=$2', [JSON.stringify(Array.from({length:7}, (_, dayOfWeek) => ({dayOfWeek, opensAt:'00:00', closesAt:'23:59'}))), 'store_test']);
  assert.equal((await fetch(settingsUrl)).status,401);
  const memberUrl = 'http://127.0.0.1:55440/api/v1/staff/members';
  const save = (body, csrf=data.csrfToken) => fetch(memberUrl, {method:'POST',headers:{cookie:`staff_session=${token}`,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(body)});
  const member = {memberId:null,username:'cashier',displayName:'Cashier',roleIds:['cashier'],active:true,expectedVersion:null,password:'temporary-password'};
  assert.equal((await save(member,'wrong')).status,403);
  assert.equal((await save({...member,roleIds:['admin']})).status,403);
  assert.equal((await fetch(memberUrl, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(member)})).status,401);
  response = await save(member); assert.equal(response.status,200); const created = (await response.json()).data;
  assert.equal(created.version,1);
  assert.equal((await save(member)).status,400);
  assert.equal((await save({...member,memberId:created.id,expectedVersion:3})).status,409);
  response = await save({...member,memberId:created.id,expectedVersion:1,active:false}); assert.equal(response.status,200);
  assert.equal((await response.json()).data.version,2);
  const racing = {...member,memberId:created.id,expectedVersion:2};
  const concurrent = await Promise.all([save(racing),save({...racing,displayName:'Other'})]);
  assert.deepEqual(concurrent.map(r => r.status).sort(),[200,409]);
  const audits = await client.query("SELECT before_data,after_data FROM audit_entries WHERE resource_id=$1 ORDER BY occurred_at",[created.id]);
  assert.equal(audits.rowCount,3); assert.ok(!JSON.stringify(audits.rows).includes('temporary-password'));
  const membersGet = query => fetch(memberUrl+query,{headers:{cookie:`staff_session=${token}`}});
  response = await membersGet('?q=cashier&limit=1'); assert.equal(response.status,200);
  const members = (await response.json()).data;
  assert.equal(members.items.length,1); assert.equal(members.items[0].id,created.id);
  assert.deepEqual(members.roles.map(r=>r.id),['cashier']);
  response = await membersGet('?limit=1'); assert.equal(response.status,200); const memberPage = (await response.json()).data;
  assert.ok(memberPage.nextCursor); response = await membersGet('?limit=1&cursor='+memberPage.nextCursor); assert.equal(response.status,200);
  assert.notEqual((await response.json()).data.items[0].id,memberPage.items[0].id);
  // Custom roles & per-user permissions
  const rolesUrl = 'http://127.0.0.1:55440/api/v1/staff/roles';
  const roleCall = (method, body, path='', csrf=data.csrfToken) => fetch(rolesUrl+path, {method,headers:{cookie:`staff_session=${token}`,'x-csrf-token':csrf,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
  response = await fetch(rolesUrl,{headers:{cookie:`staff_session=${token}`}}); assert.equal(response.status,200);
  const roleList = (await response.json()).data; assert.ok(roleList.catalog.length > 0); assert.ok(roleList.roles.some(r => r.id === 'cashier'));
  const roleBody = {roleId:null,name:'Ca toi',description:'',permissions:['pos.sell'],expectedVersion:null};
  assert.equal((await roleCall('POST',roleBody,'','wrong')).status,403);
  assert.equal((await roleCall('POST',{...roleBody,permissions:['bad.perm']})).status,400);
  assert.equal((await roleCall('POST',{...roleBody,permissions:['staff.manage','settings.write','audit.read','nope.nope']})).status,400);
  response = await roleCall('POST',roleBody); assert.equal(response.status,200); const customRole = (await response.json()).data;
  response = await roleCall('POST',{...roleBody,roleId:customRole.id,expectedVersion:1,name:'Ca toi 2'}); assert.equal(response.status,200);
  assert.equal((await roleCall('POST',{...roleBody,roleId:customRole.id,expectedVersion:1})).status,409);
  assert.equal((await roleCall('POST',{...roleBody,roleId:'admin',expectedVersion:1})).status,403);
  await client.query("UPDATE staff_roles SET is_system=true WHERE id='cashier'");
  assert.equal((await roleCall('DELETE',null,'/cashier')).status,403);
  response = await save({...member,username:'custom-user',memberId:null,expectedVersion:null,roleIds:[customRole.id],permissions:['pos.sell']}); assert.equal(response.status,200); const customUser = (await response.json()).data;
  assert.equal((await roleCall('DELETE',null,'/'+customRole.id)).status,409);
  response = await save({...member,username:'custom-user',memberId:customUser.id,expectedVersion:1,roleIds:[]}); assert.equal(response.status,200);
  assert.equal((await roleCall('DELETE',null,'/'+customRole.id)).status,200);
  assert.equal((await client.query('SELECT permissions FROM "Account" WHERE id=$1',[customUser.id])).rows[0].permissions.join(),'pos.sell');
  assert.equal((await membersGet('?limit=0')).status,400);
  const auditUrl = 'http://127.0.0.1:55440/api/v1/audit-entries';
  const auditGet = query => fetch(auditUrl+query,{headers:{cookie:`staff_session=${token}`}});
  response = await auditGet('?limit=1'); assert.equal(response.status,200); const page = (await response.json()).data;
  assert.equal(page.items.length,1); assert.ok(page.nextCursor); assert.ok(page.items[0].ipAddress);
  response = await auditGet('?limit=1&cursor='+page.nextCursor); assert.equal(response.status,200);
  assert.notEqual((await response.json()).data.items[0].id,page.items[0].id);
  response = await auditGet('?resourceId='+created.id); assert.equal(response.status,200);
  const filtered = (await response.json()).data.items; assert.equal(filtered.length,3); assert.ok(!JSON.stringify(filtered).includes('temporary-password')); assert.ok(!JSON.stringify(filtered).includes('Cashier'));
  assert.equal((await auditGet('?limit=0')).status,400);
  assert.equal((await auditGet('?dateFrom=not-a-date')).status,400);
  response = await auditGet('?dateFrom=2000-01-01T00%3A00%3A00Z&dateTo=2100-01-01T00%3A00%3A00Z&action=staff.save');
  assert.equal(response.status,200); assert.equal((await response.json()).data.items.length,5);
  await client.query("INSERT INTO catalog_categories(id,name) VALUES ('cat_1','Tea'),('cat_2','Coffee')");
  await client.query("INSERT INTO catalog_products(id,name,category_id,active) VALUES ('prd_1','Tea One','cat_1',true),('prd_2','Tea Two','cat_1',false),('prd_3','Coffee','cat_2',true)");
  const catalogUrl = 'http://127.0.0.1:55440/api/v1/catalog/admin/products';
  const catalogGet = query => fetch(catalogUrl+query,{headers:{cookie:`staff_session=${token}`}});
  assert.equal((await catalogGet('')).status,403);
  await client.query("UPDATE \"Account\" SET permissions=array_append(permissions,'catalog.read') WHERE id='test-user'");
  response = await catalogGet('?categoryId=cat_1&active=false&q=Tea'); assert.equal(response.status,200);
  const catalog = (await response.json()).data; assert.equal(catalog.items.length,1); assert.equal(catalog.items[0].id,'prd_2'); assert.equal(catalog.categories.length,2);
  response = await catalogGet('?limit=1'); const catalogPage = (await response.json()).data;
  assert.ok(catalogPage.nextCursor); response = await catalogGet('?limit=1&cursor='+catalogPage.nextCursor);
  assert.notEqual((await response.json()).data.items[0].id,catalogPage.items[0].id);
  assert.equal((await catalogGet('?active=wrong')).status,400);
  assert.equal((await fetch(catalogUrl)).status,401);
  const product = {productId:null,expectedVersion:null,name:'New Tea',slug:'new-tea',categoryId:'cat_1',active:true,imageId:null,variants:[{id:'v_new',name:'L',price:55000},{id:'v_small',name:'S',price:35000}]};
  const saveProduct = (body,csrf=data.csrfToken) => fetch(catalogUrl,{method:'POST',headers:{cookie:`staff_session=${token}`,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await saveProduct(product)).status,403);
  await client.query("UPDATE \"Account\" SET permissions=array_append(permissions,'catalog.write') WHERE id='test-user'");
  assert.equal((await saveProduct(product,'bad')).status,403);
  assert.equal((await saveProduct({...product,imageId:'missing'})).status,400);
  assert.equal((await saveProduct({...product,variants:[{id:'v_bad',name:'S',price:-1}]})).status,400);
  response = await saveProduct(product); assert.equal(response.status,200); const createdProduct = (await response.json()).data;
  assert.equal(createdProduct.version,1);
  assert.equal((await saveProduct(product)).status,400);
  const updatedProduct = {...product,productId:createdProduct.id,expectedVersion:1,variants:[{id:'v_new',name:'Large',price:56000}]};
  response = await saveProduct(updatedProduct); assert.equal(response.status,200); assert.equal((await response.json()).data.version,2);
  assert.equal((await saveProduct(updatedProduct)).status,409);
  assert.equal((await client.query("SELECT active FROM catalog_variants WHERE id='v_small'")).rows[0].active,false);
  assert.equal(Number((await client.query("SELECT amount_vnd FROM variant_prices WHERE variant_id='v_new'")).rows[0].amount_vnd),56000);
  assert.equal((await client.query("SELECT count(*)::int n FROM audit_entries WHERE action='catalog.save' AND resource_id=$1",[createdProduct.id])).rows[0].n,2);
  const modifiersUrl = catalogUrl+'/'+createdProduct.id+'/modifier-groups';
  const modifiers = {expectedVersion:2,groups:[{id:'group_1',name:'Topping',minSelections:0,maxSelections:1,options:[{id:'opt_1',name:'Pearl',surcharge:8000,isDefault:false,active:true}]}]};
  const saveModifiers = (body,csrf=data.csrfToken) => fetch(modifiersUrl,{method:'PUT',headers:{cookie:`staff_session=${token}`,'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await saveModifiers(modifiers,'bad')).status,403);
  assert.equal((await saveModifiers({...modifiers,groups:[{...modifiers.groups[0],options:[{...modifiers.groups[0].options[0],isDefault:true}]}]})).status,400);
  response = await saveModifiers(modifiers); assert.equal(response.status,200); assert.equal((await response.json()).data.version,3);
  assert.equal((await saveModifiers(modifiers)).status,409);
  assert.equal(Number((await client.query("SELECT amount_vnd FROM modifier_prices WHERE option_id='opt_1'")).rows[0].amount_vnd),8000);
  response = await saveModifiers({expectedVersion:3,groups:[]}); assert.equal(response.status,200);
  assert.equal((await client.query("SELECT active FROM catalog_modifier_groups WHERE id='group_1'")).rows[0].active,false);
  await client.query("INSERT INTO orders(id,channel,status,fulfillment_status,payment_status,total_vnd) VALUES ('order_test','WEB','PENDING','PENDING','PENDING',56000)");
  await client.query("INSERT INTO order_units(id,order_id,product_id,variant_id,status,price_snapshot) VALUES ('unit_test','order_test',$1,'v_new','PENDING','{}')",[createdProduct.id]);
  const availabilityUrl = 'http://127.0.0.1:55440/api/v1/catalog/admin/availability-commands';
  const command = {command:'SUSPEND',targetType:'PRODUCT',targetId:createdProduct.id,expectedVersion:4,reason:'Sold out',resumeAt:null};
  const changeAvailability = (body,key='test-key') => fetch(availabilityUrl,{method:'POST',headers:{cookie:`staff_session=${token}`,'x-csrf-token':data.csrfToken,'content-type':'application/json','idempotency-key':key},body:JSON.stringify(body)});
  response = await changeAvailability(command); assert.equal(response.status,200); const changed = (await response.json()).data;
  assert.equal(changed.version,5); assert.deepEqual(changed.affectedOrderIds,['order_test']);
  response = await changeAvailability(command); assert.equal(response.status,200); assert.deepEqual((await response.json()).data,changed);
  assert.equal((await changeAvailability({...command,reason:'different'})).status,409);
  assert.equal((await changeAvailability({...command,expectedVersion:3},'different-key')).status,409);
  response = await changeAvailability({...command,command:'RESUME',expectedVersion:5},'resume-key'); assert.equal(response.status,200);
  response = await changeAvailability({...command,expectedVersion:6,resumeAt:'2000-01-01T00:00:00Z'},'scheduled-key'); assert.equal(response.status,200);
  const require = createRequire(import.meta.url);
  const {resumeDueAvailability} = require('./dist/modules/catalog/availability-scheduler.js');
  const workerPool = new pgModule.Pool({connectionString:'postgres://postgres:test-local-only@127.0.0.1:55439/postgres'});
  try { assert.equal(await resumeDueAvailability(workerPool),1); assert.equal(await resumeDueAvailability(workerPool),0); }
  finally { await workerPool.end(); }
  assert.equal((await client.query('SELECT suspended FROM catalog_products WHERE id=$1',[createdProduct.id])).rows[0].suspended,false);

  // C07: Categories save and optimistic locking
  const categoryUrl = 'http://127.0.0.1:55440/api/v1/catalog/admin/categories';
  const saveCategory = (body, csrf = data.csrfToken) => fetch(categoryUrl, { method: 'POST', headers: { cookie: `staff_session=${token}`, 'x-csrf-token': csrf, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await saveCategory({ categoryId: null, expectedVersion: null, name: 'Boba Tea', slug: 'boba-tea', active: true, sortOrder: 5 })).status, 200);
  const catRes = await (await saveCategory({ categoryId: null, expectedVersion: null, name: 'Milk Tea', slug: 'milk-tea', active: true, sortOrder: 1 })).json();
  assert.equal(catRes.data.version, 1);
  const newCatId = catRes.data.id;
  assert.equal((await saveCategory({ categoryId: newCatId, expectedVersion: 1, name: 'Milk Tea Updated', slug: 'milk-tea', active: true, sortOrder: 2 })).status, 200);
  assert.equal((await saveCategory({ categoryId: newCatId, expectedVersion: 1, name: 'Conflict', slug: 'milk-tea', active: true, sortOrder: 2 })).status, 409);

  // C08: Admin read product detail
  const adminProductUrl = catalogUrl + '/' + createdProduct.id;
  const readAdminProduct = () => fetch(adminProductUrl, { headers: { cookie: `staff_session=${token}` } });
  response = await readAdminProduct();
  assert.equal(response.status, 200);
  const adminProductData = (await response.json()).data;
  assert.equal(adminProductData.id, createdProduct.id);
  assert.equal(adminProductData.name, 'New Tea');
  assert.ok(Array.isArray(adminProductData.variants));

  // C05: Public menu
  const menuUrl = 'http://127.0.0.1:55440/api/v1/menu';
  response = await fetch(menuUrl);
  assert.equal(response.status, 200);
  const menuData = (await response.json()).data;
  assert.ok(Array.isArray(menuData.items));
  assert.ok(Array.isArray(menuData.categories));
  assert.ok(menuData.items.some(item => item.id === createdProduct.id));

  // C06: Public menu item detail by slug
  response = await fetch(menuUrl + '/new-tea');
  assert.equal(response.status, 200);
  const menuItemData = (await response.json()).data;
  assert.equal(menuItemData.id, createdProduct.id);
  assert.ok(Array.isArray(menuItemData.variants));
  assert.equal((await fetch(menuUrl + '/non-existent-tea')).status, 404);

  // A07: Attention dashboard tasks
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['payments.read', 'care.read', 'catalog.read', 'catalog.write'] WHERE id='test-user'");
  await client.query("INSERT INTO payment_exceptions(id, kind, status) VALUES ('exc_1', 'UNKNOWN_TRANSACTION', 'PENDING')");
  const dashboardUrl = 'http://127.0.0.1:55440/api/v1/dashboard/tasks';
  response = await fetch(dashboardUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const dashboardData = (await response.json()).data;
  assert.ok(dashboardData.measuredAt);
  assert.ok(dashboardData.items.some(item => item.kind === 'PAYMENT_UNKNOWN' && item.count >= 1));
  assert.equal((await fetch(dashboardUrl)).status, 401);

  // F01-F07: Fulfillment & Kitchen workflow
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['kitchen.read', 'kitchen.write', 'fulfillment.write', 'catalog.read', 'catalog.write'] WHERE id='test-user'");
  const queueUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/preparation-queue';
  response = await fetch(queueUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const queueData = (await response.json()).data;
  assert.ok(queueData.items.some(i => i.unitId === 'unit_test'));

  // F02: startPreparation
  const startUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/order-units/unit_test/start';
  const startRes = await fetch(startUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'start-key-1' },
    body: JSON.stringify({ expectedVersion: 1 }),
  });
  assert.equal(startRes.status, 200);
  const startData = (await startRes.json()).data;
  assert.equal(startData.status, 'STARTED');
  assert.equal(startData.orderVersion, 2);

  // F03: updatePreparationStatus to READY
  const statusCmdUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/order-units/unit_test/status-commands';
  const readyRes = await fetch(statusCmdUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'ready-key-1' },
    body: JSON.stringify({ expectedVersion: 2, command: 'READY', reason: null }),
  });
  assert.equal(readyRes.status, 200);
  const readyData = (await readyRes.json()).data;
  assert.equal(readyData.status, 'READY');
  assert.equal(readyData.orderVersion, 3);

  // F04: remakeUnit
  const remakeUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/order-units/unit_test/remakes';
  const remakeRes = await fetch(remakeUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'remake-key-1' },
    body: JSON.stringify({ expectedVersion: 3, reason: 'Wrong sugar' }),
  });
  assert.equal(remakeRes.status, 201);
  const remakeData = (await remakeRes.json()).data;
  assert.equal(remakeData.status, 'STARTED');
  assert.equal(remakeData.orderVersion, 4);

  // Ready again after remake
  await fetch(statusCmdUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'ready-key-2' },
    body: JSON.stringify({ expectedVersion: 4, command: 'READY', reason: null }),
  });

  // F05: handoffOrder
  const handoffUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/orders/order_test/handoffs';
  const handoffRes = await fetch(handoffUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'handoff-key-1' },
    body: JSON.stringify({ expectedVersion: 5, recipientType: 'COURIER', recipientRef: 'Shipper 007' }),
  });
  assert.equal(handoffRes.status, 201);
  const handoffData = (await handoffRes.json()).data;
  assert.equal(handoffData.fulfillmentStatus, 'HANDED_TO_COURIER');
  assert.equal(handoffData.orderVersion, 6);

  // F06: recordDeliveryOutcome
  const deliveryUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/orders/order_test/delivery-outcomes';
  const deliveryRes = await fetch(deliveryUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'delivery-key-1' },
    body: JSON.stringify({ expectedVersion: 6, outcome: 'DELIVERED', reference: 'BILL-123' }),
  });
  assert.equal(deliveryRes.status, 200);
  const deliveryData = (await deliveryRes.json()).data;
  assert.equal(deliveryData.fulfillmentStatus, 'DELIVERED');
  assert.equal(deliveryData.orderVersion, 7);

  // F07: recordFulfillmentException
  await client.query("INSERT INTO orders(id, channel, status, fulfillment_status, payment_status, total_vnd, version) VALUES ('order_exc', 'WEB', 'PENDING', 'HANDED_TO_COURIER', 'PAID', 50000, 1)");
  const excUrl = 'http://127.0.0.1:55440/api/v1/fulfillment/orders/order_exc/exceptions';
  const excRes = await fetch(excUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'exc-key-1' },
    body: JSON.stringify({ expectedVersion: 1, reason: 'Customer absent', returnAction: 'RETURN_TO_STORE' }),
  });
  assert.equal(excRes.status, 200);
  const excData = (await excRes.json()).data;
  assert.equal(excData.fulfillmentStatus, 'DELIVERY_FAILED');
  assert.equal(excData.orderVersion, 2);

  // I01-I07: Inventory & BOM workflow
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['inventory.read', 'inventory.write'] WHERE id='test-user'");

  // I06: saveSupplier
  const supplierUrl = 'http://127.0.0.1:55440/api/v1/inventory/suppliers';
  const supRes = await fetch(supplierUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ supplierId: null, expectedVersion: null, name: 'Supplier One', active: true }),
  });
  assert.equal(supRes.status, 200);
  const supData = (await supRes.json()).data;
  assert.equal(supData.version, 1);
  const supId = supData.id;

  // I02: saveIngredient
  const ingredientUrl = 'http://127.0.0.1:55440/api/v1/inventory/ingredients';
  const ingRes = await fetch(ingredientUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ ingredientId: null, expectedVersion: null, name: 'Fresh Milk', unit: 'ML', lowStockThreshold: '100.000', supplierId: supId }),
  });
  assert.equal(ingRes.status, 200);
  const ingData = (await ingRes.json()).data;
  assert.equal(ingData.version, 1);
  const ingId = ingData.id;

  // I01: listIngredients
  response = await fetch(ingredientUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const ingList = (await response.json()).data;
  assert.ok(ingList.items.some(i => i.id === ingId));
  assert.ok(ingList.suppliers.some(s => s.id === supId));

  // I03: createRecipeVersion
  const recipeUrl = 'http://127.0.0.1:55440/api/v1/inventory/recipes';
  const recRes = await fetch(recipeUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      variantId: 'v_new',
      expectedActiveVersion: 1,
      effectiveAt: '2026-11-20T03:00:00Z',
      baseIngredients: [{ ingredientId: ingId, quantity: '120.000' }],
      modifierDeltas: [],
    }),
  });
  assert.equal(recRes.status, 201);
  const recData = (await recRes.json()).data;
  assert.equal(recData.version, 1);

  // I07: listRecipeVersions
  response = await fetch(recipeUrl + '/v_new', { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const recVersions = (await response.json()).data;
  assert.ok(recVersions.items.length >= 1);
  assert.equal(recVersions.items[0].baseIngredients[0].ingredientId, ingId);

  // I05: applyStockCount
  const adjUrl = 'http://127.0.0.1:55440/api/v1/inventory/stock-adjustments';
  const adjRes = await fetch(adjUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'adj-key-1' },
    body: JSON.stringify({ ingredientId: ingId, expectedVersion: 1, countedOnHand: '250.000', reason: 'Shift count', reference: 'BB-001' }),
  });
  assert.equal(adjRes.status, 201);
  const adjData = (await adjRes.json()).data;
  assert.equal(adjData.onHand, '250.000');
  assert.equal(adjData.version, 2);

  // I04: readStockLedger
  const stockUrl = 'http://127.0.0.1:55440/api/v1/inventory/stock?ingredientId=' + ingId;
  response = await fetch(stockUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const stockData = (await response.json()).data;
  assert.equal(stockData.items[0].onHand, '250.000');
  assert.ok(stockData.movements.length >= 1);

  // M01-M11: Content & CMS workflow
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['cms.media.read', 'cms.media.write', 'cms.edit', 'cms.preview', 'cms.publish', 'cms.history'] WHERE id='test-user'");

  // M01: initiateMediaUpload
  const uploadUrl = 'http://127.0.0.1:55440/api/v1/cms/media/uploads';
  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ fileName: 'banner.jpg', contentType: 'image/jpeg', sizeBytes: 10240, alt: 'Banner', source: 'Camera' }),
  });
  assert.equal(upRes.status, 201);
  const upData = (await upRes.json()).data;
  assert.ok(upData.mediaId);
  const mediaId = upData.mediaId;

  // M02: completeMediaUpload
  const compUrl = `http://127.0.0.1:55440/api/v1/cms/media/${mediaId}/complete`;
  const compRes = await fetch(compUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken },
  });
  assert.equal(compRes.status, 202);
  assert.equal((await compRes.json()).data.status, 'READY');

  // M03: listMedia
  const mediaListUrl = 'http://127.0.0.1:55440/api/v1/cms/media';
  response = await fetch(mediaListUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const mediaList = (await response.json()).data;
  assert.ok(mediaList.items.some(m => m.mediaId === mediaId && m.status === 'READY'));

  // Google Drive direct upload test
  const driveUploadUrl = 'http://127.0.0.1:55440/api/v1/cms/media/upload-drive';
  const dummyBase64 = Buffer.from('fake-drive-image-binary-data').toString('base64');
  const driveUpRes = await fetch(driveUploadUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      fileName: 'tra-sua-oolong-drive.webp',
      contentType: 'image/webp',
      base64Data: dummyBase64,
      alt: 'Tra Sua Oolong Nuong',
      source: 'Google Drive Direct Upload',
    }),
  });
  assert.equal(driveUpRes.status, 201);
  const driveUpData = (await driveUpRes.json()).data;
  assert.ok(driveUpData.mediaId);
  assert.ok(driveUpData.driveFileId);
  assert.equal(driveUpData.status, 'READY');
  assert.equal(driveUpData.publicUrl, `https://lh3.googleusercontent.com/d/${driveUpData.driveFileId}`);

  // Verify stored directly in existing media_assets table
  const dbCheck = await client.query('SELECT image_url, drive_file_id FROM media_assets WHERE id=$1', [driveUpData.mediaId]);
  assert.equal(dbCheck.rows[0].image_url, driveUpData.publicUrl);
  assert.equal(dbCheck.rows[0].drive_file_id, driveUpData.driveFileId);

  // M04: readHomeDraft
  const draftUrl = 'http://127.0.0.1:55440/api/v1/cms/home/draft';
  response = await fetch(draftUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const draftData = (await response.json()).data;
  assert.equal(draftData.version, 1);

  // M05: saveHomeDraft
  const saveDraftRes = await fetch(draftUrl, {
    method: 'PUT',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      expectedVersion: 1,
      sections: [{ id: 'sec_1', type: 'HERO', enabled: true, preset: 'SPLIT', title: 'New Banner', imageId: mediaId }],
    }),
  });
  assert.equal(saveDraftRes.status, 200);
  assert.equal((await saveDraftRes.json()).data.version, 2);

  // M06: createHomePreview
  const previewSessUrl = 'http://127.0.0.1:55440/api/v1/cms/home/preview-sessions';
  const prevRes = await fetch(previewSessUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ draftVersion: 2 }),
  });
  assert.equal(prevRes.status, 201);
  const prevData = (await prevRes.json()).data;
  assert.ok(prevData.previewId);

  // M11: readHomePreview
  const prevReadUrl = `http://127.0.0.1:55440/api/v1/cms/home/previews/${prevData.previewId}`;
  response = await fetch(prevReadUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const prevRead = (await response.json()).data;
  assert.equal(prevRead.sections[0].title, 'New Banner');

  // M08: publishOrScheduleHome
  const pubUrl = 'http://127.0.0.1:55440/api/v1/cms/home/publications';
  const pubRes = await fetch(pubUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'pub-key-1' },
    body: JSON.stringify({ draftVersion: 2, publishAt: null }),
  });
  assert.equal(pubRes.status, 201);
  const pubData = (await pubRes.json()).data;
  assert.equal(pubData.status, 'PUBLISHED');
  const pubRevisionId = pubData.revisionId;

  // M07: readPublishedHome (Public)
  const homePublicUrl = 'http://127.0.0.1:55440/api/v1/home';
  response = await fetch(homePublicUrl);
  assert.equal(response.status, 200);
  const homeData = (await response.json()).data;
  assert.equal(homeData.revisionId, pubRevisionId);

  // M09: listHomeRevisions
  const revUrl = 'http://127.0.0.1:55440/api/v1/cms/home/revisions';
  response = await fetch(revUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const revList = (await response.json()).data;
  assert.equal(revList.publicationVersion, 1);

  // M10: restoreHomeRevision (rollback)
  const rollbackUrl = 'http://127.0.0.1:55440/api/v1/cms/home/rollbacks';
  const rollRes = await fetch(rollbackUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ revisionId: pubRevisionId, expectedPublicationVersion: 1, reason: 'Rollback test' }),
  });
  assert.equal(rollRes.status, 200);
  const rollData = (await rollRes.json()).data;
  assert.equal(rollData.publicationVersion, 2);

  // Q01-Q04: Pricing & Fulfillment options
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['pricing.manage', 'pos.sell'] WHERE id='test-user'");

  // Q02: saveCouponRule
  const couponUrl = 'http://127.0.0.1:55440/api/v1/pricing/admin/coupons';
  const cpnRes = await fetch(couponUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      couponId: null,
      expectedVersion: null,
      code: 'TEA10',
      ruleType: 'PERCENT',
      percentBasisPoints: 1000,
      startsAt: '2026-11-20T03:00:00Z',
      endsAt: null,
      usageLimit: 20,
      active: true,
    }),
  });
  assert.equal(cpnRes.status, 200);
  const cpnData = (await cpnRes.json()).data;
  assert.equal(cpnData.version, 1);

  // Q03: listCouponRules
  response = await fetch(couponUrl, { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const cpnList = (await response.json()).data;
  assert.ok(cpnList.items.some(c => c.code === 'TEA10'));

  // Q04: listCheckoutFulfillmentOptions (Public)
  const fOptionsUrl = 'http://127.0.0.1:55440/api/v1/checkout/fulfillment-options';
  response = await fetch(fOptionsUrl);
  assert.equal(response.status, 200);
  const fOptions = (await response.json()).data;
  assert.equal(fOptions.options.length, 2);

  // O01-O11: Cart & Orders workflow
  // O01: readCart
  const cartUrl = 'http://127.0.0.1:55440/api/v1/cart';
  response = await fetch(cartUrl);
  assert.equal(response.status, 200);
  const cartCookie = response.headers.get('set-cookie');
  const cartId = /cart_id=([^;]+)/.exec(cartCookie)?.[1];
  assert.ok(cartId);
  const cartData = (await response.json()).data;
  assert.equal(cartData.version, 1);

  // O02: addCartLine
  const addLineUrl = 'http://127.0.0.1:55440/api/v1/cart/lines';
  const addLineRes = await fetch(addLineUrl, {
    method: 'POST',
    headers: { cookie: `cart_id=${cartId}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      expectedVersion: 1,
      productId: createdProduct.id,
      variantId: 'v_new',
      optionIds: [],
      quantity: 2,
      note: 'Less ice',
    }),
  });
  assert.equal(addLineRes.status, 201);
  const addLineData = (await addLineRes.json()).data;
  assert.equal(addLineData.version, 2);
  const lineId = addLineData.lineId;

  // O03: changeCartLine
  const changeLineUrl = 'http://127.0.0.1:55440/api/v1/cart/line-commands';
  const changeRes = await fetch(changeLineUrl, {
    method: 'POST',
    headers: { cookie: `cart_id=${cartId}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      command: 'UPDATE',
      expectedVersion: 2,
      lineId,
      quantity: 1,
      note: 'No ice',
    }),
  });
  assert.equal(changeRes.status, 200);
  assert.equal((await changeRes.json()).data.version, 3);

  // Q01: createQuote
  const quoteUrl = 'http://127.0.0.1:55440/api/v1/quotes';
  // Guest cannot use member coupon
  const guestCouponRes = await fetch(quoteUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ cartId, cartVersion: 3, couponCode: 'TEA10', fulfillment: { kind: 'DELIVERY', zoneId: 'zone_1' } }),
  });
  assert.equal(guestCouponRes.status, 403);
  assert.equal((await guestCouponRes.json()).error.code, 'COUPON_MEMBER_REQUIRED');

  const quoteRequest = () => fetch(quoteUrl, {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({cartId, cartVersion:3, fulfillment:{kind:'DELIVERY', zoneId:'zone_1'}})});
  await client.query("UPDATE store_settings SET delivery_enabled=false WHERE id='store_test'");
  let policyResponse = await quoteRequest();
  assert.equal(policyResponse.status, 409);
  assert.equal((await policyResponse.json()).error.code, 'FULFILLMENT_DISABLED');
  await client.query("UPDATE store_settings SET delivery_enabled=true, delivery_fee_vnd=37000, custom_config=jsonb_set(custom_config, '{freeDeliveryThreshold}', '1') WHERE id='store_test'");
  policyResponse = await quoteRequest();
  assert.equal(policyResponse.status, 201);
  assert.equal((await policyResponse.json()).data.totals.deliveryFee, 0);
  await client.query("UPDATE store_settings SET delivery_fee_vnd=15000, custom_config=custom_config - 'freeDeliveryThreshold' WHERE id='store_test'");
  const quoteRes = await fetch(quoteUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      cartId,
      cartVersion: 3,
      fulfillment: { kind: 'DELIVERY', zoneId: 'zone_1' },
    }),
  });
  assert.equal(quoteRes.status, 201);
  const quoteData = (await quoteRes.json()).data;
  assert.ok(quoteData.id);
  assert.equal(quoteData.totals.deliveryFee, 15000);
  const quoteId = quoteData.id;

  // O04: placeOrder
  const placeOrderUrl = 'http://127.0.0.1:55440/api/v1/orders';
  const policyOrder = (key) => fetch(placeOrderUrl, {method:'POST', headers:{'content-type':'application/json','idempotency-key':key}, body:JSON.stringify({quoteId,quoteVersion:1,paymentMethod:'ONLINE'})});
  await client.query("UPDATE store_settings SET hours='[]' WHERE id='store_test'");
  policyResponse = await policyOrder('closed-policy-test');
  assert.equal(policyResponse.status, 409);
  assert.equal((await policyResponse.json()).error.code, 'STORE_CLOSED');
  await client.query('UPDATE store_settings SET hours=$1, version=version+1 WHERE id=$2', [JSON.stringify(Array.from({length:7}, (_, dayOfWeek) => ({dayOfWeek, opensAt:'00:00', closesAt:'23:59'}))), 'store_test']);
  policyResponse = await policyOrder('stale-policy-test');
  assert.equal(policyResponse.status, 409);
  assert.equal((await policyResponse.json()).error.code, 'QUOTE_EXPIRED');
  await client.query("UPDATE store_settings SET version=version-1 WHERE id='store_test'");
  const placeRes = await fetch(placeOrderUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'idempotency-key': 'place-test-key-1' },
    body: JSON.stringify({
      quoteId,
      quoteVersion: 1,
      paymentMethod: 'ONLINE',
      contact: { name: 'Customer Test', phone: '0901234567' },
      deliveryAddress: { line1: '123 Street' },
    }),
  });
  assert.equal(placeRes.status, 201);
  const placedData = (await placeRes.json()).data;
  assert.equal(placedData.orderStatus, 'ACCEPTED');
  assert.equal(placedData.paymentStatus, 'DUE');
  const placedOrderId = placedData.orderId;

  // O11: lookupPlacedOrder
  const lookupUrl = 'http://127.0.0.1:55440/api/v1/orders/command-result';
  response = await fetch(lookupUrl, { headers: { 'idempotency-key': 'place-test-key-1' } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).data.orderId, placedOrderId);

  // O05: exchangeGuestOrderAccess
  const guestSessUrl = 'http://127.0.0.1:55440/api/v1/guest/order-sessions';
  const guestRes = await fetch(guestSessUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ orderId: placedOrderId, accessToken: placedData.guestAccessToken }),
  });
  assert.equal(guestRes.status, 200);

  // O06: readOrder
  response = await fetch(`http://127.0.0.1:55440/api/v1/orders/${placedOrderId}`, { headers: { 'x-guest-order-token': placedData.guestAccessToken } });
  assert.equal(response.status, 200);
  const readOrd = (await response.json()).data;
  assert.equal(readOrd.orderId, placedOrderId);
  assert.ok(readOrd.units.length >= 1);

  // O07: listOrders
  response = await fetch('http://127.0.0.1:55440/api/v1/orders', { headers: { cookie: `staff_session=${token}` } });
  assert.equal(response.status, 200);
  const ordList = (await response.json()).data;
  assert.ok(ordList.items.some(o => o.orderId === placedOrderId));

  // O08: createOrderEditQuote
  const editQuoteUrl = `http://127.0.0.1:55440/api/v1/orders/${placedOrderId}/edit-quotes`;
  const eqRes = await fetch(editQuoteUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedVersion: 1 }),
  });
  assert.equal(eqRes.status, 200);
  const eqData = (await eqRes.json()).data;
  assert.ok(eqData.editQuoteId);

  // O09: applyOrderEdit
  const applyEditUrl = `http://127.0.0.1:55440/api/v1/orders/${placedOrderId}/apply-edit`;
  const apRes = await fetch(applyEditUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ expectedVersion: 1, editQuoteId: eqData.editQuoteId, editQuoteVersion: 1, reason: 'Customer edit' }),
  });
  assert.equal(apRes.status, 200);
  const apData = (await apRes.json()).data;
  assert.equal(apData.editStatus, 'APPLIED');
  assert.equal(apData.version, 2);

  // O10: cancelOrderUnits
  const cancelUrl = `http://127.0.0.1:55440/api/v1/orders/${placedOrderId}/cancel-commands`;
  const cancelRes = await fetch(cancelUrl, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json', 'idempotency-key': 'cancel-test-key-1' },
    body: JSON.stringify({ expectedVersion: 2, scope: 'ALL', reason: 'Cancel order test' }),
  });
  assert.equal(cancelRes.status, 200);
  const cancelData = (await cancelRes.json()).data;
  assert.equal(cancelData.version, 3);
  assert.ok(cancelData.cancelledUnitIds.length >= 1);

  // P01: startOnlinePayment
  await client.query("INSERT INTO orders(id, channel, status, fulfillment_status, payment_status, total_vnd, version) VALUES ('ord_p01_test', 'ONLINE', 'PLACED', 'PENDING', 'UNPAID', 159900, 1)");
  const p01Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_p01_test/payment-attempts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentMethod: 'GATEWAY' }),
  });
  assert.equal(p01Res.status, 200);
  const p01Data = (await p01Res.json()).data;
  assert.ok(p01Data.attemptId);
  assert.equal(p01Data.status, 'PENDING');
  assert.equal(p01Data.amount, 159900);

  // P02: readPaymentAttempt
  const p02Res = await fetch(`http://127.0.0.1:55440/api/v1/orders/ord_p01_test/payment-attempts/${p01Data.attemptId}`);
  assert.equal(p02Res.status, 200);
  const p02Data = (await p02Res.json()).data;
  assert.equal(p02Data.attemptId, p01Data.attemptId);
  assert.equal(p02Data.status, 'PENDING');

  // P03: receivePaymentWebhook
  const p03Res = await fetch('http://127.0.0.1:55440/api/v1/webhooks/payments/momo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ eventId: 'evt_p03', orderId: 'ord_p01_test', attemptId: p01Data.attemptId, amount: 159900 }),
  });
  assert.equal(p03Res.status, 200);
  assert.equal((await p03Res.json()).data.received, true);

  // P04: listPaymentExceptions
  await client.query("UPDATE \"Account\" SET permissions = ARRAY['pos.sell','staff.manage','settings.write','audit.read','payments.read'] WHERE id='test-user'");
  await client.query("INSERT INTO payment_exceptions(id, kind, status, version) VALUES ('exc_p04', 'WEBHOOK_FAILURE', 'OPEN', 1)");
  const p04Res = await fetch('http://127.0.0.1:55440/api/v1/payments/exceptions', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(p04Res.status, 200);
  const p04Data = (await p04Res.json()).data;
  assert.ok(p04Data.items.length >= 1);

  // P05: resolvePaymentException
  const p05Res = await fetch('http://127.0.0.1:55440/api/v1/payments/exceptions/exc_p04/commands', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ expectedVersion: 1, command: 'RECONCILE', reason: 'Manual reconcile' }),
  });
  assert.equal(p05Res.status, 200);
  const p05Data = (await p05Res.json()).data;
  assert.equal(p05Data.status, 'RECONCILING');

  // P06: recordCashCollection
  await client.query("INSERT INTO orders(id, channel, status, fulfillment_status, payment_status, total_vnd, version) VALUES ('ord_pos_test', 'POS', 'PLACED', 'PENDING', 'UNPAID', 144900, 1)");
  await client.query("INSERT INTO order_units(id, order_id, product_id, variant_id, status, price_snapshot, version) VALUES ('unit_pos_1', 'ord_pos_test', $1, 'v_new', 'READY', '{\"unitPriceVnd\": 56700}', 1)", [createdProduct.id]);
  const shiftResponse = await fetch('http://127.0.0.1:55440/api/v1/cash-shifts', {
    method: 'POST', headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ openingAmount: 100000 }),
  });
  assert.equal(shiftResponse.status, 201);
  const posShift = (await shiftResponse.json()).data;
  const cashHeaders = { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' };
  // Exercise the same cart -> quote -> authenticated POS order -> cash flow as the UI.
  const posCartResponse = await fetch(cartUrl, { headers: { 'x-cart-id': 'new-pos-cart' } });
  const posCart = (await posCartResponse.json()).data;
  const posLineResponse = await fetch(addLineUrl, { method: 'POST', headers: { 'x-cart-id': posCart.id, 'content-type': 'application/json' }, body: JSON.stringify({ expectedVersion: posCart.version, productId: createdProduct.id, variantId: 'v_new', quantity: 1 }) });
  assert.equal(posLineResponse.status, 201);
  const posLine = (await posLineResponse.json()).data;
  const posQuoteResponse = await fetch(quoteUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cartId: posCart.id, cartVersion: posLine.version, channel: 'POS', fulfillment: { kind: 'PICKUP' } }) });
  assert.equal(posQuoteResponse.status, 201);
  const posQuote = (await posQuoteResponse.json()).data;
  const posOrderBody = JSON.stringify({ quoteId: posQuote.id, quoteVersion: posQuote.version, channel: 'POS', paymentMethod: 'CASH' });
  assert.equal((await fetch(placeOrderUrl, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': 'pos-auth-check' }, body: posOrderBody })).status, 401);
  const posOrderHeaders = { ...cashHeaders, 'idempotency-key': 'pos-flow-test' };
  const posOrderResponse = await fetch(placeOrderUrl, { method: 'POST', headers: posOrderHeaders, body: posOrderBody });
  assert.equal(posOrderResponse.status, 201);
  const posOrder = (await posOrderResponse.json()).data;
  const retryOrder = await fetch(placeOrderUrl, { method: 'POST', headers: posOrderHeaders, body: posOrderBody });
  assert.equal((await retryOrder.json()).data.orderId, posOrder.orderId);
  const reusedQuote = await fetch(placeOrderUrl, { method: 'POST', headers: { ...cashHeaders, 'idempotency-key': 'pos-flow-other' }, body: posOrderBody });
  assert.equal(reusedQuote.status, 409);
  assert.equal((await client.query('SELECT channel FROM orders WHERE id=$1', [posOrder.orderId])).rows[0].channel, 'POS');
  const posPayment = await fetch(`http://127.0.0.1:55440/api/v1/orders/${posOrder.orderId}/cash-collections`, { method: 'POST', headers: cashHeaders, body: JSON.stringify({ shiftId: posShift.shiftId, expectedOrderVersion: posOrder.version, tenderedAmount: posQuote.totals.total }) });
  assert.equal(posPayment.status, 200);
  const insufficient = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/cash-collections', {
    method: 'POST', headers: cashHeaders,
    body: JSON.stringify({ method: 'CASH', shiftId: posShift.shiftId, expectedOrderVersion: 1, tenderedAmount: 100000 }),
  });
  assert.equal(insufficient.status, 400);
  const p06Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/cash-collections', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ method: 'CASH', shiftId: posShift.shiftId, expectedOrderVersion: 1, tenderedAmount: 150000 }),
  });
  assert.equal(p06Res.status, 200);
  const p06Data = (await p06Res.json()).data;
  assert.equal(p06Data.paymentStatus, 'PAID');
  assert.equal(p06Data.changeAmount, 5100);
  const duplicate = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/cash-collections', {
    method: 'POST', headers: cashHeaders,
    body: JSON.stringify({ method: 'CASH', shiftId: posShift.shiftId, expectedOrderVersion: 2, tenderedAmount: 150000 }),
  });
  assert.equal(duplicate.status, 409);
  const closePos = await fetch(`http://127.0.0.1:55440/api/v1/cash-shifts/${posShift.shiftId}/close`, {
    method: 'POST', headers: cashHeaders, body: JSON.stringify({ expectedVersion: 1, countedAmount: 244900 + posQuote.totals.total }),
  });
  assert.equal(closePos.status, 200);
  assert.equal((await closePos.json()).data.expectedAmount, 244900 + posQuote.totals.total);

  // P07: requestRefund
  const p07Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/refunds', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ expectedOrderVersion: 2, unitIds: ['unit_pos_1'], reason: 'Defective item', returnDeliveryFee: false }),
  });
  assert.equal(p07Res.status, 200);
  const p07Data = (await p07Res.json()).data;
  assert.ok(p07Data.refundId);
  assert.equal(p07Data.status, 'PENDING');

  // P08: listRefunds
  const p08Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/refunds', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(p08Res.status, 200);
  const p08Data = (await p08Res.json()).data;
  assert.ok(p08Data.items.length >= 1);

  // P09: readInvoiceStatus
  const p09Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/invoice');
  assert.equal(p09Res.status, 200);
  const p09Data = (await p09Res.json()).data;
  assert.equal(p09Data.orderId, 'ord_pos_test');

  // P10: openCashShift
  const p10Res = await fetch('http://127.0.0.1:55440/api/v1/cash-shifts', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ openingAmount: 1000000 }),
  });
  assert.equal(p10Res.status, 201);
  const p10Data = (await p10Res.json()).data;
  assert.ok(p10Data.shiftId);
  assert.equal(p10Data.status, 'OPEN');

  // P11: closeCashShift
  const p11Res = await fetch(`http://127.0.0.1:55440/api/v1/cash-shifts/${p10Data.shiftId}/close`, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ expectedVersion: 1, countedAmount: 1144900, varianceReason: 'Balanced' }),
  });
  assert.equal(p11Res.status, 200);
  const p11Data = (await p11Res.json()).data;
  assert.equal(p11Data.status, 'CLOSED');
  assert.equal(p11Data.countedAmount, 1144900);

  // P12: readPosReceipt
  const p12Res = await fetch('http://127.0.0.1:55440/api/v1/orders/ord_pos_test/receipt', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(p12Res.status, 200);
  const p12Data = (await p12Res.json()).data;
  assert.ok(p12Data.lines.length >= 1);

  // P13: listCashShifts
  const p13Res = await fetch('http://127.0.0.1:55440/api/v1/cash-shifts', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(p13Res.status, 200);
  const p13Data = (await p13Res.json()).data;
  assert.ok(p13Data.items.length >= 1);

  // P14: reconcileRefund
  const p14Res = await fetch(`http://127.0.0.1:55440/api/v1/orders/ord_pos_test/refunds/${p07Data.refundId}/reconciliation-commands`, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ command: 'RECONCILE', expectedRefundVersion: 1, reason: 'Sync bank' }),
  });
  assert.equal(p14Res.status, 200);
  const p14Data = (await p14Res.json()).data;
  assert.equal(p14Data.status, 'UNKNOWN');

  // R01-R09 & S01: Reporting and Streams
  await client.query("UPDATE \"Account\" SET permissions = ARRAY['pos.sell','staff.manage','settings.write','audit.read','payments.read','reports.analytics','reports.finance','reports.inventory','reports.customers','reports.care','reports.export'] WHERE id='test-user'");

  // R01: collectClientEvent
  const r01Res = await fetch('http://127.0.0.1:55440/api/v1/analytics/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      eventId: 'event_test_1',
      schemaVersion: 1,
      eventType: 'VIEW_ITEM',
      occurredAt: '2026-11-20T03:00:00Z',
      properties: { productId: createdProduct.id },
    }),
  });
  assert.equal(r01Res.status, 202);
  const r01Data = (await r01Res.json()).data;
  assert.equal(r01Data.accepted, true);

  // R02: readFunnel
  const r02Res = await fetch('http://127.0.0.1:55440/api/v1/reports/funnel', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r02Res.status, 200);
  const r02Data = (await r02Res.json()).data;
  assert.ok(Array.isArray(r02Data.steps));
  assert.equal(r02Data.definitionVersion, 'funnel_v1');

  // R03: readFinanceReport
  const r03Res = await fetch('http://127.0.0.1:55440/api/v1/reports/finance', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r03Res.status, 200);
  const r03Data = (await r03Res.json()).data;
  assert.equal(r03Data.currency, 'VND');
  assert.equal(r03Data.definitionVersion, 'finance_v1');

  // R04: readInventoryReport
  const r04Res = await fetch('http://127.0.0.1:55440/api/v1/reports/inventory', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r04Res.status, 200);
  const r04Data = (await r04Res.json()).data;
  assert.ok(Array.isArray(r04Data.items));

  // R05: readRetentionAndRfm
  const r05Res = await fetch('http://127.0.0.1:55440/api/v1/reports/customers', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r05Res.status, 200);
  const r05Data = (await r05Res.json()).data;
  assert.ok(Array.isArray(r05Data.cohorts));
  assert.equal(r05Data.definitionVersion, 'rfm_v1');

  // R06: readServiceMetrics
  const r06Res = await fetch('http://127.0.0.1:55440/api/v1/reports/service', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r06Res.status, 200);
  const r06Data = (await r06Res.json()).data;
  assert.equal(r06Data.definitionVersion, 'care_v1');

  // R07: requestReportExport
  const r07Res = await fetch('http://127.0.0.1:55440/api/v1/reports/exports', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ reportType: 'FINANCE', format: 'CSV' }),
  });
  assert.equal(r07Res.status, 202);
  const r07Data = (await r07Res.json()).data;
  assert.ok(r07Data.exportId);
  assert.equal(r07Data.status, 'PENDING');

  // R08: readReportExport
  const r08Res = await fetch(`http://127.0.0.1:55440/api/v1/reports/exports/${r07Data.exportId}`, {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r08Res.status, 200);
  const r08Data = (await r08Res.json()).data;
  assert.equal(r08Data.exportId, r07Data.exportId);
  assert.equal(r08Data.status, 'READY');
  assert.ok(r08Data.downloadUrl);

  // R09: readCommercePerformance
  const r09Res = await fetch('http://127.0.0.1:55440/api/v1/reports/commerce-performance', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(r09Res.status, 200);
  const r09Data = (await r09Res.json()).data;
  assert.equal(r09Data.definitionVersion, 'commerce_v1');
  assert.ok(Array.isArray(r09Data.topProducts));

  // S01: subscribeToUpdates (SSE)
  const s01Res = await fetch('http://127.0.0.1:55440/api/v1/streams/updates?scope=KITCHEN', {
    headers: { accept: 'text/event-stream' },
  });
  assert.equal(s01Res.status, 200);
  assert.equal(s01Res.headers.get('content-type'), 'text/event-stream');
  const s01Text = await s01Res.text();
  assert.ok(s01Text.includes('SNAPSHOT_CHANGED'));

  // U01-U13: Customers, Privacy & CSKH
  await client.query("UPDATE \"Account\" SET permissions = ARRAY['pos.sell','staff.manage','settings.write','audit.read','payments.read','reports.analytics','reports.finance','reports.inventory','reports.customers','reports.care','reports.export','crm.read','crm.identity.manage','privacy.read','privacy.manage','care.read','care.write'] WHERE id='test-user'");

  // Seed customer test data
  await client.query("INSERT INTO customers(id, display_name, status, version) VALUES ('cus_test_1', 'Customer One', 'ACTIVE', 1), ('cus_test_2', 'Customer Two', 'ACTIVE', 1)");
  await client.query("INSERT INTO customer_identities(id, customer_id, type, value_hash) VALUES ('cid_test_1', 'cus_test_1', 'PHONE', 'hash_phone_1')");
  await client.query("INSERT INTO care_cases(id, customer_id, order_id, status, priority, version) VALUES ('case_test_1', 'cus_test_1', 'ord_pos_test', 'OPEN', 'HIGH', 1)");

  // U01: listCustomerProfiles
  const u01Res = await fetch('http://127.0.0.1:55440/api/v1/customers', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u01Res.status, 200);
  const u01Data = (await u01Res.json()).data;
  assert.ok(Array.isArray(u01Data.items));
  assert.ok(u01Data.items.some(c => c.customerId === 'cus_test_1'));

  // U02: readCustomerProfile
  const u02Res = await fetch('http://127.0.0.1:55440/api/v1/customers/cus_test_1', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u02Res.status, 200);
  const u02Data = (await u02Res.json()).data;
  assert.equal(u02Data.customerId, 'cus_test_1');
  assert.ok(Array.isArray(u02Data.identities));

  // U03: changeCustomerIdentity (Merge)
  const u03Res = await fetch('http://127.0.0.1:55440/api/v1/customers/identity-commands', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({
      command: 'MERGE',
      sourceCustomerId: 'cus_test_2',
      targetCustomerId: 'cus_test_1',
      expectedSourceVersion: 1,
      expectedTargetVersion: 1,
      reason: 'Duplicate test accounts',
    }),
  });
  assert.equal(u03Res.status, 200);
  const u03Data = (await u03Res.json()).data;
  assert.equal(u03Data.customerId, 'cus_test_1');
  assert.equal(u03Data.version, 2);
  assert.ok(u03Data.auditId);

  // U04: readConsentLedger
  await client.query("INSERT INTO consent_ledger(id, customer_id, notice_version, purpose, channel, granted, source) VALUES ('cst_test_1', 'cus_test_1', 'v1.0', 'ANALYTICS', 'WEB', true, 'BANNER')");
  const u04Res = await fetch('http://127.0.0.1:55440/api/v1/customers/cus_test_1/consents', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u04Res.status, 200);
  const u04Data = (await u04Res.json()).data;
  assert.equal(u04Data.customerId, 'cus_test_1');
  assert.ok(u04Data.records.length >= 1);

  // U05: recordConsentChoice
  const u05Res = await fetch('http://127.0.0.1:55440/api/v1/privacy/consents', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      customerId: 'cus_test_1',
      noticeVersion: 'v1.0',
      purpose: 'MARKETING',
      channel: 'WEB',
      granted: true,
      source: 'BANNER',
    }),
  });
  assert.equal(u05Res.status, 200);
  assert.equal((await u05Res.json()).data.recorded, true);

  // U06: submitPrivacyRequest
  const u06Res = await fetch('http://127.0.0.1:55440/api/v1/privacy/requests', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      customerId: 'cus_test_1',
      requestType: 'ACCESS',
      contact: 'user@example.com',
    }),
  });
  assert.equal(u06Res.status, 202);
  const u06Data = (await u06Res.json()).data;
  assert.ok(u06Data.requestId);
  assert.equal(u06Data.status, 'PROCESSING');

  // U07: processPrivacyRequest
  const u07Res = await fetch(`http://127.0.0.1:55440/api/v1/privacy/requests/${u06Data.requestId}/commands`, {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ command: 'APPROVE', expectedVersion: 1, reason: 'Verified identity' }),
  });
  assert.equal(u07Res.status, 200);
  const u07Data = (await u07Res.json()).data;
  assert.equal(u07Data.requestId, u06Data.requestId);
  assert.equal(u07Data.version, 2);

  // U08: submitOrderFeedback
  const u08Res = await fetch('http://127.0.0.1:55440/api/v1/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ orderId: 'ord_p01_test', rating: 5, comment: 'Delicious milk tea!' }),
  });
  assert.equal(u08Res.status, 201);
  const u08Data = (await u08Res.json()).data;
  assert.equal(u08Data.orderId, 'ord_p01_test');
  assert.equal(u08Data.rating, 5);

  // U09: listCareCases
  const u09Res = await fetch('http://127.0.0.1:55440/api/v1/care/cases', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u09Res.status, 200);
  const u09Data = (await u09Res.json()).data;
  assert.ok(Array.isArray(u09Data.items));
  assert.ok(u09Data.items.some(c => c.caseId === 'case_test_1'));

  // U10: updateCareCase
  const u10Res = await fetch('http://127.0.0.1:55440/api/v1/care/cases/case_test_1/commands', {
    method: 'POST',
    headers: { cookie: `staff_session=${token}`, 'x-csrf-token': data.csrfToken, 'content-type': 'application/json' },
    body: JSON.stringify({ command: 'ASSIGN', expectedVersion: 1, note: 'Handling customer issue' }),
  });
  assert.equal(u10Res.status, 200);
  const u10Data = (await u10Res.json()).data;
  assert.equal(u10Data.caseId, 'case_test_1');
  assert.equal(u10Data.status, 'IN_PROGRESS');
  assert.equal(u10Data.version, 2);

  // U11: readPrivacyRequest
  const u11Res = await fetch(`http://127.0.0.1:55440/api/v1/privacy/requests/${u06Data.requestId}`);
  assert.equal(u11Res.status, 200);
  const u11Data = (await u11Res.json()).data;
  assert.equal(u11Data.requestId, u06Data.requestId);
  assert.equal(u11Data.version, 2);

  // U12: readCareCase
  const u12Res = await fetch('http://127.0.0.1:55440/api/v1/care/cases/case_test_1', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u12Res.status, 200);
  const u12Data = (await u12Res.json()).data;
  assert.equal(u12Data.caseId, 'case_test_1');
  assert.ok(u12Data.messages.some(m => m.body === 'Handling customer issue'));

  // U13: listPrivacyRequests
  const u13Res = await fetch('http://127.0.0.1:55440/api/v1/privacy/requests', {
    headers: { cookie: `staff_session=${token}` },
  });
  assert.equal(u13Res.status, 200);
  const u13Data = (await u13Res.json()).data;
  assert.ok(Array.isArray(u13Data.items));
  assert.ok(u13Data.items.some(r => r.requestId === u06Data.requestId));
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['staff.manage'] WHERE id='test-user'");
  assert.equal((await auditGet('')).status,403);
  await client.query("UPDATE \"Account\" SET permissions=ARRAY['pos.sell'] WHERE id='test-user'");
  assert.equal((await membersGet('')).status,403);
  await client.query('UPDATE \"Account\" SET active=false WHERE id=$1', ['test-user']);
  assert.equal((await identity()).status, 401);
  await client.query('UPDATE \"Account\" SET active=true WHERE id=$1', ['test-user']);
  await client.query("UPDATE staff_sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1", [tokenHash]);
  assert.equal((await identity()).status, 401);
  await client.query("UPDATE staff_sessions SET expires_at=now()+interval '1 hour' WHERE token_hash=$1", [tokenHash]);
  const logout = csrf => fetch(logoutUrl, { method: 'DELETE', headers: { cookie: `staff_session=${token}`, ...(csrf ? {'x-csrf-token': csrf} : {}) } });
  assert.equal((await logout()).status, 403);
  assert.equal((await logout('wrong')).status, 403);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM staff_sessions WHERE token_hash=$1',[tokenHash])).rows[0].n, 1);
  response = await logout(data.csrfToken); assert.equal(response.status, 200);
  assert.equal((await response.json()).data.signedOut, true);
  assert.match(response.headers.get('set-cookie'), /staff_session=;/);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM staff_sessions WHERE token_hash=$1',[tokenHash])).rows[0].n, 0);
  assert.equal((await logout(data.csrfToken)).status, 401);
  assert.equal((await identity()).status, 401);
  response = await post({mfaChallengeId:challenge.challengeId,mfaCode:authenticator.generate(secret)}); assert.equal(response.status, 401);
  assert.equal((await client.query('SELECT count(*)::int AS n FROM staff_sessions')).rows[0].n, 0);
  response = await post({username:'tester',password:'test-password'}); const nextChallenge = (await response.json()).data.challengeId;
  await client.query('UPDATE \"Account\" SET last_totp_step=$1 WHERE id=$2', [String(Math.floor(Date.now() / 30000)), 'test-user']);
  response = await post({mfaChallengeId:nextChallenge,mfaCode:authenticator.generate(secret)}); assert.equal(response.status, 401, 'TOTP cannot be reused with another challenge');
  await client.query("UPDATE staff_mfa_challenges SET expires_at=now()-interval '1 second' WHERE id_hash=$1", [createHash('sha256').update(nextChallenge).digest('hex')]);
  response = await post({mfaChallengeId:nextChallenge,mfaCode:authenticator.generate(secret)}); assert.equal(response.status, 401, 'expired challenge is rejected');
  response = await post({username:'tester',password:'wrong'}); assert.equal(response.status, 401);
  for (let i = 0; i < 4 && response.status !== 429; i++) response = await post({username:'tester',password:'wrong'});
  assert.equal(response.status, 429, 'rate limit applies');
  console.log('A01 integration passed: password, invalid OTP, valid OTP, cookie, session, replay, expiry, rate limit');
} finally {
  if (api) api.kill();
  if (client) await client.end();
  if (started) await pg.stop();
  await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
}
