// Pro-only presentation: shared brand tokens live in app/styles.css. No auth or data changes.
export function applyProUI(root, className) {
  root.classList.add('pro-ui');
  if (className) root.classList.add(className);
  if (!document.querySelector('link[data-pro-ui]')) {
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('./pro-ui.css?v=20261227pro2',import.meta.url).href;
    link.dataset.proUi='true';
    document.head.append(link);
  }
}
