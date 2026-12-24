// Pass the one existing lazy client factory. No new Supabase client/session.
export function createTeamAccess(ensure) {
  async function rpc(name,args={}) {
    const client=await ensure();
    const {data,error}=await client.rpc(name,args);
    if(error) throw Object.assign(new Error(error.message || 'No se pudo completar.'),{code:error.code});
    return data;
  }
  return Object.freeze({
    businesses:()=>rpc('team_my_businesses'),
    invites:()=>rpc('team_my_invites'),
    accept:id=>rpc('team_accept_invite',{p_id:id}),
    permissions:(bid,user)=>rpc('team_read_permissions',{p_bid:bid,p_admin:user}),
    agenda:(bid,date)=>rpc('team_admin_agenda',{p_bid:bid,p_from:date,p_to:date}),
    cancel:(bid,id,expected)=>rpc('team_admin_cancel',{p_bid:bid,p_appointment:id,p_expected_updated_at:expected})
  });
}
