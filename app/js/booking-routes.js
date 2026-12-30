// One public link per business, no source-specific variants.
// Health is reserved, not routed to the business booking system.
const SLUG=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED_ROOT=new Set(['negocios','salud','app','alta','reservar','cita','precios','preguntas','privacidad','que-incluye','assets','demo-barberia','demo-salon','demo-unas','index','404','terminos','contacto','img']);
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
 const slugs=p.getAll('n');if(slugs.length!==1||p.has('s'))return null;
 const value=slugs[0].trim().toLowerCase();
 return validBookingSlug(value)?value:null;
}
export function legacyBookingPath(slug){
 return validBookingSlug(slug)?'/reservar.html?n='+encodeURIComponent(slug):null;
}
// A GitHub Pages custom 404 fallback. It cannot produce a clean 200 response;
// preserve legacy single-segment links and clean business links without inventing a business.
export function fallbackBookingPath(path){
 const pro=parseProBookingPath(path);if(pro)return '/reservar.html?n='+encodeURIComponent(pro.brand)+'&s='+encodeURIComponent(pro.local);
 const clean=parseBookingPath(path);
 if(clean)return clean.category==='negocios'?legacyBookingPath(clean.slug):null;
 const old=/^\/([^/]+)\/?$/.exec(path)?.[1];
 return validBookingSlug(old)&&!RESERVED_ROOT.has(old)?legacyBookingPath(old):null;
}

// A nested Pro route resolves via the public brand catalog, not slug concatenation.
export function parseProBookingPath(path,search=''){
 const match=/^\/negocios\/([^/]+)\/([^/]+)\/?$/.exec(path);
 if(match&&validBookingSlug(match[1])&&validBookingSlug(match[2]))return {brand:match[1],local:match[2]};
 if(path!=='/reservar.html')return null;
 const p=new URLSearchParams(search), n=p.getAll('n'), s=p.getAll('s');
 if(n.length===1&&s.length===1&&validBookingSlug(n[0])&&validBookingSlug(s[0]))return {brand:n[0],local:s[0]};
 return null;
}
