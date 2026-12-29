const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=v=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(Number(v)||0);
const date=v=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T12:00:00Z'));
const time=v=>String(Math.floor(Number(v)/60)).padStart(2,'0')+':'+String(Number(v)%60).padStart(2,'0');
const info=(p)=>esc(p.business_name)+' · '+esc(p.staff_name)+'<br>'+esc(date(p.date||p.day))+' · '+esc(time(p.start_min))+'<br>'+esc(p.service_name)+' · '+esc(money(p.price));
const plain=p=>[p.business_name,p.staff_name,date(p.date||p.day),time(p.start_min),p.service_name,money(p.price)].join(' · ');
const card=(label,body)=>'<div style="padding:16px 18px;margin:12px 0;background:#F2F5F1;border:1px solid #E0E7E1;border-radius:12px"><div style="font-size:12px;color:#597063;margin-bottom:6px">'+esc(label)+'</div><div style="font-weight:600;font-size:15px;line-height:1.6;color:#193F31">'+body+'</div></div>';
export function renderAppointmentUpdate(kind,p,origin){
 if(!['proposal','change','cancelled'].includes(kind)||!p||!/^https:\/\/[a-z0-9.-]+$/i.test(origin))throw Error('Invalid mail payload');
 const proposal=kind==='proposal';
 if(proposal&&!/^[a-f0-9]{64}$/.test(p.token||''))throw Error('Invalid offer');
 if(!proposal&&!/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/.test(p.code||''))throw Error('Invalid booking');
 const url=origin+(proposal?'/cita.html#ausencia='+encodeURIComponent(p.token):'/cita.html?codigo='+encodeURIComponent(p.code));
 const title=proposal?'Tenemos nuevas opciones para tu cita':kind==='cancelled'?'Tu cita fue cancelada':'Tu cita se actualizó';
 const lead=proposal?'Por un imprevisto, necesitamos cambiar la cita original. Lamentamos las molestias. Revisa las alternativas disponibles y elige la que más te convenga.':kind==='cancelled'?'Tu reservación quedó cancelada. Conserva esta confirmación.':'Tu modificación quedó confirmada. Estos son los datos actualizados de tu reservación.';
 let body=card(proposal?'Tu cita original':kind==='cancelled'?'Cita cancelada':'Tu nueva cita',info(p));
 let details=plain(p);
 if(kind==='change'&&p.before){body=card('Horario anterior','<span style="text-decoration:line-through;color:#66756D">'+info(p.before)+'</span>')+'<div style="text-align:center;color:#597063;font-size:24px" aria-hidden="true">↓</div>'+body;details='Anterior: '+plain(p.before)+'\nActual: '+details;}
 if(proposal){body+='<h2 style="font-size:18px;color:#193F31">Alternativas ofrecidas</h2>'+((p.options||[]).map(x=>card('Disponible al generar esta propuesta',info(x))).join(''));details+='\nAlternativas:\n'+(p.options||[]).map(plain).join('\n');}
 const button=proposal?'Consultar opciones vigentes':'Consultar mi reservación';
 const disclaimer=proposal?'Los horarios no están apartados. Temporu verifica la disponibilidad al momento de confirmar.':'Conserva tu número de reservación.';
 const html='<div style="background:#F2F4F1;padding:22px 10px;font-family:Arial,sans-serif;color:#24352C"><div style="max-width:540px;margin:auto;background:#FFFFFF;border-radius:16px;overflow:hidden"><div style="background:#193F31;padding:22px;text-align:center;color:white;font-size:27px;font-weight:800;letter-spacing:-1px">temporu</div><div style="padding:24px"><p style="font-size:12px;text-transform:uppercase;color:#6B8072;font-weight:bold">'+esc(p.business_name)+'</p><h1 style="font-size:25px;line-height:1.18;letter-spacing:-.6px;color:#193F31">'+esc(title)+'</h1><p>Hola, '+esc(p.client_name)+'.</p><p style="line-height:1.6">'+esc(lead)+'</p>'+body+'<p><strong>Referencia: '+esc(p.reference)+'</strong></p><a style="display:block;background:#193F31;color:white;text-align:center;text-decoration:none;padding:14px;border-radius:10px;font-weight:bold" href="'+esc(url)+'">'+button+'</a><p style="font-size:12px;line-height:1.5;color:#64766B">'+esc(disclaimer)+'</p></div></div></div>';
 return {subject:title+' · '+p.business_name,html,text:[title,'Hola, '+p.client_name+'.',lead,details,'Referencia: '+p.reference,button+': '+url,disclaimer].join('\n\n')};
}
