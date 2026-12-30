import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('operator tabs, explicit resend, confirmation and provider failures are represented',()=>{
 const a=read('app/js/admin.js');
 for(const tab of ['inicio','negocios','sistema','ajustes'])assert.ok(a.includes("'"+tab+"'"));
 assert.match(a,/Reenviar liga para crear contraseña/);
 assert.match(a,/typed!==phrase/);
 assert.match(a,/masterTestAction\(id,action,typed\)/);
 assert.match(a,/No se confirmó respuesta/);
 assert.match(a,/no solo este entorno/);
});
test('test deletion and history are private, scoped and fail closed',()=>{
 const s=read('supabase/migrations/20261230042853_operator_panel_safety_audit_qa.sql');
 for(const pattern of [/created_by=auth.uid\(\) for update/,/not exists\(select 1 from public.appointments/,/not exists\(select 1 from public.clients/,/not exists\(select 1 from temporu_pro.locations/,/b.plan_status<>'consulta'/,/marked_by=auth.uid\(\)/,/e.operator_id=auth.uid\(\)/,/Usa la eliminación protegida/])assert.match(s,pattern);
});
test('provider probe requires verified master, uses fixed endpoint and only returns selected plan fields',()=>{
 const s=read('supabase/functions/operator-system/index.ts');
 assert.ok(s.indexOf('await requireMaster(req)')<s.indexOf('Promise.all([hosting(origin),brevo()])'));
 assert.match(s,/https:\/\/api\.brevo\.com\/v3\/account/);
 assert.match(s,/AbortSignal.timeout\(4500\)/);
 assert.match(s,/creditsType/);
 assert.doesNotMatch(s,/return json\(payload\)/);
});