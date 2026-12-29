import {pendingButton} from '../booking-feedback.js?v=11045699ca';
import {applyProUI} from './pro-ui.js?v=ecd1a0a3a3';
// Owner-only location management. All writes are validated in the database.
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(text, href) {
  const node = element('a', text, 'btn outline');
  node.href = href;
  return node;
}
export async function mountProLocations(root, data, businessId) {
  applyProUI(root,'pro-locations');
  root.textContent = 'Cargando sucursales…';
  try {
    const scope = await data.proScope();
    const current = scope.find(row => row.local_id === businessId && row.role_name === 'owner');
    if (!current) throw new Error('El plan Pro todavía no está activado.');
    const brand = current.brand_id;
    const rows = await data.proLocations(brand);
    if (!root.isConnected) return;
    if (!rows.length) throw new Error('El plan Pro no está disponible.');
    const primary = rows.find(row => row.slot === 1);
    root.replaceChildren(element('h1','Sucursales','h1'), element('p',rows.length+' de '+primary.capacity+' sucursales contratadas','sub'));
    root.append(link('Ver página de la marca', '/negocios/'+primary.slug));
    const grid=element('div',null,'pro-grid pro-locations-grid');root.append(grid);
    for (const row of rows) {
      const card = element('div',null,'hcard pro-card');
      card.append(element('h3',row.name), element('p',row.address||'Sin dirección','sub'));
      const local = row.slot === 1 ? 'principal' : row.slug.slice(primary.slug.length+1);
      card.append(link('Gestionar sucursal','/app/?n='+encodeURIComponent(row.slug)+'&proBranch=1&proReturn='+encodeURIComponent(brand)),link('Ver liga pública','/negocios/'+primary.slug+'/'+local));
      grid.append(card);
    }
    if (rows.length >= primary.capacity) return;
    const form = element('form',null,'hcard pro-form');
    form.append(element('h3','Nueva sucursal'));
    function field(label, name, required, max) {
      const wrapper = element('label',label,'pro-field');
      const input = element('input');
      input.name=name; input.required=required; input.maxLength=max;
      wrapper.append(input); form.append(wrapper); return input;
    }
    field('Nombre','name',true,100);
    const slug=field('Liga de la sucursal','slug',true,Math.max(1,39-primary.slug.length));
    slug.pattern='[a-z0-9]+(-[a-z0-9]+)*'; slug.placeholder='centro';
    field('Dirección','address',false,300);
    const phone=field('WhatsApp (solo números)','whatsapp',false,15); phone.inputMode='tel';
    const label=element('label','Copiar servicios y horarios','pro-field');
    const select=element('select');select.name='copy';
    const empty=element('option','Empezar sin servicios');empty.value='';select.append(empty);
    for (const row of rows) {const opt=element('option',row.name);opt.value=row.local_id;select.append(opt);}
    label.append(select);form.append(label);
    const status=element('p',null,'sub');status.setAttribute('role','status');
    const submit=element('button','Crear sucursal','btn primary');submit.type='submit';
    form.append(status,submit);root.append(form);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(submit.disabled)return;const finish=pendingButton(submit,'Creando sucursal…');status.textContent='Creando sucursal…';
      const v=new FormData(form);
      try {
        await data.proCreateLocation({p_brand:brand,p_name:v.get('name'),p_slug:v.get('slug'),p_address:v.get('address'),p_whatsapp:v.get('whatsapp'),p_copy_from:v.get('copy')||null});
        if(root.isConnected) await mountProLocations(root,data,businessId);
      } catch(err){status.textContent=err.message||'No se pudo crear la sucursal.';finish();}
    });
  } catch(err) {if(root.isConnected)root.textContent=err.message||'No se pudieron cargar las sucursales.';}
}
