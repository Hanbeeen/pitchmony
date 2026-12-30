// ---- EQ와 컴프레서 조절 창: 곡선의 점을 드래그하거나 아래 막대로 맞춘다. 뒤에는 지금 들어오는 목소리를 흐리게 그린다 ----
const EQN = ['저음', '중저음', '중고음', '고음'], EQR = [[60, 400], [200, 1500], [1200, 6000], [5000, 12000]], EQP = [['기본', EQ0], ['또렷하게', [[140, -5], [420, -6], [3600, 8], [9000, 4]]], ['따뜻하게', [[190, 5], [600, 2], [3000, -3], [8000, -5]]], ['밝게', [[150, -4], [500, -2], [4500, 3], [8500, 9]]], ['평평하게', EQ0.map(b => [b[0], 0])]];
function eqMag(B, f, sr = 48000) { // vox.js의 필터와 같은 식으로 셈한 크기(dB)
  let s = 0; const w = 2 * Math.PI * f / sr, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  B.forEach(([fr, dB], i) => { const [b0, b1, b2, a0, a1, a2] = eqCoef(i, fr, dB, sr), m = (x, y, z) => (x + y * c1 + z * c2) ** 2 + (y * s1 + z * s2) ** 2; s += 10 * Math.log10(m(b0, b1, b2) / m(a0, a1, a2)); }); return s;
}
function eqCoef(i, f, dB, sr) {
  const w = 2 * Math.PI * Math.min(f, sr * .4) / sr, c = Math.cos(w), Q = [.7, .9, .8, .7][i], al = Math.sin(w) / 2 / Q, A = 10 ** (dB / 40), q = 2 * Math.sqrt(A) * al, k = i ? 1 : -1;
  if (i === 1 || i === 2) return [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A]; // 가운데 둘은 종 모양, 양 끝은 선반 모양
  return [A * (A + 1 + k * (A - 1) * c + q), -2 * k * A * (A - 1 + k * (A + 1) * c), A * (A + 1 + k * (A - 1) * c - q), A + 1 - k * (A - 1) * c + q, 2 * k * (A - 1 - k * (A + 1) * c), A + 1 - k * (A - 1) * c - q];
}
const eqOf = () => (takeFx() || opt).eqB, hz = f => f >= 1000 ? (f / 1000).toFixed(1) + 'kHz' : Math.round(f) + 'Hz', dbT = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(Math.abs(v) % 1 ? 1 : 0) + 'dB';
let eqHot = -1, eqRaf = 0;
function eqSet(i, f, dB) { const B = eqOf().map(b => [...b]); if (f !== null) B[i][0] = Math.round(clamp(f, ...EQR[i])); if (dB !== null) B[i][1] = Math.round(clamp(dB, -12, 12) * 2) / 2; const t = takeFx() || opt; if (!t.eq) t.eq = true; setFxs('eqB', B); eqUI(); }
function eqOpen() {
  $('ask').innerHTML = `<div class="eq_"><div class="lb"><h2>EQ</h2><button class="sw" id="eqS2" role="switch" aria-label="EQ"><i></i></button></div><div class="eqG"><canvas id="eqC" role="img" aria-label="EQ 곡선"></canvas></div><div class="sg" id="eqPr">${EQP.map(([n], i) => `<button data-p="${i}">${n}</button>`).join('')}</div>
    ${EQN.map((n, i) => `<label class="sl"><span>${n}<small id="eqF${i}"></small></span><input type="range" class="bi" id="eqV${i}" min="-12" max="12" step="0.5"><output></output></label>`).join('')}
    <div class="lb cp_"><h2>컴프레서</h2></div><label class="sl"><span>세기</span><input type="range" id="cp2" min="0" max="100"><output></output></label><p class="note">큰 소리는 줄이고 작은 소리는 키워서 음량을 고르게 만듭니다</p><p class="note" id="eqN"></p></div><button class="btn sm" data-close>닫기</button>`;
  $('ask').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.close !== undefined) return $('dAsk').close(); if (b.id === 'eqS2') { setFxs('eq', !(takeFx() || opt).eq); return eqUI(); } if (b.dataset.p) { const t = takeFx() || opt; t.eq = true; setFxs('eqB', EQP[b.dataset.p][1].map(q => [...q])); eqUI(); } };
  EQN.forEach((_, i) => { $('eqV' + i).oninput = e => eqSet(i, null, +e.target.value); }); $('cp2').oninput = e => { setFxs('comp', +e.target.value); eqUI(); };
  const c = $('eqC'), pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left), (e.clientY - r.top), r.width, r.height]; }, near = (x, y, w, h, d) => { let b = -1; eqOf().forEach(([f, dB], i) => { const q = Math.hypot(xF(f, w) - x, eqY(dB, h) - y); if (q < d) { d = q; b = i; } }); return b; };
  let drag = -1; c.onpointerdown = e => { const [x, y, w, h] = pos(e); drag = near(x, y, w, h, 34); if (drag >= 0) { c.setPointerCapture(e.pointerId); eqHot = drag; } };
  c.onpointermove = e => { const [x, y, w, h] = pos(e); if (drag >= 0) eqSet(drag, bandF(clamp(x / w, 0, 1) * (BN - 1)), (h / 2 - y) / (h / 2 - 12) * 15); else { const n = near(x, y, w, h, 24); c.style.cursor = n >= 0 ? 'grab' : ''; eqHot = n; } };
  c.onpointerup = c.onpointercancel = () => { drag = -1; eqHot = -1; }; c.ondblclick = e => { const [x, y, w, h] = pos(e), n = near(x, y, w, h, 34); if (n >= 0) eqSet(n, EQ0[n][0], 0); };
  eqUI(); $('dAsk').showModal(); cancelAnimationFrame(eqRaf); const go = () => { if (!$('eqC') || !$('dAsk').open) return; eqPaint(); eqRaf = requestAnimationFrame(go); }; go();
}
const eqY = (dB, h) => h / 2 - dB / 15 * (h / 2 - 12);
function eqUI() {
  if (!$('eqC')) return; const o = takeFx() || opt; $('eqS2').setAttribute('aria-checked', !!o.eq); $('eqC').parentElement.classList.toggle('off', !o.eq);
  o.eqB.forEach(([f, v], i) => { const e = $('eqV' + i), p = (v + 12) / 24 * 100; e.value = v; e.style.setProperty('--a', Math.min(50, p) + '%'); e.style.setProperty('--b', Math.max(50, p) + '%'); put(e.parentElement.querySelector('output'), dbT(v)); put($('eqF' + i), hz(f)); });
  document.querySelectorAll('#eqPr button').forEach(b => b.setAttribute('aria-pressed', String(EQP[b.dataset.p][1]) === String(o.eqB))); const c = $('cp2'); c.value = o.comp; c.style.setProperty('--v', o.comp + '%'); put(c.parentElement.querySelector('output'), o.comp ? o.comp + '%' : '끔');
  put($('eqN'), !takeFx() && opt.hear === 'fx' ? '"이펙트만"으로 들으면 리버브와 에코 소리에만 적용됩니다' : '');
}
function eqPaint() {
  const c = $('eqC'), r = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'), o = takeFx() || opt; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = C.stage; g.fillRect(0, 0, w, h); g.font = font(11, 500); g.textBaseline = 'middle';
  for (const [f, t] of [[100, '100'], [300, ''], [1000, '1k'], [3000, ''], [10000, '10k']]) { const x = Math.round(xF(f, w)); g.fillStyle = t ? C.line : C.faint; g.fillRect(x, 0, 1, h); if (t) { const e = x > w - 30; g.fillStyle = C.muted; g.textAlign = e ? 'right' : 'left'; g.fillText(t, x + (e ? -5 : 5), h - 9); } }
  for (const v of [-12, -6, 0, 6, 12]) { g.fillStyle = v ? C.faint : C.line; g.fillRect(0, Math.round(eqY(v, h)), w, 1); if (v && Math.abs(v) === 12) { g.fillStyle = C.muted; g.textAlign = 'right'; g.fillText(dbT(v), w - 6, eqY(v, h) + (v > 0 ? 9 : -9)); } }
  const q = stream || takeFx() ? specFrame() : null; if (q?.b) { g.beginPath(); g.moveTo(0, h); for (let i = 0; i < BN; i += 2) g.lineTo(w * i / (BN - 1), h - clamp((q.b[i] + (o.eq ? eqMag(o.eqB, bandF(i)) : 0) + 95) / 80, 0, 1) * h * .9); g.lineTo(w, h); g.fillStyle = C.strong; g.globalAlpha = .28; g.fill(); g.globalAlpha = 1; } // 켜 두면 EQ가 들어간 모양으로 움직인다
  const y = x => eqY(eqMag(o.eqB, bandF(x / w * (BN - 1))), h); g.beginPath(); for (let x = 0; x <= w; x += 2) x ? g.lineTo(x, y(x)) : g.moveTo(x, y(x)); g.strokeStyle = C.ink; g.globalAlpha = o.eq ? 1 : .35; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
  g.lineTo(w, eqY(0, h)); g.lineTo(0, eqY(0, h)); g.fillStyle = C.ink; g.globalAlpha = o.eq ? .1 : .04; g.fill(); g.globalAlpha = o.eq ? 1 : .35;
  o.eqB.forEach(([f, dB], i) => { const x = xF(f, w), Y = eqY(dB, h); g.beginPath(); g.arc(x, Y, i === eqHot ? 10 : 8, 0, 7); g.fillStyle = C.ink; g.fill(); g.fillStyle = C.stage; g.font = font(11, 700); g.textAlign = 'center'; g.fillText(i + 1, x, Y + .5); }); g.globalAlpha = 1;
}
$('eqB').onclick = eqOpen; $('comp').oninput = () => setFxs('comp', +$('comp').value);
