// Admin logo: immutable versioned upload, re-encoded local raster, existing logos bucket.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TYPES={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
// Existing server bucket is capped at 512000; client target is much smaller.
export const MAX_LOGO_BYTES=128000;
export const MAX_LOCAL_PHOTO_BYTES=300000;
const sourceTypes=new Set([...Object.keys(TYPES),'image/heic','image/heif','image/avif']);
const MAX_SOURCE_BYTES=40*1024*1024; // device memory guard; original never uploaded
const MAX_PIXELS=50000000;
export function knownLogoPath(bid,path){
 if(!UUID.test(bid)||typeof path!=='string'||!path.startsWith(bid+'/'))return false;
 const name=path.slice(bid.length+1);
 if(/^logo\.(jpg|png|webp)$/.test(name))return true;
 const match=/^team-([0-9a-f-]+)\.(jpg|png|webp)$/.exec(name);
 return !!match&&UUID.test(match[1]);
}
export function uploadSpec(bid,id,blob){
 if(!UUID.test(bid)||!UUID.test(id)||!blob||!Object.hasOwn(TYPES,blob.type)||!Number.isInteger(blob.size)||blob.size<1||blob.size>MAX_LOGO_BYTES||!(blob instanceof Blob))throw Error('La imagen del logo no es válida.');
 return {path:bid+'/team-'+id+'.'+TYPES[blob.type],options:{upsert:false,contentType:blob.type,cacheControl:'3600'}};
}
export const prepareLogo=file=>prepareRaster(file,{sizes:[384,320,256,192],qualities:[0.88],maxBytes:MAX_LOGO_BYTES,label:"logo"});
// Not wired to the UI until the authorized R2 gateway and publication flow exist.
export const prepareLocalPhoto=file=>prepareRaster(file,{sizes:[1200,1024,800,640],qualities:[0.90,0.82],maxBytes:MAX_LOCAL_PHOTO_BYTES,label:"foto del local"});
async function prepareRaster(file,{sizes,qualities,maxBytes,label}){
 if(!file||!sourceTypes.has(file.type)||file.size<1)throw Error('Selecciona una imagen compatible, como JPG o PNG.');
 if(file.size>MAX_SOURCE_BYTES)throw Error('La imagen es demasiado grande para procesarla en este dispositivo.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(Error('No se pudo abrir la imagen.'));el.src=url;});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>MAX_PIXELS)throw Error('La imagen es demasiado grande para procesarla en este dispositivo.');
  const fallback=file.type==='image/jpeg'?'image/jpeg':'image/png';
  const canvas=document.createElement('canvas');
  for(const limit of sizes){
   const scale=Math.min(1,limit/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo procesar la imagen.');
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const quality of qualities)for(const mime of ['image/webp',fallback]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
    // Browsers without WebP silently emit PNG; accept only known raster output.
    if(blob&&Object.hasOwn(TYPES,blob.type)&&blob.size>0&&blob.size<=maxBytes)return blob;
   }
  }
  throw Error('No se pudo preparar '+label+'. Prueba otra imagen.');
 }finally{URL.revokeObjectURL(url);}
}
