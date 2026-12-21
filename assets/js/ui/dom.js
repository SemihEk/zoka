// Tiny DOM helpers. Children are always added as nodes or text, so nothing from
// an inspected message can turn into markup.
const NS = 'http://www.w3.org/2000/svg';

function build(el, props, kids) {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export const h = (tag, props, ...kids) => build(document.createElement(tag), props, kids);
export const s = (tag, props, ...kids) => build(document.createElementNS(NS, tag), props, kids);
export const $ = (id) => document.getElementById(id);
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** In a sandboxed demo frame, downloads and outside requests are switched off. */
export const boxed = document.documentElement.dataset.host === 'artifact';

export const out = (href, ...kids) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, ...kids);

export async function copy(text, btn, done) {
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch {
    const t = h('textarea', { readonly: true, style: { position: 'fixed', top: '0', opacity: '0' } });
    t.value = text; document.body.append(t); t.select();
    try { ok = document.execCommand('copy'); } catch { /* nothing left to try */ }
    t.remove(); btn?.focus();
  }
  if (ok && btn && !btn.dataset.was) {
    btn.dataset.was = btn.textContent; btn.textContent = done;
    setTimeout(() => { btn.textContent = btn.dataset.was; delete btn.dataset.was; }, 1600);
  }
  return ok;
}

export function save(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
