import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('master work queue can resume a pending account without requesting another code',()=>{
 const admin=read('app/js/admin.js');
 assert.match(admin,/data\.provisionClient\(resend\?'resend':'status'/);
 assert.match(admin,/row\.has_business\|\|row\.state==='password'/);
 assert.match(admin,/advanceConfirmed\(result/);
 assert.match(read('app/js/alta-cuenta.js'),/Volver y retomar después/);
 assert.match(read('app/js/data/supabase.js'),/masterWorkQueue:\(\)=>proRpc\('installer_work_queue'\)/);
});
test('work queue is restricted to the authenticated operator and ignores example appointments',()=>{
 const sql=read('supabase/migrations/20261230032257_installer_work_queue_qa.sql');
 assert.match(sql,/not public\.is_platform_master\(\)/);
 assert.match(sql,/b\.created_by=auth\.uid\(\)/);
 assert.match(sql,/c\.master_id=auth\.uid\(\)/);
 assert.match(sql,/not coalesce\(a\.example,false\)/);
 assert.match(sql,/revoke all .* from public,anon,authenticated,service_role/);
});
