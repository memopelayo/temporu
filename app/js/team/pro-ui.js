// Pro-only presentation: shared brand tokens live in app/styles.css. No auth or data changes.
const PRO_STYLE_VERSION='d128aa0729';
export function applyProUI(root, className) {
  root.classList.add('pro-ui');
  if (className) root.classList.add(className);
  if (!document.querySelector('link[data-pro-ui]')) {
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./pro-ui.css?v='+PRO_STYLE_VERSION,import.meta.url).href;
    link.dataset.proUi='true';
    document.head.append(link);
  }
}
