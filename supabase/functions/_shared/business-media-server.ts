import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { createMediaHandler } from './business-media.mjs';

export function mediaServer(publicOnly:boolean){
 const env=(name:string)=>Deno.env.get(name)||'';
 const url=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY');
 const auth={persistSession:false,autoRefreshToken:false,detectSessionInUrl:false};
 const db=url&&service?createClient(url,service,{auth}):null;
 return createMediaHandler({
  db, publicOnly, enabled:env('BUSINESS_MEDIA_ENABLED')==='true'&&!!db&&!!anon,
  workerUrl:env('BUSINESS_MEDIA_WORKER_URL'),secret:env('BUSINESS_MEDIA_INTERNAL_SECRET'),
  authenticate:async (req:Request)=>{
   const header=req.headers.get('authorization')||'';
   if(!/^Bearer [^ ]+$/i.test(header))return null;
   const user=createClient(url,anon,{auth,global:{headers:{Authorization:header}}});
   const {data,error}=await user.auth.getUser();
   return error?null:data.user?.id??null;
  }
 });
}
