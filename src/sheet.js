// ---- 창 닫기: 닫기 버튼 말고도 바깥을 누르거나, 휴대폰에서는 아래로 쓸어내리거나 뒤로 가기를 눌러서 닫는다 ----
const askHead = (t, mid = '') => `<header><h2 tabindex="-1" autofocus>${t}</h2>${mid}<button class="btn sm" data-close>닫기</button></header>`;
const held = d => d.dataset.hold === '1'; // 목소리를 맞추는 중에는 잘못 눌러서 날리지 않게 한다
let watch = null; // 휴대폰의 뒤로 가기
function panelShow(e) { // 소리 설정($snd)과 발성 자세히($reg). 비우면 모두 닫는다
  for (const x of [$('snd'), $('reg')]) x.classList.toggle('open', x === e); $('regM').textContent = e === $('reg') ? '닫기' : '자세히';
  const w = watch; watch = null; w?.destroy(); if (e && window.CloseWatcher) try { const n = watch = new CloseWatcher(); n.onclose = () => { if (watch === n) { watch = null; panelShow(); } }; } catch {}
  toastAt();
}
$('regM').onclick = () => panelShow($('reg').classList.contains('open') ? null : $('reg')); // 휴대폰: 부르면서 볼 수 있게 음정 그래프는 어둡게 하지 않는다
$('openSound').onclick = () => panelShow($('snd')); $('closeSnd').onclick = $('shade').onclick = () => panelShow();
addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) panelShow(); });
function swipe(el, close) { // 안쪽 내용이 맨 위까지 올라와 있을 때 아래로 끌면 창이 손가락을 따라 내려온다
  let x = 0, y = null, d = 0, own = false, tr = [];
  const inner = t => { for (let q = t; q; q = q.parentElement) { if (q.scrollTop > 0) return true; if (q === el) return false; } return false; };
  const back = (to, ms, done) => { const from = d; d = 0; el.style.translate = ''; const end = () => { done?.(); el.offsetHeight; el.style.transition = ''; }; if (calmQ.matches) return end(); const a = el.animate([{ translate: `0 ${from}px` }, { translate: to }], { duration: ms, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }); a.onfinish = a.oncancel = () => { a.onfinish = a.oncancel = null; end(); a.cancel(); }; };
  el.addEventListener('touchstart', e => { y = null; own = false; if (e.touches.length > 1 || !upQ.matches || held(el) || e.target.closest?.('input[type=range],canvas,select,#toast')) return; x = e.touches[0].clientX; y = e.touches[0].clientY; tr = [[e.timeStamp, y]]; }, { passive: true });
  el.addEventListener('touchmove', e => {
    if (y === null) return; const t = e.touches[0], dy = t.clientY - y, dx = t.clientX - x;
    if (!own) { if (Math.hypot(dx, dy) < 3) return; if (dy <= Math.abs(dx) || inner(e.target)) { y = null; return; } own = true; el.style.transition = 'none'; /* 손가락을 늦지 않게 따라온다 */ }
    if (e.cancelable) e.preventDefault(); d = Math.max(0, dy); el.style.translate = `0 ${d}px`; tr.push([e.timeStamp, t.clientY]); if (tr.length > 5) tr.shift();
  }, { passive: false });
  const end = e => { if (y === null) return; y = null; if (!own) return; own = false; const a = tr[0], b = tr[tr.length - 1], v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]); e.type === 'touchend' && (d > Math.min(140, el.offsetHeight * .3) || d > 24 && v > .5) ? back('0 100%', 180, close) : back('0 0', 160); };
  el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
}
for (const e of [$('snd'), $('reg')]) swipe(e, () => panelShow());
document.querySelectorAll('dialog').forEach(d => {
  let down = false; const out = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.x || e.clientX > r.right || e.clientY < r.y || e.clientY > r.bottom); };
  d.addEventListener('pointerdown', e => down = out(e)); d.addEventListener('click', e => { if (e.target.closest('[data-close]') || down && out(e) && !held(d)) d.close(); down = false; });
  d.addEventListener('close', () => { delete d.dataset.hold; document.body.append($('toast')); toastAt(); if (!keyed) document.activeElement?.blur(); }); // 연 버튼에 포커스가 돌아가 스페이스가 창을 다시 여는 것 방지
  swipe(d, () => d.close());
});
// 휴대폰과 브라우저의 뒤로 가기: 노래나 녹음을 연 상태에서 누르면 앱을 나가지 않고 한 화면 앞으로 간다
function deep() { return !!S?.saved || mode === 'song' && !!song; }
let armed = history.state?.p === 1;
function navUI() { if (deep() && !armed) { armed = true; history.pushState({ p: 1 }, ''); } }
addEventListener('popstate', () => {
  armed = history.state?.p === 1; if (armed) return; const d = document.querySelector('dialog[open]');
  armed = true; if (d) d.close(); else if ($('snd').classList.contains('open') || $('reg').classList.contains('open')) panelShow(); else if (deep()) goBack(); else { armed = false; return history.back(); } armed = false; navUI(); // 닫는 동안에는 기록을 새로 쌓지 않는다
});
