begin;
do $$ begin if exists(select 1 from public.businesses) or exists(select 1 from auth.users) or exists(select 1 from temporu_team_private.media_attempts) then raise exception 'QA not empty';end if;end $$;
insert into auth.users(id,email) values('10000000-0000-4000-8000-000000000001','qa-lifecycle@example.invalid');
insert into public.businesses(id,slug,name,giro_id,hours,plan) values
('20000000-0000-4000-8000-000000000001','qa-lifecycle-a','QA A','salon','[]','solo'),
('20000000-0000-4000-8000-000000000002','qa-lifecycle-b','QA B','salon','[]','solo');
insert into public.business_members values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner',null),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','owner',null);
do $$
declare a uuid:='20000000-0000-4000-8000-000000000001'; b uuid:='20000000-0000-4000-8000-000000000002'; u uuid:='10000000-0000-4000-8000-000000000001';
 v1 uuid; v2 uuid; v3 uuid; orphan uuid; recent uuid; deleted_business_orphan uuid; j jsonb; token uuid; old_attempts int;
begin
 if has_function_privilege('authenticated','public.business_media_gc_claim(int,boolean)','execute') or has_function_privilege('anon','public.business_media_record_archive(uuid,text,text,text,text,text)','execute') or not has_function_privilege('service_role','public.business_media_gc_done(uuid,uuid)','execute') then raise exception 'FAIL grants';end if;
 v1:=public.business_media_begin(a,u,'logo',null);perform public.business_media_finish(a,u,'logo',v1,repeat('a',64),1000,30,30);
 v2:=public.business_media_begin(a,u,'logo',v1);perform public.business_media_finish(a,u,'logo',v2,repeat('b',64),1000,30,30);
 v3:=public.business_media_begin(a,u,'logo',v2);perform public.business_media_finish(a,u,'logo',v3,repeat('c',64),1000,30,30);
 if not exists(select 1 from temporu_team_private.media_attempts where version=v1 and retired_at is not null) or not exists(select 1 from temporu_team_private.media_attempts where version=v2 and retired_at is not null) then raise exception 'FAIL retirement trigger';end if;
 update temporu_team_private.media_attempts set retired_at=clock_timestamp()-interval '8 days' where version in(v1,v2);
 orphan:=public.business_media_begin(a,u,'local',null);recent:=public.business_media_begin(a,u,'local',null);
 update temporu_team_private.media_attempts set created_at=clock_timestamp()-interval '49 hours' where version=orphan;
 deleted_business_orphan:=public.business_media_begin(b,u,'local',null);
 delete from public.businesses where id=b;
 if not exists(select 1 from temporu_team_private.media_attempts where version=deleted_business_orphan) then raise exception 'FAIL business delete loses ledger';end if;
 if jsonb_array_length(public.business_media_gc_claim(8,true))<>1 then raise exception 'FAIL eligible orphan only';end if;
 -- Lease prevents duplicate claim; expired lease may be retried with a new token.
 if jsonb_array_length(public.business_media_gc_claim(8,true))<>0 then raise exception 'FAIL lease';end if;
 update temporu_team_private.media_attempts set gc_lease_until=clock_timestamp()-interval '1 second' where version=orphan;
 j:=public.business_media_gc_claim(8,false);
 if j->0->>'version'<>orphan::text then raise exception 'FAIL orphan';end if;
 token:=(j->0->>'gc_token')::uuid;
 if public.business_media_gc_done(orphan,gen_random_uuid()) or not public.business_media_gc_done(orphan,token) then raise exception 'FAIL acknowledgement';end if;
 begin perform public.business_media_record_archive(v1,'m','r2','drive',repeat('d',64),repeat('e',64));raise exception 'FAIL wrong digest';exception when invalid_parameter_value then null;end;
 perform public.business_media_record_archive(v1,'m','r2','drive',repeat('a',64),repeat('e',64));
 perform public.business_media_record_archive(v2,'m2','r2-2','drive-2',repeat('b',64),repeat('f',64));
 perform public.business_media_record_archive(v3,'m3','r2-3','drive-3',repeat('c',64),repeat('1',64));
 if jsonb_array_length(public.business_media_gc_claim(8,false))<>0 then raise exception 'FAIL archived disabled';end if;
 j:=public.business_media_gc_claim(8,true);
 if jsonb_array_length(j)<>1 or j->0->>'version'<>v1::text then raise exception 'FAIL only older archived; retain current and previous';end if;
 if not public.business_media_gc_done(v1,(j->0->>'gc_token')::uuid) then raise exception 'FAIL archive acknowledgement';end if;
 select attempts into old_attempts from temporu_team_private.media_budget where business_id=a;
 update temporu_team_private.media_month_budget set attempts=1000;
 begin perform public.business_media_begin(a,u,'local',null);raise exception 'FAIL global cap';exception when raise_exception then if sqlerrm<>'media_quota' then raise;end if;end;
 if old_attempts<>(select attempts from temporu_team_private.media_budget where business_id=a) then raise exception 'FAIL budget rollback';end if;
 update temporu_team_private.media_month_budget set month_utc=month_utc-interval '1 month';
 perform public.business_media_begin(a,u,'local',null);
 if (select attempts from temporu_team_private.media_month_budget)<>1 then raise exception 'FAIL month rollover';end if;
end $$;
rollback;
select 'PASS V33 leases, archive proof, active/previous protection, global quota, retained ledger, RPC grants' result;
