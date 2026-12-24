import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { createMaintenanceHandler } from '../_shared/media-maintenance.mjs';
const env=(name:string)=>Deno.env.get(name)||'';
const url=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY');
const db=url&&key?createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}):null;
Deno.serve(createMaintenanceHandler({
 db,workerUrl:env('BUSINESS_MEDIA_WORKER_URL'),workerSecret:env('BUSINESS_MEDIA_GC_SECRET'),
 scheduleSecret:env('BUSINESS_MEDIA_SCHEDULE_SECRET'),uploadSecret:env('BUSINESS_MEDIA_INTERNAL_SECRET'),
 enabled:env('BUSINESS_MEDIA_GC_ENABLED')==='true',
 allowArchived:env('BUSINESS_MEDIA_ARCHIVED_GC_ENABLED')==='true',
}));
