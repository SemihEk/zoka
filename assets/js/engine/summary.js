// One or two sentences a tired person can act on.

import { playbookText } from './playbooks.js';
import { explain, RULES, ATTACK, attackUrl } from './rules.js';
import { severityOf } from './score.js';

const T = {
  en: {
    scam: (n) => `This is ${n}.`, sus: (n) => `This looks a lot like ${n}.`, care: (n) => `Not certain, but this could be ${n}.`,
    site: (b) => `a site imitating ${b}`,
    none: { scam: 'The signs of a scam are very clear here.', sus: 'Several things here don\'t add up.', care: 'There are small warning signs. Take your time.' },
    clear: 'None of the known tricks showed up. That doesn\'t prove it\'s safe.',
    gone: (d) => `${d} isn't registered to anyone. No real company sends a link to a site that doesn't exist.`,
    linkOwn: (b) => `The link goes to the known address of ${b}, and none of the known tricks showed up.`,
    unknown: (d) => `I don't know ${d}, so I can't tell whether it's the real site. Compare the address letter by letter with the one you find by searching.`,
    clearFrom: (d) => `It really comes from ${d}, and none of the known tricks showed up.`,
    clearLink: (b) => `This address belongs to ${b}.`,
    clearSite: 'Nothing about this address looks wrong. That doesn\'t prove the site is honest.',
    link: (b, d) => `It uses the name ${b}, but the link goes to ${d}.`,
    from: (b, a) => `It poses as ${b}, but it was sent from ${a}.`,
    text: (s, a) => `The link says ${s} and opens ${a}.`,
  },
  tr: {
    scam: (n) => `Bu, ${n}.`, sus: (n) => `Büyük ihtimalle ${n}.`, care: (n) => `Kesin değil ama ${n} olabilir.`,
    site: (b) => `${b} taklidi bir site`,
    none: { scam: 'Dolandırıcılık işaretleri çok net.', sus: 'Birkaç şey yerine oturmuyor.', care: 'Ufak tefek işaretler var, acele etme.' },
    clear: 'Bilinen numaraların hiçbirine rastlanmadı. Bu, güvenli olduğunu kanıtlamaz.',
    gone: (d) => `${d} diye kayıtlı bir site yok. Gerçek bir kurum, olmayan bir siteye link göndermez.`,
    linkOwn: (b) => `Link, ${b} için bilinen gerçek adrese gidiyor ve bilinen numaraların hiçbirine rastlanmadı.`,
    unknown: (d) => `${d} adresini tanımıyorum, gerçek site mi söyleyemem. Kurumun adresini kendin arat ve bununla harf harf karşılaştır.`,
    clearFrom: (d) => `Gerçekten ${d} adresinden gelmiş ve bilinen numaraların hiçbirine rastlanmadı.`,
    clearLink: (b) => `Bu adres ${b} için bilinen gerçek adres.`,
    clearSite: 'Adresin kendisinde bir tuhaflık yok. Bu, sitenin dürüst olduğunu kanıtlamaz.',
    link: (b, d) => `${b} adını kullanıyor ama link ${d} adresine gidiyor.`,
    from: (b, a) => `${b} gibi görünüyor ama ${a} adresinden gönderilmiş.`,
    text: (s, a) => `Linkte ${s} yazıyor, ${a} açılıyor.`,
  },
};

export function summary(r, lang) {
  const t = T[lang] ?? T.en;
  const find = (id) => r.findings.find((f) => f.id === id);
  if (r.level === 'unknown') return t.unknown(r.stranger);
  if (r.level === 'clear') {
    const own = find('link-official');
    if (own) return t.clearLink(own.vars.brand);
    if (r.kind === 'link' || r.kind === 'qr') return t.clearSite;
    const web = r.links.filter((l) => l.host);
    if (!r.mail && web.length && web.every((l) => l.official)) return t.linkOwn(web[0].official.name);
    return r.verified && r.from ? t.clearFrom(r.from.domain) : t.clear;
  }
  const look = find('link-lookalike') ?? find('sender-lookalike') ?? r.findings.find((f) => f.id === 'url-userinfo' && f.vars.brand);
  const single = r.kind === 'link' || r.kind === 'qr';
  const noun = single && look ? t.site(look.vars.brand) : r.playbook && !(single && r.playbook.id === 'phish') ? playbookText(r.playbook.id, lang).noun : null;
  const first = noun ? t[r.level](noun) : t.none[r.level];
  let second = '';
  const gone = !r.mail && find('domain-missing');
  if (gone && r.level === 'care') return t.gone(gone.vars.domain);
  const text = find('link-text-mismatch'), link = find('brand-link-mismatch') ?? find('link-lookalike');
  const from = find('sender-lookalike') ?? find('display-name-brand');
  if (!single) {
    if (text && severityOf(text) !== 'low') second = t.text(text.vars.shown, text.vars.actual);
    else if (link) second = t.link(link.vars.brand, link.vars.domain);
    else if (from) second = t.from(from.vars.brand, r.from.address);
  }
  return second ? `${first} ${second}` : first;
}

const L = {
  en: { title: 'Zoka report', verdict: 'Verdict', score: 'Risk score', level: { scam: 'Scam', sus: 'Suspicious', care: 'Caution', unknown: 'Can\'t tell', clear: 'No red flags' }, subject: 'Subject', from: 'From', found: 'What gave it away', todo: 'What to do', ioc: 'Indicators', attack: 'MITRE ATT&CK', type: 'Type', value: 'Value', note: 'Seen in', sev: { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low', info: 'Info' } },
  tr: { title: 'Zoka raporu', verdict: 'Sonuç', score: 'Risk puanı', level: { scam: 'Dolandırıcılık', sus: 'Şüpheli', care: 'Dikkat', unknown: 'Emin değilim', clear: 'Belirgin iz yok' }, subject: 'Konu', from: 'Gönderen', found: 'Ele veren işaretler', todo: 'Ne yapmalı', ioc: 'Göstergeler (IOC)', attack: 'MITRE ATT&CK', type: 'Tür', value: 'Değer', note: 'Nerede', sev: { critical: 'Kritik', high: 'Yüksek', medium: 'Orta', low: 'Düşük', info: 'Bilgi' } },
};

/** ATT&CK techniques behind the findings, each listed once. */
export function techniques(r) {
  const out = new Map();
  for (const f of r.findings) if (severityOf(f) !== 'info') for (const t of RULES[f.id].attack) if (ATTACK[t] && !out.has(t)) out.set(t, { id: t, name: ATTACK[t], url: attackUrl(t) });
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

const md = (s) => String(s).replace(/([\\`*_[\]|<>])/g, '\\$1').replace(/\s+/g, ' ');

/** Something you can paste into a ticket. Links are defanged. */
export function markdown(r, lang) {
  const l = L[lang] ?? L.en;
  const out = [`# ${l.title}`, '', `**${l.verdict}:** ${l.level[r.level]}${r.level === 'unknown' ? '' : ` (${l.score} ${r.score}/100)`}`, '', md(summary(r, lang))];
  if (r.subject) out.push('', `**${l.subject}:** ${md(r.subject)}`);
  if (r.from) out.push(`**${l.from}:** ${md(r.from.name)} \`${r.from.address.replace(/`/g, '')}\``);
  if (r.findings.length) {
    out.push('', `## ${l.found}`, '');
    for (const f of r.findings) { const e = explain(f, lang); out.push(`- **${md(e.title)}** (${l.sev[severityOf(f)]}): ${md(e.text)}`); }
  }
  const p = r.playbook && playbookText(r.playbook.id, lang);
  if (p) out.push('', `## ${l.todo}`, '', ...p.act.map((a) => `- ${a}`));
  if (r.iocs.length) out.push('', `## ${l.ioc}`, '', `| ${l.type} | ${l.value} | ${l.note} |`, '|---|---|---|', ...r.iocs.map((i) => `| ${i.type} | \`${i.defanged.replace(/[`|]/g, '')}\` | ${md(i.note)} |`));
  const at = techniques(r);
  if (at.length) out.push('', `## ${l.attack}`, '', ...at.map((a) => `- [${a.id}](${a.url}) ${a.name}`));
  return out.join('\n') + '\n';
}
