'use strict';
(()=>{
const $=id=>document.getElementById(id), form=$('extra-form'), kind=document.body.dataset.tool, division=document.body.dataset.label, unit=document.body.dataset.unit;
if(!form)return;
form.addEventListener('submit',e=>e.preventDefault());
const v=id=>$(id).value.trim(), esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const feedback=s=>{$('feedback').textContent=s;};
const save=(data,name,type)=>{const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);};
const dateFormat=d=>new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(d);
const parseDate=s=>{const x=new Date(s+'T00:00:00Z');return s&&!Number.isNaN(x.getTime())?x:null;};
const validUrl=s=>{try{const u=new URL(s);return ['http:','https:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password?u.href:null;}catch{return null;}};
const brand=division==='Salud'?'#1D4C69':'#194333';
if(kind==='recordatorios'){
 let message='';
 function update(){
  const d=parseDate(v('msg-date')),t=v('msg-time'),name=v('msg-name')||'[Nombre]',business=v('msg-business')||'[Nombre del consultorio o negocio]',tone=v('msg-tone'),type=v('msg-type'),url=v('msg-link'),where=v('msg-place'),note=v('msg-note');
  const needsDate=type!=='reschedule',valid=(!needsDate||(d&&t))&&(!url||validUrl(url));
  const when=d&&t?dateFormat(d)+' a las '+t:'';
  let start=tone==='formal'?'Buen día, '+name+'.':'Hola, '+name+'.';
  const body={
   reminder:'Te recordamos tu '+unit+' el '+when+' en '+business+'.',
   confirm:'Tu '+unit+' en '+business+' está confirmada para el '+when+'.',
   reschedule:'Necesitamos reprogramar tu '+unit+' en '+business+'.',
   cancel:'Te informamos que tu '+unit+' del '+when+' en '+business+' ha sido cancelada.'
  }[type];
  let end=type==='cancel'||type==='reschedule'?'Contáctanos para acordar una nueva fecha.':type==='reminder'?'Por favor, confirma tu asistencia o avísanos si necesitas cambiar tu horario.':'Si necesitas cambiar tu horario, avísanos.';
  if(tone==='short')end=type==='cancel'||type==='reschedule'?'Escríbenos para reagendar.':'Confirma o avisa si necesitas cambiarla.';
  message=valid?[start,body,where?'Ubicación o modalidad: '+where:'',note,end,url?'Enlace: '+url:''].filter(Boolean).join('\n\n'):'';
  $('msg-output').textContent=message||'Completa la fecha y hora y revisa que el enlace sea válido.';
  $('msg-copy').disabled=$('msg-wa').disabled=!valid;
 }
 form.addEventListener('input',update);form.addEventListener('change',update);update();
 $('msg-copy').addEventListener('click',async()=>{if(!message)return;try{await navigator.clipboard.writeText(message);feedback('Mensaje copiado.');}catch{const t=document.createElement('textarea');t.value=message;t.readOnly=true;t.rows=6;$('feedback').replaceChildren(document.createTextNode('Copia el texto seleccionado:'),t);t.focus();t.select();}});
 $('msg-wa').addEventListener('click',()=>{if(message)window.open('https://wa.me/?text='+encodeURIComponent(message),'_blank','noopener,noreferrer');});
}
if(kind==='agenda'){
 const names=['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
 const minutes=s=>{const m=/^(\d\d):(\d\d)$/.exec(s);return m?+m[1]*60 + +m[2]:NaN;},clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 let agenda=null;
 function update(){
  const d=parseDate(v('ag-week')),start=minutes(v('ag-start')),end=minutes(v('ag-end')),duration=Number(v('ag-duration')),days=[...document.querySelectorAll('#ag-days input:checked')].map(x=>+x.value);
  if(!d||!Number.isFinite(start)||!Number.isFinite(end)||end-start<duration||!days.length){agenda=null;$('agenda-preview').textContent='Selecciona al menos un día y un horario válido.';$('agenda-count').textContent='';$('ag-pdf').disabled=true;return;}
  d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
  const headers=days.map(i=>{let x=new Date(d);x.setUTCDate(x.getUTCDate()+i);return names[i]+' '+x.getUTCDate()+'/'+(x.getUTCMonth()+1);});
  const rows=[];for(let n=start;n+duration<=end;n+=duration)rows.push(clock(n));
  agenda={title:v('ag-name')||'Agenda semanal',week:dateFormat(d),headers,rows,color:v('ag-color')==='ink'?'#222222':brand};
  const tbl='<table class="agenda-table"><thead><tr><th>Hora</th>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.slice(0,12).map(x=>'<tr><th>'+x+'</th>'+headers.map(()=>'<td>—</td>').join('')+'</tr>').join('')+'</tbody></table>';
  $('agenda-preview').innerHTML=tbl;$('agenda-preview').style.setProperty('--agenda-color',agenda.color);
  $('agenda-count').textContent=rows.length*headers.length+' espacios disponibles en la semana.'+(rows.length>12?' Vista de los primeros 12 horarios; el PDF contiene todos.':'');$('ag-pdf').disabled=false;
 }
 form.addEventListener('input',update);form.addEventListener('change',update);update();
 $('ag-pdf').addEventListener('click',()=>{if(!agenda)return;const a=agenda, pages=[];const px=s=>String(s).replace(/[–—−]/g,'-').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?').replace(/[\\()]/g,'\\$&'),rgb=a.color.match(/\w\w/g).map(x=>(parseInt(x,16)/255).toFixed(3)).join(' ');const pageWidth=792, pageHeight=612, left=30, width=732, timeW=52, cellW=(width-timeW)/a.headers.length, rowH=28,maxRows=15;
  for(let from=0;from<a.rows.length;from+=maxRows){let rows=a.rows.slice(from,from+maxRows),ops=[];const txt=(x,y,size,s,color='0.1 0.15 0.15')=>ops.push(color+' rg BT /F1 '+size+' Tf '+x+' '+y+' Td ('+px(s)+') Tj ET');const rect=(x,y,w,h,c)=>ops.push(c+' rg '+x+' '+y+' '+w+' '+h+' re f');
  rect(0,540,792,72,rgb);txt(30,578,19,a.title,'1 1 1');txt(30,555,11,'Semana del '+a.week+'  |  Temporu '+division,'1 1 1');
  rect(left,503,width,26,rgb);txt(left+7,512,10,'Hora','1 1 1');a.headers.forEach((h,i)=>txt(left+timeW+i*cellW+5,512,9,h,'1 1 1'));
  rows.forEach((h,i)=>{let y=503-(i+1)*rowH;if(i%2===0)rect(left,y,width,rowH,'0.96 0.96 0.95');txt(left+7,y+10,10,h);ops.push('0.8 0.83 0.83 RG 0.5 w '+left+' '+y+' m '+(left+width)+' '+y+' l S');for(let j=0;j<=a.headers.length;j++){let x=left+timeW+j*cellW;ops.push('0.8 0.83 0.83 RG '+x+' '+y+' m '+x+' '+(y+rowH)+' l S');}});
  txt(left,30,10,'Página '+(pages.length+1)+' de '+Math.ceil(a.rows.length/maxRows)+'  |  temporu.com');pages.push(ops.join('\n')+'\n');}
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids ['+pages.map((_,i)=>(4+i*2)+' 0 R').join(' ')+'] /Count '+pages.length+' >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  pages.forEach((s,i)=>{objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R >> >> /Contents '+(5+i*2)+' 0 R >>','<< /Length '+s.length+' >>\nstream\n'+s+'endstream');});
  let pdf='%PDF-1.4\n',off=[0];objects.forEach((o,i)=>{off.push(pdf.length);pdf+=(i+1)+' 0 obj\n'+o+'\nendobj\n';});let x=pdf.length;pdf+='xref\n0 '+off.length+'\n0000000000 65535 f \n'+off.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+off.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';save(Uint8Array.from(pdf,c=>c.charCodeAt(0)),'temporu-agenda-'+division.toLowerCase()+'.pdf','application/pdf');feedback('Agenda PDF generada.');});
}
if(kind==='qr'){
 let matrix=null,color=brand;
 const svg=(m,c)=>{let n=m.length+8,p='';m.forEach((r,y)=>r.forEach((b,x)=>{if(b)p+='M'+(x+4)+' '+(y+4)+'h1v1h-1z';}));return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+n+' '+n+'" width="'+n+'" height="'+n+'" shape-rendering="crispEdges" role="img" aria-label="Código QR generado"><rect width="100%" height="100%" fill="#fff"/><path fill="'+c+'" d="'+p+'"/></svg>';};
 function update(){let url=validUrl(v('qr-url'));color={brand,black:'#111111',blue:'#163D63',green:'#194333'}[v('qr-color')]||brand;matrix=null;
  if(url){try{const encoded=new TextEncoder().encode(url);if(encoded.length>700)throw Error('long');const text=String.fromCharCode(...encoded),qr=new window.TemporuQR(-1,window.TemporuQRLevel.M);qr.addData(text);qr.make();matrix=qr.modules;}catch{url=null;}}
  $('qr-preview').innerHTML=matrix?svg(matrix,color):'<p>Introduce un enlace http o https válido.</p>';$('qr-destination').textContent=url||'';$('qr-png').disabled=$('qr-svg').disabled=!matrix;
 }
 form.addEventListener('input',update);form.addEventListener('change',update);update();
 $('qr-svg').addEventListener('click',()=>{if(matrix){save(svg(matrix,color),'temporu-qr.svg','image/svg+xml');feedback('Código QR SVG generado.');}});
 $('qr-png').addEventListener('click',()=>{if(!matrix)return;const size=Number(v('qr-size')),n=matrix.length+8,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),step=Math.floor(size/n),offset=Math.floor((size-step*n)/2);ctx.fillStyle='#fff';ctx.fillRect(0,0,size,size);ctx.fillStyle=color;matrix.forEach((r,y)=>r.forEach((b,x)=>{if(b)ctx.fillRect(offset+(x+4)*step,offset+(y+4)*step,step,step);}));canvas.toBlob(b=>{if(!b){feedback('No se pudo crear el PNG.');return;}save(b,'temporu-qr.png','image/png');feedback('Código QR PNG generado.');},'image/png');});
}
})();
