// ---- 움직임: 누른 것이 어디로 갔는지 눈으로 따라갈 수 있을 만큼만 짧게 움직인다. 실시간으로 읽는 값에는 넣지 않는다 ----
const calmQ = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.2,.8,.2,1)';
const move = (e, frames, ms = 220, more) => calmQ.matches || !e.getClientRects().length ? null : e.animate(frames, { duration: ms, easing: EASE, ...more });
// 여럿 중 하나를 고르는 버튼: 고른 표시가 이전 버튼에서 새 버튼으로 미끄러진다. 어디에서 바뀌든 여기에서 한꺼번에 처리한다
new MutationObserver(rs => {
  const G = new Map();
  for (const { target: b, oldValue: v } of rs) { const now = b.getAttribute('aria-pressed'), g = v !== null && v !== now && b.closest('.sg, #nav'); if (!g) continue; const q = G.get(g) || {}; q[now === 'true' ? 'to' : 'from'] ??= b; G.set(g, q); }
  for (const { from, to } of G.values()) if (from && to) { const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (a.width && b.width) move(to, [{ translate: `${a.x - b.x}px ${a.y - b.y}px`, width: a.width + 'px' }, { translate: '0 0', width: b.width + 'px' }], 220, { pseudoElement: '::before' }); }
}).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['aria-pressed'], attributeOldValue: true });
// 바뀐 곳만 고친다. 통째로 다시 만들면 색이나 자리가 이어지지 않고 끊긴다. data-c가 같으면 같은 것으로 본다
function patch(el, html) { const t = document.createElement('template'); t.innerHTML = html; patchIn(el, t.content); }
function patchIn(a, b) {
  const old = [...a.childNodes], key = n => n.dataset?.c, K = new Map(old.filter(key).map(n => [key(n), n])), free = old.filter(n => !key(n)); let i = 0;
  const list = [...b.childNodes].map(n => { const k = key(n), o = k ? K.get(k) : free[i]; if (!o || o.nodeName !== n.nodeName || n.nodeName === 'SELECT' && !o.isEqualNode(n)) return [n]; if (!k) i++; return [o, n]; });
  const keep = new Set(list.map(q => q[0])); for (const n of old) if (!keep.has(n)) n.remove();
  list.forEach(([o, n], p) => {
    if (a.childNodes[p] !== o) a.insertBefore(o, a.childNodes[p] || null); if (!n || o.isEqualNode(n)) return; if (o.nodeType !== 1) { o.data = n.data; return; }
    if (o.matches('canvas, #rng')) return; // 그림은 따로 그린다
    for (const q of [...o.attributes]) if (!n.hasAttribute(q.name)) o.removeAttribute(q.name); for (const q of n.attributes) if (o.getAttribute(q.name) !== q.value) o.setAttribute(q.name, q.value); patchIn(o, n);
  });
}
// 목록: 하나를 지우거나 되돌리면 나머지가 새 자리로 미끄러진다
function glide(box, sel, change) {
  const at = () => new Map([...box.querySelectorAll(sel)].map(e => [e, e.getBoundingClientRect()])), was = at(); change(); if (!was.size) return;
  for (const [e, b] of at()) { const a = was.get(e); if (!a) move(e, [{ opacity: 0 }, {}]); else if (a.width && (a.x !== b.x || a.y !== b.y)) move(e, [{ translate: `${a.x - b.x}px ${a.y - b.y}px` }, { translate: '0 0' }]); }
}
// 펼치고 접기: 두 칸의 높이가 함께 바뀌어서 이름이 어디로 옮겨 갔는지 보인다. change가 .open을 바꾼다
function fold(cards, change, done) {
  const from = cards.map(e => e.offsetHeight), was = cards.map(e => e.classList.contains('open')); cards.forEach(e => { e._fold?.cancel(); e._fold = null; e.classList.remove('shut'); });
  change(); const to = cards.map(e => e.offsetHeight); let last = null;
  cards.forEach((e, i) => {
    if (from[i] === to[i] || getComputedStyle(e).flexGrow > 0) return; const a = e._fold = move(e, [{ height: from[i] + 'px', overflow: 'clip' }, { height: to[i] + 'px', overflow: 'clip' }], 240); if (!a) return;
    if (was[i] && !e.classList.contains('open')) e.classList.add('shut'); last = a; a.onfinish = () => { e._fold = null; e.classList.remove('shut'); };
  });
  last ? last.finished.then(done, () => {}) : done();
}
const crossFade = f => calmQ.matches || !document.startViewTransition ? f() : document.startViewTransition(f).ready.catch(() => {}); // 화면 전체의 색이 바뀔 때
