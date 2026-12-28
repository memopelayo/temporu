// Pro-only presentation: shared brand tokens live in app/styles.css. No auth or data changes.
const PRO_STYLE_VERSION='38f6054e6b';
export function applyProUI(root, className) {
  root.classList.add('pro-ui');
  if (className) root.classList.add(className);
  ensureProStyle();
}
function ensureProStyle(){
  if (!document.querySelector('link[data-pro-ui]')) {
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./pro-ui.css?v='+PRO_STYLE_VERSION,import.meta.url).href;
    link.dataset.proUi='true';
    document.head.append(link);
  }
}

export function applyProBrandLabel() {
  const bar=document.querySelector('.brandbar');if(!bar)return;
  ensureProStyle();
  bar.classList.add('pw-brand-marked');
  if(!bar.querySelector('.pw-brand-plan')){const label=document.createElement('span');label.className='pw-brand-plan';label.textContent='PRO';bar.append(label);}
}
