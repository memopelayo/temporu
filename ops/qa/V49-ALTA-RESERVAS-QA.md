# V49 — Alta y ciclo de reserva QA (2026-12-25)

**Solo** Supabase QA `rtvtfhdwfemyjfqjpnrm`, rama `desarrollo/team-test`. Sin cambios en producción ni en DNS.

## Implementado
Despliegue directo a QA de las tres Edge Functions existentes en la rama; todas ACTIVE v1.
- alta-cliente: verify_jwt=true, gate master. La confirmación de identidad vía Supabase Auth sigue prevista para un alta autorizada; no se disparó en esta prueba.
- alta-resumen: verify_jwt=true, gate master y negocio creado por ese master.
- cita-confirmacion: verify_jwt=false según diseño existente; código de cita valida acceso, destinatario de BD, no del cuerpo.

Transformaciones **solo de los archivos desplegados**, no de los originales del repo: sustituir todas las apariciones de `https://temporu.com` por `https://temporu-booking-router-test.memopelayo.workers.dev` en los archivos necesarios; en alta-resumen sustituir `Deno.env.get('RESUMEN_EMAIL_ENABLED') !== 'true'` por `!qaEmailEnabled()` y agregar `function qaEmailEnabled() { return false; }`; en cita-confirmacion sustituir `Deno.env.get('CITA_EMAIL_ENABLED') || ''` por `'false'`. Brevo/Resend deshabilitados por código en esta versión QA. Para activar en QA más adelante se requiere despliegue revisado, proveedor verificado y destinatario controlado. No modificar producción.
Blobs originales:
- alta-cliente/index.ts: 3d178f7e575e389b29b9619837dd47fe334e81c1
- alta-resumen/index.ts: 842840fc00f41048f709b506e13cf5f09e1c94b0
- cita-confirmacion/index.ts: 67390ef4adf584bb4ca5368e514cd6a183e97854
- _shared/http.js: fe04e0177586586e698cc9cee98bb45ea7d5fef9
- _shared/master.js: a720e5c8f53716a9a1683946417c72a29e131a54
- _shared/cita-correo.mjs: b31959a74007f3ddd50536405529c03d68e3753c
- _shared/cita-envio.mjs: f680e9d10ecc7eb93ec7f3c19785917c5139e193
- _shared/resumen-correo.mjs: 42aa4acd432357e346298d505ad44207f4049eb1

## Evidencia
Prueba real de RPC en QA, transacción revertida, identidades y negocio ficticios sin persistencia. Resultado: PASS alta Team, reserva por alias como anon, bloqueo de doble reserva, reprogramación, cancelación y liberación del horario. La primera ejecución falló por intentar llamar una función interna city_today directamente como anon; se corrigió el *test* usando zona horaria, sin extender privilegios. No es prueba del flujo móvil ni de correos reales.

## Pendientes
- Acceso al panel QA con cuenta master real de pruebas (si aún no existe); crear negocio ficticio persistente desde UI, verificar alta Auth, fotos R2 (infra aprobada previamente), reservas y correo de prueba controlado.
- No activar producción, enlaces limpios definitivos ni envío Brevo sin validación.
- Google Drive automático pendiente de configuración independiente.

## Reproducir en QA exclusivamente
```sql
begin;
insert into auth.users(id,email,email_confirmed_at) values
('49000000-0000-4000-8000-000000000001','qa-v49-master@example.invalid',now()),
('49000000-0000-4000-8000-000000000002','qa-v49-owner@example.invalid',now());
insert into public.platform_masters(email) values ('qa-v49-master@example.invalid');
insert into public.alta_clientes(user_id,email,master_id,confirmed_at) values
('49000000-0000-4000-8000-000000000002','qa-v49-owner@example.invalid','49000000-0000-4000-8000-000000000001',now());
set local role authenticated;
select set_config('request.jwt.claim.sub','49000000-0000-4000-8000-000000000001',true);
select set_config('temporu.v49_business',public.team_create_business(jsonb_build_object(
'ownerId','49000000-0000-4000-8000-000000000002','name','QA V49 Salón Ficticio','slug','qa-v49-salon','giroId','salon','plan','barberia',
'hours',(select jsonb_agg(jsonb_build_object('dow',n,'closed',false,'open','09:00','close','18:00')) from generate_series(0,6)n),
'services',jsonb_build_array(jsonb_build_object('name','Servicio ficticio','durationMin',30,'price',100)),
'staff',jsonb_build_array(jsonb_build_object('name','Profesional','ownerProfile',true))))::text,true);
reset role;
select set_config('temporu.v49_service',(select id::text from public.services where business_id=current_setting('temporu.v49_business')::uuid limit 1),true);
select set_config('temporu.v49_staff',(select id::text from public.staff where business_id=current_setting('temporu.v49_business')::uuid limit 1),true);
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$
declare d date:=(now() at time zone 'America/Mexico_City')::date+3; a jsonb; c text; sid uuid:=current_setting('temporu.v49_service')::uuid; st text:=current_setting('temporu.v49_staff');
begin
 a:=public.public_book('qa-v49-salon',sid,st,d,'10:00','Cliente ficticio','0000000000','qa-v49-client@example.invalid');
 if a->>'status'<>'confirmada' or a->>'price'<>'100' or length(a->>'code')<>12 then raise exception 'TEST: book'; end if;
 c:=a->>'code';
 begin perform public.public_book('qa-v49-salon',sid,st,d,'10:00','Otro ficticio','0000000001',null); raise exception 'TEST: double booking allowed'; exception when others then if sqlerrm not like '%acaba de ocuparse%' then raise; end if; end;
 a:=public.public_reschedule(c,d,'11:00');
 if a->>'start'<>'11:00' or a->>'code'<>c then raise exception 'TEST: reschedule'; end if;
 a:=public.public_cancel(c);
 if a->>'status'<>'cancelada' then raise exception 'TEST: cancel'; end if;
 a:=public.public_book('qa-v49-salon',sid,st,d,'11:00','Otro ficticio','0000000001',null);
 if a->>'status'<>'confirmada' then raise exception 'TEST: reopen canceled slot'; end if;
 perform set_config('temporu.v49_result','PASS: alta Team, reserva por alias, bloqueo de doble reserva, cambio, cancelación, horario liberado',true);
end $$;
reset role;
select current_setting('temporu.v49_result') as result;
rollback;
```
