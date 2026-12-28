-- Keep the existing atomic RPC and its RLS checks; allow the appointment email already validated by the contact trigger.
CREATE OR REPLACE FUNCTION public.save_agenda_atomic(p_business_id uuid, p_operations jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  op jsonb;
  tbl text;
  act text;
  row_id uuid;
  patch jsonb;
  expected jsonb;
  allowed text[];
  col_list text;
  select_list text;
  scope_sql text;
  affected integer;
  done_count integer := 0;
  delete_count integer := 0;
begin
  if auth.uid() is null or p_business_id is null or not public.is_member(p_business_id) then
    raise exception 'No tienes permiso para guardar este negocio.' using errcode='42501';
  end if;
  if jsonb_typeof(p_operations) is distinct from 'array' then
    raise exception 'La operación de guardado no es válida.';
  end if;
  if jsonb_array_length(p_operations)>1000 or octet_length(p_operations::text)>1048576 then
    raise exception 'La operación de guardado es demasiado grande.';
  end if;
  -- Serializa guardados V2 de un negocio e impide carreras con cambio de plan.
  perform 1 from public.businesses b
    where b.id=p_business_id and b.plan_status='activo'
      and (b.plan_expires_at is null or b.plan_expires_at >= (now() at time zone 'America/Mexico_City')::date)
    for update;
  if not found then raise exception 'El negocio no está disponible para guardar.' using errcode='42501'; end if;

  for op in select value from jsonb_array_elements(p_operations) loop
    if jsonb_typeof(op) is distinct from 'object' then raise exception 'La operación no es válida.'; end if;
    tbl := op->>'table';
    act := op->>'action';
    if tbl is null or tbl not in ('businesses','staff','services','clients','appointments','blocks')
      or act is null or act not in ('update','insert','delete') then
      raise exception 'La operación no está permitida.' using errcode='42501';
    end if;
    row_id := (op->>'id')::uuid;
    if row_id is null then raise exception 'Falta el identificador del registro.'; end if;
    if tbl='businesses' then
      if act<>'update' or row_id<>p_business_id then raise exception 'La operación sobre el negocio no está permitida.' using errcode='42501'; end if;
      scope_sql := 't.id=$3';
    else
      scope_sql := 't.business_id=$3';
    end if;
    expected := op->'expected';
    if act in ('update','delete') and jsonb_typeof(expected) is distinct from 'object' then
      raise exception 'Falta la versión original del registro.';
    end if;
    if act='delete' then
      delete_count := delete_count+1;
      if tbl<>'blocks' or delete_count>1 then raise exception 'No se permite borrar esos registros al guardar.' using errcode='42501'; end if;
      execute format('delete from public.%I as t where t.id=$2 and %s and to_jsonb(t)=$4',tbl,scope_sql)
        using null::jsonb,row_id,p_business_id,expected;
    else
      patch := op->'patch';
      if jsonb_typeof(patch) is distinct from 'object' or patch='{}'::jsonb then raise exception 'Faltan los cambios del registro.'; end if;
      allowed := case tbl
        when 'businesses' then array['name','slug','giro_id','address','lat','lng','whatsapp','hours','cancel_hours','brand_color','logo_path','example_loaded']
        when 'staff' then array['name','role','color','active']
        when 'services' then array['name','category','duration_min','price_mxn','icon','note','active']
        when 'clients' then array['name','whatsapp','notes','freq_weeks','example']
        when 'appointments' then array['client_id','client_name','client_email','whatsapp','staff_id','staff_name','service_id','service_name','date','start_min','end_min','duration_min','price_mxn','status','source','notes','reminder_sent_at','example']
        when 'blocks' then array['staff_id','kind','block_date','start_min','end_min','example']
      end;
      if tbl='appointments' and act='insert' then allowed:=array_append(allowed,'code'); end if;
      if exists(select 1 from jsonb_object_keys(patch) k where not (k=any(allowed))) then
        raise exception 'La operación incluye campos no permitidos.' using errcode='42501';
      end if;
      if act='insert' then
        patch := patch || jsonb_build_object('id',row_id,'business_id',p_business_id);
      end if;
      select string_agg(format('%I',k),',' order by k),
             string_agg(format('r.%I',k),',' order by k)
        into col_list,select_list from jsonb_object_keys(patch) k;
      if act='update' then
        execute format('update public.%I as t set (%s)=(select %s from jsonb_populate_record(null::public.%I,$1) r) where t.id=$2 and %s and to_jsonb(t)=$4',
          tbl,col_list,select_list,tbl,scope_sql)
          using patch,row_id,p_business_id,expected;
      else
        execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I,$1) r',
          tbl,col_list,select_list,tbl)
          using patch;
      end if;
    end if;
    get diagnostics affected=row_count;
    if affected<>1 then
      raise exception 'La agenda cambió en otro dispositivo. Revisa los datos actualizados antes de volver a guardar.' using errcode='40001';
    end if;
    done_count:=done_count+1;
  end loop;
  return done_count;
end;
$function$
;
