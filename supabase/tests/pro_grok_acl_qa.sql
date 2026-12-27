-- QA only; guard against accidental direct table access or new anonymous privileged APIs.
begin;
do $qa$
declare unexpected text; bad text;
begin
 if has_schema_privilege('anon','temporu_pro','USAGE') or has_schema_privilege('anon','temporu_team_private','USAGE') then
  raise exception 'Anonymous private schema access'; end if;
 select string_agg(n.nspname||'.'||c.relname,', ') into bad
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','temporu_pro','temporu_team_private') and c.relkind in ('r','p')
 and (not c.relrowsecurity or has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
 or (n.nspname<>'public' and has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')));
 if bad is not null then raise exception 'Unexpected table ACL/RLS: %',bad; end if;
 select string_agg(n.nspname||'.'||p.proname,', ') into unexpected
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname in ('public','temporu_pro','temporu_team_private') and p.prosecdef
 and has_function_privilege('anon',p.oid,'EXECUTE')
 and not (n.nspname='public' and p.proname in ('is_member','pro_public_locations','public_appointment','public_book','public_book_attributed','public_business','public_cancel','public_reschedule','rls_auto_enable'));
 if unexpected is not null then raise exception 'Unexpected anonymous privileged function: %',unexpected; end if;
 if has_function_privilege('anon','temporu_team_private.create_invite(uuid,text,text,jsonb)','EXECUTE')
 or not has_function_privilege('authenticated','temporu_team_private.create_invite(uuid,text,text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','temporu_team_private.clean_invite_permissions(jsonb)','EXECUTE')
 or has_function_privilege('authenticated','temporu_team_private.team_admin_slot_taken(uuid)','EXECUTE')
 or has_function_privilege('authenticated','temporu_team_private.assign_appointment_reference()','EXECUTE')
 or has_function_privilege('authenticated','temporu_team_private.make_appointment_reference()','EXECUTE')
 then raise exception 'Unexpected helper ACL';end if;
end $qa$;
select 'ok' as grok_acl_fixture;
rollback;
