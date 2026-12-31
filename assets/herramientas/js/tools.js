'use strict';
const $=id=>document.getElementById(id), kind=document.body.dataset.tool, unit=document.body.dataset.unit, label=document.body.dataset.label;
const menu=document.querySelector('.menu-btn');
if(menu){const nav=$('menu');const toggle=(open)=>{nav.classList.toggle('is-open',open);menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Cerrar menú':'Abrir menú');};menu.addEventListener('click',()=>toggle(menu.getAttribute('aria-expanded')!=='true'));nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>toggle(false)));document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false);});}
const money=x=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:2,minimumFractionDigits:0}).format(x), num=x=>new Intl.NumberFormat('es-MX',{maximumFractionDigits:2}).format(x), pct=x=>num(x)+' %';
function calc(k,a){
 if(k==='rentabilidad'){
  const revenue=a.n*a.p, variable=a.n*a.v, profit=revenue-a.f-variable, contribution=a.p-a.v;
  const eq=contribution>0?Math.ceil(a.f/contribution):a.f===0&&contribution===0?0:null;
  return {value:money(profit),negative:profit<0,status:profit>0?'Resultado positivo':profit<0?'Resultado negativo':'Sin utilidad ni pérdida',metrics:[['Margen',revenue>0?pct(profit/revenue*100):'No definido'],['Punto de equilibrio',eq===null?'No alcanzable':num(eq)+' '+unit+'s']],chart:[['Ingresos',revenue],['Gastos fijos',a.f],['Gastos variables',variable],['Utilidad',profit]],scenarios:[['Precio +10 %',money(a.n*a.p*1.1-a.f-variable)],['20 '+unit+'s más',money((a.n+20)*contribution-a.f)]]};
 }
 if(k==='honorarios'){
  const total=a.f+a.v*a.n+a.t, price=Math.ceil(total/(a.n*(1-a.c/100))), revenue=price*a.n, commission=revenue*a.c/100, net=revenue-commission-a.f-a.v*a.n;
  return {value:money(price),status:'Precio estimado',metrics:[['Ingreso personal estimado',money(net)],['Ingresos brutos requeridos',money(revenue)]],chart:[['Ingresos brutos',revenue],['Gastos fijos',a.f],['Gastos variables',a.v*a.n],['Comisiones',commission],['Ingreso personal',net]],scenarios:[['10 '+unit+'s adicionales',money(Math.ceil((a.f+a.v*(a.n+10)+a.t)/((a.n+10)*(1-a.c/100))))],['Ingreso deseado +10 %',money(Math.ceil((a.f+a.v*a.n+a.t*1.1)/(a.n*(1-a.c/100))))]]};
 }
 const canceled=a.n*a.c/100, lost=canceled*(1-a.r/100), gross=lost*a.p, recovery=gross*a.m/100;
 return {value:money(gross),status:'Pérdida estimada',metrics:[['Espacios no recuperados',num(lost)+' '+unit+'s'],['Pérdida anual estimada',money(gross*12)]],chart:[['Ingreso potencial',a.n*a.p],['Ingreso estimado recibido',a.n*a.p-gross],['Ingreso no percibido',gross]],scenarios:[['Recuperación mensual hipotética',money(recovery)],['Pérdida restante en ese escenario',money(gross-recovery)]]};
}
function downloadPDF(lines){
 const enc=s=>s.replace(/[−–—]/g,'-').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?').replace(/[\\()]/g,'\\$&');
 const rgb=label==='Salud'?'0.10 0.29 0.40':'0.09 0.25 0.19';
 let stream=rgb+' rg 0 722 595 120 re f\n';
 let y=795;lines.forEach((line,i)=>{const size=i===0?20:i===1?13:10.5;stream+=(i<2?'1 1 1':rgb)+' rg BT /F1 '+size+' Tf 42 '+y+' Td ('+enc(line)+') Tj ET\n';y-=i===0?29:i===1?64:22;});
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream'];
 let pdf='%PDF-1.4\n',off=[0];objects.forEach((o,i)=>{off.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});const x=pdf.length;pdf+='xref\n0 '+off.length+'\n0000000000 65535 f \n'+off.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+off.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
 const url=URL.createObjectURL(new Blob([Uint8Array.from(pdf,c=>c.charCodeAt(0))],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download='temporu-'+label.toLowerCase()+'-'+kind+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
if($('inputs')){
 const fields=[...document.querySelectorAll('[data-number]')];let current=null;
 const field=k=>fields.find(f=>f.dataset.number===k), range=k=>document.querySelector('[data-range="'+k+'"]');
 function sync(f){let r=range(f.dataset.number),n=f.valueAsNumber;if(Number.isFinite(n)&&n>=Number(r.min)&&n<=Number(f.max)){r.max=Math.max(Number(r.defaultValue),Number(r.max),n);r.value=n;}}
 function update(){
  const a={};let valid=true;
  fields.forEach(f=>{const k=f.dataset.number,n=f.valueAsNumber,ok=f.value!==''&&Number.isFinite(n)&&n>=Number(f.min)&&n<=Number(f.max)&&(k!=='n'||Number.isInteger(n));a[k]=n;f.closest('.field').classList.toggle('is-error',!ok);f.setAttribute('aria-invalid',String(!ok));$('err-'+k).textContent=ok?'':f.value===''?'Introduce un valor.':'Introduce un valor válido entre '+num(+f.min)+' y '+num(+f.max)+'.';if(!ok)valid=false;});
  $('valid-output').hidden=!valid;$('empty').hidden=valid;$('pdf').disabled=$('copy').disabled=!valid;
  if(!valid){current=null;$('status').textContent='Datos incompletos';$('mobile-value').textContent='—';return;}
  current=calc(kind,a);const r=current;$('main-value').textContent=r.value;$('mobile-value').textContent=r.value;$('hero-kpi').classList.toggle('is-neg',!!r.negative);$('mobile-value').classList.toggle('is-neg',!!r.negative);$('status').classList.toggle('is-neg',!!r.negative);$('status').textContent=r.status;
  $('metrics').innerHTML=r.metrics.map(([l,v])=>'<div class="kpi-card"><span class="k-label">'+l+'</span><span class="k-value">'+v+'</span></div>').join('');
  const max=Math.max(1,...r.chart.map(([,n])=>Math.abs(n)));
  $('chart').innerHTML=r.chart.map(([l,n])=>'<div class="chart-row"><div><span>'+l+'</span><strong>'+money(n)+'</strong></div><div class="chart-track" aria-hidden="true"><div class="chart-fill '+(n<0?'loss':'')+'" style="width:'+Math.abs(n)/max*100+'%"></div></div></div>').join('');
  $('scenarios').innerHTML='<span class="scn-compare-title">Comparar escenarios</span>'+r.scenarios.map(([l,v])=>'<div class="scn-line"><span>'+l+'</span><strong>'+v+'</strong></div>').join('');
 }
 fields.forEach(f=>{f.addEventListener('input',()=>{sync(f);update();});const r=range(f.dataset.number);r.addEventListener('input',()=>{f.value=r.value;update();});});
 document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const f=field(b.dataset.step),r=range(b.dataset.step),v=f.valueAsNumber;f.value=Math.min(+f.max,Math.max(+f.min,(Number.isFinite(v)?v:+f.min)+Number(b.dataset.dir)*Number(r.step)));sync(f);update();}));
 $('inputs').addEventListener('submit',e=>e.preventDefault());$('reset').addEventListener('click',()=>{$('inputs').reset();fields.forEach(sync);update();});
 function summary(){return ['Temporu '+label,document.querySelector('h1').textContent,'Datos introducidos (MXN cuando corresponde):',...fields.map(f=>f.closest('.field').querySelector('label').textContent+': '+num(f.valueAsNumber)),document.querySelector('#hero-kpi .k-label').textContent+': '+current.value,...current.metrics.map(([l,v])=>l+': '+v),...current.chart.map(([l,v])=>l+': '+money(v)),...current.scenarios.map(([l,v])=>l+': '+v),'Estimaciones orientativas. Antes de impuestos.','temporu.com/'+label.toLowerCase()];}
 $('pdf').addEventListener('click',()=>{if(current){downloadPDF(summary());$('feedback').textContent='Archivo PDF generado.';}});
 $('copy').addEventListener('click',async()=>{if(!current)return;try{await navigator.clipboard.writeText(summary().join('\n'));$('feedback').textContent='Resumen copiado.';}catch{const t=document.createElement('textarea');t.value=summary().join('\n');t.setAttribute('readonly','');$('feedback').replaceChildren(document.createTextNode('Selecciona y copia el resumen:'),t);t.style.width='100%';t.rows=5;t.focus();t.select();}});
 const visibility=()=>{const f=$('inputs').getBoundingClientRect(),out=$('resultados').getBoundingClientRect();$('mobile-result').classList.toggle('is-hidden',!(f.top<innerHeight&&f.bottom>0&&out.top>innerHeight*.65));};addEventListener('scroll',visibility,{passive:true});addEventListener('resize',visibility);update();visibility();
}
