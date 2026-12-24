begin;
do $$ begin if exists(select 1 from public.businesses) or exists(select 1 from auth.users) then raise exception 'QA not empty'; end if; end $$;
insert into auth.users(id,email) values
('10000000-0000-4000-8000-000000000001','media-owner@example.invalid'),
('10000000-0000-4000-8000-000000000002','media-admin@example.invalid');
insert into public.businesses(id,slug,name,giro_id,hours,plan) values
('20000000-0000-4000-8000-000000000001','qa-media-a','QA A','salon','[]','barberia'),
('20000000-0000-4000-8000-000000000002','qa-media-b','QA B','salon','[]','solo');
insert into public.business_members(business_id,user_id,role) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner'),
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','admin'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','owner');
do $$
declare a uuid:='20000000-0000-4000-8000-000000000001'; b uuid:='20000000-0000-4000-8000-000000000002'; owner_id uuid:='10000000-0000-4000-8000-000000000001'; admin_id uuid:='10000000-0000-4000-8000-000000000002'; v uuid; stale uuid; r jsonb; tomb uuid;
begin
 if has_function_privilege('authenticated','public.business_media_finish(uuid,uuid,text,uuid,text,int,int,int)','execute') or has_function_privilege('anon','public.business_media_public(uuid)','execute') or not has_function_privilege('service_role','public.business_media_begin(uuid,uuid,text,uuid)','execute') then raise exception 'FAIL grants'; end if;
 begin perform public.business_media_begin(a,admin_id,'logo',null);raise exception 'FAIL admin without permission';exception when insufficient_privilege then null;end;
 begin perform public.business_media_begin(b,admin_id,'logo',null);raise exception 'FAIL other tenant';exception when insufficient_privilege then null;end;
 begin perform public.business_media_begin(a,owner_id,'professional',null);raise exception 'FAIL personal media';exception when invalid_parameter_value then null;end;
 v:=public.business_media_begin(a,owner_id,'logo',null);
 stale:=public.business_media_begin(a,owner_id,'logo',null);
 begin perform public.business_media_finish(a,owner_id,'logo',v,repeat('a',64),128001,10,10);raise exception 'FAIL oversize';exception when invalid_parameter_value then null;end;
 r:=public.business_media_finish(a,owner_id,'logo',v,repeat('a',64),120000,384,300);
 if r->>'version'<>v::text or public.business_media_public(a)->'logo'->>'version'<>v::text then raise exception 'FAIL activation';end if;
 begin perform public.business_media_finish(a,owner_id,'logo',stale,repeat('b',64),1000,20,20);raise exception 'FAIL stale CAS';exception when serialization_failure then null;end;
 insert into temporu_team_private.admin_permissions(business_id,user_id,permission) values(a,admin_id,'business.brand');
 stale:=public.business_media_begin(a,admin_id,'local',null);
 delete from temporu_team_private.admin_permissions where business_id=a and user_id=admin_id and permission='business.brand';
 begin perform public.business_media_finish(a,admin_id,'local',stale,repeat('b',64),1000,20,20);raise exception 'FAIL revoked during upload';exception when insufficient_privilege then null;end;
 r:=public.business_media_remove(a,owner_id,'logo',v);tomb:=(r->>'revision')::uuid;
 if public.business_media_public(a)->'logo'->>'version' is not null or tomb=v then raise exception 'FAIL removal';end if;
 begin perform public.business_media_begin(a,owner_id,'logo',null);raise exception 'FAIL tombstone CAS';exception when serialization_failure then null;end;
 v:=public.business_media_begin(b,owner_id,'local',null);
 perform public.business_media_finish(b,owner_id,'local',v,repeat('c',64),300000,1200,800);
 if public.business_media_public(a)->'local' is not null or public.business_media_public(b)->'local'->>'version'<>v::text then raise exception 'FAIL isolation or Solo';end if;
 update public.businesses set plan_status='consulta' where id=b;
 if (public.business_media_state(b,owner_id)->>'writable')::boolean then raise exception 'FAIL read-only';end if;
 begin perform public.business_media_begin(b,owner_id,'logo',null);raise exception 'FAIL read-only write';exception when insufficient_privilege then null;end;
 for i in 1..5 loop perform public.business_media_begin(a,owner_id,'logo',tomb);end loop;
 begin perform public.business_media_begin(a,owner_id,'logo',tomb);raise exception 'FAIL quota';exception when raise_exception then if sqlerrm<>'media_quota' then raise;end if;end;
end $$;
rollback;
select 'PASS V32 owner/admin authorization, isolation, CAS, revoke, caps, quota, Solo, read-only, RPC grants' result;
