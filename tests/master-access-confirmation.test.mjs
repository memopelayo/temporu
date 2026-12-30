import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/js/admin.js',import.meta.url),'utf8');
const prompt=Function(source.slice(source.indexOf('function masterAccessPrompt('),source.indexOf('async function submitPanelForm('))+';return masterAccessPrompt;')();
const detail={id:'marca',users:[{user_id:'a',email:'admin@example.invalid',role:'admin',suspended:false},{user_id:'b',email:'gerente@example.invalid',role:'general_manager',delegated:true},{user_id:'c',email:'dueno@example.invalid',role:'owner'},{user_id:'d',email:'pausado@example.invalid',role:'admin',suspended:true}]};
test('master access confirmation names the target, scope and reversible effect',()=>{
 assert.match(prompt(detail,{business:'marca',user:'a',kind:'suspend'},'Negocio A'),/admin@example\.invalid en Negocio A.*reactives/);
 assert.match(prompt(detail,{business:'marca',user:'d',kind:'reactivate'},'Negocio A'),/Recuperará los permisos/);
 assert.match(prompt(detail,{business:'marca',user:'b',kind:'revoke_pro'},'Negocio A'),/todos los accesos Pro.*dueño deberá asignarlos de nuevo/);
});
test('master access confirmation declines owner, wrong business, wrong action and stale target',()=>{
 for(const p of [{business:'otra',user:'a',kind:'suspend'},{business:'marca',user:'c',kind:'suspend'},{business:'marca',user:'a',kind:'reactivate'},{business:'marca',user:'z',kind:'suspend'}])assert.equal(prompt(detail,p,'Negocio A'),'');
});
