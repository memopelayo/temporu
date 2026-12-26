// Native Supabase TOTP; no new client, storage, token parsing or external service.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const codeOk=code=>typeof code==='string'&&/^\d{6}$/.test(code);
async function checked(p){
 const {data,error}=await p;if(error||!data)throw Error('No se pudo confirmar la verificación.');return data;
}
async function identity(auth,expected){
 const result=await checked(auth.getUser()),id=result.user?.id;
 if(!UUID.test(id)||expected&&id!==expected)throw Error('Tu sesión cambió.');
 return id;
}
function factors(raw){
 if(!Array.isArray(raw?.all))throw Error('No se pudo verificar la configuración.');
 const list=raw.all.filter(x=>x?.factor_type==='totp').map(x=>{
  if(!UUID.test(x.id)||!['verified','unverified'].includes(x.status))throw Error('Factor no válido.');
  return {id:x.id,status:x.status,name:typeof x.friendly_name==='string'?x.friendly_name:'Autenticador'};
 });
 if(new Set(list.map(x=>x.id)).size!==list.length)throw Error('Factor duplicado.');
 return list;
}
export function createMfaAccess(ensure){
 async function list(expected){
  const {auth}=await ensure(),userId=await identity(auth,expected);
  const list=factors(await checked(auth.mfa.listFactors()));
  await identity(auth,userId);
  return {userId,verified:list.filter(x=>x.status==='verified'),pending:list.filter(x=>x.status==='unverified')};
 }
 return {
  list,
  async assertIdentity(userId){const {auth}=await ensure();return identity(auth,userId);},
  async enroll(userId){
   const {auth}=await ensure(),state=await list(userId);
   if(state.verified.length||state.pending.length)throw Error('Ya existe una configuración.');
   const data=await checked(auth.mfa.enroll({factorType:'totp',friendlyName:'Temporu',issuer:'Temporu'}));
   await identity(auth,userId);
   if(!UUID.test(data.id)||data.type!=='totp'||typeof data.totp?.secret!=='string'||!/^[A-Z2-7]{16,128}$/i.test(data.totp.secret))throw Error('Configuración no válida.');
   // QR intentionally encoded into an inert image, never directly injected as markup.
   const prefix='data:image/svg+xml;utf-8,',raw=data.totp.qr_code;
   const svg=typeof raw==='string'&&raw.startsWith(prefix)?raw.slice(prefix.length):'';
   const qr=svg.startsWith('<svg')&&svg.length<100000?'data:image/svg+xml,'+encodeURIComponent(svg):null;
   return {id:data.id,secret:data.totp.secret,qr};
  },
  async discardPending(userId,factorId){
   const {auth}=await ensure(),state=await list(userId);
   if(!state.pending.some(f=>f.id===factorId))throw Error('Configuración no pendiente.');
   // Never automatically remove a verified factor. Explicit pending cleanup only.
   await checked(auth.mfa.unenroll({factorId}));await identity(auth,userId);
  },
  async verify(userId,factorId,code,allowPending=false){
   if(!UUID.test(userId)||!UUID.test(factorId)||!codeOk(code))throw Error('Código no válido.');
   const {auth}=await ensure(),state=await list(userId);
   if(!state.verified.some(f=>f.id===factorId)&&!(allowPending&&state.pending.some(f=>f.id===factorId)))throw Error('Factor no válido.');
   const challenge=await checked(auth.mfa.challenge({factorId}));
   if(!UUID.test(challenge.id))throw Error('Desafío no válido.');
   await identity(auth,userId);
   const result=await checked(auth.mfa.verify({factorId,challengeId:challenge.id,code}));
   // The pinned SDK installs the new session before resolving verify; do not return token data.
   if(result.user?.id!==userId)throw Error('Tu sesión cambió.');
   await identity(auth,userId);
   const aal=await checked(auth.mfa.getAuthenticatorAssuranceLevel());
   if(aal.currentLevel!=='aal2')throw Error('No se pudo verificar tu identidad.');
   return true;
  },
 };
}
