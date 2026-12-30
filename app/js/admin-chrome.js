import {ic} from './icons.js?v=9435651878';
import {esc} from './util.js?v=4eeeb7f0e3';
const tabs=[['inicio','Inicio','chart-bar'],['negocios','Negocios','storefront'],['ingresos','Ingresos','coins'],['mensajes','Mensajes','chat-circle-text'],['ajustes','Ajustes','sliders-horizontal']];
const labels={inicio:'Inicio',negocios:'Negocios',ingresos:'Ingresos',mensajes:'Mensajes',ajustes:'Ajustes',sistema:'Sistema',alertas:'Alertas',incidencias:'Incidencias'};
export function masterTabFromSearch(search){const tab=new URLSearchParams(search).get('tab');return ['inicio','negocios','ingresos','mensajes','ajustes','sistema','alertas'].includes(tab)?tab:'inicio';}
export function masterHref(tab){return '/alta/'+(tab==='inicio'?'':'?tab='+encodeURIComponent(tab));}
export function masterParent(tab){return tab==='detalle'?'negocios':tab==='incidencias'?'sistema':tab==='sistema'?'ajustes':tab==='inicio'?null:'inicio';}
export function masterTrail(tab,detailName='Detalle del negocio'){
 const result=[];for(let dest=tab;dest;dest=masterParent(dest))result.unshift({id:dest,label:dest==='detalle'?detailName:labels[dest]||'Inicio'});
 return result;
}
export function masterBottomNav(tab,external=false){
 const active=tab==='detalle'?'negocios':['sistema','incidencias'].includes(tab)?'ajustes':tab==='alertas'?'inicio':tab;
 return '<nav class="md-nav admin-bottom-nav" aria-label="Panel maestro">'+tabs.map(([id,label,icon])=>{
 const props=' aria-current="'+(active===id?'page':'false')+'"';
 const content=ic(icon,23)+'<span>'+label+'</span>';
 return external?'<a href="'+masterHref(id)+'"'+props+'>'+content+'</a>':'<button type="button" data-master-tab="'+id+'"'+props+'>'+content+'</button>';
 }).join('')+'</nav>';
}
export function masterBreadcrumb(tab,detailName,external=false){
 const path=masterTrail(tab,detailName),parent=masterParent(tab);
 const control=(id,label,content,cls)=>external?'<a href="'+masterHref(id)+'" class="'+cls+'" aria-label="'+esc(label)+'">'+content+'</a>':'<button type="button" data-master-crumb="'+id+'" class="'+cls+'" aria-label="'+esc(label)+'">'+content+'</button>';
 const back=parent?control(parent,parent==='negocios'?'Volver a negocios':'Volver a '+(labels[parent]||parent),ic('arrow-left',20),'admin-crumb-back'):'';
 return '<nav class="admin-crumbs" aria-label="Ruta de navegación">'+back+'<ol>'+path.map((part,i)=>'<li>'+(i===path.length-1?'<span aria-current="page">'+esc(part.label)+'</span>':control(part.id,'Ir a '+part.label,esc(part.label),'admin-crumb-link'))+'</li>').join('')+'</ol></nav>';
}
