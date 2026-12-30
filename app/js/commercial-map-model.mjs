export const CENTER={lat:19.0414,lng:-98.2063};
export const CATEGORIES=[
 {id:'barberia',label:'Barberías',type:'barber_shop',color:'#42638C',symbol:'✂'},
 {id:'unas',label:'Uñas',type:'nail_salon',color:'#B34C83',symbol:'U'},
 {id:'salon',label:'Belleza',type:'beauty_salon',color:'#8062A5',symbol:'B'},
 {id:'spa',label:'Spas',type:'spa',color:'#AD7936',symbol:'S'},
];
export const STAGES={new:'Sin contactar',contacted:'Contactado',interested:'Interesado',demo:'Demo programada',converted:'Convertido',not_interested:'No interesado'};
const fold=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function category(id){const s=fold(id);return CATEGORIES.find(x=>x.id===s)||(s.includes('estet')?CATEGORIES[2]:s.includes('uñas')?CATEGORIES[1]:{id:'other',label:'Otros',color:'#52756D',symbol:'•'});}
export function validPoint(p){return p?.lat!==null&&p?.lat!==undefined&&p?.lat!==''&&p?.lng!==null&&p?.lng!==undefined&&p?.lng!==''&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lng))&&Math.abs(Number(p.lat))<=90&&Math.abs(Number(p.lng))<=180;}
export function mergeLocations(rows,locations,overview){const loc=new Map((locations||[]).map(x=>[x.id,x]));const tests=new Map((overview||[]).map(x=>[x.id,x.test===true]));return rows.map(b=>({...b,...loc.get(b.id),test:tests.has(b.id)?tests.get(b.id):null,category:category(b.giroId)}));}
export function filterClients(rows,{query='',giro='all',plan='all',status='all',tests=false}={}){return rows.filter(b=>(tests||b.test===false)&&(giro==='all'||b.category.id===giro)&&(plan==='all'||b.plan===plan)&&(status==='all'||b.planStatus===status)&&(!query||fold([b.name,b.address,b.category.label].join(' ')).includes(fold(query))));}
export function densityCells(rows,step=.01){const cells=new Map();for(const p of rows.filter(validPoint)){const lat=Math.floor(Number(p.lat)/step)*step,lng=Math.floor(Number(p.lng)/step)*step,key=lat+':'+lng;const c=cells.get(key)||{south:lat,west:lng,north:lat+step,east:lng+step,count:0};c.count++;cells.set(key,c);}return [...cells.values()];}
export function radiusForBounds(center,ne){const dy=(ne.lat-center.lat)*111320,dx=(ne.lng-center.lng)*111320*Math.cos(center.lat*Math.PI/180);return Math.min(5000,Math.max(300,Math.round(Math.hypot(dx,dy))));}
export function isLikelyClient(place,clients){return clients.some(c=>fold(c.name)===fold(place.name)&&validPoint(c)&&validPoint(place)&&Math.hypot((Number(c.lat)-place.lat)*111320,(Number(c.lng)-place.lng)*105000)<150);}
