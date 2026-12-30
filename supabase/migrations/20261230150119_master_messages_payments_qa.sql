-- QA only. Manual operations, no payment processing or plan updates.
create table temporu_team_private.master_messages (
 id uuid primary key, created_at timestamptz not null default now(), actor uuid not null,
 audience text not null, recipients uuid[] not null, title text not null, body text not null,
 priority text not null check(priority in ('normal','high'))
);
create table temporu_team_private.master_message_reads (
 message_id uuid references temporu_team_private.master_messages(id) on delete cascade,
 user_id uuid not null, primary key(message_id,user_id)
);
create table temporu_team_private.master_manual_payments (
 id uuid primary key, created_at timestamptz not null default now(), actor uuid not null,
 business_id uuid not null, business_name text not null, amount numeric(12,2) not null check(amount>0),
 paid_on date not null, reference text not null
);
alter table temporu_team_private.master_messages enable row level security;
alter table temporu_team_private.master_message_reads enable row level security;
alter table temporu_team_private.master_manual_payments enable row level security;
revoke all on temporu_team_private.master_messages,temporu_team_private.master_message_reads,temporu_team_private.master_manual_payments from public,anon,authenticated;
create function temporu_team_private.master_panel_action(p_action text,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare target uuid[]; audience text; rid uuid; b public.businesses%rowtype; amount numeric; date_paid date; 
begin
 if auth.uid() is null or not public.is_platform_master() then raise exception 'Sin acceso' using errcode='42501'; end if;
 if p_action='send' then
  rid:=(p_payload->>'id')::uuid;
  audience:=p_payload->>'audience';
  if coalesce(char_length(btrim(p_payload->>'title')),0) not between 1 and 100 or coalesce(char_length(btrim(p_payload->>'body')),0) not between 1 and 1000 or coalesce(p_payload->>'priority','') not in ('normal','high') then raise exception 'Revisa el mensaje'; end if;
  if audience='all' then select array_agg(id) into target from public.businesses;
  elsif audience in ('solo','barberia','pro') then select array_agg(id) into target from public.businesses where plan=audience;
  elsif audience='business' then select array_agg(id) into target from public.businesses where id=(p_payload->>'business')::uuid;
  else raise exception 'Destinatarios no válidos'; end if;
  if coalesce(cardinality(target),0)=0 then raise exception 'No hay negocios destinatarios'; end if;
  insert into temporu_team_private.master_messages(id,actor,audience,recipients,title,body,priority)
  values(rid,auth.uid(),audience,target,btrim(p_payload->>'title'),btrim(p_payload->>'body'),p_payload->>'priority') on conflict(id) do nothing;
 elsif p_action='payment' then
  rid:=(p_payload->>'id')::uuid;
  select * into b from public.businesses where id=(p_payload->>'business')::uuid;
  if not found then raise exception 'Negocio no encontrado'; end if;
  amount:=(p_payload->>'amount')::numeric; date_paid:=(p_payload->>'date')::date;
  if amount is null or amount<=0 or amount>999999999.99 or date_paid is null or date_paid>(now() at time zone 'America/Mexico_City')::date or coalesce(char_length(p_payload->>'reference'),0)>150 then raise exception 'Revisa el importe, fecha y referencia'; end if;
  insert into temporu_team_private.master_manual_payments(id,actor,business_id,business_name,amount,paid_on,reference)
  values(rid,auth.uid(),b.id,b.name,amount,date_paid,coalesce(btrim(p_payload->>'reference'),'')) on conflict(id) do nothing;
 elsif p_action is distinct from 'list' then raise exception 'Acción inválida'; end if;
 return jsonb_build_object(
 'messages',(select coalesce(jsonb_agg(to_jsonb(m)),'[]') from (select id,title,body,priority,audience,cardinality(recipients) recipient_count,created_at from temporu_team_private.master_messages order by created_at desc limit 100)m),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p)),'[]') from (select id,business_name,amount,paid_on,reference from temporu_team_private.master_manual_payments order by paid_on desc,created_at desc limit 100)p),
 'year_total',(select coalesce(sum(amount),0) from temporu_team_private.master_manual_payments where extract(year from paid_on)=extract(year from now() at time zone 'America/Mexico_City')));
end $$;
create function public.master_panel_action(p_action text,p_payload jsonb default '{}'::jsonb) returns jsonb language sql set search_path='' as $$select temporu_team_private.master_panel_action(p_action,p_payload)$$;
revoke all on function public.master_panel_action(text,jsonb),temporu_team_private.master_panel_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.master_panel_action(text,jsonb),temporu_team_private.master_panel_action(text,jsonb) to authenticated;
-- Reuse the existing feed permissions and read acknowledgements, adding announcements.
create function temporu_team_private.master_message_scope(p_id uuid,p_pro boolean) returns uuid[]
language plpgsql stable security definer set search_path='' as $$
begin
 if p_pro then
  if not exists(select 1 from public.pro_scope() where brand_id=p_id and role_name in ('owner','general_manager')) then raise exception 'Sin acceso' using errcode='42501';end if;
  return array(select local_id from public.pro_scope() where brand_id=p_id and role_name in ('owner','general_manager'));
 end if;
 if not coalesce(temporu_team_private.can_read_agenda_notifications(p_id),false) then raise exception 'Sin acceso' using errcode='42501';end if;
 return array[p_id];
end $$;
create function temporu_team_private.master_message_merge(p_id uuid,p_pro boolean,p_base jsonb,p_ids uuid[] default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare scope_ids uuid[]; merged jsonb; unread bigint;
begin
 scope_ids:=temporu_team_private.master_message_scope(p_id,p_pro);
 if p_ids is not null then
  if cardinality(p_ids)>60 then raise exception 'Demasiados elementos';end if;
  insert into temporu_team_private.master_message_reads(message_id,user_id)
  select id,auth.uid() from temporu_team_private.master_messages where recipients&&scope_ids and id=any(p_ids) on conflict do nothing;
 end if;
 select count(*) into unread from temporu_team_private.master_messages m where m.recipients&&scope_ids and not exists(select 1 from temporu_team_private.master_message_reads r where r.message_id=m.id and r.user_id=auth.uid());
 select coalesce(jsonb_agg(item order by (item->>'is_read')::boolean,(item->>'event_at')::timestamptz desc),'[]') into merged from (
 select item from (select value item from jsonb_array_elements(p_base->'items')
 union all select jsonb_build_object('id',m.id,'kind','announcement','title',m.title,'body',m.body,'priority',m.priority,'event_at',m.created_at,'is_read',r.message_id is not null)
 from temporu_team_private.master_messages m left join temporu_team_private.master_message_reads r on r.message_id=m.id and r.user_id=auth.uid() where m.recipients&&scope_ids) q
 order by (item->>'is_read')::boolean,(item->>'event_at')::timestamptz desc limit 60) l;
 return jsonb_build_object('unread',coalesce((p_base->>'unread')::bigint,0)+unread,'items',merged);
end $$;
revoke all on function temporu_team_private.master_message_scope(uuid,boolean),temporu_team_private.master_message_merge(uuid,boolean,jsonb,uuid[]) from public,anon,authenticated;
grant execute on function temporu_team_private.master_message_merge(uuid,boolean,jsonb,uuid[]) to authenticated;
create or replace function public.agenda_notifications_feed(p_bid uuid) returns jsonb language sql set search_path='' as $$select temporu_team_private.master_message_merge(p_bid,false,temporu_team_private.agenda_notifications_feed(p_bid))$$;
create or replace function public.agenda_notifications_ack(p_bid uuid,p_ids uuid[]) returns jsonb language sql set search_path='' as $$select temporu_team_private.master_message_merge(p_bid,false,temporu_team_private.agenda_notifications_ack(p_bid,p_ids),p_ids)$$;
create or replace function public.pro_notification_feed(p_brand uuid) returns jsonb language sql set search_path='' as $$select temporu_team_private.master_message_merge(p_brand,true,temporu_team_private.pro_notification_feed(p_brand))$$;
create or replace function public.pro_notification_ack(p_brand uuid,p_ids uuid[]) returns jsonb language sql set search_path='' as $$select temporu_team_private.master_message_merge(p_brand,true,temporu_team_private.pro_notification_ack(p_brand,p_ids),p_ids)$$;
