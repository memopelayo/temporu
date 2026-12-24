// One public link per business, no source-specific variants.
// Health is reserved, not routed to the business booking system.
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_ROOT=new Set(['negocios','salud','app','alta','reservar','cita','precios','preguntas','privacidad','que-incluye','assets','demo-barberia','demo-salon','demo-unas','index','404']);
export function validBookingSlug(value){return typeof value==='string'&&value.length<=40&&SLUG.test(value);}
export function bookingPath(slug,category='negocios'){
 if(!validBookingSlug(slug)||!['negocios','salud'].includes(category))return null;
 return '/'+category+'/'+slug;
}
export function parseBookingPath(path){
 if(typeof path!=='string')return null;
 const match=/^\/(negocios|salud)\/([^/]+)\/?$/.exec(path);
 if(!match||!validBookingSlug(match[2]))return null;
 return {category:match[1],slug:match[2]};
}
export function bookingSlugFromLocation(path,search=''){
 const clean=parseBookingPath(path);
 if(clean)return clean.category==='negocios'?clean.slug:null;
 // Legacy query accepted only on existing booking HTML, never in salud or wrong routes.
 if(path==='/salud'||path.startsWith('/salud/')||path.startsWith('/negocios/')||!/(?:^|\/)reservar\.html$/.test(path))return null;
 const p=new URLSearchParams(search);
 const slugs=p.getAll('n');if(slugs.length!==1)return null;
 const value=slugs[0].trim().toLowerCase();
 return validBookingSlug(value)?value:null;
}
export function legacyBookingPath(slug){
 return validBookingSlug(slug)?'/reservar.html?n='+encodeURIComponent(slug):null;
}
// A GitHub Pages custom 404 fallback. It cannot produce a clean 200 response;
// preserve legacy single-segment links and clean business links without inventing a business.
export function fallbackBookingPath(path){
 const clean=parseBookingPath(path);
 if(clean)return clean.category==='negocios'?legacyBookingPath(clean.slug):null;
 const old=/^\/([^/]+)\/?$/.exec(path)?.[1];
 return validBookingSlug(old)&&!RESERVED_ROOT.has(old)?legacyBookingPath(old):null;
}
