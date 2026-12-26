// Deterministic summaries of the report. No AI service, predictions or profitability claims.
export function observations(s){
  const notes=[];
  if(s.count>=10&&s.previousCount>=10&&s.previousValue>0){
    const pct=Math.round((s.value-s.previousValue)*100/s.previousValue);
    if(Math.abs(pct)>=10)notes.push('El valor de las citas confirmadas '+(pct>0?'aumentó ':'disminuyó ')+Math.abs(pct)+'% frente al periodo anterior.');
  }
  if(s.count>=10&&s.value>0){
    for(const [key,label] of [['services','Servicio'],['staff','Profesional'],['days','Día']]){
      const rows=(s[key]||[]).filter(r=>r.id!=='unknown').slice().sort((a,b)=>b.value-a.value);
      if(rows.length>=2&&rows[0].count>=3&&rows[0].value>rows[1].value&&rows[0].value>0)
        notes.push(label+' con mayor valor reservado: '+rows[0].label+' ('+Math.round(rows[0].value*100/s.value)+'% del total).');
    }
  }
  const clients=s.newClients+s.returningClients;
  if(clients>=5)notes.push(Math.round(s.returningClients*100/clients)+'% de los clientes identificados ya tenía una reserva anterior.');
  const o=s.occupancy;
  if(o&&o.availableMinutes>=120&&o.freeMinutes>=120)
    notes.push('Quedan '+Math.round(o.freeMinutes/60*10)/10+' horas de capacidad programada sin reservar en los próximos 7 días.');
  return notes;
}
