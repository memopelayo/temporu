-- Pro block 6: explicit invitation acceptance, verified email and recent MFA.
create table temporu_pro.invitations(
 id uuid primary key default gen_random_uuid(),
 brand_id uuid not null references temporu_pro.brands(id),
 email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
 local_id uuid, seat smallint not null,
 permissions text[] not null check(array_position(permissions,null) is null and permissions <@ array['appointments','staff','catalog','statistics','export']::text[]),
 invited_by uuid not null references auth.users(id),
 created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null default (clock_timestamp()+interval '7 days'),
 status text not null default 'pending' check(status in ('pending','accepted','revoked','expired')),
 accepted_by uuid references auth.users(id) on delete set null, resolved_at timestamptz,
 foreign key(brand_id,local_id) references temporu_pro.locations(brand_id,business_id),
 check((local_id is null and seat=1) or (local_id is not null and seat between 1 and 2))
);
create unique index pro_pending_email on temporu_pro.invitations(brand_id,email) where status='pending';
create unique index pro_pending_general on temporu_pro.invitations(brand_id) where status='pending' and local_id is null;
create unique index pro_pending_local on temporu_pro.invitations(local_id,seat) where status='pending' and local_id is not null;
create table temporu_pro.invite_delivery(
 id bigint generated always as identity primary key, invite_id uuid not null references temporu_pro.invitations(id),
 brand_id uuid not null references temporu_pro.brands(id), email text not null, requested_at timestamptz not null default clock_timestamp()
);
create index pro_delivery_brand_time on temporu_pro.invite_delivery(brand_id,requested_at);
create index pro_delivery_email_time on temporu_pro.invite_delivery(email,requested_at);
alter table temporu_pro.invitations enable row level security;
alter table temporu_pro.invite_delivery enable row level security;
revoke all on temporu_pro.invitations,temporu_pro.invite_delivery from public,anon,authenticated;
revoke all on sequence temporu_pro.invite_delivery_id_seq from public,anon,authenticated;
create or replace function public.pro_set_access(p_brand uuid,p_user uuid,p_local uuid,p_seat smallint,p_permissions text[])
returns void language plpgsql security definer set search_path='' as $$
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede asignar permisos' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=p_brand for update;
 if not found then raise exception 'Marca Pro inexistente'; end if;
 if p_permissions is null then delete from temporu_pro.assignments where brand_id=p_brand and user_id=p_user; return; end if;
 if not temporu_pro.active_brand(p_brand) then raise exception 'Marca Pro inactiva' using errcode='42501'; end if;
 if 'finance'=any(p_permissions) and not temporu_team_private.recent_totp() then
  raise exception 'Verificación adicional reciente requerida' using errcode='42501'; end if;
 if p_user=auth.uid() or exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id where l.brand_id=p_brand and m.user_id=p_user) then
  raise exception 'Revisa el acceso existente antes de delegar Pro'; end if;
 if exists(select 1 from temporu_pro.invitations i where i.brand_id=p_brand and i.local_id is not distinct from p_local and i.seat=p_seat and i.status='pending' and i.expires_at>statement_timestamp()) then
  raise exception 'El puesto está reservado por una invitación pendiente'; end if;
 insert into temporu_pro.assignments(brand_id,user_id,local_id,seat,permissions,granted_by)
 values(p_brand,p_user,p_local,p_seat,p_permissions,auth.uid())
 on conflict(brand_id,user_id) do update set local_id=excluded.local_id,seat=excluded.seat,permissions=excluded.permissions,granted_by=excluded.granted_by;
end $$;
create function public.pro_create_invite(p_brand uuid,p_email text,p_local uuid,p_seat smallint,p_permissions text[]) returns uuid
language plpgsql security definer set search_path='' as $$
declare e text:=lower(trim(p_email)); new_id uuid;
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Solo el dueño puede invitar' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=p_brand for update;
 if not found or not temporu_pro.active_brand(p_brand) then raise exception 'Marca Pro inactiva' using errcode='42501'; end if;
 if e is null or length(e)>254 or e !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Correo inválido'; end if;
 if p_permissions is null or 'finance'=any(p_permissions) then raise exception 'Los importes financieros se autorizan después de aceptar'; end if;
 if exists(select 1 from temporu_pro.assignments a join auth.users u on u.id=a.user_id where a.brand_id=p_brand and lower(trim(u.email))=e)
 or exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id join auth.users u on u.id=m.user_id where l.brand_id=p_brand and lower(trim(u.email))=e) then
  raise exception 'La cuenta ya tiene acceso a esta marca'; end if;
 if exists(select 1 from temporu_pro.assignments a where a.brand_id=p_brand and a.local_id is not distinct from p_local and a.seat=p_seat) then raise exception 'Puesto ya ocupado'; end if;
 update temporu_pro.invitations set status='expired',resolved_at=clock_timestamp() where brand_id=p_brand and status='pending' and expires_at<=statement_timestamp();
 select id into new_id from temporu_pro.invitations where brand_id=p_brand and email=e and status='pending';
 if found then raise exception 'Ya existe una invitación pendiente; revócala antes de cambiarla'; end if;
 insert into temporu_pro.invitations(brand_id,email,local_id,seat,permissions,invited_by)
 values(p_brand,e,p_local,p_seat,p_permissions,auth.uid()) returning id into new_id;
 return new_id;
end $$;
create function public.pro_list_invites(p_brand uuid)
returns table(id uuid,email text,local_id uuid,seat smallint,permissions text[],status text,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select i.id,i.email,i.local_id,i.seat,i.permissions,case when i.status='pending' and i.expires_at<=statement_timestamp() then 'expired' else i.status end,i.expires_at
 from temporu_pro.invitations i where i.brand_id=p_brand and temporu_pro.is_owner(p_brand) order by i.created_at desc
$$;
create function public.pro_revoke_invite(p_brand uuid,p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Sin acceso' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=p_brand for update;
 update temporu_pro.invitations set status='revoked',resolved_at=clock_timestamp() where id=p_id and brand_id=p_brand and status='pending';
end $$;
create function public.pro_my_invites()
returns table(id uuid,brand_id uuid,brand_name text,local_name text,role_name text,expires_at timestamptz)
language sql stable security definer set search_path='' as $$
 select i.id,i.brand_id,b.name,l.name,case when i.local_id is null then 'general_manager' else 'local_admin' end,i.expires_at
 from temporu_pro.invitations i join public.businesses b on b.id=i.brand_id left join public.businesses l on l.id=i.local_id
 where i.email=temporu_team_private.verified_email() and i.status='pending' and i.expires_at>statement_timestamp() and temporu_pro.active_brand(i.brand_id)
 and exists(select 1 from public.business_members m where m.business_id=i.brand_id and m.user_id=i.invited_by and m.role='owner' and m.suspended_at is null)
 order by i.created_at desc
$$;
create function public.pro_accept_invite(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare i temporu_pro.invitations%rowtype; bid uuid; e text:=temporu_team_private.verified_email();
begin
 if e is null then raise exception 'Confirma tu correo' using errcode='42501'; end if;
 select brand_id into bid from temporu_pro.invitations where id=p_id and email=e;
 if not found then raise exception 'Invitación no disponible' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=bid for update;
 select * into i from temporu_pro.invitations where id=p_id and email=e for update;
 if not found or not temporu_pro.active_brand(bid) then raise exception 'Invitación no disponible' using errcode='42501'; end if;
 if i.status='accepted' and i.accepted_by=auth.uid() and exists(select 1 from temporu_pro.assignments where brand_id=bid and user_id=auth.uid()) then return bid; end if;
 if i.status<>'pending' or i.expires_at<=statement_timestamp()
 or not exists(select 1 from public.business_members m where m.business_id=bid and m.user_id=i.invited_by and m.role='owner' and m.suspended_at is null)
 or (i.local_id is not null and not exists(select 1 from public.business_members m where m.business_id=i.local_id and m.user_id=i.invited_by and m.role='owner' and m.suspended_at is null))
 or exists(select 1 from public.business_members m join temporu_pro.locations l on l.business_id=m.business_id where l.brand_id=bid and m.user_id=auth.uid()) then
  raise exception 'Invitación no disponible' using errcode='42501'; end if;
 insert into temporu_pro.assignments(brand_id,user_id,local_id,seat,permissions,granted_by)
 values(bid,auth.uid(),i.local_id,i.seat,i.permissions,i.invited_by);
 update temporu_pro.invitations set status='accepted',accepted_by=auth.uid(),resolved_at=clock_timestamp() where id=p_id;
 return bid;
end $$;
-- Server-side send reservation: rate limits, explicit owner, verified brand and exact recipient.
create function public.pro_request_invite_delivery(p_brand uuid,p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare i temporu_pro.invitations%rowtype; brand_name text;
begin
 if not temporu_pro.is_owner(p_brand) then raise exception 'Sin acceso' using errcode='42501'; end if;
 perform 1 from temporu_pro.brands where id=p_brand for update;
 if not found or not temporu_pro.active_brand(p_brand) then raise exception 'Marca Pro inactiva' using errcode='42501'; end if;
 select * into i from temporu_pro.invitations where id=p_id and brand_id=p_brand and status='pending' and expires_at>statement_timestamp() for update;
 if not found then raise exception 'Invitación no disponible' using errcode='42501'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pro-invite:'||i.email,0));
 if exists(select 1 from temporu_pro.invite_delivery where invite_id=i.id and requested_at>statement_timestamp()-interval '2 minutes')
 or (select count(*) from temporu_pro.invite_delivery where brand_id=p_brand and requested_at>statement_timestamp()-interval '1 hour')>=10
 or (select count(*) from temporu_pro.invite_delivery where email=i.email and requested_at>statement_timestamp()-interval '1 hour')>=3 then raise exception 'Espera antes de reenviar'; end if;
 insert into temporu_pro.invite_delivery(invite_id,brand_id,email) values(i.id,p_brand,i.email);
 select name into brand_name from public.businesses where id=p_brand;
 return jsonb_build_object('email',i.email,'brand_name',brand_name,'id',i.id,'confirmed',exists(select 1 from auth.users where lower(trim(email))=i.email and email_confirmed_at is not null and deleted_at is null));
end $$;
revoke all on function public.pro_create_invite(uuid,text,uuid,smallint,text[]),public.pro_list_invites(uuid),public.pro_revoke_invite(uuid,uuid),public.pro_my_invites(),public.pro_accept_invite(uuid),public.pro_request_invite_delivery(uuid,uuid) from public,anon,authenticated;
grant execute on function public.pro_create_invite(uuid,text,uuid,smallint,text[]),public.pro_list_invites(uuid),public.pro_revoke_invite(uuid,uuid),public.pro_my_invites(),public.pro_accept_invite(uuid),public.pro_request_invite_delivery(uuid,uuid) to authenticated;