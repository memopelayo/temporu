import {FONT,FOREST,MUTED,BRASS,BORDER,asset,button,detailRow,esc,headerBlock,icon,noteBox,rule,sectionLabel,tintCard,wrapEmail} from './correo-layout.mjs';

const base='https://temporu.com/app/assets/brand';
const money=v=>'$'+Math.round(Number(v)||0).toLocaleString('es-MX');
const date=v=>new Intl.DateTimeFormat('es-MX',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T12:00:00Z'));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const time=v=>{const h=Math.floor(Number(v)/60),m=String(Number(v)%60).padStart(2,'0');return (h%12||12)+':'+m+' '+(h>=12?'p.m.':'a.m.');};
const when=p=>time(p.start_min)+(Number.isFinite(Number(p.end_min))&&Number(p.end_min)>Number(p.start_min)?' a '+time(p.end_min):'');
const fields=p=>[
 ['calendar','Fecha',cap(date(p.date||p.day))],
 ['clock','Hora',when(p)],
 ['service','Servicio',[p.service_name,money(p.price)].filter(Boolean).join(' · ')],
 ['people','Profesional',p.staff_name||''],
 ['pin','Sucursal',p.business_name||''],
];
const plain=p=>fields(p).filter(x=>x[2]).map(x=>x[1]+': '+x[2]).join(' · ');
const row=(content,pad='22px 28px 0')=>'<tr><td class="px" bgcolor="#FFFFFF" style="padding:'+pad+';background:#FFFFFF;">'+content+'</td></tr>';
const heading=(label)=>sectionLabel(label,'');
function previousCard(before,after){
 const old=fields(before),now=fields(after);
 const changes=old.filter((x,i)=>x[2]!==now[i][2]);
 const list=changes.length?changes:old.slice(0,2);
 const lines=list.map(x=>'<p style="margin:5px 0;font-family:'+FONT+';font-size:13px;line-height:1.5;color:'+MUTED+';">'+esc(x[1])+': <span style="text-decoration:line-through">'+esc(x[2])+'</span></p>').join('');
 return '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F9F9F7" style="background:#F9F9F7;border:1px solid '+BORDER+';border-radius:12px;"><tr><td style="padding:13px 16px;">'+heading('Horario anterior')+lines+'</td></tr></table>';
}
function detailCard(label,p,featured=true){
 const list=fields(p).filter(x=>x[2]);
 return tintCard(heading(label)+'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'+list.map((x,i)=>detailRow(icon(base,x[0],''),esc(x[1]),esc(x[2]),i===list.length-1)).join('')+'</table>',featured);
}
export function renderAppointmentUpdate(kind,p,origin){
 if(!['proposal','change','cancelled'].includes(kind)||!p||!/^https:\/\/[a-z0-9.-]+$/i.test(origin))throw Error('Invalid mail payload');
 const proposal=kind==='proposal',cancelled=kind==='cancelled',direct=proposal&&p.direct_rebook===true,restored=kind==='change'&&p.restored===true;
 if(proposal&&!/^[a-f0-9]{64}$/.test(p.token||''))throw Error('Invalid offer');
 if(!proposal&&!/^(?:[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}|[0-9A-F]{32})$/.test(p.code||''))throw Error('Invalid booking');
 const url=origin+(proposal?'/cita.html#ausencia='+encodeURIComponent(p.token):'/cita.html?codigo='+encodeURIComponent(p.code));
 const title=direct?'Necesitamos cambiar tu cita':restored?'Tu cita original se mantiene':proposal?'Tenemos nuevas opciones para tu cita':cancelled?'Tu cita fue cancelada':'Tu cita se actualizó';
 const lead=direct?'Por un imprevisto, necesitamos cambiar tu cita. Elige otro horario disponible desde el enlace. Lamentamos las molestias.':restored?'Tu profesional volvió y tu cita conserva el horario original.':proposal?'Por un imprevisto, necesitamos cambiar tu cita. Lamentamos las molestias.':cancelled?'Tu reservación quedó cancelada.':'Tu modificación quedó confirmada.';
 const hello=String(p.client_name||'').trim().split(/\s+/)[0];
 const kicker=direct?'Cambio de cita':restored?'Cita confirmada':proposal?'Propuesta de cambio':cancelled?'Cita cancelada':'Cambio confirmado';
 const action=proposal?'Elegir nuevo horario':'Consultar mi reservación';
 const disclaimer=proposal?'Los horarios no están apartados. Temporu verifica la disponibilidad al confirmar.':'Si necesitas ayuda con tu reservación, comunícate con el negocio.';
 const subject=title+' · '+p.business_name;
 const reference=String(p.reference||'');
 let details=plain(p),inner=headerBlock({logoSrc:asset(base,'logo-temporu-email.png'),mascotSrc:asset(base,'mascota-avisos-email.png'),mascotAlt:'Mascota de Temporu',kicker,title,lead:'Hola'+(hello?', '+esc(hello):'')+'. '+esc(lead),base});
 if(proposal)inner=inner.replace('width="88" height="90"','width="60" height="61"').replace('width:88px;','width:60px;');
 if(kind==='change'&&p.before){
   inner+=row(previousCard(p.before,p)+'<p aria-hidden="true" style="text-align:center;margin:8px 0 0;font-family:'+FONT+';font-size:22px;line-height:1.2;color:'+BRASS+';">↓</p>');
   details='Anterior: '+plain(p.before)+'\nActual: '+details;
 }
 if(proposal){inner+=row(tintCard(heading('Tu cita original')+'<p style="margin:6px 0;font-size:15px;color:'+FOREST+';">'+esc(p.service_name)+' · '+esc(money(p.price))+'</p><p style="margin:4px 0;font-size:13px;color:'+MUTED+';">'+esc(cap(date(p.date)))+' · '+esc(when(p))+'<br>'+esc(p.staff_name)+' · '+esc(p.business_name)+'</p>',false),'10px 28px 0');}else inner+=row(detailCard(cancelled?'Datos de la cita cancelada':restored?'Tu cita original':'Tu nueva cita',p,!cancelled),kind==='change'&&p.before?'10px 28px 0':undefined);
 if(proposal&&!direct){
   const options=[...(p.options||[])].sort((a,b)=>(a.day||a.date).localeCompare(b.day||b.date)||a.start_min-b.start_min);
   inner+=row(heading('Horarios propuestos')+options.map(x=>'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid '+BORDER+';border-radius:12px;margin:0 0 8px"><tr><td width="26" valign="top" style="padding:12px 0 12px 12px">'+icon(base,'calendar','')+'</td><td style="padding:10px 12px;font-family:'+FONT+';font-size:14px;color:'+FOREST+'"><span style="font-size:12px;color:'+MUTED+'">'+esc(cap(date(x.day||x.date)))+'</span><br><b>'+esc(when({...x,end_min:x.end_min??(x.duration!=null?x.start_min+x.duration:undefined)}))+'</b><br>'+esc(x.staff_name)+' · '+esc(x.business_name)+' · '+esc(money(x.price))+'</td></tr></table>').join('')+'<p style="font-size:13px;color:'+MUTED+';margin:8px 0">Si ninguna opción te conviene, busca otro horario desde el enlace.</p>','12px 28px 0');
   details+='\nAlternativas:\n'+options.map(plain).join('\n');
 }
 if(proposal)inner+=row(button(url,action,false),'12px 28px 0');
 if(reference)inner+=row('<p style="margin:0;text-align:center;font-family:'+FONT+';font-size:11px;letter-spacing:.12em;color:'+MUTED+';text-transform:uppercase;">Referencia de cita</p><p style="margin:4px 0 0;text-align:center;font-family:'+FONT+';font-size:24px;letter-spacing:.15em;font-weight:600;color:'+FOREST+';">'+esc(reference)+'</p>','16px 28px 0');
 inner+=(proposal?'':row(button(url,action,false)))+rule(base)+row(noteBox(esc(disclaimer),icon(base,'shield','')),'16px 28px 26px');
 const html=wrapEmail({subject,preheader:kicker+' · '+p.business_name,inner});
 return {subject,html,text:[title,'Hola, '+p.client_name+'.',lead,details,'Referencia: '+reference,action+': '+url,disclaimer].join('\n\n')};
}
