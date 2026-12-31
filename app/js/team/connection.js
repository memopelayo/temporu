import {createMfaAccess} from './mfa.js?v=cf2e346f0d';
import {logoUrl} from '../data/map.js?v=20261231ausencias';
import {knownLogoPath,uploadSpec} from './brand-media.js?v=7adf3f81ea';
// Pass the one existing lazy client factory. No new Supabase client/session.
export function createTeamAccess(ensure,baseUrl=null) {
  async function rpc(name,args={}) {
    const client=await ensure();
    const {data,error}=await client.rpc(name,args);
    if(error) throw Object.assign(new Error(error.message || 'No se pudo completar.'),{code:error.code});
    return data;
  }
  return Object.freeze({
    mfa:createMfaAccess(ensure),
    businesses:()=>rpc('team_my_businesses'),
    async administrators(bid) {
      const client=await ensure();
      const {data,error}=await client.from('business_members').select('user_id,role,suspended_at')
        .eq('business_id',bid).eq('role','admin');
      if(error) throw Object.assign(new Error('No se pudo consultar el equipo.'),{code:error.code});
      if(!Array.isArray(data)) throw new Error('No se pudo consultar el equipo.');
      return data;
    },
    onboardingDraft:bid=>rpc('team_onboarding_draft',{p_bid:bid}),
    resolveOnboardingDraft:(bid,confirm)=>rpc('team_resolve_onboarding_draft',{p_bid:bid,p_confirm:confirm}),
    listInvites:bid=>rpc('team_list_invites',{p_bid:bid}),
    createInvite:(bid,email,name,permissions)=>rpc('team_create_invite',{p_bid:bid,p_email:email,p_name:name,p_permissions:permissions||[]}),
    revokeInvite:(bid,id)=>rpc('team_revoke_invite',{p_bid:bid,p_id:id}),
    setPermission:(bid,user,key,enabled,expires=null)=>rpc('team_set_permission',{p_bid:bid,p_admin:user,p_permission:key,p_enabled:enabled,p_expires_at:expires}),
    suspend:(bid,user,suspended)=>rpc('team_set_suspension',{p_bid:bid,p_admin:user,p_suspended:suspended}),
    removeAdmin:(bid,user)=>rpc('team_remove_admin',{p_bid:bid,p_admin:user}),

    invites:()=>rpc('team_my_invites'),
    accept:id=>rpc('team_accept_invite',{p_id:id}),
    permissions:(bid,user)=>rpc('team_read_permissions',{p_bid:bid,p_admin:user}),
    notificationFeed:bid=>rpc('agenda_notifications_feed',{p_bid:bid}),
    notificationAck:(bid,ids)=>rpc('agenda_notifications_ack',{p_bid:bid,p_ids:ids}),
    agenda:(bid,date)=>rpc('team_admin_agenda',{p_bid:bid,p_from:date,p_to:date}),
    clients:(bid,after=null,limit=50)=>rpc('team_admin_clients',{p_bid:bid,p_after:after,p_limit:limit}),
    bookingClientSearch:(bid,query='',after=null,limit=50)=>rpc('team_booking_client_search',{p_bid:bid,p_query:query,p_after:after,p_limit:limit}),
    bookingClientContact:(bid,id)=>rpc('team_booking_client_contact',{p_bid:bid,p_client:id}),
    bookingReceipt:(bid,id)=>rpc('team_booking_receipt',{p_bid:bid,p_appointment:id}),
    financeLines:({bid,from,to,after=null,limit=50})=>rpc('team_finance_lines',{p_bid:bid,p_from:from,p_to:to,p_after:after,p_limit:limit}),
    bookingStatistics:({bid,period,from=null,to=null,staff=null,service=null})=>rpc('team_booking_statistics',{p_bid:bid,p_period:period,p_from:from,p_to:to,p_staff:staff,p_service:service}),
    settings:bid=>rpc('team_admin_settings',{p_bid:bid}),
    saveProfile:({bid,expected,name,address,lat,lng,phone})=>rpc('team_admin_save_profile',{p_bid:bid,p_expected:expected,p_name:name,p_address:address,p_lat:lat,p_lng:lng,p_phone:phone}),
    saveBrand:({bid,expected,color,action,path=null})=>rpc('team_admin_save_brand',{p_bid:bid,p_expected:expected,p_color:color,p_logo_action:action,p_path:path}),
    logoPublicUrl:(bid,path)=>baseUrl&&knownLogoPath(bid,path)?logoUrl(baseUrl,path):null,
    async uploadTeamLogo({bid,id,blob}){
      const {path,options}=uploadSpec(bid,id,blob);
      const client=await ensure();
      const {data,error}=await client.storage.from('logos').upload(path,blob,options);
      if(error||data?.path!==path)throw Error('No se confirmó la carga del logo.');
      return path;
    },
    availability:({bid,from,to})=>rpc('team_admin_availability',{p_bid:bid,p_from:from,p_to:to}),
    setHours:({bid,expected,hours})=>rpc('team_admin_set_hours',{p_bid:bid,p_expected:expected,p_hours:hours}),
    addBlock:({bid,id,staffId=null,kind,date=null,start=null,end=null})=>rpc('team_admin_add_block',{p_bid:bid,p_id:id,p_staff:staffId,p_kind:kind,p_date:date,p_start:start,p_end:end}),
    removeBlock:({bid,id,expected})=>rpc('team_admin_remove_block',{p_bid:bid,p_id:id,p_expected:expected}),
    services:bid=>rpc('team_admin_services',{p_bid:bid}),
    saveService:({bid,id=null,expected=null,name,category,duration,note,icon=null,initialPrice=null})=>rpc('team_admin_save_service',{p_bid:bid,p_id:id,p_expected:expected,p_name:name,p_category:category,p_duration:duration,p_note:note,p_icon:icon,p_initial_price:initialPrice}),
    serviceActive:({bid,id,expected,active})=>rpc('team_admin_service_active',{p_bid:bid,p_id:id,p_expected:expected,p_active:active}),
    setPrice:({bid,id,expected,price})=>rpc('team_admin_set_price',{p_bid:bid,p_service:id,p_expected:expected,p_price:price}),
    staff:bid=>rpc('team_admin_staff',{p_bid:bid}),
    saveStaff:({bid,id=null,expected=null,name,role='',color=null})=>rpc('team_admin_save_staff',{p_bid:bid,p_id:id,p_expected:expected,p_name:name,p_role:role,p_color:color}),
    staffActive:({bid,id,expected,active})=>rpc('team_admin_staff_active',{p_bid:bid,p_id:id,p_expected:expected,p_active:active}),
    saveClient:({bid,id=null,expected=null,name,phone='',freq=null})=>rpc('team_admin_save_client',{p_bid:bid,p_id:id,p_expected:expected,p_name:name,p_phone:phone,p_freq:freq}),
    bookException:({bid,requestId,clientId=null,name,phone,email,serviceId,staffId,date,startMin,source='local',reason,notes=''})=>rpc('team_admin_book_exception',{p_bid:bid,p_request:requestId,p_client:clientId,p_name:name,p_phone:phone,p_email:email||null,p_service:serviceId,p_staff:staffId,p_date:date,p_start:startMin,p_source:source,p_reason:reason,p_notes:notes}),
    book:({bid,requestId,clientId=null,name,phone,email,serviceId,staffId,date,startMin,source='local'})=>rpc('team_admin_book_contact',{p_bid:bid,p_request:requestId,p_client:clientId,p_name:name,p_phone:phone,p_email:email||null,p_service:serviceId,p_staff:staffId,p_date:date,p_start:startMin,p_source:source}),
    reschedule:({bid,id,expected,staffId,date,startMin})=>rpc('team_admin_reschedule',{p_bid:bid,p_id:id,p_expected:expected,p_staff:staffId,p_date:date,p_start:startMin}),
    cancel:(bid,id,expected)=>rpc('team_admin_cancel',{p_bid:bid,p_appointment:id,p_expected_updated_at:expected})
  });
}
