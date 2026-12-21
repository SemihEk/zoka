// Real or lure? The engine marks every answer itself.
import { h, copy } from './dom.js';
import { lureSrc } from './tackle.js';
import { QUIZ } from '../samples.js';
import { analyze, rankOf } from '../engine/index.js';
import { explain } from '../engine/rules.js';
import { summary } from '../engine/summary.js';

const state = { i: -1, right: 0, picked: null };
export const resetQuiz = () => { state.i = -1; state.right = 0; state.picked = null; };

export function drawQuiz(host, t, lang) {
  const list = QUIZ[lang], q = list[state.i];
  const box = h('div', { 'aria-live': 'polite' });
  const redraw = (focus) => { drawQuiz(host, t, lang); if (focus) host.querySelector('[data-focus]')?.focus(); };
  const btn = (label, cls, fn, focus) => h('button', { type: 'button', class: `btn ${cls}`, 'data-focus': focus, onclick: fn }, label);
  if (state.i < 0) box.append(btn(t.start, 'fill', () => { state.i = 0; redraw(true); }));
  else if (!q) {
    const k = state.right / list.length;
    box.append(h('div', { class: 'answer', tabindex: '-1', 'data-focus': true }, h('strong', null, t.score(state.right, list.length)), h('p', null, t.scoreT[k < 0.5 ? 0 : k < 0.88 ? 1 : 2])),
      h('div', { class: 'acts' }, btn(t.again, 'fill', () => { resetQuiz(); state.i = 0; redraw(true); }), btn(t.copyScore, '', (e) => copy(t.scoreShare(state.right, list.length), e.currentTarget, t.copied))));
  } else {
    box.append(h('div', { class: 'phone', tabindex: '-1', 'data-focus': state.picked === null }, h('div', { class: 'who' }, h('span', null, `${q.app} · `, h('b', null, q.from)), h('span', null, t.q(state.i + 1, list.length))), h('p', { class: 'bubble' }, q.text)));
    if (state.picked === null) {
      const pick = (real) => () => { state.picked = real; if (real === q.real) state.right++; redraw(true); };
      box.append(h('div', { class: 'acts' }, btn(t.isReal, '', pick(true)), btn(t.isLure, '', pick(false))));
    } else {
      const ok = state.picked === q.real, ans = h('div', { class: 'answer' }, h('strong', null, ok ? t.right : q.real ? t.wrongReal : t.wrong), h('p', null, q.real ? t.wasReal : t.wasLure));
      box.append(ans, h('div', { class: 'acts' }, btn(state.i + 1 < list.length ? t.next : t.finish, 'fill', () => { state.i++; state.picked = null; redraw(true); }, true)));
      analyze({ text: q.text }).then((r) => {
        ans.append(h('p', null, summary(r, lang)));
        const top = r.findings.filter((f) => rankOf(f) > 0).slice(0, 3);
        if (!q.real && top.length) ans.append(h('ul', null, top.map((f) => h('li', null, explain(f, lang).title))));
      });
    }
  }
  host.replaceChildren(h('div', null, h('h2', null, t.quiz), h('p', { class: 'aside' }, t.quizSub), box), h('img', { class: 'all', src: lureSrc('hepsi'), alt: '', width: 1600, height: 1041, loading: 'lazy' }));
}
