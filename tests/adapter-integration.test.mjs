// Integrated adapter regression; SDK replaced locally, no network or real configuration.
// Requires Node >=22.15 (module.registerHooks).
import { registerHooks } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSupabaseAdapter } from '../app/js/data/supabase.js';

const SDK = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === SDK) return {url: 'data:text/javascript,'+encodeURIComponent('export const createClient = (...args) => globalThis.__temporuTestFactory(...args);'), shortCircuit:true};
    if (/^https?:/.test(specifier)) throw Error('Unexpected remote module');
    return next(specifier,context);
  }
});
test.after(()=>{ hook.deregister(); delete globalThis.__temporuTestFactory; });
const id='00000000-0000-4000-8000-000000000001';
const member={id,slug:'ficticio',name:'Negocio ficticio',role:'owner',suspended:false};
const session={user:{id,email:'fixture@example.invalid'}};
function setup({rpc=async()=>({data:[],error:null}),invoke=async()=>({data:{sent:true},error:null}),from=()=>{throw Error('Unexpected table query');}}={}) {
  let count=0;
  const calls=[];
  globalThis.__temporuTestFactory=(url,key,opts)=>{
    count++;
    assert.equal(url,'https://fixture.supabase.co');
    assert.equal(key,'sb_publishable_fixture_only');
    assert.equal(opts.auth.detectSessionInUrl,false);
    return {auth:{getSession:async()=>({data:{session},error:null})},
      rpc:async(name,args)=>{calls.push({name,args});return rpc(name,args);},
      functions:{invoke:async(name,args)=>{calls.push({name,args});return invoke(name,args);}},from};
  };
  return {data:createSupabaseAdapter({url:'https://fixture.supabase.co',anonKey:'sb_publishable_fixture_only'}),calls,count:()=>count};
}
const input={slug:'ficticio',serviceId:id,staffId:id,date:'2030-01-01',start:600,name:'Fixture',whatsapp:'0000000000',email:'fixture@example.invalid'};
test('same actual adapter shares one client between Auth, Team, and public booking',async()=>{
  const s=setup({rpc:async(name)=>({data:name==='team_my_businesses'?[member]:name==='public_book'?{code:'FICTICIO'}:[],error:null})});
  assert.equal((await s.data.session()).user.id,id);
  assert.deepEqual(await s.data.team.businesses(),[member]);
  assert.deepEqual(await s.data.team.invites(),[]);
  assert.equal((await s.data.bookPublic(input)).code,'FICTICIO');
  assert.equal(s.count(),1);
  assert.deepEqual(s.calls.map(x=>x.name),['team_my_businesses','team_my_invites','public_book']);
  assert.equal(s.calls[2].args.p_email,'fixture@example.invalid');
});
test('public booking never drops a required email, even if server is outdated',async()=>{
  const s=setup({rpc:async()=>({data:null,error:{code:'PGRST202',message:'schema cache'}})});
  await assert.rejects(s.data.bookPublic({...input,email:' Fixture@Example.Invalid '}));
  assert.equal(s.calls.length,1); assert.equal(s.calls[0].args.p_email,'fixture@example.invalid');
  await assert.rejects(s.data.bookPublic({...input,email:''}),/correo electrónico/);
  assert.equal(s.calls.length,1);
});
test('public booking with ordinary error does not retry',async()=>{
  const s=setup({rpc:async()=>({data:null,error:{message:'Horario no disponible',code:'P0001'}})});
  await assert.rejects(s.data.bookPublic({...input,email:'fixture@example.invalid'}));
  assert.equal(s.calls.length,1);
});
test('existing confirmation, onboarding and summary Edge Function routes remain intact (mock only)',async()=>{
  const s=setup({invoke:async(name)=>({data:name==='alta-cliente'?{ok:true,confirmed:true,userId:id}:{sent:true},error:null})});
  assert.equal((await s.data.sendCitaConfirmacion(' fixture ')).sent,true);
  assert.equal((await s.data.provisionClient('status',{email:' Fixture@Example.Invalid '})).confirmed,true);
  assert.equal((await s.data.provisionClient('verify',{email:' Fixture@Example.Invalid ', token:'12 34 56'})).confirmed,true);
  assert.equal((await s.data.sendResumen(id)).sent,true);
  assert.deepEqual(s.calls,[
    {name:'cita-confirmacion',args:{body:{code:'FIXTURE'}}},
    {name:'alta-cliente',args:{body:{action:'status',email:'fixture@example.invalid'}}},
    {name:'alta-cliente',args:{body:{action:'verify',email:'fixture@example.invalid',token:'123456'}}},
    {name:'alta-resumen',args:{body:{businessId:id}}}
  ]);
});
test('revoked Team RPC propagates error without querying owner tables',async()=>{
  const s=setup({rpc:async()=>({data:null,error:{code:'42501',message:'No autorizado'}})});
  await assert.rejects(s.data.team.agenda(id,'2030-01-01'),{code:'42501'});
  assert.equal(s.calls.length,1);
});
test('owner actual adapter retains snapshot, uses one atomic RPC and reloads',async()=>{
  let business={id,name:'Negocio ficticio',slug:'ficticio',giro_id:'barberia',address:'',lat:null,lng:null,whatsapp:'',hours:[],cancel_hours:2,plan:'barberia',plan_status:'activo',plan_expires_at:null,brand_color:null,logo_path:null,example_loaded:false};
  let reads=0;
  const s=setup({
    from(table){
      reads++;
      const q={select(){return q;},eq(k,v){assert.equal(v,id);return q;},order(){return q;},
        maybeSingle:async()=>({data:structuredClone(business),error:null}),
        then(resolve,reject){return Promise.resolve({data:[],error:null}).then(resolve,reject);}};
      return q;
    },
    rpc:async(name,args)=>{
      assert.equal(name,'save_agenda_atomic');
      assert.equal(args.p_business_id,id);
      assert.equal(args.p_operations.length,1);
      assert.deepEqual(args.p_operations[0].patch,{name:'Nuevo nombre'});
      business={...business,name:'Nuevo nombre'};
      return {data:1,error:null};
    }
  });
  const state=await s.data.load(id);
  assert.equal(state.business.name,'Negocio ficticio');
  state.business.name='Nuevo nombre';
  const fresh=await s.data.save(state);
  assert.equal(fresh.business.name,'Nuevo nombre');
  assert.equal(reads,12);
  assert.equal(s.calls.length,1);
  await assert.rejects(s.data.save(state));
  assert.equal(s.calls.length,1);
});
test('known browser origin calls atomic attributed RPC with category only',async()=>{
 const s=setup({rpc:async()=>({data:{code:'FIXTURE'},error:null})});
 await s.data.bookPublic({...input,email:'Fixture@Example.Invalid',bookingOrigin:'instagram',referrer:'PRIVATE_URL'});
 assert.equal(s.calls.length,1);assert.equal(s.calls[0].name,'public_book_attributed');
 assert.equal(s.calls[0].args.p_origin,'instagram');assert.equal(s.calls[0].args.p_email,'fixture@example.invalid');assert(!JSON.stringify(s.calls).includes('PRIVATE_URL'));
});
test('missing attributed RPC falls back to existing booking only on PGRST202, preserving email',async()=>{
 const s=setup({rpc:async name=>name==='public_book_attributed'?{data:null,error:{code:'PGRST202'}}:{data:{code:'FIXTURE'},error:null}});
 await s.data.bookPublic({...input,email:'fixture@example.invalid',bookingOrigin:'google'});
 assert.deepEqual(s.calls.map(x=>x.name),['public_book_attributed','public_book']);
 assert.equal(s.calls[1].args.p_email,'fixture@example.invalid');
 assert(!('p_origin' in s.calls[1].args));
});
test('attribution ordinary business/transport error does not retry a possibly created booking',async()=>{
 const s=setup({rpc:async()=>({data:null,error:{code:'P0001',message:'Reserva no disponible'}})});
 await assert.rejects(s.data.bookPublic({...input,bookingOrigin:'whatsapp'}));
 assert.equal(s.calls.length,1);
});
test('public changes dispatch only after a successful database operation',async()=>{
 const s=setup({rpc:async()=>({data:{code:'FIXTURE'},error:null})});
 await s.data.reschedulePublic({code:'FIXTURE',date:'2030-01-02',start:600});
 await s.data.cancelPublic('FIXTURE');
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(s.calls.map(x=>x.name),['public_reschedule','appointment-updates','public_cancel','appointment-updates']);
 assert.deepEqual(s.calls[1].args.body,{code:'FIXTURE'});
 const failed=setup({rpc:async()=>({data:null,error:{code:'P0001',message:'No disponible'}})});
 await assert.rejects(failed.data.cancelPublic('FIXTURE'));
 await assert.rejects(failed.data.reschedulePublic({code:'FIXTURE',date:'2030-01-02',start:600}));
 assert.deepEqual(failed.calls.map(x=>x.name),['public_cancel','public_reschedule']);
});
