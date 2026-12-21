// Everything below the paper: advice first, evidence after.
import { h, s, out, copy, save, boxed } from './dom.js';
import { numberOf } from './marks.js';
import { explain, RULES, ATTACK, attackUrl } from '../engine/rules.js';
import { severityOf } from '../engine/score.js';
import { playbookText } from '../engine/playbooks.js';
import { iocText, iocCsv, iocJson } from '../engine/ioc.js';
import { markdown } from '../engine/summary.js';

const part = (cls, title, sub, ...kids) => h('section', { class: `part ${cls}` }, h('div', null, h('h2', null, title), sub ? h('p', { class: 'aside' }, sub) : null), h('div', null, ...kids));
const visible = (t) => String(t).replace(/[\u202a-\u202e\u2066-\u2069]/g, '�');
const tick = () => s('svg', { viewBox: '0 0 22 22', 'aria-hidden': 'true' }, s('path', { d: 'M4 12.5c2 1.200 3.300 3 4.200 5C10.500 11.500 14 7 19 3.500' }));

function advice(r, t, lang) {
  const p = r.playbook && r.level !== 'clear' && r.level !== 'unknown' ? playbookText(r.playbook.id, lang) : null;
  const list = p?.act ?? (t.generic[r.level] ?? t.generic.bad);
  return part('band', t.todo, null, p ? h('p', { class: 'lead' }, p.how) : null, h('ul', { class: 'todo' }, list.map((x) => h('li', null, tick(), x))));
}

const versus = (r, t) => (r.table.length ? part('wide', t.versus, t.versusSub, h('div', { class: 'versus' }, r.table.map((x) => h('div', { class: x.bad ? 'lie' : null },
  h('h3', null, t.rows[x.id]), h('div', { class: 'pair' }, h('p', { class: 'said' }, visible(x.said)), h('p', { class: 'real' }, visible(x.real))))))) : null);

function findings(r, t, lang, groups) {
  const seen = new Set();
  return part('', t.finds, r.findings.length ? t.findsSub : null, r.findings.length ? h('ol', { class: 'finds' }, r.findings.map((f) => {
    const e = explain(f, lang), no = numberOf(groups, f), sev = severityOf(f);
    const id = no && !seen.has(no) ? (seen.add(no), `f${no}`) : null;
    return h('li', { id }, h('span', { class: `pin${no ? '' : ' none'}` }, no ? String(no) : ''),
      h('div', null, h('h3', null, visible(e.title)), h('p', null, visible(e.text)),
        h('p', { class: 'meta' }, t.sev[sev], RULES[f.id].attack.filter((a) => ATTACK[a]).slice(0, 2).map((a) => [' · ', out(attackUrl(a), `${a} ${ATTACK[a]}`)]))));
  })) : h('p', { class: 'lead' }, t.none));
}

function anatomy(l, t) {
  const reg = l.info?.registered ?? l.host ?? '';
  const url = visible(l.href), at = l.host ? url.toLowerCase().indexOf(l.host.toLowerCase(), url.indexOf('@') > 0 && url.indexOf('@') < url.indexOf(l.host) ? url.indexOf('@') : 0) : -1;
  const from = at < 0 ? -1 : at + l.host.length - reg.length;
  const line = from < 0 || !reg ? url : [url.slice(0, from), h('b', null, url.slice(from, from + reg.length)), url.slice(from + reg.length, from + reg.length + 260)];
  const pairs = (l.look?.pairs ?? []).map((p) => `${p.a} ≠ ${p.b}`).join(', ');
  return h('div', null, h('p', { class: `url${l.official ? ' fine' : ''}` }, line),
    l.info?.unicode && l.info.idn ? h('p', { class: 'meta mono' }, l.info.unicode) : null,
    pairs ? h('p', { class: 'meta mono' }, pairs) : null,
    l.chain.length ? h('p', { class: 'meta' }, t.via, ' ', h('span', { class: 'mono' }, l.chain.map((c) => c.by ?? c.host).join(' → '))) : null);
}
function links(r, t) {
  const seen = new Set();
  const list = r.links.filter((l) => l.host && !seen.has(l.href) && seen.add(l.href)).sort((a, b) => b.flags.length - a.flags.length);
  return list.length ? part('wide', t.links, t.linksSub, h('div', { class: 'links' }, list.slice(0, 6).map((l) => anatomy(l, t)), list.length > 6 ? h('p', { class: 'soft' }, t.moreLinks(list.length - 6)) : null)) : null;
}

function live(r, t, lang, ctx) {
  if (!r.lookups.length) return null;
  const date = (x) => new Date(x).toLocaleDateString(lang === 'tr' ? 'tr-TR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  let body;
  if (r.live) {
    body = [...r.live.domains].map(([d, x]) => h('div', null, h('p', { class: 'mono' }, h('b', null, d)), x.failed ? h('p', { class: 'soft' }, t.liveFail) : h('dl', null,
      h('dt', null, t.exists), h('dd', null, x.exists === null ? t.unknown : x.exists ? t.yes : t.no),
      h('dt', null, t.created), h('dd', null, x.created ? `${date(x.created)} (${t.age(x.ageDays)})` : t.unknown),
      x.registrar ? [h('dt', null, t.registrar), h('dd', null, x.registrar)] : null,
      x.mx !== null && x.mx !== undefined ? [h('dt', null, t.mx), h('dd', null, x.mx ? t.y : t.n)] : null)));
    for (const k of r.live.dkim ?? []) if (k.signature) body.push(h('p', null, t.dkimLive, ' (', h('span', { class: 'mono' }, k.domain), '): ', t.dkimR[k.signature] ?? k.signature));
  } else {
    const why = boxed ? t.liveBoxed : ctx.sample ? t.liveSample : null;
    const btn = h('button', { type: 'button', class: 'btn', disabled: !!why, onclick: () => { btn.disabled = true; btn.textContent = t.liveBusy; ctx.onLive(); } }, t.liveGo);
    body = [h('p', null, t.liveAsk), h('p', { class: 'mono' }, r.lookups.join(', ')), btn, why ? h('p', { class: 'soft' }, why) : null];
  }
  return part('', t.live, t.liveSub, h('div', { class: 'live', id: 'live' }, body));
}

function route(r, t) {
  if (!r.hops.length) return null;
  return part('', t.route, t.routeSub, h('ol', { class: 'hops' }, r.hops.map((x) => h('li', null,
    h('p', { class: 'mono' }, x.helo || x.rdns || '?', x.ip ? ` [${x.ip}]` : ''),
    h('p', { class: 'meta' }, t.arrived, ' ', h('span', { class: 'mono' }, x.by || '?'), ' · ', x.tls ? t.tls : t.noTls, x.delay > 0 ? ` · ${t.delay(x.delay)} ${t.later}` : null)))));
}
function auth(r, t) {
  if (r.kind !== 'email' || (!r.auth && !r.hops.length)) return null;
  const a = r.auth;
  if (!a?.found || a.foreign) return part('', t.auth, null, h('p', null, t.authNone));
  const say = (x) => h('dd', { class: x?.result === 'pass' ? 'good' : /fail/.test(x?.result ?? '') ? 'bad' : null }, x?.result ? t.res[x.result] ?? x.result : t.authMissing, x?.domain ? [' · ', h('span', { class: 'mono' }, x.domain)] : null);
  const found = a.dkim.find((x) => x.result === 'pass') ?? a.dkim[0];
  const dkim = found?.result === 'none' ? { ...found, result: 'unsigned' } : found;
  return part('', t.auth, a.server ? t.authBy(a.server) : null, h('dl', { class: 'auth' }, [['spf', a.spf], ['dkim', dkim], ['dmarc', a.dmarc]].map(([k, v]) => h('div', null, h('dt', null, t.authT[k]), say(v)))));
}

function files(r, t, lang, ctx) {
  if (!r.files.length) return null;
  const kb = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
  return part('', t.filesH, t.filesSub, h('div', { class: 'links' }, r.files.map((f) => h('div', null,
    h('p', { class: 'mono' }, h('b', null, f.name || t.unnamed), ` · ${kb(f.size)}`),
    f.real ? h('p', { class: 'meta' }, t.real, ' ', h('span', { class: 'mono' }, f.real)) : null,
    f.inside?.length ? h('p', { class: 'meta' }, t.inside, ' ', h('span', { class: 'mono' }, visible(f.inside.slice(0, 8).join(', ')))) : null,
    h('ul', null, f.flags.map((x) => { const e = explain(x, lang); return h('li', null, h('b', null, visible(e.title)), '. ', visible(e.text)); })),
    f.flags.length || f.qr?.length ? null : h('p', { class: 'meta' }, t.fileFine),
    h('p', { class: 'meta mono' }, `SHA-256 ${f.sha256}`),
    f.inner && r.mail?.attachments[f.index]?.bytes ? h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn', onclick: () => ctx.onInner(r.mail.attachments[f.index].bytes) }, t.openInner)) : null))));
}

const enc = encodeURIComponent;
const PIVOT = {
  domain: (v) => [['VirusTotal', `https://www.virustotal.com/gui/domain/${enc(v)}`], ['urlscan', `https://urlscan.io/search/#${enc(`domain:${v}`)}`], ['crt.sh', `https://crt.sh/?q=${enc(v)}`]],
  ip: (v) => [['AbuseIPDB', `https://www.abuseipdb.com/check/${enc(v)}`], ['Shodan', `https://www.shodan.io/host/${enc(v)}`]],
  sha256: (v) => [['VirusTotal', `https://www.virustotal.com/gui/file/${enc(v)}`]],
};
function iocs(r, t, lang) {
  if (!r.iocs.length || r.level === 'clear' || r.level === 'unknown') return null;
  const btn = (label, fn) => h('button', { type: 'button', class: 'btn', onclick: (e) => fn(e.currentTarget) }, label);
  const give = (name, make, type) => btn(name.split('.').pop().toUpperCase(), (b) => (boxed ? copy(make(), b, t.copied) : save(name, make(), type)));
  return part('', t.ioc, t.iocSub, h('div', { class: 'scroll', tabindex: '0', role: 'group', 'aria-label': t.ioc }, h('table', null, h('thead', null, h('tr', null, h('th', null, t.type), h('th', null, t.value), h('th', null, t.look))),
    h('tbody', null, r.iocs.slice(0, 40).map((i) => h('tr', null, h('td', null, i.type), h('td', { class: 'mono' }, i.defanged), h('td', null, (PIVOT[i.type]?.(i.value) ?? []).map(([n, u]) => out(u, n)))))))),
  h('div', { class: 'acts' }, btn(t.copyList, (b) => copy(iocText(r.iocs), b, t.copied)), give('zoka.csv', () => iocCsv(r.iocs), 'text/csv'), give('zoka.json', () => iocJson(r), 'application/json'), give('zoka.md', () => markdown(r, lang), 'text/markdown')));
}

function blind(r, t) {
  const b = t.blindList, l = [];
  if (r.links.length) l.push(b.always);
  if (r.kind === 'email' && !r.hops.length) l.push(b.raw);
  if (r.kind === 'message') l.push(b.text);
  if (r.lookups.length && !r.live) l.push(b.live);
  if (r.html?.images || r.files.some((f) => f.image)) l.push(b.image);
  if (r.truncated) l.push(b.trunc);
  return l.length ? part('', t.blind, null, h('ul', { class: 'todo' }, l.map((x) => h('li', { style: { 'padding-left': '0' } }, x)))) : null;
}

export function drawReport(host, r, t, lang, groups, ctx) {
  // When the address is the open question, the lookup is the next step, not a footnote.
  const early = r.level === 'unknown';
  host.replaceChildren(...[advice(r, t, lang), early ? live(r, t, lang, ctx) : null, versus(r, t), findings(r, t, lang, groups), links(r, t), files(r, t, lang, ctx), auth(r, t), route(r, t), early ? null : live(r, t, lang, ctx), iocs(r, t, lang), blind(r, t)].filter(Boolean));
}
