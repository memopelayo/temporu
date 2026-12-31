import {ic} from './icons.js?v=9435651878';
import {esc} from './util.js?v=4eeeb7f0e3';
const tabs=[['inicio','Inicio','chart-bar'],['negocios','Negocios','storefront'],['ingresos','Ingresos','coins'],['mensajes','Mensajes','chat-circle-text'],['leads','Leads','users'],['ajustes','Ajustes','sliders-horizontal']];
const labels={inicio:'Inicio',negocios:'Negocios',ingresos:'Ingresos',mensajes:'Mensajes',leads:'Leads',ajustes:'Ajustes',sistema:'Sistema',alertas:'Alertas',incidencias:'Incidencias',mapa:'Mapa comercial'};
export function masterTabFromSearch(search){const tab=new URLSearchParams(search).get('tab');return ['inicio','negocios','ingresos','mensajes','leads','ajustes','sistema','alertas','mapa'].includes(tab)?tab:'inicio';}
export function masterHref(tab){return '/alta/'+(tab==='inicio'?'':'?tab='+encodeURIComponent(tab));}
export function masterParent(tab,detailOrigin='negocios'){return tab==='detalle'?detailOrigin:tab==='mapa'?'negocios':tab==='incidencias'?'sistema':tab==='sistema'?'ajustes':tab==='inicio'?null:'inicio';}
export function masterTrail(tab,detailName='Detalle del negocio',detailOrigin='negocios'){
 const result=[];for(let dest=tab;dest;dest=masterParent(dest,detailOrigin))result.unshift({id:dest,label:dest==='detalle'?detailName:labels[dest]||'Inicio'});
 return result;
}
export function masterBottomNav(tab,external=false){
 const active=['detalle','mapa'].includes(tab)?'negocios':['sistema','incidencias'].includes(tab)?'ajustes':tab==='alertas'?'inicio':tab;
 return '<nav class="md-nav admin-bottom-nav" aria-label="Panel maestro">'+tabs.map(([id,label,icon])=>{
 const props=' aria-current="'+(active===id?'page':'false')+'"';
 const content=ic(icon,23)+'<span>'+label+'</span>';
 return external?'<a href="'+masterHref(id)+'"'+props+'>'+content+'</a>':'<button type="button" data-master-tab="'+id+'"'+props+'>'+content+'</button>';
 }).join('')+'</nav>';
}
export function masterBreadcrumb(tab,detailName,external=false,detailOrigin='negocios'){
 const path=masterTrail(tab,detailName,detailOrigin),parent=masterParent(tab,detailOrigin);
 const control=(id,label,content,cls)=>external?'<a href="'+masterHref(id)+'" class="'+cls+'" aria-label="'+esc(label)+'">'+content+'</a>':'<button type="button" data-master-crumb="'+id+'" class="'+cls+'" aria-label="'+esc(label)+'">'+content+'</button>';
 const back=parent?control(parent,parent==='negocios'?'Volver a negocios':'Volver a '+(labels[parent]||parent),ic('arrow-left',20),'admin-crumb-back'):'';
 return '<nav class="admin-crumbs" aria-label="Ruta de navegación">'+back+'<ol>'+path.map((part,i)=>'<li>'+(i===path.length-1?'<span aria-current="page">'+esc(part.label)+'</span>':control(part.id,'Ir a '+part.label,esc(part.label),'admin-crumb-link'))+'</li>').join('')+'</ol></nav>';
}

/* A personal, browser-local preference; never affects tenant themes. */
export const ADMIN_THEMES=Object.freeze([
 {id:'burgundy',name:'Borgoña y crema',description:'Cálido y elegante',colors:['#542B38','#F7F3EE','#E6D5D9','#292426']},
 {id:'graphite',name:'Grafito y cobre',description:'Sobrio y ejecutivo',colors:['#303030','#F5F3EF','#C39678','#35312F']},
 {id:'petrol',name:'Verde petróleo y marfil',description:'Cercano a Temporu',colors:['#244847','#F5F4ED','#B8CECA','#253C3B']}
]);
export const ADMIN_THEME_KEY='temporu.admin.appearance.v1';
let currentTheme='burgundy';
const validTheme=value=>ADMIN_THEMES.some(t=>t.id===value);
export function getAdminTheme(storage){
 try{const v=(storage??globalThis.localStorage)?.getItem(ADMIN_THEME_KEY);if(validTheme(v))currentTheme=v;}catch(_){}
 return currentTheme;
}
export function applyAdminTheme(root=document.body,storage){const value=getAdminTheme(storage);root.dataset.adminTheme=value;return value;}
export function setAdminTheme(value,root=document.body,storage){
 if(!validTheme(value))return false;
 currentTheme=value;root.dataset.adminTheme=value;
 try{(storage??globalThis.localStorage)?.setItem(ADMIN_THEME_KEY,value);}catch(_){}
 return true;
}
export function renderAdminAppearance(){
 const selected=getAdminTheme();
 return '<section class="md-card md-appearance" aria-labelledby="admin-appearance-title"><h2 id="admin-appearance-title">Apariencia</h2><p class="helper">Personaliza Temporu Admin. Solo cambia tu panel en este navegador.</p><fieldset class="admin-theme-grid"><legend class="admin-sr-only">Tema de color</legend>'+ADMIN_THEMES.map(t=>'<label class="admin-theme-option"><input type="radio" name="admin-theme" value="'+t.id+'"'+(t.id===selected?' checked':'')+'><span class="admin-theme-info"><strong>'+esc(t.name)+'</strong><small>'+esc(t.description)+'</small><span class="admin-theme-swatches" aria-hidden="true">'+t.colors.map(c=>'<i style="background:'+c+'"></i>').join('')+'</span></span></label>').join('')+'</fieldset><p class="helper admin-theme-status" role="status" data-theme-status></p></section>';
}

