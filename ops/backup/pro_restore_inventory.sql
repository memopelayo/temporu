-- Run on frozen source snapshot and separately on restored QA instance. Compare JSON exactly
-- with code_revision and capture ID. This inventory contains no row data or secrets.
select jsonb_build_object(
 'brands',(select count(*) from temporu_pro.brands),
 'locations',(select count(*) from temporu_pro.locations),
 'assignments',(select count(*) from temporu_pro.assignments),
 'invitations',(select count(*) from temporu_pro.invitations),
 'commercial_events',(select count(*) from temporu_pro.commercial_events),
 'authenticated_commercial_read',has_table_privilege('authenticated','temporu_pro.commercial_events','SELECT'),
 'invite_delivery',(select count(*) from temporu_pro.invite_delivery),
 'alerts',(select count(*) from temporu_pro.alerts),
 'alert_events',(select count(*) from temporu_pro.alert_events),
 'alert_preferences',(select count(*) from temporu_pro.alert_preferences),
 'authenticated_alert_preferences_read',has_table_privilege('authenticated','temporu_pro.alert_preferences','SELECT'),
 'anon_alert_preferences',has_function_privilege('anon','public.pro_alert_preferences(uuid,uuid)','EXECUTE'),
 'authenticated_alert_preferences_rpc',has_function_privilege('authenticated','public.pro_alert_preferences(uuid,uuid)','EXECUTE'),
 'authenticated_invite_read',has_table_privilege('authenticated','temporu_pro.invitations','SELECT'),
 'anon_accept_invite',has_function_privilege('anon','public.pro_accept_invite(uuid)','EXECUTE'),
 'rls_tables',(select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='temporu_pro' and c.relkind='r' and c.relrowsecurity),
 'privileged_functions',(select jsonb_agg(n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' order by n.nspname,p.proname,pg_get_function_identity_arguments(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='temporu_pro' or (n.nspname='public' and left(p.proname,4)='pro_')),
 'triggers',(select jsonb_agg(t.tgname order by t.tgname) from pg_trigger t where not t.tgisinternal and left(t.tgname,4)='pro_'),
 'anon_scope',has_function_privilege('anon','public.pro_scope()','EXECUTE'),
 'authenticated_table_read',has_table_privilege('authenticated','temporu_pro.assignments','SELECT'),
 'authenticated_capacity',has_function_privilege('authenticated','public.pro_set_capacity(uuid,smallint)','EXECUTE')
) as pro_restore_inventory;