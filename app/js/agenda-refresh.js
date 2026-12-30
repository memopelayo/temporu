// Single-flight background refresh. A navigation, editor or save that changes
// the context invalidates the pending response; no stale snapshot is applied.
export const AGENDA_REFRESH_MS = 45000;

export function createAgendaRefresh({ context, load, apply, onBusy=()=>{}, onManual=()=>{}, onError=()=>{} }) {
  let inFlight=false;
  async function run(manual=false) {
    const start=context();
    if(inFlight || start==null) return false;
    inFlight=true;
    onBusy(true);
    try {
      const next=await load();
      if(context()!==start) return false;
      apply(next);
      if(manual) onManual(true);
      return true;
    } catch(error) {
      if(context()===start) {
        onError(error);
        if(manual) onManual(false);
      }
      return false;
    } finally {
      inFlight=false;
      onBusy(false);
    }
  }
  return {run, get busy(){return inFlight;}};
}

export function bindAgendaPolling(refresh, {doc=document, win=window,onWake=()=>{}}={}) {
  const wake=()=>{if(doc.visibilityState==='visible'){onWake();void refresh.run();}};
  doc.addEventListener('visibilitychange',wake);
  win.addEventListener('focus',wake);
  const timer=win.setInterval(wake,AGENDA_REFRESH_MS);
  return ()=>{
    win.clearInterval(timer);
    doc.removeEventListener('visibilitychange',wake);
    win.removeEventListener('focus',wake);
  };
}

export function refreshButton(attribute, spinning=false) {
  return '<button type="button" class="agenda-refresh" '+attribute+' aria-label="Actualizar agenda" title="Actualizar agenda" aria-busy="'+spinning+'"'+(spinning?' disabled':'')+'>'
    +'<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14-5L3 9m0 0V3m0 6h6m-5 4a8 8 0 0 0 14 5l3-3m0 0v6m0-6h-6"/></svg></button>';
}

export function setRefreshBusy(root, busy) {
  root.querySelectorAll('.agenda-refresh').forEach(button=>{
    button.disabled=busy;
    button.setAttribute('aria-busy',String(busy));
  });
}

// Keep the view's scroll position on an actual update, not a network hiccup.
export function renderAtScroll(root, render) {
  const before=root.querySelector('.scroll');
  const top=before?.scrollTop||0;
  const left=before?.scrollLeft||0;
  render();
  const after=root.querySelector('.scroll');
  if(after){after.scrollTop=top;after.scrollLeft=left;}
}

export function sameAgenda(a,b) {
  return JSON.stringify(a)===JSON.stringify(b);
}
