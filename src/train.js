// ---- 연습 탭: 고르기, 부르는 동안의 화면, 결과 ----
// 부르는 동안 아래 칸에는 그 연습에서 보는 것 하나만 크게 보여 준다. 오른쪽 위에서 주파수 그래프로 바꿀 수 있다
const AIM = { flow: ['이어진 소리', paintFlow], slide: ['음별 발성', paintSlide], hold: ['음 흔들림', paintHold], swell: ['크기', paintSwell], scale: ['음정 차이', paintScale], attack: ['첫소리', paintAttack], mix: ['음별 발성', paintMix], flip: ['진성과 가성', paintFlip], vib: ['비브라토', paintVib] };
const dataOf = s => ({ samples: s.samples, lev: s.lev, P: s.P, lag: s.lag || 0, tol: opt.tol, floor: s.floor, a4: opt.a4 });
function repNow() { const i = S.now ?? 0, c = S.cues[i]; return i > 0 && c && viewT < c.t1 - .2 ? i - 1 : i; } // 다음 번이 시작되기 직전까지는 방금 부른 것을 남겨 둔다
const viewOf = (i, live) => ({ i, live, r: S.notes.filter(n => n.rep === i), e: S.cues[i].ex, D: dataOf(S), t: viewT }), aimOn = () => run && mode === 'train' && S.cues.length > 0;
const panelOf = () => { if (!aimOn() || opt.raw) return null; const a = AIM[S.cues[repNow()].ex.aim]; return { t: a[0], paint(g, w, h) { if (a[0] !== $('spec').querySelector('h2').textContent) panelHead(); a[1](g, w, h, viewOf(repNow(), true)); } }; };
$('spec').querySelector('header').insertAdjacentHTML('beforeend', '<div class="sg" id="pvSw" role="group" aria-label="보기" hidden><button data-raw="0">연습</button><button data-raw="1">주파수</button></div>');
$('pvSw').onclick = e => { const b = e.target.closest('button'); if (b) { setOpt('raw', b.dataset.raw === '1'); ui(); draw(); } };
function panelHead() { // 아래 칸의 제목 줄
  if (vh && (mode !== 'train' || phase !== 'ready' || !EXERCISES[opt.ex].vib)) vibStop();
  const p = panelOf(); $('spec').querySelector('h2').textContent = p ? p.t : '주파수'; document.querySelector('[data-sw=harm]').hidden = !!p; $('pvSw').hidden = !aimOn(); $('pvSw').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.raw === '1') === !!opt.raw)); $('sp').setAttribute('aria-label', p ? p.t : '목소리 주파수');
}
const PASK = [['', '끔'], ['m', '남자'], ['f', '여자']], pasSg = () => `<div class="sg pas" role="group" aria-label="파사지오">${PASK.map(([k, l]) => `<button data-pas="${k}" aria-pressed="${k === opt.pas}">${l}</button>`).join('')}</div>`, pasFit = e => clamp(pasRoot(e, opt.pas, opt.reps, opt.dir), ...LIM.root);
function trainHead() { // 그래프 위의 한 줄. 부르지 않을 때는 오른쪽에서 파사지오 구간을 켜고 끈다
  const slim = innerWidth <= 900, warn = !!headWarn(), sw = phase === 'run' || slim && warn ? '' : `<i class="sp"></i><span class="pal">파사지오</span>${pasSg()}`;
  const e = phase === 'run' && S.cues[S.now ?? 0] ? S.cues[S.now ?? 0].ex : EXERCISES[phase === 'ready' ? opt.ex : S.ex]; return `<b>${e.name}</b>${phase === 'ready' && slim && !warn ? '' : `<p>${phase === 'run' ? e.tip : phase === 'done' ? '결과' : '점선은 피아노, 막대는 부를 음'}</p>`}${sw}${phase === 'run' && S.cues.length > 1 ? `<i class="sp"></i><span class="cnt">${(S.now ?? 0) + 1} / ${S.cues.length}번째</span>` : ''}`;
}
// ---- 발성 연습 ----
let once = null, lagMem = 0; // once: 한 키만 다시 할 때 { ex, base, was 지난 값 }, lagMem: 지난번에 노래가 밀려 들어온 시간
function startTrain() {
  vibStop();
  const re = once || phase === 'done' && S.once || null, i = re ? re.ex : opt.ex, ex = EXERCISES[i]; once = null;
  begin(Object.assign(newSess('train'), buildExercise(ex, re ? re.base : rootOf(ex), re ? 1 : opt.reps, opt.dir, opt.bpm, opt.vr, sayOf(i)), { ex: i, once: re, lev: [], P: [], lag: lagMem, floor: floor_ })); heldD = vibHeld = null;
  S.cues.forEach(c => c.v ? vibTone(c.m, S.t0 + c.t0, c.v, S.oscs) : tone(c.m, S.t0 + c.t0, c.t1 - c.t0, S.oscs));
  if (opt.guide) S.notes.forEach(n => n.v ? vibTone(n.m, S.t0 + n.t0, [{ d: n.t1 - n.t0, r: n.v.r }], S.oscs, .55) : tone(n.m, S.t0 + n.t0, n.t1 - n.t0, S.oscs, n.m2, .55));
  centerOn(S.notes.filter(n => n.rep === 0)); loop(); ui();
}
function cueWave(g, c, x, y) { // 먼저 들려주는 떨림도 부를 음과 같은 물결로 그린다. 소리가 높아질 때 물결도 올라간다
  let t = c.t0; g.lineWidth = 2; g.moveTo(x(t), y(c.m)); for (const { d, r } of c.v) { const X0 = x(t), X1 = x(t + d); if (r) for (let X = X0; X < X1; X += 1.5) g.lineTo(X, y(c.m + vibCents(r, (X - X0) / (X1 - X0) * d) / 100)); g.lineTo(X1, y(c.m)); t += d; }
}
// 떨리는 피아노. segs: [{ d 길이(초), r 초당 떨림(0은 곧게) }]. 음높이는 듣는 지연 시간을 조금씩 바꿔서 흔든다(detune은 소리 장치에 따라 10ms마다 한 번씩만 바뀌어 잡음이 섞인다)
// 피아노는 금방 작아지므로, 1.3초쯤마다 치는 소리를 뺀 뒷부분을 겹쳐 잇고 작아진 만큼 키운다. 녹음의 왼쪽과 오른쪽은 떨리는 위상이 달라서 합치면 군데군데 사라지므로 한쪽만 쓴다
function vibTone(m, at, segs, list, vol = .8, out = output()) {
  const len = segs.reduce((s, q) => s + q.d, 0), K = 500, N = Math.ceil(len * K), D0 = .012, k = VIBE / 1200 * Math.LN2, lag = new Float32Array(N + 1), sway = new Float32Array(N + 1);
  for (let i = 0, j = 0, s = 0; i <= N; i++) { while (j < segs.length - 1 && i / K >= s + segs[j].d) s += segs[j++].d; const { r } = segs[j], u = i / K - s; lag[i] = D0 - (r ? k * (1 - Math.cos(2 * Math.PI * r * u)) / (2 * Math.PI * r) : 0); sway[i] = 1 + .1 * vibCents(r, u) / VIBE; } // 높아질 때 조금 커진다
  const d = ctx.createDelay(.1), g = ctx.createGain(), near = 36 + 3 * clamp(Math.round((m - 36) / 3), 0, 16), S_ = keys_.get(near), t0 = Math.max(ctx.currentTime, at - D0);
  d.delayTime.value = D0; d.delayTime.setValueCurveAtTime(lag, at, len); g.gain.setValueCurveAtTime(sway, at, len); g.gain.setTargetAtTime(0, at + len + .001, .09); d.connect(g).connect(out);
  if (!S_) return key(m, t0, len, list, vol, d);
  const rate = midiToHz(m, opt.a4) / midiToHz(near), n = Math.max(1, Math.round(len / 1.3)), T = len / n, X = .1, ref = .25, one = ctx.createChannelSplitter(2); one.connect(d, 1); // X: 앞뒤로 겹치는 시간
  envOf(S_, 0); const pcm = S_.b.getChannelData(1), sr = S_.b.sampleRate, join = (p, q) => { // 앞소리의 p초와 물결이 가장 잘 겹치는 자리를 q초 뒤 한 주기 안에서 찾는다. 어긋난 채 겹치면 그 순간 소리가 줄어든다
    const A = Math.round((S_.at + p) * sr), B = Math.round((S_.at + q) * sr); let bj = 0, bv = -1e9; for (let j = 0; j < sr / midiToHz(near); j++) { let v = 0; for (let i = 0; i < 1200; i += 2) v += pcm[A + i] * pcm[B + j + i]; if (v > bv) { bv = v; bj = j; } } return q + bj / sr;
  };
  for (let i = 0, a = 0, off = 0; i < n; i++) {
    if (i) { off = join(off + (i * T - a) * rate, .15 + X * rate) - X * rate; a = i * T - X; }
    const o = ctx.createBufferSource(), v = ctx.createGain(), b = i < n - 1 ? (i + 1) * T + X : len + .5, M = Math.ceil((b - a) * 100);
    v.gain.setValueCurveAtTime(Float32Array.from({ length: M + 1 }, (_, j) => { const u = j / M * (b - a), q = off + u * rate, w = (i ? Math.sin(Math.PI / 2 * Math.min(1, u / 2 / X)) : 1) * (i < n - 1 ? Math.sin(Math.PI / 2 * Math.min(1, (b - a - u) / 2 / X)) : 1); return vol * S_.env.g * w * (!i && q < ref ? 1 : Math.min(12, (envOf(S_, ref) / envOf(S_, q)) ** .9)); }), t0 + a, b - a);
    o.buffer = S_.b; o.playbackRate.value = rate; o.connect(v).connect(one); o.start(t0 + a, S_.at + off); o.stop(t0 + b); if (list) list.push(o);
  }
}
// 고르는 화면의 "속도 들어 보기": 고른 속도로 떠는 소리를 듣는다. 다시 누르거나 속도, 음, 연습을 바꾸면 멈춘다
let vh = null; // { oscs, g 소리를 줄이는 손잡이, T 끝나는 때 }
const vhBtn = () => { const b = $('pick').querySelector('[data-a=vib]'); if (b) put(b, vh ? '멈추기' : '속도 들어 보기'); };
function vibStop() {
  if (!vh) return; const { g, oscs, T } = vh, c = ctx.currentTime; vh = null; clearTimeout(T); if (g) { g.gain.setTargetAtTime(0, c, .02); oscs.forEach(o => { try { o.stop(c + .15); } catch {} }); muteUntil = c + .5; } vhBtn();
}
async function vibHear() {
  if (vh) return vibStop(); audio(); const me = vh = { oscs: [] }; vhBtn(); await pianoReady(); if (vh !== me) return;
  const at = ctx.currentTime + .05, segs = [{ d: .4, r: 0 }, { d: vibLen(opt.vr, 2, 4), r: opt.vr }], len = segs[0].d + segs[1].d; me.g = ctx.createGain(); me.g.connect(output()); vibTone(rootOf(EXERCISES[opt.ex]), at, segs, me.oscs, .8, me.g);
  muteUntil = at + len + .5; me.T = setTimeout(() => { if (vh === me) { vh = null; vhBtn(); } }, (len + .3) * 1000);
}
function envOf(s, t) { // 피아노 녹음(한쪽)의 크기: 0.05초마다 재 두고 그 사이를 잇는다. env.g: 음마다 크기를 고르게 맞추는 값(loadPiano와 같은 기준)
  s.env ||= (() => { const d = s.b.getChannelData(1), n = Math.round(s.b.sampleRate * .05), k = Math.round(s.at * s.b.sampleRate); let pk = 1e-6; for (let j = k; j < k + n * 20; j++) pk = Math.max(pk, Math.abs(d[j] || 0));
    const E = Array.from({ length: 80 }, (_, i) => { let e = 1e-9; for (let j = k + i * n; j < k + (i + 1) * n; j++) e += (d[j] || 0) ** 2; return Math.sqrt(e / n); }); E.g = Math.min(.7 / pk, .12 / Math.sqrt(avg(E.slice(0, 10).map(v => v * v)))); return E; })();
  const x = Math.max(0, t / .05 - .5), i = Math.min(s.env.length - 1, Math.floor(x)); return s.env[i] + ((s.env[i + 1] ?? s.env[i]) - s.env[i]) * (x - i);
}
const grade = n => n.v ? scoreVib(n, S.P, opt.a4, S.lag) : scoreNote(n, S.samples, S.lag, opt.tol);
function trainStep(t) { // 연습하는 동안 화면마다: 크기와 촘촘한 음높이를 모으고, 끝난 음을 채점한다
  S.lev.push({ t: t - .021, lv: db_ }); if (now.m === null && !muted_) S.floor = floor_;
  const P = trace.P, z = S.P; for (let i = lower(P, S.t0 + (z.length ? z[z.length - 1].t + 1e-4 : 0)); i < P.length; i++) z.push({ ...P[i], t: P[i].t - S.t0 });
  const n = S.notes.find(n => n.score === undefined); if (!n || t < n.t1 + LAG + Math.max(0, S.lag)) return; grade(n); const i = S.notes.indexOf(n);
  const k = lagOf(S.notes.slice(Math.max(0, i - 30), i + 1), S.samples), far = Math.abs(k - S.lag) > .04; if (far) S.lag = k; S.notes.slice(far ? 0 : Math.max(0, i - 1), i + 1).forEach(grade); // 밀린 시간을 새로 알게 되면 앞의 음도 다시 본다
}
function trainDone() {
  const ended = S.notes.filter(n => n.t1 + LAG < S.len), L = S.lag = lagMem = lagOf(ended, S.samples); S.notes.forEach(n => { if (n.t1 + LAG + Math.max(0, L) < S.len + .1) grade(n); else delete n.score; });
  const done = S.notes.filter(n => n.score !== undefined);
  if (!done.length) { phase = 'ready'; preview(); return; }
  S.notes.forEach(n => { n.t0 += L; n.t1 += L; }); S.lag = 0; S.late = L; // 결과에서는 막대를 부른 때에 맞춰 보여 준다
  phase = 'done'; sess.train = S; viewT = S.at = midOf(S.notes[0]); centerOn(S.notes.filter(n => n.rep === 0));
  const z = S.stat = statOf(EXERCISES[S.ex], done), all = done.length === S.notes.length; S.total = z.total; S.reps = [...new Set(done.map(n => n.rep))].map(r => { const ns = done.filter(n => n.rep === r), q = statOf(S.cues[r].ex, ns); return { r, t: ns[0].t0, s: q.total, m: keep(q) }; });
  S.prev = S.once ? S.once.was : hist.filter(h => h.k === S.ex).pop() || null; if (all && !S.once) { hist.push({ d: Date.now(), k: S.ex, s: S.total, m: keep(z) }); hist = hist.slice(-500); store.set('hist', hist); }
}
const keep = z => Object.fromEntries(z.rows.filter(r => r[2] !== null && r[3]).map(r => [r[3], Array.isArray(r[2]) ? r[2] : +r[2].toFixed(3)])); // 기록에 남겨 다음번에 견줄 값
function statOf(ex, ns) { // 여러 연습을 이어서 하는 세트는 연습마다 따로 재서 점수만 늘어놓는다
  const D = dataOf(S), p = mean(ns.map(n => n.score)); if (ex.routine) { const g = ex.routine.map((i, k) => { const q = ns.filter(n => S.cues[n.rep].ex === EXERCISES[i]); return q.length ? { i, k, z: statOf(EXERCISES[i], q) } : null; }).filter(Boolean), w = g.reduce((a, x) => x.z.total < a.z.total ? x : a); return { rows: g.map(x => [EXERCISES[x.i].name, 'pt', x.z.total, 'p' + x.k]), say: g.length > 1 ? ['least', EXERCISES[w.i].name] : null, spots: g.flatMap(x => x.z.spots).sort((a, b) => b.w - a.w), total: Math.round(mean(g.map(x => x.z.total))) }; }
  const z = ex.aim === 'vib' ? vibStat(ns) : aimStats(ex.aim, ns, D), R = repsOf(ns); z.spots.forEach(s => { if (R[s.r]) s.r = R[s.r][0].rep; }); return { ...z, total: Math.round(z.k ? p * (1 - z.k[0]) + 100 * z.k[1] * z.k[0] : p) };
}
// ---- 부르는 동안의 그림 ----
// V: { r 이번에 부를 음들, e 연습, D 잰 값, t 지금, live 부르는 중인지 }. 결과 화면도 같은 그림을 쓴다. resAt: 결과 그림에서 누른 자리가 몇 초인지
let resAt = null, heldD = null, vibHeld = null;
const devCol = v => Math.abs(v) <= opt.tol + 10 ? C.ink : v > 0 ? C.hi : C.lo, devTxt = v => Math.abs(v) <= opt.tol + 10 ? '정확' : `${Math.abs(v) < 95 ? Math.round(Math.abs(v)) + '센트' : Math.max(1, Math.round(Math.abs(v) / 100)) + '반음'} ${v > 0 ? '높게' : '낮게'}`;
function fitText(g, t, x, y, w, px, wt = 700) { for (g.font = font(px, wt); px > 11 && g.measureText(t).width > w; g.font = font(--px, wt)); g.fillText(t, x, y); }
function board(g, w, h, items, L = 46) { // 바탕을 지우고 숫자를 적은 뒤, 그림이 들어갈 자리를 돌려준다. 넓으면 숫자는 오른쪽, 좁으면 위. items: [이름, 값, 색, 흐리게]
  g.globalAlpha = 1; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = g.lineCap = 'round'; g.fillStyle = C.stage; g.fillRect(0, 0, w, h); if (w < 620) L = 36; if (!items) return { x: L, y: 8, w: w - L - 10, h: h - 14, L };
  if (w >= 620) { const X = w - 212, H = Math.min(76, (h - 12) / items.length); items.forEach(([l, v, c, dim], i) => { const Y = h / 2 + (i - (items.length - 1) / 2) * H; g.font = font(14); g.fillStyle = C.muted; g.fillText(l, X, Y - 16); g.fillStyle = c || C.ink; g.globalAlpha = dim ? .5 : 1; fitText(g, v, X, Y + 10, 200, 28); g.globalAlpha = 1; }); return { x: L, y: 10, w: w - L - 240, h: h - 18, L }; }
  const k = items.length, cw = (w - 20) / k, two = cw < 160; items.forEach(([l, v, c, dim], i) => { const X = 12 + i * cw; g.font = font(12); g.fillStyle = C.muted; g.fillText(l, X, 11); const lw = two ? 0 : g.measureText(l).width + 8; g.fillStyle = c || C.ink; g.globalAlpha = dim ? .5 : 1; fitText(g, v, X + lw, two ? 29 : 11, cw - lw - 6, two ? 17 : 16); g.globalAlpha = 1; }); const top = two ? 44 : 26; return { x: L, y: top, w: w - L - 10, h: h - top - 6, L };
}
const hbar = (g, B, y, c, H = 1) => { g.fillStyle = c; g.fillRect(B.x, Math.round(y), B.w, H); }, axis = (g, B, y, t) => { g.font = font(12); g.fillStyle = C.dim; g.textAlign = 'right'; g.fillText(t, B.x - 7, y); g.textAlign = 'left'; };
function timeBox(g, B, V, foot = 18) { // 가로가 시간인 그림: 아래에 음 이름을 적고, 시각을 자리로 바꾸는 함수를 붙인다
  const { r, D } = V, a = r[0].t0, b = r[r.length - 1].t1; B.h -= foot; B.X = t => B.x + (t - D.lag - a) / (b - a) * B.w; g.font = font(12, 500); let end = -9;
  if (foot) for (const n of r) { const x = B.X(n.t0 + D.lag), on = V.t >= n.t0 && V.t < n.t1, s = n.m2 === undefined ? name(n.m) : name(n.m) + ' → ' + name(n.m2); if (n !== r[0]) { g.fillStyle = C.line; g.fillRect(Math.round(x), B.y, 1, B.h); } if (x > end) { g.font = font(12, on ? 700 : 500); g.fillStyle = on ? C.ink : C.dim; g.fillText(s, x + 2, B.y + B.h + foot / 2 + 2); end = x + g.measureText(s).width + 6; } }
  if (!V.live) resAt = x => a + D.lag + clamp((x - B.x) / B.w, 0, .999) * (b - a); return B;
}
const head_ = (g, B, V, t = V.t) => { const x = V.live ? B.X(t + V.D.lag) : B.X(t); if (x < B.x - 1 || x > B.x + B.w + 1) return; g.fillStyle = C.muted; g.fillRect(Math.round(x), B.y, 1, B.h); }; // 지금 자리
function ribbon(g, B, V, z, y, H) { // 소리의 띠: 이어진 만큼 길고, 큰 만큼 두껍다
  const l = loudOf(V.D, ...spanOf(V.r, V.D), .05), mx = l.length ? Math.max(...l.map(p => p.v)) : 0, k = v => 2 + ramp01(v, mx - 20, mx) * (H / 2 - 2);
  for (const [s, e] of z.runs) { const q = l.filter(p => p.t >= s - .02 && p.t <= e + .02); if (q.length < 2) continue; g.beginPath(); q.forEach((p, i) => i ? g.lineTo(B.X(p.t), y - k(p.v)) : g.moveTo(B.X(p.t), y - k(p.v))); for (let i = q.length - 1; i >= 0; i--) g.lineTo(B.X(q[i].t), y + k(q[i].v)); g.closePath(); g.fillStyle = C.nOk; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(); }
  for (const [s, e] of z.breaks) { const a = B.X(s), b = B.X(e), x = (a + b) / 2; g.strokeStyle = C.hi; g.lineWidth = 2; g.setLineDash([2, 5]); g.beginPath(); g.moveTo(a, y); g.lineTo(b, y); g.stroke(); g.setLineDash([]); if (H > 40) { g.font = font(12, 700); g.fillStyle = C.hi; g.textAlign = 'center'; g.fillText((e - s).toFixed(1) + '초', x, y - H / 2 - 2 > B.y + 6 ? y - H / 2 - 2 : B.y + 7); g.textAlign = 'left'; } }
}
const runNow = (z, V) => { const r = z.runs[z.runs.length - 1]; return !r ? 0 : r[1] - r[0]; }, secs = v => v.toFixed(1) + '초';
function paintFlow(g, w, h, V) { // 끊기지 않는 소리: 띠가 끝까지 이어져야 한다
  const z = readRep('flow', V.r, V.D), B = timeBox(g, board(g, w, h, V.live && [['이어진 시간', secs(runNow(z, V))], ['끊긴 횟수', z.breaks.length + '번', z.breaks.length ? C.hi : null]], 16), V); const y = B.y + B.h / 2; hbar(g, B, y, C.strong); ribbon(g, B, V, z, y, Math.min(96, B.h * .6)); head_(g, B, V);
}
function line_(g, pts, X, Y, col, gap = .13) { let p = null, c = null; g.lineWidth = 3; for (const q of pts) { const k = col(q); if (p && q.t - p.t < gap) { if (k !== c) { if (c) g.stroke(); g.beginPath(); g.strokeStyle = c = k; g.moveTo(X(p.t), Y(p.v)); } g.lineTo(X(q.t), Y(q.v)); } else { if (c) g.stroke(); g.beginPath(); g.strokeStyle = c = k; g.moveTo(X(q.t), Y(q.v)); } p = q; } if (c) g.stroke(); }
function centBox(g, B, R, step) { // 세로가 음정 차이인 그림: 맞다고 보는 범위를 띠로 깔아 준다
  B.Y = v => B.y + B.h / 2 - clamp(v, -R, R) / R * (B.h / 2 - 5); g.fillStyle = C.ink; g.globalAlpha = .1; g.fillRect(B.x, B.Y(opt.tol), B.w, B.Y(-opt.tol) - B.Y(opt.tol)); g.globalAlpha = 1; for (const v of [step, 0, -step]) { hbar(g, B, B.Y(v), v ? C.line : C.strong); axis(g, B, B.Y(v), v > 0 ? '+' + v : v); } return B;
}
function paintHold(g, w, h, V) { // 한 음을 곧게: 음정을 크게 확대하고, 그 아래에 소리의 크기를 띠로 보여 준다
  const z = readRep('hold', V.r, V.D), n = V.r[0], q = z.pts.filter(p => p.t > z.t0 + .3), B = timeBox(g, board(g, w, h, V.live && [['이어진 시간', `${runNow(z, V).toFixed(1)} / ${secs(n.t1 - n.t0)}`], ['음 흔들림', q.length > 20 ? `±${Math.round(sd_(q.map(p => p.v)))}센트` : '–']]), V, 16), S_ = Math.min(30, B.h * .24), F = { ...B, h: B.h - S_ - 6 };
  centBox(g, F, 60, 50); ribbon(g, B, V, z, B.y + B.h - S_ / 2, S_); axis(g, B, B.y + B.h - S_ / 2, '크기'); g.save(); g.beginPath(); g.rect(F.x, F.y, F.w, F.h); g.clip(); line_(g, z.pts, B.X, F.Y, p => devCol(p.v)); g.restore(); head_(g, B, V);
}
function paintSwell(g, w, h, V) { // 작게, 크게, 작게: 옅은 산 모양이 목표, 선이 내 크기. 처음에 낸 크기를 바닥으로 삼는다
  const z = readRep('swell', V.r, V.D), n = V.r[0], a = n.t0 + V.D.lag, T = n.t1 - n.t0, UP = 12, first = z.l.filter(p => p.t < (z.t0 ?? a) + .6).map(p => p.v), base = V.live ? first.length > 10 ? Math.min(...first.slice(4)) : null : z.base, last_ = z.l[z.l.length - 1], up = base === null || !last_ ? null : last_.v - base, q = z.pts[z.pts.length - 1];
  const B = timeBox(g, board(g, w, h, V.live && [['지금 크기', up === null ? '–' : `${up < 0 ? '-' : '+'}${Math.abs(up).toFixed(0)}dB`], ['음정', q ? devTxt(q.v) : '–', q && devCol(q.v)]]), V, 16), Y = v => B.y + B.h - 8 - clamp((v + 4) / 24, 0, 1) * (B.h - 14), arch = u => UP * Math.sin(Math.PI * u);
  for (const v of [0, 6, 12]) { hbar(g, B, Y(v), v ? C.line : C.strong); axis(g, B, Y(v), v ? '+' + v : '0'); } g.beginPath(); for (let i = 0; i <= 60; i++) g.lineTo(B.x + B.w * i / 60, Y(arch(i / 60) + 3)); for (let i = 60; i >= 0; i--) g.lineTo(B.x + B.w * i / 60, Y(arch(i / 60) - 3)); g.closePath(); g.fillStyle = C.nOk; g.fill();
  head_(g, B, V); if (base !== null) { const hs = V.D.samples, L = z.l.filter(p => z.runs.some(r => p.t >= r[0] && p.t <= r[1])).map(p => ({ t: p.t, v: p.v - base, h: hs[Math.min(hs.length - 1, lower(hs, p.t))]?.h })); line_(g, L, B.X, Y, p => hCol(p.h)); if (!V.live && z.pk) { g.fillStyle = C.ink; g.beginPath(); g.arc(B.X(z.pk.t), Y(z.pk.v - base), 5, 0, 7); g.fill(); g.font = font(12, 700); g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = C.nOk; g.strokeText(`+${z.up.toFixed(0)}dB`, clamp(B.X(z.pk.t), B.x + 20, B.x + B.w - 20), Math.max(B.y + 6, Y(z.pk.v - base) - 13)); g.fillText(`+${z.up.toFixed(0)}dB`, clamp(B.X(z.pk.t), B.x + 20, B.x + B.w - 20), Math.max(B.y + 6, Y(z.pk.v - base) - 13)); g.textAlign = 'left'; } }
}
function cols(g, B, V, foot = 20) { // 음마다 한 칸씩 나눈 그림
  const { r } = V, cw = B.w / r.length; B.h -= foot; B.cw = cw; B.C = i => B.x + cw * i; const step = Math.ceil((opt.naming === 'oct' ? 48 : 27) / cw); r.forEach((n, i) => { const on = V.t >= n.t0 && V.t < n.t1; if (on) { g.fillStyle = C.ink; g.globalAlpha = .07; g.fillRect(B.C(i) + 1, B.y, cw - 2, B.h + foot); g.globalAlpha = 1; } if (i) { g.fillStyle = C.line; g.fillRect(Math.round(B.C(i)), B.y, 1, B.h); } if (i % step === 0) { g.font = font(12, on ? 700 : 500); g.fillStyle = on ? C.ink : C.muted; g.textAlign = 'center'; g.fillText(name(n.m), B.C(i) + cw / 2, B.y + B.h + foot / 2 + 2); g.textAlign = 'left'; } });
  if (!V.live) resAt = x => midOf(r[clamp(Math.floor((x - B.x) / cw), 0, r.length - 1)]); return B;
}
function devNow(V) { // 지금 부르는 음의 차이(최근 0.2초 평균). 조용해지면 마지막 값을 흐리게 남긴다
  const u = V.t - LAG, n = V.r.find(n => u - V.D.lag >= n.t0 && u - V.D.lag < n.t1); if (V.live && n && now.m !== null) { const q = S.samples.slice(lower(S.samples, Math.max(n.t0 + V.D.lag + .06, u - .2))).filter(s => s.m !== null); if (q.length > 2) { heldD = avg(q.map(s => (s.m - n.m) * 100)); return { n, v: heldD, on: true }; } } return { n: null, v: heldD, on: false };
}
function paintScale(g, w, h, V) { // 음마다 가운데 선에서 얼마나 벗어났는지
  const { r } = V, d = V.live ? devNow(V) : { n: null }, done = r.filter(n => n.score !== undefined), B = cols(g, board(g, w, h, V.live && [['지금', d.v === null ? '–' : devTxt(d.v), d.v === null ? null : devCol(d.v), !d.on], ['맞은 음', `${done.filter(n => n.score >= 70).length} / ${r.length}`]]), V); centBox(g, B, 100, 50);
  r.forEach((n, i) => { const live = d.n === n, v = live ? d.v : n.score === undefined || n.dev === null ? null : n.dev, x = B.C(i) + B.cw / 2; if (v === null) return; const c = live ? devCol(v) : n.score >= 70 ? C.ink : devCol(v || 0), y = B.Y(v), R = Math.min(8, B.cw * .28), far = Math.abs(v) > 100; g.strokeStyle = g.fillStyle = c; g.lineWidth = Math.min(4, B.cw * .16); g.beginPath(); g.moveTo(x, B.Y(0)); g.lineTo(x, y); g.stroke(); if (far) arrow(g, x, y + (v > 0 ? 2 : -2), R * 2, v > 0); else { g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } if (!live && n.score < 70 && B.cw > 40) { g.font = font(12, 700); g.textAlign = 'center'; const t = Math.abs(v) < 95 ? String(Math.round(Math.abs(v))) : Math.round(Math.abs(v) / 100) + '반음', ty = B.Y(0) + (v > 0 ? 14 : -14); g.lineWidth = 4; g.strokeStyle = C.stage; g.strokeText(t, x, ty); g.fillText(t, x, ty); g.textAlign = 'left'; } });
}
function paintAttack(g, w, h, V) { // 음마다 첫 0.25초를 확대해서, 처음부터 그 음이었는지 본다
  const z = readRep('attack', V.r, V.D), n = z.n.filter(x => x.n.score !== undefined), B = cols(g, board(g, w, h, V.live && [['바로 맞춘 음', `${n.filter(x => x.ok).length} / ${V.r.length}`], ['방금 첫소리', n.length && n[n.length - 1].d !== null && n[n.length - 1].d !== undefined ? devTxt(n[n.length - 1].d) : '–', n.length ? devCol(n[n.length - 1].d || 0) : null]]), V); centBox(g, B, 150, 100);
  z.n.forEach((x, i) => { if (x.none || !x.c?.length) return; const a = B.C(i) + Math.min(8, B.cw * .12), W = B.cw - 2 * (a - B.C(i)); g.save(); g.beginPath(); g.rect(B.C(i) + 1, B.y, B.cw - 2, B.h); g.clip(); line_(g, x.c.filter(p => p.t <= .25), t => a + t / .25 * W, B.Y, p => devCol(p.v), .05); if (x.tied) { g.font = font(11); g.fillStyle = C.muted; g.textAlign = 'center'; fitText(g, '붙여서', B.C(i) + B.cw / 2, B.y + 8, B.cw - 4, 12, 500); g.textAlign = 'left'; } else { g.fillStyle = devCol(x.c[0].v); g.beginPath(); g.arc(a, B.Y(x.c[0].v), 4, 0, 7); g.fill(); } g.restore(); });
}
function regBox(g, B, k = 1) { // 세로가 발성인 그림: 아래가 흉성, 위가 두성
  B.Y = v => B.y + (1 - clamp(v, .01, .99)) * B.h; [[HE[2], 1, 2, '두성'], [HE[0], HE[2], 1, '믹스'], [0, HE[0], 0, '흉성']].forEach(([a, b, z, t]) => { const y0 = B.y + (1 - b) * B.h, y1 = B.y + (1 - a) * B.h; g.fillStyle = ZC[z]; g.globalAlpha = .13 * k; g.fillRect(B.x, y0 + 1, B.w, y1 - y0 - 2); g.globalAlpha = 1; axis(g, B, (y0 + y1) / 2, t); }); return B;
}
const dot = (g, x, y, c, R = 7) => { g.fillStyle = C.stage; g.beginPath(); g.arc(x, y, R + 2.5, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); };
const regNow = V => { const h = now.h ?? last.h; return ['지금', none(h) ? '–' : HN[headK(h)], none(h) ? null : hTxt(h), now.h === null]; };
function paintMix(g, w, h, V) { // 음마다 흉성과 두성 중 어디에 가까웠는지. 높은 음에서 가운데(믹스)에 들어와야 한다
  const z = readRep('mix', V.r, V.D), H = z.n.filter(x => x.hi), ok = H.filter(x => x.n.score !== undefined && x.h >= HE[0] && x.h < HE[2]).length, B = regBox(g, cols(g, board(g, w, h, V.live && [regNow(V), ['높은 음에서 믹스', `${ok} / ${H.length}`]]), V), .6);
  z.n.forEach((x, i) => { if (x.hi) { g.fillStyle = C.mix; g.globalAlpha = .3; g.fillRect(B.C(i) + 1, B.Y(HE[2]), B.cw - 2, B.Y(HE[0]) - B.Y(HE[2])); g.globalAlpha = 1; } const q = x.n.score !== undefined ? [] : cutOf(V.D.samples, x.n.t0 + V.D.lag + HLAG + .08, x.n.t1 + V.D.lag + HLAG / 2).filter(s => s.m !== null && !none(s.h)); if (q.length > 1) { const a = B.C(i) + 5, W = B.cw - 10; g.globalAlpha = .55; line_(g, q.map(s => ({ t: s.t, v: s.h })), t => a + clamp((t - HLAG - x.n.t0 - V.D.lag) / (x.n.t1 - x.n.t0), 0, 1) * W, B.Y, p => hCol(p.v)); g.globalAlpha = 1; } if (x.n.score !== undefined && x.h !== null) dot(g, B.C(i) + B.cw / 2, clamp(B.Y(x.h), B.y + 10, B.y + B.h - 10), hCol(x.h), Math.min(8, B.cw * .26)); else if (x.n.score !== undefined && x.n.dev !== null && B.cw > 34) { g.font = font(12); g.fillStyle = C.dim; g.textAlign = 'center'; g.fillText('–', B.C(i) + B.cw / 2, B.Y(.5)); g.textAlign = 'left'; } });
}
function paintFlip(g, w, h, V) { // 진성, 가성, 진성: 짙은 칸이 목표
  const z = readRep('flip', V.r, V.D), v = z.seg.filter(s => s.h !== null), c = v.filter(s => !s.w), f = v.filter(s => s.w), d = c.length && f.length ? mean(f.map(s => s.h)) - mean(c.map(s => s.h)) : null, B = timeBox(g, board(g, w, h, V.live && [regNow(V), ['바뀐 폭', d === null ? '–' : vPct(Math.max(0, d))]]), V, 0); regBox(g, B, .5);
  V.r.forEach((n, i) => { const up = i % 2 === 1, x = B.X(n.t0 + V.D.lag) + 2, W = B.X(n.t1 + V.D.lag) - x - 2, y0 = B.Y(up ? .99 : HE[0]), y1 = B.Y(up ? HE[2] : .01); g.fillStyle = ZC[up ? 2 : 0]; g.globalAlpha = .34; g.beginPath(); g.roundRect(x, y0, W, y1 - y0, 6); g.fill(); g.globalAlpha = 1; g.fillStyle = C.ink; g.font = font(14, 700); g.fillText(n.syl, x + 10, y1 - y0 < 34 ? (y0 + y1) / 2 : up ? y0 + 12 : y1 - 11); }); line_(g, z.pts.filter(p => B.X(p.t) >= B.x), B.X, B.Y, p => hCol(p.v)); head_(g, B, V);
}
function paintSlide(g, w, h, V) { // 가로는 음높이, 세로는 발성: 올라가고 내려오면서 어느 음에서 바뀌는지
  const z = readRep('slide', V.r, V.D), T = V.r.flatMap(n => [n.m, n.m2 ?? n.m]), lo = Math.min(...T) - .8, hi = Math.max(...T) + .8, f = up => z.way.find(w => w.up === up), ft = q => q?.flip ? name(q.flip.m) : !q ? null : V.live && V.t < V.r.find(n => n.m2 > n.m === q.up).t1 + V.D.lag + .2 ? '–' : '그대로', two = [true, false].filter(f);
  const B = board(g, w, h, V.live && two.map(u => [u ? '올라갈 때 바뀐 음' : '내려올 때 바뀐 음', ft(f(u))])); B.h -= 18; B.X = m => B.x + (clamp(m, lo, hi) - lo) / (hi - lo) * B.w; regBox(g, B); const cw = B.w / (hi - lo);
  for (let m = Math.ceil(lo); m <= hi; m++) { if (!isBlack(m)) { g.fillStyle = C.stage; g.globalAlpha = .7; g.fillRect(Math.round(B.X(m)), B.y, 1, B.h); g.globalAlpha = 1; } if (!isBlack(m) && (cw > 16 || m === Math.ceil(lo) || m === Math.floor(hi) || m % 12 === 0)) { g.font = font(12); g.fillStyle = C.muted; g.textAlign = 'center'; g.fillText(name(m), clamp(B.X(m), B.x + 10, B.x + B.w - 12), B.y + B.h + 11); g.textAlign = 'left'; } }
  for (const q of z.way) { let p = null; g.lineWidth = q.up ? 3.5 : 2; for (const s of q.pts) { if (p && s[2] - p[2] < .13) { g.strokeStyle = hCol(s[1]); g.beginPath(); g.moveTo(B.X(p[0]), B.Y(p[1])); g.lineTo(B.X(s[0]), B.Y(s[1])); g.stroke(); } p = s; } }
  for (const q of z.way) if (q.flip) { const x = B.X(q.flip.m), y = B.Y(.5), t = name(q.flip.m); g.font = font(13, 700); const W = g.measureText(t).width + 30, X = clamp(x - W / 2, B.x + 2, B.x + B.w - W - 2), Y = q.up ? y - 26 : y + 6; g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.beginPath(); g.roundRect(X, Y, W, 21, 5); g.fill(); g.fillStyle = C.inv; arrow(g, X + 13, Y + 10.5, 9, q.up); g.fillText(t, X + 23, Y + 11); }
  z.jumps.forEach(j => { const x = B.X(j.m); g.strokeStyle = C.hi; g.lineWidth = 2; g.beginPath(); g.moveTo(x, B.y + 3); g.lineTo(x, B.y + B.h - 3); g.stroke(); }); if (!V.live) { const s = S.samples[Math.min(lower(S.samples, V.t), S.samples.length - 1)]; if (s?.m !== null && s?.h !== null && s) dot(g, B.X(s.m), B.Y(s.h), C.ink, 5); resAt = x => { const m = lo + (x - B.x) / B.w * (hi - lo), q = z.way.flatMap(w => w.pts); return q.length ? q.reduce((a, p) => Math.abs(p[0] - m) < Math.abs(a[0] - m) ? p : a)[2] : midOf(V.r[0]); }; }
}
// ---- 비브라토 화면: 방금 부른 음의 떨림을 크게 펼치고, 속도·폭·일정함을 자로 보여 준다 ----
const vRate = r => `초당 ${r.toFixed(1)}번`, vExt = e => `±${(e / 100).toFixed(1)}반음`, vPct = v => `${Math.round(v * 100)}%`;
function vibLine(g, n0, X, t0, W, H, P) { // 반음 간격의 선과 떨림
  const R = 160, y = v => H / 2 - v / R * (H / 2 - 6), m = (n0.m - 69) * 100 + 1200 * Math.log2(opt.a4 / 440); for (const v of [-100, 0, 100]) { g.fillStyle = v ? C.line : C.strong; g.fillRect(0, Math.round(y(v)), W, 1); } g.font = font(12); g.fillStyle = C.dim; g.fillText('+1반음', 12, y(100) + 10); g.fillText(name(n0.m), 12, y(0) - 10); g.fillText('-1반음', 12, y(-100) - 10);
  g.beginPath(); let on = false, z = 0; for (let i = lower(P, t0); i < P.length; i++) { const q = P[i], v = q.c - m; if (X(q.t) > W) break; if (on && q.t - z > .03) on = false; on ? g.lineTo(X(q.t), y(v)) : g.moveTo(X(q.t), y(v)); on = true; z = q.t; } g.lineWidth = 3; g.stroke(); return y;
}
function paintVib(g, w, h, V) {
  if (!V.live) { const { r } = V, b0 = board(g, w, h, null), B = timeBox(g, { ...b0, x: 58, w: w - 68 }, V, 0); g.strokeStyle = hCol(null); vibLine(g, r[0], B.X, r[0].t0, B.x + B.w, h, S.P); g.font = font(13, 700); g.fillStyle = C.ink; r.forEach(n => { if (n.vib?.r) { const W = B.X(n.t1) - B.X(n.t0) - 10, t = `${vRate(n.vib.r)} · ${vExt(n.vib.e)}`; g.textAlign = 'right'; fitText(g, g.measureText(t).width < W ? t : vRate(n.vib.r), Math.min(w - 12, B.X(n.t1) - 6), 12, W, 13); g.textAlign = 'left'; } }); return head_(g, B, V); }
  const c = V.t, t = c - V.D.lag, n = S.notes.find(n => n.t1 > t && n.v) || S.notes.filter(n => n.v).pop(), n0 = S.notes.find(n => n.t1 > t) || n, slim = w < 620, W = slim ? w : w - 336, H = slim ? h - 62 : h, x = q => W - 14 - (c - q) * (W - 14) / 3.2; board(g, w, h, null); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); g.strokeStyle = hCol(now.h ?? last.h); const y = vibLine(g, n0, x, c - 3.3, W, H, S.P), q = S.cues.find(q => q.rep === n0.rep); if (q.t0 < c) { g.beginPath(); g.rect(0, 0, W - 14, H); g.clip(); g.strokeStyle = C.muted; g.setLineDash([3, 6]); g.beginPath(); cueWave(g, q, x, m => y((m - n0.m) * 100)); g.stroke(); g.setLineDash([]); } g.restore(); // 들려주는 떨림도 크게 보여 준다
  if (now.vb) vibHeld = now.vb; const b = now.vb || vibHeld, T = n?.v.r ?? opt.vr, tol = n?.v.tol ?? 1; // 조용해져도 마지막 값을 흐리게 남긴다
  const rows = [['속도', b && vRate(b.r), 0, 9, T - tol, T + tol, b?.r], ['폭', b && vExt(b.e), 0, 200, 25, 110, b?.e], ['고른 정도', b && b.even !== null ? vPct(b.even) : null, 0, 1, .7, 1, b?.even]];
  rows.forEach(([l, s, lo, hi, a, z, v], i) => {
    const X = slim ? 12 + i * (w - 12) / 3 : W + 24, L = slim ? (w - 12) / 3 - 14 : w - W - 48, Y = slim ? H + 16 : h / 2 + (i - 1) * Math.min(58, h / 3.2) - 8, k = u => X + L * clamp((u - lo) / (hi - lo), 0, 1);
    g.globalAlpha = now.vb ? 1 : .5; g.font = font(slim ? 12 : 14); g.fillStyle = C.muted; g.textAlign = 'left'; g.fillText(l, X, Y); g.font = font(slim ? 12 : 16, 700); g.fillStyle = C.ink; g.textAlign = 'right'; g.fillText(s ? slim ? s.replace('초당 ', '') : s : '–', X + L, Y); g.textAlign = 'left';
    const by = Y + (slim ? 18 : 20); g.fillStyle = C.strong; g.beginPath(); g.roundRect(X, by - 2, L, 4, 2); g.fill(); g.fillStyle = C.mix; g.beginPath(); g.roundRect(k(a), by - 2, k(z) - k(a), 4, 2); g.fill();
    if (v !== undefined && v !== null && s) { g.fillStyle = C.stage; g.beginPath(); g.arc(k(v), by, 9, 0, 7); g.fill(); g.fillStyle = C.ink; g.beginPath(); g.arc(k(v), by, 6, 0, 7); g.fill(); } g.globalAlpha = 1;
  });
}
// ---- 결과 그림: 고른 번을 부르는 동안과 같은 그림으로 다시 보여 준다 ----
const repAt = t => (S.notes.find(n => n.score !== undefined && n.t1 > t) || S.notes.filter(n => n.score !== undefined).pop()).rep;
function paintRes() {
  const c = $('rcv'); if (!c || !S?.stat) return; const w = c.clientWidth, h = c.clientHeight, k = devicePixelRatio, i = repAt(viewT); if (!w || !h) return; if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); const a = AIM[S.cues[i].ex.aim]; a[1](g, w, h, viewOf(i, false)); if (c.dataset.i !== String(i)) { c.dataset.i = i; put($('rcT'), `${S.cues.length > 1 && !EXERCISES[S.ex].routine ? name(S.cues[i].base) + ' · ' : EXERCISES[S.ex].routine ? S.cues[i].ex.name + ' · ' : ''}${a[0]}`); $('pick').querySelectorAll('.rp button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === String(i) || !!EXERCISES[S.ex].routine && S.cues[b.dataset.r].ex === S.cues[i].ex)); }
}
addEventListener('resize', () => { if (mode === 'train' && phase === 'done') paintRes(); });
// ---- 고르기와 결과 ----
function contour(ps, col = () => 'currentColor', d) { // 음의 높낮이를 그림으로
  const fl = ps.flatMap(x => [x].flat()), lo = Math.min(...fl), hi = Math.max(...fl), dur = d || ps.map(() => 1), tot = dur.reduce((a, b) => a + b, 0), Y = v => hi === lo ? 20 : 35 - (v - lo) / (hi - lo) * 30; let x = 0;
  return `<svg viewBox="0 0 100 40" preserveAspectRatio="none" fill="none" stroke-width="3.500" stroke-linecap="round">${ps.map((p, i) => { const w = dur[i] / tot * 100, [a, b] = [p].flat(), s = `<path vector-effect="non-scaling-stroke" stroke="${col(i)}" d="M${(x + 1).toFixed(1)} ${Y(a).toFixed(1)}L${(x + w - 1.5).toFixed(1)} ${Y(b ?? a).toFixed(1)}"/>`; x += w; return s; }).join('')}</svg>`;
}
const vibSvg = e => `<svg viewBox="0 0 100 40" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"><path vector-effect="non-scaling-stroke" d="M2 20${Array.from({ length: 48 }, (_, i) => { const u = (i + 1) / 48, long = e.vib[0] === null, k = long ? Math.max(0, u - .33) * 26 : 7 * u + 12 * u * u; return `L${(2 + u * 96).toFixed(1)} ${(20 - 13 * Math.sin(k * (long ? 1.9 : 1.65))).toFixed(1)}`; }).join('')}"/></svg>`;
const exSvg = (e, col) => { if (e.vib) return vibSvg(e); const q = e.routine ? e.routine.slice(0, 5).flatMap(i => EXERCISES[i].p.slice(0, 3)) : e.p; return contour(q, col, e.routine ? null : q.map((_, i) => i === q.length - 1 && q.length > 1 ? Math.min(2, e.last || 2) : 1)); };
const KIND = [['mix', '랜덤', [0, 4, 7, 5, 4, 9, 7]], ['melody', '멜로디', [0, 2, 4, 9, 7, 4, 5, 0]], ['chord', '코드', null], ['scale', '스케일', [0, 2, 4, 5, 7, 9, 11, 12]]];
const VOICES = [['베이스', 40, 64], ['바리톤', 43, 67], ['테너', 48, 72], ['알토', 53, 77], ['메조', 57, 81], ['소프라노', 60, 84]];
const st = (l, k, v, d = 1, x = '') => `<div class="st"><span>${l}</span>${x}<button data-st="${k},${-d}" aria-label="${l} 줄이기">${ic('less')}</button><output>${v}</output><button data-st="${k},${d}" aria-label="${l} 늘리기">${ic('more')}</button></div>`;
function sayRow(i) { // 발음을 고를 수 없는 연습에는 정해진 발음을 흐리게 보여 준다
  const e = EXERCISES[i], fix = e.say ? '' : e.routine ? [...new Set(parts(e).map(q => q.say || q.syl))].join(' · ') : typeof e.syl === 'string' ? e.syl : '아';
  return `<label class="st"><span>발음</span><select id="say"${fix ? ' disabled' : ''}>${fix ? `<option>${fix}</option>` : SYLS.map(([v, l]) => `<option value="${v}"${v === sayOf(i) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
}
const sw = (k, l) => `<button class="sw" role="switch" data-tg="${k}" aria-checked="${!!opt[k]}"><span>${l}</span><i></i></button>`;
// 연습 결과: 연습마다 재는 값이 다르다
const side_ = (v, t = '정확') => Math.abs(v) < 6 ? t : `${Math.round(Math.abs(v))}센트 ${v > 0 ? '높게' : '낮게'}`;
const FMT = { pct: v => vPct(v), n: v => v + '번', cent: v => `±${Math.round(v)}센트`, db: v => v.toFixed(1) + 'dB', sec: v => v.toFixed(v < 1 ? 2 : 1) + '초', note: v => name(v), of: v => `${v[0]} / ${v[1]}`, ratio: v => `흉성 ${ratio(v)[0]} · 두성 ${ratio(v)[1]}`, at: v => v < .35 ? '앞쪽' : v > .65 ? '뒤쪽' : '가운데', lean: v => side_(v, '그대로'), bias: v => side_(v), pt: v => v + '점', rate: v => vRate(v), ext: v => vExt(v) };
const SAY = { gaps: n => `중간에 ${n}번 끊겼습니다`, smooth: () => '끊기지 않고 이어졌습니다', weak: () => '중간에 소리가 끊긴 곳이 있습니다', jumps: n => `음이 ${n}번 튀었습니다`, short_: () => '마지막 음까지 가지 못했습니다', short: () => '끝까지 이어지지 않았습니다', steady: () => '음이 거의 흔들리지 않았습니다', wobble: () => '음이 흔들렸습니다', drift: v => `뒤로 갈수록 ${v > 0 ? '높아졌습니다' : '낮아졌습니다'}`, flat: () => '작은 소리와 큰 소리의 차이가 적습니다', early: () => '너무 일찍 커졌습니다', late: () => '너무 늦게 커졌습니다', fade: () => '끝까지 이어지지 않았습니다', arch: () => '가운데에서 가장 컸습니다', hit: () => '대부분 바로 맞췄습니다', under: () => '낮게 시작해서 올라갑니다', over: () => '높게 시작해서 내려옵니다', tied: () => '음을 끊지 않고 붙여 부른 곳이 많습니다', none: () => '발성을 측정하지 못했습니다', mixed: () => '높은 음을 믹스로 불렀습니다', part: (n, N) => n ? `높은 음 ${N}개 중 ${n}개를 믹스로 불렀습니다` : '높은 음에 흉성과 두성이 섞여 나왔습니다', chesty: () => '높은 음을 흉성에 가깝게 불렀습니다', heady: () => '높은 음을 두성에 가깝게 불렀습니다', clear: () => '진성과 가성이 뚜렷하게 바뀌었습니다', same: () => '진성과 가성의 차이가 적습니다', all: () => '모든 음이 맞았습니다', worst: (m, d) => `가장 많이 틀린 음은 ${name(m)}, ${d > 0 ? '높게' : '낮게'} 불렀습니다`, again: (i, R, k, s) => `${i}번째 음을 ${R}번 중 ${k}번 ${s > 0 ? '높게' : '낮게'} 불렀습니다`, oct: s => `한 옥타브 ${s > 0 ? '높게' : '낮게'} 불렀습니다`, least: n => `${n} 점수가 가장 낮습니다`, txt: t => t };
const SPOT = { gap: v => `${Math.max(.1, v).toFixed(1)}초 끊겼습니다`, jump: () => '음이 튀었습니다', dev: v => `${devTxt(v)} 불렀습니다`, sway: v => `${Math.round(Math.abs(v))}센트 ${v > 0 ? '올라갔습니다' : '내려갔습니다'}`, start: v => Math.abs(v ?? 0) > opt.tol + 12 ? `${devTxt(v)} 시작했습니다` : '음이 늦게 맞았습니다', tied: () => '앞 음과 붙여 불렀습니다', reg: v => `${v < .5 ? '흉성' : '두성'}에 가깝게 불렀습니다`, early: () => '너무 일찍 커졌습니다', late: () => '너무 늦게 커졌습니다', vib: t => t };
const statUI = (b, rows) => `<div class="vs">${b ? `<b>${b}</b>` : ''}<p>${rows.filter(r => r[1] !== null).map(([a, v, p]) => `<span>${a}<b>${v}</b>${p ? `<em>지난번 ${p}</em>` : ''}</span>`).join('')}</p></div>`;
const aimUI = (z, ns, prev) => EXERCISES[S.ex].routine && S.reps.length > 1 ? statUI(z.say ? SAY[z.say[0]](...z.say.slice(1)) : '', []) : ns.filter(n => n.dev !== null || n.m2 !== undefined && n.score > 0).length < ns.length * .3 ? verdict([], 0) : statUI(z.say ? SAY[z.say[0]](...z.say.slice(1)) : '', z.rows.map(([l, k, v, id]) => [l, v === null ? null : FMT[k](v), prev?.m?.[id] === undefined ? '' : FMT[k](prev.m[id])]));
const spotUI = z => { const a = z.spots.slice(0, 3).sort((x, y) => x.t - y.t); return a.length ? `<div class="sp_"><p>다시 볼 곳</p>${a.map(s => `<button data-at="${Math.max(0, s.t - .05).toFixed(2)}"><b>${s.n ? name(s.n.m) : ''}</b><span>${SPOT[s.k](s.v)}</span>${S.reps.length > 1 ? `<i>${EXERCISES[S.ex].routine ? S.cues[s.r].ex.name : s.r + 1 + '번째'}</i>` : ''}</button>`).join('')}</div>` : ''; };
const worstRep = () => S.reps.length > 1 ? S.reps.reduce((a, r) => r.s < a.s ? r : a) : null;
function redoUI() { // 점수가 가장 낮은 것 하나만 다시 부르거나, 처음 고른 대로 돌아간다
  if (S.once) return `<button class="btn sm" data-a="full">${ic('again')}전체 다시 부르기</button>`; const w = worstRep(); return w && w.s < 95 ? `<button class="btn sm" data-a="redo">${ic('again')}점수가 가장 낮은 ${EXERCISES[S.ex].routine ? S.cues[w.r].ex.name : name(S.cues[w.r].base)}만 다시</button>` : '';
}
function redo(full) { const w = worstRep(), c = w && S.cues[w.r]; if (full) S.once = null; else once = { ex: EXERCISES.indexOf(c.ex), base: c.base, was: { s: w.s, m: w.m } }; startTimed().then(() => once = null); }
const best = i => Math.max(-1, ...hist.filter(h => h.k === i).map(h => h.s));
const KEY = '<i class="k ok"></i>정확<i class="k hi"></i>높게<i class="k lo"></i>낮게';
function verdict(ns, any) { // 점수 옆에는 사실만: 가장 벗어난 음과 전체로 높은지 낮은지
  const d = ns.filter(n => n.dev !== null && n.m2 === undefined), off = d.length ? median(d.map(n => n.dev)) : 0, w = d.filter(n => n.score < 70).sort((a, b) => Math.abs(b.dev) - Math.abs(a.dev))[0], ud = v => v > 0 ? '높게' : '낮게';
  if (!any || ns.filter(n => n.dev !== null).length < ns.length * .3) return '<p><b>소리가 거의 들어오지 않았습니다</b>마이크나 감도를 확인해 주세요.</p>';
  const t = [w ? `가장 많이 틀린 음은 ${name(w.m)}, ${ud(w.dev)} 불렀습니다` : '', Math.abs(off) >= 8 ? `전체적으로 조금 ${ud(off)} 불렀습니다` : ''].filter(Boolean).join(' · ');
  return `<p>${t ? `<b>${t}</b>` : ''}<span class="key">${KEY}</span></p>`;
}
function vibStat(ns) { // 비브라토 결과: 잰 값 네 가지와, 점수를 가장 많이 깎은 것 하나
  const V = ns.filter(n => n.v && n.vib?.r), all = ns.filter(n => n.v), rep = n => repsOf(ns).findIndex(r => r.includes(n)); if (!V.length) return { rows: [], k: null, say: ['txt', '비브라토를 찾지 못했습니다'], spots: [] };
  const m = k => mean(V.map(n => n.vib[k])), on = mean(all.map(n => Math.min(1, n.vib?.on ?? 0) / .9)), why = n => { const z = n.vib, dr = z?.r ? z.r - n.v.r : 0; if (!z?.r) return [1, '비브라토를 찾지 못했습니다']; return [[Math.min(1, Math.max(0, Math.abs(dr) - n.v.tol) / vibOff(n.v.r)) * .3, dr < 0 ? '목표보다 느립니다' : '목표보다 빠릅니다'], [(z.e < 25 ? (25 - z.e) / 15 : Math.max(0, z.e - 110) / 90) * .2, z.e < 25 ? '흔드는 폭이 좁습니다' : '흔드는 폭이 너무 넓습니다'], [Math.max(0, .85 - z.even) * .3, '떨림이 고르지 않습니다'], [Math.max(0, .75 - z.on) * 1.2, '비브라토가 중간에 끊깁니다'], [Math.max(0, Math.abs(n.dev) - 25) / 75 * .25, `중심 음이 조금 ${n.dev > 0 ? '높습니다' : '낮습니다'}`]].sort((a, b) => b[0] - a[0])[0]; };
  const W = all.map(n => [n, ...why(n)]), sum = {}; for (const [, k, t] of W) sum[t] = (sum[t] || 0) + k / all.length; const w = Object.entries(sum).sort((a, b) => b[1] - a[1])[0], spots = W.filter(x => x[1] > .04).map(([n, k, t]) => ({ r: rep(n), t: midOf(n), w: k, k: 'vib', v: t, n })).sort((a, b) => b.w - a.w);
  return { rows: [['속도', 'rate', m('r'), 'r'], ['폭', 'ext', m('e'), 'e'], ['고른 정도', 'pct', m('even'), 'even'], ['유지', 'pct', Math.min(1, on), 'on']], k: null, say: w && w[1] > .03 ? ['txt', w[0]] : null, spots };
}
const catBar = () => { const c = mode === 'ear' ? 'ear' : catOf(opt.ex); return `<div class="sg cats">${CATS.map(([k, l]) => `<button data-cat="${k}" aria-pressed="${k === c}">${k === 'ear' ? '<i class="lg">듣고 </i>따라하기' : l}</button>`).join('')}</div>`; };
function toCat(k) { // 묶음을 바꾸면 그 묶음에서 마지막에 고른 연습이 나온다
  if (k !== 'ear') { const c = CATS.find(q => q[0] === k)[2]; setOpt('ex', c.includes(opt.cats?.[k]) ? opt.cats[k] : c[0]); } const m = k === 'ear' ? 'ear' : 'train'; delete sess[m]; phase = 'ready'; setOpt('eTab', k === 'ear'); if (m !== mode) setMode(m); else { preview(); ui(); draw(); }
}
function pick() {
  const el = $('pick');
  if (mode === 'train' && phase === 'ready') {
    const e = EXERCISES[opt.ex];
    patch(el, `<div class="pk" data-c="pk"><div>${catBar()}<div class="tiles k3" data-c="${catOf(opt.ex)}">${CATS.find(c => c[0] === catOf(opt.ex))[2].map(i => [EXERCISES[i], i]).map(([e, i]) => `<button class="tile" data-ex="${i}" aria-pressed="${i === opt.ex}">${exSvg(e)}<b>${e.name}</b>${best(i) < 0 ? '' : `<i>${best(i)}점</i>`}</button>`).join('')}</div></div>
      <div class="set" data-c="${catOf(opt.ex)}"><p class="tip" data-c="t${opt.ex}"><b>${e.name}</b>${e.tip}</p>${st('시작 음', 'root', name(rootOf(e)), 1, opt.pas && rootOf(e) !== pasFit(e) ? '<button class="lnk" data-a="pas">파사지오에 맞추기</button>' : opt.root !== 'auto' && wideRange() ? '<button class="lnk" data-a="fit">내 음역에 맞추기</button>' : '')}<div class="st pasR"><span>파사지오</span>${pasSg()}</div>${e.vib ? st('목표 속도', 'vr', `초당 ${opt.vr}번`, .5, `<button class="lnk" data-a="vib">${vh ? '멈추기' : '속도 들어 보기'}</button>`) : st('빠르기', 'bpm', opt.bpm, 5)}${st('반복', 'reps', opt.reps + '번')}<div class="st"><span>반복마다 반음씩</span><div class="sg"><button data-dir="1" aria-pressed="${opt.dir > 0}">올리기</button><button data-dir="-1" aria-pressed="${opt.dir < 0}">내리기</button></div></div>${sayRow(opt.ex)}<div class="two">${sw('guide', '피아노 반주')}<p class="note">스피커로 들으면 피아노 소리도 함께 채점됩니다</p>${sw('rec', '녹음하기')}</div></div></div>`);
  } else if (mode === 'ear' && phase === 'ready') {
    const mine = wideRange() ? [['내 음역', clamp(range.lo, LO, HI), clamp(range.hi, LO, HI)]] : [];
    patch(el, `<div class="pk" data-c="pk"><div>${catBar()}<div class="tiles k4" data-c="ear">${KIND.map(([k, l, p]) => `<button class="tile" data-kind="${k}" aria-pressed="${k === opt.eKind}">${p ? contour(p) : '<svg viewBox="0 0 100 40" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"><path vector-effect="non-scaling-stroke" d="M8 34H92M8 22H92M8 8H92"/></svg>'}<b>${l}</b></button>`).join('')}</div>
      <p class="cap">음역 <span>양 끝을 드래그해서 바꾸세요</span></p><svg id="rng" role="group" aria-label="음역"></svg><div class="chips">${[...mine, ...VOICES].map(([l, a, b]) => `<button data-rg="${a},${b}" aria-pressed="${a === opt.eLo && b === opt.eHi}">${l}</button>`).join('')}</div></div>
      <div class="set er" data-c="ear"><p class="tip" data-c="t${opt.eKind}"><b>${KIND.find(q => q[0] === opt.eKind)[1]}</b>80점 미만이면 한 번 더 부릅니다</p>${st('음 개수', 'eLen', opt.eLen + '개')}${st('빠르기', 'eBpm', opt.eBpm, 5)}<div class="two">${sw('eShow', '정답 보기')}${sw('rec', '녹음하기')}</div></div></div>`);
    rangeUI();
  } else if (mode === 'train') {
    const done = S.notes.filter(n => n.score !== undefined), ex = EXERCISES[S.ex], z = S.stat, p = S.prev;
    patch(el, `<div class="res tr_" data-c="tr"><div class="big">${S.total}<small>점</small>${p ? `<em>지난번 ${p.s}점</em>` : ''}</div>${aimUI(z, done, p)}
      ${S.reps.length > 1 ? `<div class="rp">${(ex.routine ? S.reps.filter((q, i, a) => !i || S.cues[a[i - 1].r].ex !== S.cues[q.r].ex).map((q, i) => ({ ...q, s: z.rows[i][2] })) : S.reps).map(q => `<button data-t="${q.t}" data-r="${q.r}" aria-pressed="false">${ex.routine ? S.cues[q.r].ex.name : name(S.cues[q.r].base)}<i>${q.s}</i></button>`).join('')}</div>` : ''}
      <div class="rc"><p id="rcT"></p><canvas id="rcv" role="img" aria-label="부른 결과"></canvas></div><div class="rs">${spotUI(z)}${S.late > .12 ? `<p class="note">노래가 ${S.late.toFixed(1)}초 늦게 들어와서 그만큼 당겨서 채점했습니다.</p>` : ''}${redoUI()}</div></div>`); paintRes();
  } else if (mode === 'ear') {
    patch(el, `<div class="res" data-c="er"><div class="big">${S.total}<small>점</small></div>${verdict(scored().flatMap(r => r.notes), 1)}
      <div class="tiles">${scored().map(r => `<button class="tile" data-t="${r.s0}">${contour(r.p.m, i => r.notes[i].score >= 70 ? C.ok : r.notes[i].dev === null ? C.dim : r.notes[i].dev > 0 ? C.hi : C.lo, r.p.d)}<b>${phraseName(r.p).replace(' 멜로디', '')}</b><i style="color:inherit">${r.score}점</i></button>`).join('')}</div></div>`);
  }
}
const LIM = { bpm: [50, 160], vr: [1.5, 8], reps: [1, 12], eLen: [3, 8], eBpm: [50, 140], root: [LO, HI - 12] };
$('pick').onclick = e => {
  if (e.target.id === 'rcv' && !run && resAt) { const t = resAt(e.offsetX); centerOn(S.notes.filter(n => n.rep === repAt(t))); return seekTo(t); } // 결과 그림을 누르면 그 순간으로 옮긴다
  const b = e.target.closest('button'); if (!b || run) return; const d = b.dataset;
  if (d.a === 'vib') return vibHear(); if (d.ex || d.cat || /^(vr|root)/.test(d.st)) vibStop();
  if (d.cat) return toCat(d.cat);
  if (d.ex) { setOpt('ex', +d.ex); setOpt('cats', { ...opt.cats, [catOf(opt.ex)]: opt.ex }); preview(); }
  else if (d.kind) setOpt('eKind', d.kind);
  else if (d.dir) { setOpt('dir', +d.dir); preview(); }
  else if (d.st) { const [k, n] = d.st.split(','); setOpt(k, clamp((k === 'root' ? rootOf(EXERCISES[opt.ex]) : opt[k]) + +n, ...LIM[k])); preview(); if (k === 'root') hear(opt.root); }
  else if (d.tg) setOpt(d.tg, !opt[d.tg]);
  else if (d.rg) { const [a, z] = d.rg.split(',').map(Number); setOpt('eLo', a); setOpt('eHi', z); preview(); }
  else if (d.a === 'redo' || d.a === 'full') return redo(d.a === 'full'); else if (d.at) { centerOn(S.notes.filter(n => n.rep === repAt(+d.at))); seekTo(+d.at); return; }
  else if (d.t) { const n = S.notes.filter(n => n.t1 > +d.t); centerOn(n.filter(x => x.rep === n[0].rep)); seekTo(midOf(n[0])); return; }
  else if (d.a === 'fit') { setOpt('root', 'auto'); preview(); }
  else if (d.pas !== undefined) setOpt('pas', d.pas);
  else if (d.a === 'pas') { setOpt('root', pasFit(EXERCISES[opt.ex])); preview(); }
  const k = Object.keys(d)[0], v = d[k], foc = !e.detail; ui(); draw();
  if (foc) $('pick').querySelector(`[data-${k}="${v}"]`)?.focus({ preventScroll: true });
};
$('pick').onchange = e => { if (e.target.id !== 'say') return; setOpt('says', { ...opt.says, [opt.ex]: e.target.value }); preview(); ui(); draw(); };
// 음역: 건반 위의 두 손잡이를 끈다
const RW = [...Array(HI - LO + 1).keys()].map(i => LO + i).filter(m => !isBlack(m)), rx = m => 100 * (isBlack(m) ? RW.indexOf(m - 1) + 1 : RW.indexOf(m) + .5) / RW.length;
function pianoSvg(lo, hi, handles) {
  const w = 100 / RW.length;
  return `<rect x="0" y="${handles ? 26 : 0}" width="100%" height="48" fill="${C.pgap}"/>` + RW.map((m, i) => `<rect x="${(i * w).toFixed(2)}%" y="${handles ? 26 : 0}" width="${(w - .18).toFixed(2)}%" height="48" fill="${m >= lo && m <= hi ? C.pin : C.pout}"/>`).join('') + RW.filter(m => isBlack(m + 1) && m < HI).map(m => `<rect x="${(rx(m + 1) - w * .3).toFixed(2)}%" y="${handles ? 26 : 0}" width="${(w * .6).toFixed(2)}%" height="29" fill="${C.pblk}"/>`).join('')
    + (handles ? [['lo', lo], ['hi', hi]].map(([k, m]) => `<g tabindex="0" role="slider" data-h="${k}" aria-label="${k === 'lo' ? '최저음' : '최고음'}" aria-valuemin="${LO}" aria-valuemax="${HI}" aria-valuenow="${m}" aria-valuetext="${name(m)}"><rect x="${rx(m).toFixed(2)}%" y="20" width="4" height="58" transform="translate(-2 0)" fill="${C.ink}" stroke="${C.stage}" stroke-width="2" paint-order="stroke"/><text x="${clamp(rx(m), 3, 97).toFixed(2)}%" y="13" text-anchor="middle" fill="${C.ink}" font-size="15" font-weight="700">${name(m)}</text></g>`).join('') : '');
}
function rangeUI() {
  const s = $('rng'); s.innerHTML = pianoSvg(opt.eLo, opt.eHi, true);
  const set = (k, m) => { const v = k === 'lo' ? clamp(m, LO, opt.eHi - 7) : clamp(m, opt.eLo + 7, HI), o = k === 'lo' ? 'eLo' : 'eHi'; if (opt[o] === v) return; setOpt(o, v); center = (opt.eLo + opt.eHi) / 2; s.innerHTML = pianoSvg(opt.eLo, opt.eHi, true); document.querySelectorAll('.chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.rg === `${opt.eLo},${opt.eHi}`)); draw(); };
  const at = e => { const r = s.getBoundingClientRect(), p = (e.clientX - r.x) / r.width * 100; let bst = LO; for (let m = LO; m <= HI; m++) if (Math.abs(rx(m) - p) < Math.abs(rx(bst) - p)) bst = m; return bst; };
  s.onpointerdown = e => { s.setPointerCapture(e.pointerId); const m = at(e), k = Math.abs(m - opt.eLo) <= Math.abs(m - opt.eHi) ? 'lo' : 'hi'; set(k, m); s.onpointermove = e => set(k, at(e)); };
  s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; };
  s.onkeydown = e => { const k = e.target.dataset?.h, d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!k || !d) return; e.preventDefault(); e.stopPropagation(); set(k, (k === 'lo' ? opt.eLo : opt.eHi) + d); s.querySelector(`[data-h=${k}]`).focus(); };
}
