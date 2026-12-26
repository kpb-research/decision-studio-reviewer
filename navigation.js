// Remember a return target in this history entry only. No external storage.
export function remember(delta, address) {
  try {
    history.replaceState({...history.state,...delta},'',address);
  } catch { /* navigation and local filtering still work without persistence */ }
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[id]');
  if (!link || link.hasAttribute('download') || event.defaultPrevented || event.metaKey ||
      event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  remember({returnTo: link.id});
});

// Restore during history traversal, before any record response. A saved control
// may be inside a closed case or on a different illustration. Let its page
// restore visibility synchronously before trying to move focus.
let interaction = 0;
for (const kind of ['keydown','pointerdown','wheel','touchstart','focusin']) {
  window.addEventListener(kind,()=>{interaction++;},{capture:true,passive:true});
}

let prepare=()=>{};
export function beforeReturn(handler) {
  prepare=handler;
}
function returnToLink(cold=false) {
  prepare();
  const target=document.getElementById(history.state?.returnTo);
  if (!(target instanceof HTMLAnchorElement)) return;
  if (cold && document.activeElement!==document.body && document.activeElement!==target) return;
  const story=target.closest('details.case');
  if (story && !story.hidden) story.open=true;
  if (!target.getClientRects().length) return;
  target.focus({preventScroll:true});
  const at=interaction;
  // Browsers can restore the old scroll position after dispatching popstate.
  // Never let late restoration override a new pointer, key or focus change.
  requestAnimationFrame(()=>{
    if (at===interaction && document.activeElement===target)
      target.scrollIntoView({block:'nearest',inline:'nearest'});
  });
}
const traversal=performance.getEntriesByType('navigation')[0]?.type==='back_forward';
window.addEventListener('pageshow',event=>{
  if (event.persisted || (traversal && interaction===0)) returnToLink(true);
});
window.addEventListener('popstate',()=>returnToLink());
