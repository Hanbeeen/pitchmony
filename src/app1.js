const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ic = n => `<svg class="i"><use href="#i-${n}"/></svg>`;
const KO = ['도','도#','레','레#','미','파','파#','솔','솔#','라','라#','시'], EN = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const LO = 36, HI = 84, KEEP = 600, LAG = .045; // KEEP: 그래프를 남겨 두는 시간(초), LAG: 분석 구간의 중심이 현재보다 늦은 만큼

// ---- 저장 ----
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('pitch2.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('pitch2.' + k, JSON.stringify(v)); } catch {} }
};
const EQ0 = [[160, -3], [450, -4], [3200, 5], [9500, 5]]; // EQ의 기본 모양: [주파수, dB]
const opt = { naming: 'en', tol: 25, a4: 440, sens: 80, mic: '', ex: 0, says: {}, root: 'auto', pas: '', bpm: 70, reps: 5, dir: 1, vr: 4, guide: false, rec: false, nr: false, nrAmt: 60, eKind: 'mix', eLo: 48, eHi: 64, eLen: 4, eBpm: 80, eShow: false, monVol: 80, rvType: 'plate', rvAmt: 70, snd: 'mon', echo: 40, eq: true, eqB: EQ0, comp: 50, last: {}, mrVol: 80, sync: null, playVol: 80, hear: 'fx', harm: true, theme: 'dark' };
{ const old = store.get('opt', {}); if ([3, 9].includes(old.ex)) old.ex = 8; if (!old.v3) for (const k of ['gate', 'nr', 'tol', 'rvAmt']) delete old[k]; if (!old.v6) for (const k of ['gate', 'monVol']) delete old[k]; if (!old.v8) delete old.naming; if (!old.v9 && old.bpm === 90) delete old.bpm; if (!old.v11) for (const k of ['monVol', 'rvAmt', 'sens']) delete old[k]; if (old.eq === false && old.comp === undefined) old.comp = 0; if (!old.v12 && old.vr === 6) delete old.vr; Object.assign(opt, old, { v3: true, v6: true, v8: true, v9: true, v11: true, v12: true }); } // 예전 버전에서 기본값이나 뜻이 바뀐 것은 새 기본값으로 시작한다
const setOpt = (k, v) => { opt[k] = v; store.set('opt', opt); };
let hist = store.get('hist', []), range = store.get('range', null);

// ---- 상태 ----
let mode = 'free', phase = 'ready', run = false; // phase: 연습 모드의 ready → run → done
let ctx = null, stream = null, micNodes = [], an, fft, buf, fbuf, busy = false, muteUntil = 0;
const sess = {}, now = { m: null, n: null, v: 0, off: 0, h: null, hk: null, F: [], sd: 0, p: null, firm: null, ring: 0, lv: 0, vb: null };
const last = { m: null, n: null, off: 0, v: 0, h: null, hk: null, x: null }; // 마지막으로 낸 소리. 조용해져도 화면에 계속 남는다
let S = null, viewT = 0, center = 55, rows = 0, recent = [], heard = null, disp = null, top_ = -50, hover = null, target = null, shots = [], shotId = 0, tint = null, tintH = null;
let rec = null; // 녹음 중: { from, pcm: [] }
const judge = makeJudge();

const newSess = kind => ({ kind, t0: 0, len: 0, first: 0, samples: [], spec: [], pcm: [], notes: [], cues: [], oscs: [], url: null });
const ticking = () => live() || !!meas && !!stream && ctx.state === 'running'; // 소음은 결과나 녹음을 보고 있을 때도 잴 수 있다
const timed = () => mode === 'train' || mode === 'ear', live = () => !!stream && ctx.state === 'running' && (run || timed() && phase === 'ready'), review = () => !!S && !run && !(timed() && phase === 'ready') && S.samples.length > 0;
const syl = m => (opt.naming === 'en' ? EN : KO)[(m % 12 + 12) % 12], name = m => opt.naming === 'oct' ? `${Math.floor(m / 12) - 3}옥 ${syl(m)}` : syl(m) + (Math.floor(m / 12) - 1); // oct: C4 = 2옥 도, A4 = 2옥 라, C5 = 3옥 도
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mean = a => a.length ? avg(a) : 0;
// ---- 색 ----
// 발성은 흉성은 산호색, 두성은 파랑이고 둘이 고르게 섞인 자리가 가장 밝은 금색이다. h는 두성의 몫(0 흉성 ~ 1 두성), HE는 이름이 바뀌는 자리
// 음정은 맞음이 초록, 벗어남(off)이 살구색이다. 높음과 낮음을 나눠 칠하는 그림에서는 밝은 살구색(hi)과 짙은 살구색(lo)을 쓴다. oct: 음 이름의 색. 0옥부터 4옥까지, 낮은 옥타브는 따뜻하게 높은 옥타브는 차갑게 조금씩만 다르다. ramp: [두성의 몫, r, g, b]. over: 색 위에 얹는 글자, mix: 띠와 막대에 칠하는 믹스의 금색(흰 글자가 읽히게 밝은 화면에서는 더 짙다)
const THEME = {
  dark: { bg: '#0e0f11', stage: '#17181b', ink: '#f4f3ef', inv: '#141518', muted: '#a4a7ae', dim: '#7f838b', none: [139, 143, 152], faint: '#1f2124', line: '#292b30', strong: '#43464d', ok: '#8edca9', off: '#f9b786', hi: '#f9b786', lo: '#d37c4c', oct: ['#ffd3c2', '#f4e7c6', '#f4f3ef', '#c8ebfa', '#ced5fc'], rec: '#ff5a5f',
    key: '#d6d5d0', keyl: '#a3a29d', keyon: '#fff', keyb: '#1d1e21', keyt: '#4a4b50', pin: '#f4f3ef', pout: '#4a4c52', pgap: 'none', pblk: '#131416', note: '#3b3e45', nOk: '#4a4d55', nHi: '#875f3f', nLo: '#643c27', nNo: '#2e3036', sing: '#282b31', hear: '#1d1f22', hide: '#383c44', hideOn: '#5a5f6a', strip: '#121316', tag: '#3b3e45', tip: '#2d3036', edge: [255, .55], fill: [.62, .1],
    kedge: '#d6d5d0', txt: 1, over: '#141518', mix: '#f7d269', hc: ['#e6625d', '#f6a75d', '#9ad3e6', '#6290e7'], ramp: [[.14, 230, 98, 93], [.32, 244, 151, 91], [.46, 249, 207, 98], [.55, 245, 213, 113], [.66, 143, 210, 240], [.86, 98, 144, 231]] },
  light: { bg: '#e9e9e5', stage: '#fbfbf9', ink: '#1b1c1f', inv: '#fbfbf9', muted: '#5b5e65', dim: '#6f727a', none: [134, 138, 146], faint: '#f0f0ec', line: '#e4e4df', strong: '#bfc0bd', ok: '#1f7c4b', off: '#ac571d', hi: '#c36d27', lo: '#873c14', oct: ['#5c2a17', '#4c3709', '#1b1c1f', '#0f3d53', '#2c306a'], rec: '#c9343c',
    key: '#ffffff', keyl: '#d3d3cd', keyon: '#d9dbe0', keyb: '#3c3e44', keyt: '#6f727a', pin: '#ffffff', pout: '#dcdcd6', pgap: '#a9aaa6', pblk: '#3c3e44', note: '#d6d7d3', nOk: '#d6d7d3', nHi: '#f0d1b7', nLo: '#e2ae8e', nNo: '#e9e9e5', sing: '#edede8', hear: '#f5f5f2', hide: '#dcdcd6', hideOn: '#b9bab7', strip: '#f1f1ed', tag: '#d6d7d3', tip: '#e4e4df', edge: [0, .18], fill: [.5, .08],
    kedge: '#d3d3cd', txt: .8, over: '#fff', mix: '#a86b16', hc: ['#bb443d', '#cf772f', '#6393ae', '#3153a0'], ramp: [[.14, 187, 68, 61], [.32, 203, 107, 52], [.46, 215, 148, 26], [.55, 210, 153, 34], [.66, 85, 145, 183], [.86, 49, 83, 160]] },
};
const C = {}, HC = [], ZC = [], RGB = [], TXT = [], HN = ['흉성', '헤비 믹스', '라이트 믹스', '두성'], HE = [.3, .5, .7], none = h => h === null || h === undefined;
const headK = h => HE.filter(e => h >= e).length, headCol = h => none(h) ? `rgb(${C.none})` : HC[headK(h)];
const rgbOf = h => { if (none(h)) return C.none; const R = C.ramp, i = R.findIndex(p => h < p[0]); if (i < 1) return R[i ? R.length - 1 : 0].slice(1); const a = R[i - 1], b = R[i], k = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => Math.round(a[j] + (b[j] - a[j]) * k)); };
const hCol = h => none(h) ? `rgb(${C.none})` : RGB[Math.round(clamp(h, 0, 1) * 40)], hTxt = h => none(h) ? hCol(h) : TXT[Math.round(clamp(h, 0, 1) * 40)], ratio = h => { const f = Math.round(clamp(h, .01, .99) * 100); return [100 - f, f]; };
const sysLight = matchMedia('(prefers-color-scheme: light)');
function theme() {
  const t = opt.theme === 'auto' ? sysLight.matches ? 'light' : 'dark' : opt.theme; Object.assign(C, THEME[t]); C.hc.forEach((c, i) => HC[i] = c); [C.hc[0], C.mix, C.hc[3]].forEach((c, i) => ZC[i] = c); for (let i = 0; i < 41; i++) { const c = rgbOf(i / 40); RGB[i] = `rgb(${c})`; TXT[i] = `rgb(${c.map(v => Math.round(v * C.txt))})`; }
  document.documentElement.dataset.theme = t; document.querySelector('meta[name=theme-color]').content = C.bg;
}
theme();
// 알림: PC는 맨 윗줄의 메뉴와 마이크 사이 빈자리, 휴대폰은 화면 맨 위에 뜬다. 창이 열려 있으면 그 창에 넣어야 버튼을 누를 수 있다
let toastT;
const toastOff = () => { $('toast').hidden = true; };
function toast(t, ms = 6000, act) { // act: [버튼 글자, 할 일]
  $('toastT').textContent = t; const b = $('toastA'); b.hidden = !act; if (act) { b.textContent = act[0]; b.onclick = () => { toastOff(); act[1](); }; } $('toast').hidden = false; toastAt(); clearTimeout(toastT); toastT = setTimeout(toastOff, ms); }
function toastAt() {
  const e = $('toast'); if (e.hidden) return; const d = document.querySelector('dialog[open]'), host = d || document.body; if (e.parentNode !== host) host.append(e); d?.getAnimations().forEach(a => a.animationName && a.finish()); // 창이 움직이는 동안에는 알림의 자리가 창을 따라 밀리므로 창을 먼저 제자리에 둔다
  const put_ = (x, y, w, fix) => { e.style.cssText = `left:0;top:${y};max-width:${w}px;${fix ? `width:${w}px` : 'width:max-content'}`; const W = e.offsetWidth; e.style.left = clamp(x - W / 2, 8, Math.max(8, innerWidth - W - 8)) + 'px'; };
  if (innerWidth <= 900 || innerHeight <= 480) { // 눕힌 휴대폰에서는 옆에 열린 창이나 닫기 버튼을 가리지 않게 남은 왼쪽에, "뒤로"가 맨 위에 있으면 그 오른쪽에 띄운다
    const s = !d && [$('snd'), $('reg')].find(x => x.classList.contains('open') && getComputedStyle(x).position === 'fixed'), c = d?.querySelector('[data-close]')?.getBoundingClientRect(), R = s && s.offsetLeft > 240 ? s.offsetLeft : c && c.top < 56 && innerHeight <= 480 ? c.left : innerWidth;
    const k = !d && !s && [...document.querySelectorAll('.bk')].map(q => q.getBoundingClientRect()).find(q => q.width && q.top < 44), L = k ? k.right : 0; put_((L + R) / 2, 'calc(var(--sat) + 3px)', Math.min(480, R - L - 16), true); return;
  }
  const a = document.querySelector('#nav [data-mode=song]').getBoundingClientRect(), b = [...document.querySelectorAll('#nav .t')].find(x => x.getClientRects().length).getBoundingClientRect(), x = (a.right + b.left) / 2, mid = (a.top + a.bottom) / 2;
  put_(x, '0', Math.max(200, b.left - a.right - 24)); if (e.offsetHeight > 44) put_(x, '0', 560); // 두 줄로도 빈자리에 안 들어가면 메뉴 바로 아래에 띄운다
  const low = e.offsetWidth > b.left - a.right - 16; e.style.top = Math.round(low ? a.bottom + 4 : mid - e.offsetHeight / 2) + 'px';
}
{ let y = null; $('toast').addEventListener('touchstart', e => y = e.touches[0].clientY, { passive: true }); $('toast').addEventListener('touchmove', e => { if (y !== null && y - e.touches[0].clientY > 14) { y = null; toastOff(); } }, { passive: true }); } // 휴대폰에서는 위로 밀어도 닫힌다
addEventListener('resize', toastAt);

// ---- 소리 내기 ----
function audio() {
  if (!ctx) {
    // 소리 장치가 받아 주는 가장 짧은 묶음으로 연다. 묶음 하나를 한 번에 계산하면(renderSizeHint) 자투리를 쌓아 두지 않아서 4ms쯤 더 빨리 나온다
    const make = o => new AudioContext({ latencyHint: /Android|iP(hone|ad|od)/.test(navigator.userAgent) || store.get('calm', false) ? 'interactive' : 0, ...o }); ctx = make();
    const sr = ctx.sampleRate > 50000 ? 48000 : ctx.sampleRate, q = Math.round(ctx.baseLatency * sr), fit = 'renderQuantumSize' in ctx && q > 128 && q <= 1024; // 96kHz 장치에서는 계산만 두 배로 든다
    if (fit || sr !== ctx.sampleRate) { ctx.close(); ctx = make({ sampleRate: sr, ...(fit ? { renderSizeHint: q } : {}) }); }
    ctx.onstatechange = () => { if (ctx.state === 'running') loop(); else setTimeout(wakeUp, 300); ui(); };
  }
  if (ctx.state !== 'running') ctx.resume();
  loadPiano();
  return ctx;
}
// 전화나 다른 앱 때문에 소리 장치가 멈추면 돌아올 때까지 계속 다시 켠다. 멈춘 동안은 녹음 시간도 멈춘다
let asleepN = 0;
function wakeUp() { if (stream && ctx.state !== 'running' && document.visibilityState === 'visible') { ctx.resume().catch(() => {}); if (++asleepN === 3 && rec) toast('녹음이 잠깐 멈췄습니다.', 60000, ['계속 녹음', audio]); } else if (asleepN) { if (asleepN > 2 && rec) toast('계속 녹음합니다.', 2500); asleepN = 0; } }
setInterval(wakeUp, 1000);
// 피아노: 실제 그랜드 피아노(Yamaha C5) 녹음. 세 반음마다 하나씩 있는 소리를 가장 가까운 음으로 조금만 옮겨 쓴다
const PN = ['C', 'Ds', 'Fs', 'A'], keys_ = new Map();
let pianoP = null, bus = null;
function loadPiano() {
  return pianoP ||= Promise.all(Array.from({ length: 17 }, async (_, i) => {
    const m = 36 + i * 3, r = await fetch(`piano/${PN[i % 4]}${2 + Math.floor(i / 4)}.mp3`); if (!r.ok) throw 0;
    const b = await ctx.decodeAudioData(await r.arrayBuffer()), d = b.getChannelData(0), d2 = b.getChannelData(b.numberOfChannels - 1); let pk = 0, k = 0;
    for (let j = 0; j < Math.min(d.length, b.sampleRate); j++) pk = Math.max(pk, Math.abs(d[j]), Math.abs(d2[j])); // 왼쪽과 오른쪽 중 큰 쪽에 맞춰야 소리가 찌그러지지 않는다
    while (k < d.length && Math.abs(d[k]) < pk * .02) k++;
    const n = Math.floor(b.sampleRate * .5); let e = 0; for (let j = k; j < k + n && j < d.length; j++) e += d[j] ** 2; // 음마다 크기를 고르게 맞춘다
    keys_.set(m, { b, at: Math.max(0, k / b.sampleRate - .003), g: Math.min(.7 / (pk || 1), .12 / (Math.sqrt(e / n) || 1)) }); // mp3 앞에 붙는 빈 시간을 건너뛴다
  })).catch(() => { if (!keys_.size) pianoP = null; });
}
const pianoReady = () => Promise.race([loadPiano(), new Promise(r => setTimeout(r, 4000))]);
function output() { // 들려주는 피아노: 작은 방의 울림을 조금 섞는다
  if (bus) return bus;
  bus = ctx.createGain(); bus.connect(ctx.destination);
  const v = ctx.createConvolver(), wet = ctx.createGain(); v.normalize = false; v.buffer = irBuffer(ctx, 'piano'); wet.gain.value = .12;
  bus.connect(v).connect(wet).connect(ctx.destination);
  return bus;
}
const synth_ = new Map();
function key(m, at, len, list, vol = .8, out = output()) { // 건반 하나
  const f = midiToHz(m, opt.a4), v = ctx.createGain(), o = ctx.createBufferSource(), near = 36 + 3 * clamp(Math.round((m - 36) / 3), 0, 16), s = keys_.get(near); let g = vol;
  if (s) { o.buffer = s.b; o.playbackRate.value = f / midiToHz(near); g *= s.g; o.start(at, s.at); }
  else { // 파일로 직접 열어 녹음을 못 읽을 때만 계산한 소리를 쓴다
    const k = f.toFixed(2); if (!synth_.has(k)) { const d = pianoNote(f, ctx.sampleRate), b = ctx.createBuffer(1, d.length, ctx.sampleRate); b.copyToChannel(d, 0); synth_.set(k, b); }
    o.buffer = synth_.get(k); g *= .5; o.start(at);
  }
  v.gain.setValueAtTime(g, at); v.gain.setTargetAtTime(0, at + len - .03, .09); // 건반에서 손을 떼듯 멈춘다
  o.connect(v).connect(out); o.stop(at + len + .7); if (list) list.push(o);
}
function tone(m, at, len, list, m2, vol) {
  if (m2 === undefined) return key(m, at, len, list, vol);
  const d = Math.sign(m2 - m), ns = []; for (let x = m; d > 0 ? x <= m2 : x >= m2; x += d) if ([0, 2, 4, 5, 7, 9, 11].includes(((x - Math.min(m, m2)) % 12 + 12) % 12)) ns.push(x); // 미끄러지는 음은 피아노로 훑어 준다
  ns.forEach((x, i) => key(x, at + len * i / ns.length, len / ns.length + .25, list, .6));
}
async function hear(m) { audio(); await pianoReady(); key(m, ctx.currentTime + .02, 1.3); muteUntil = ctx.currentTime + 1.6; } // 재생음이 마이크로 다시 잡히는 것 방지
const hush = s => { s.oscs.forEach(o => { try { o.stop(); } catch {} }); s.oscs = []; };

// ---- 내 목소리: 이어폰 듣기와 울림 ----
const irCache = {};
function irBuffer(ac, type, skip = 0) { // skip: 울림의 앞에서 덜어 낼 시간(초)
  if (type === 'off') type = 'plate';
  const k = type + ac.sampleRate, all = irCache[k] ||= makeReverb(type, ac.sampleRate), ir = skip ? cutReverb(all, ac.sampleRate, skip) : all, b = ac.createBuffer(2, ir[0].length, ac.sampleRate);
  b.copyToChannel(ir[0], 0); b.copyToChannel(ir[1], 1); return b;
}
let fx = null, demo = null, monIn = null, monOn = false, player = null, howl = null, tapNode = null;
function voice() { // 목소리가 지나가는 길. 이어폰 듣기와 녹음 재생이 함께 쓴다
  if (!fx) { audio(); fx = voiceFx(ctx, irBuffer(ctx, opt.rvType)); fx.out.connect(ctx.destination); worklet(ctx).then(() => { fx.plug(voxNode(ctx, voxOpt(opt))); setFx(); }, () => {}); monIn = ctx.createGain(); monIn.gain.value = 0; monIn.connect(fx.in); setFx(); }
  return fx;
}
const fxHere = () => takeFx() && (playing() || !monOn) ? fxNow() : opt; // 지금 들리는 소리에 입힐 이펙트
function setFx() {
  if (!fx) return; const o = fxHere(), only = hearOnly(), skip = only ? lag : 0; if (o.rvType !== 'off') fx.room(fx.type = o.rvType, Math.min(.1, skip)); // 이펙트만 들을 때는 늦은 만큼 울림과 에코를 앞당긴다
  const c = ctx.currentTime; monIn.gain.setTargetAtTime(monOn && stream && !playing() ? tapNode ? 1 : Math.min(2, volOf(opt.monVol)) : 0, c, .015); tapNode?.port.postMessage({ vol: volOf(opt.monVol) }); fx.mix(wetOf(o), c, only ? echoOf(o.echo) : -1, playing() ? 0 : .08); fx.set({ ...voxOpt(o), skip }); if (demo) demoFx(c);
}
// "효과 들어 보기": 마이크 없이도 이펙트가 어떤지 피아노 세 음으로 들려준다
// 내 목소리와 다른 길을 누를 때마다 새로 만든다. 같은 길을 쓰면 컴프레서가 피아노의 크기에 맞춰져서 내 목소리까지 커진다. 앞서 누른 소리는 멈추므로 겹쳐서 커지지도 않는다
async function rvTest() {
  voice(); await pianoReady(); let v = null; try { await worklet(ctx); v = voxNode(ctx, { ...voxOpt(fxHere()), ref: -16 }); } catch {}
  demoEnd(); const d = demo = voiceFx(ctx, null, v), c = ctx.currentTime + .05; d.vol = ctx.createGain(); d.out.connect(d.vol).connect(fx.sum); demoFx(); muteUntil = c + 2.5;
  [60, 64, 67].forEach((m, i) => { key(m, c + i * .14, .22, null, .8, d.in); if (hearOnly()) key(m, c + i * .14, .22, null, .8, d.pass); });
  d.T = setTimeout(() => { if (demo === d) demoEnd(); }, 9000);
}
function demoFx(t) { // t가 없으면 바로, 있으면 부드럽게 바꾼다
  const o = fxHere(); if (o.rvType !== 'off') demo.room(o.rvType, 0); demo.mix(wetOf(o), t, hearOnly() ? echoOf(o.echo) : -1); demo.set(voxOpt(o));
}
function demoEnd() {
  if (!demo) return; const d = demo; demo = null; clearTimeout(d.T); d.vol.gain.setTargetAtTime(0, ctx.currentTime, .012); setTimeout(d.end, 100);
}
function setMon(on) {
  if (on && !stream) return openMic().then(() => stream && setMon(true));
  monOn = on; if (on) { voice(); howl = howlWatch(); lag = lagNow(); } setFx(); ui();
}
let pure_ = 0;
function loudest() { // 지금 가장 센 높이(Hz). 칸 사이를 보간해서 아주 작은 흔들림도 본다
  const k = ctx.sampleRate / fft.fftSize; let b = Math.round(90 / k); for (let i = b; i * k < 8000; i++) if (fbuf[i] > fbuf[b]) b = i;
  pure_ = 120; for (let i = Math.round(90 / k); i * k < 8000; i++) if (Math.abs(i - b) > Math.max(5, b * .06)) pure_ = Math.min(pure_, fbuf[b] - fbuf[i]); // 다른 소리가 얼마나 작은지
  const [x, y, z] = [fbuf[b - 1], fbuf[b], fbuf[b + 1]], d = x - 2 * y + z; return (b + (d ? (x - z) / (2 * d) : 0)) * k;
}

// ---- 노이즈 제거: 버튼을 눌렀을 때만 3초 동안 재고, 그 뒤로는 저절로 바뀌지 않는다 ----
let noise = store.get('noise', null); // { b: 주파수 화면용(dB), n: 듣기용 세 띠, shape: 녹음용, lv, d }
let meas = null;
const nrOn = () => opt.nr && !!noise;
function sendNr() { tapNode?.port.postMessage({ on: nrOn(), amt: opt.nrAmt / 100, ...(noise ? { n: noise.n } : {}) }); }
async function measure() {
  if (meas) return; if (timed() && run) return toast('연습이 끝난 뒤에 측정해 주세요.'); if (rec) return toast('녹음을 끝낸 뒤에 측정해 주세요.');
  if (!stream && !await micOn()) return; pausePlay();
  meas = { t: ctx.currentTime, b: [], lv: [], pcm: [], voiced: 0, n: null }; tapNode?.port.postMessage({ measure: 3 }); loop(); ui();
}
function measuring(c, lv, f) {
  const k = (c - meas.t) / 3; const left = `조용히 있어 주세요 ${Math.max(1, Math.ceil(3 - 3 * k))}`; put($('nrBtn'), left); if (!$('nrBtn').getClientRects().length) toast(left, 1000); // 소리 설정을 닫아 둔 휴대폰에서도 보이게
  if (k > .1) { meas.b.push(toBands(fbuf, ctx.sampleRate / fft.fftSize)); meas.lv.push(lv); if (f) meas.voiced++; }
  if (k < 1.12) return;
  const M = meas, q = a => a.sort((x, y) => x - y); meas = null; const l = q(M.lv.slice()), spread = l[Math.floor(l.length * .97)] - l[Math.floor(l.length * .2)];
  if (M.voiced > M.lv.length * .5 && l[l.length >> 1] > -45) { ui(); return toast('목소리가 들어갔습니다. 조용히 한 뒤 다시 측정해 주세요.'); } // 일정하게 부르는 목소리를 소음으로 배우면 그 뒤로 음정이 안 잡힌다
  if (spread > 14 || !M.pcm.length || !M.n) { ui(); return toast(M.n ? '다른 소리가 들어갔습니다. 조용할 때 다시 측정해 주세요.' : '소음을 측정하지 못했습니다. 마이크를 껐다 켠 뒤 다시 측정해 주세요.'); }
  const pcm = new Float32Array(M.pcm.length * 2048); M.pcm.forEach((d, i) => pcm.set(d, i * 2048));
  noise = { b: Array.from({ length: BN }, (_, i) => Math.round(q(M.b.map(b => b[i]))[Math.floor(M.b.length * .9)] * 10) / 10), n: M.n, shape: Array.from(noiseShape(pcm), v => +v.toPrecision(3)), lv: l[Math.floor(l.length * .95)], sr: ctx.sampleRate, d: Date.now() };
  store.set('noise', noise); setOpt('nr', true); sendNr();
  if (review() && S.pcm.length) { S.noise = { shape: noise.shape, sr: noise.sr }; S.nr = true; S.clean = null; } // 녹음을 보다가 쟀으면 그 녹음에도 바로 쓴다
  ui(); draw(); toast('주변 소음을 측정했습니다. 이제 이 소음을 제거합니다.', 3500);
}
function clean(b, lv) { // 잰 소음의 세기만큼 뺀다
  if (now.m === null && lv < noise.lv + 2) return b.fill(-120);
  const k = 1 + 4 * opt.nrAmt / 100;
  for (let i = 0; i < BN; i++) { const p = 10 ** (b[i] / 10) - k * 10 ** (noise.b[i] / 10); b[i] = p > 1e-12 ? 10 * Math.log10(p) : -120; }
  return b;
}

// ---- 마이크: 한 번 켜면 끌 때까지 유지한다 (다시 켤 때마다 허용을 묻기 때문) ----
const TAP = document.getElementById('tap').textContent, ready_ = new WeakMap();
function worklet(ac) { // 소리 처리기를 불러온다. blob 주소는 파일로 직접 열었을 때 막힌다
  if (!ready_.has(ac)) ready_.set(ac, (async () => { try { await ac.audioWorklet.addModule('data:text/javascript;charset=utf-8,' + encodeURIComponent(TAP)); } catch { await ac.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }))); } })()); return ready_.get(ac);
}
let wake = null, want = false, losing = false; // want: 사용자가 마이크를 켜 두려고 했는지
const INAPP = /KAKAOTALK|Instagram|FBAN|FBAV|Line\/|NAVER\(inapp/i.test(navigator.userAgent); // 메신저 안의 브라우저는 마이크를 막는 경우가 많다
async function keepAwake() { try { if (stream && document.visibilityState === 'visible') wake = await navigator.wakeLock?.request('screen'); } catch {} }
async function openMic() { // 허용을 기다리는 동안 모드를 바꿨으면 원래 하려던 것은 시작하지 않는다
  const m = mode, ok = await micOn(); if (ok && !timed() && !run && !S?.saved) listen(); return ok && mode === m;
}
async function micOn(quiet) {
  if (stream) { audio(); return true; }
  if (busy) return false;
  if (!navigator.mediaDevices) { toast(INAPP ? '메신저 안에서는 마이크를 쓸 수 없습니다. 다른 브라우저로 열어 주세요.' : '"피치모니 실행"으로 열어야 마이크를 쓸 수 있습니다.', 12000); return false; }
  busy = true;
  try {
    audio();
    const a = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 }, latency: { ideal: 0 } }; // 통화용 보정은 긴 음을 소음으로 여겨 지우고, 음정을 왜곡한다
    if (opt.mic) a.deviceId = { ideal: opt.mic };
    const st = await navigator.mediaDevices.getUserMedia({ audio: a }), src = ctx.createMediaStreamSource(st);
    an = ctx.createAnalyser(); an.fftSize = 4096; buf = new Float32Array(an.fftSize); wide = ctx.createAnalyser(); wide.fftSize = 16384;
    fft = ctx.createAnalyser(); fft.fftSize = 8192; fft.smoothingTimeConstant = 0; fbuf = new Float32Array(fft.frequencyBinCount);
    src.connect(an); src.connect(fft); src.connect(wide); voice(); micNodes = [src]; tapNode = null;
    try {
      await worklet(ctx);
      const tap = tapNode = new AudioWorkletNode(ctx, 'tap', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] });
      tap.port.onmessage = ({ data: d }) => { if (d.n) { if (meas) meas.n = d.n; } else keepPcm(d[0], d[1]); };
      src.connect(tap).connect(monIn); micNodes.push(tap); sendNr(); setFx();
    } catch { src.connect(monIn); toast('이 브라우저에서는 녹음을 쓸 수 없습니다. 그래프는 계속 볼 수 있습니다.'); }
    const tr = st.getAudioTracks()[0]; tr.onended = () => { if (stream === st) lost(); };
    tr.onmute = () => setTimeout(() => { if (stream === st && tr.muted) toast('다른 앱이 마이크를 쓰고 있어서 소리가 들어오지 않습니다.', 60000); }, 1500); tr.onunmute = () => { $('toast').hidden = true; };
    stream = st; want = true; micId = tr.getSettings?.().deviceId; micKey = tr.label || micId || 'mic'; micBad = micState(tr); keepAwake(); listMics();
  } catch (e) {
    if (!quiet) toast(e.name === 'NotAllowedError' ? INAPP ? '메뉴에서 "다른 브라우저로 열기"를 누른 뒤 마이크를 허용해 주세요.' : '마이크가 막혀 있습니다. 주소창 왼쪽 아이콘을 눌러 마이크를 허용해 주세요.' : e.name === 'NotFoundError' ? '마이크를 찾지 못했습니다. 연결한 뒤 다시 눌러 주세요.' : e.name === 'NotReadableError' ? '다른 앱이 마이크를 쓰고 있습니다. 그 앱을 닫고 다시 눌러 주세요.' : '마이크를 켜지 못했습니다. 새로고침한 뒤 다시 눌러 주세요.', 12000);
  }
  busy = false; loop(); ui();
  return !!stream;
}
let micId, again = false; // again: 끊기기 전에 화면이 흐르고 있었는지
async function lost() { // 이어폰을 바꾸거나 장치가 잠깐 사라지면 알아서 다시 잇는다. 못 이어도 장치가 돌아오면 다시 해 본다
  if (losing) return; losing = true;
  const mon = monOn, id = micId, was = !!rec; if (stream) { again = run && !timed() && (!rec || mode === 'song'); micOff(); want = true; toast(was ? '마이크가 바뀌어서 여기까지 녹음했습니다.' : '마이크가 바뀌었습니다. 다시 연결하는 중입니다.', 8000); }
  for (let i = 1; i < 5 && want && !stream; i++) { await new Promise(r => setTimeout(r, 400 * i)); if (stream || !want) break; await micOn(true); }
  losing = false; if (!want) return;
  if (!stream) return toast('마이크 연결이 끊어졌습니다. 다시 연결하면 계속됩니다.', 60000);
  if (again && !timed() && !run && !S?.saved) listen(); again = false;
  if (mon) micId === id ? setMon(true) : toast('소리 장치가 바뀌어서 "내 소리 듣기"를 껐습니다.', 9000); else if (!was) toast('마이크를 다시 연결했습니다.', 2500);
}
function micOff() {
  want = false; if (!stream) return;
  meas = null; if (rec) recStop(); if (run) timed() ? finish() : freeze();
  const st = stream; stream = null; st.getTracks().forEach(t => t.stop()); micNodes.forEach(n => n.disconnect()); micNodes = []; tapNode = null;
  monOn = false; wake?.release().catch(() => {}); wake = null; Object.assign(now, { m: null, h: null, F: [], lv: 0 });
  setFx(); ui(); draw();
}
async function listMics() {
  try {
    const all = await navigator.mediaDevices.enumerateDevices(), o = all.filter(x => x.kind === 'audiooutput'), d = all.filter(x => x.kind === 'audioinput' && x.deviceId && x.deviceId !== 'default' && x.label);
    $('micSel').length = 1; d.forEach(x => $('micSel').add(new Option(x.label, x.deviceId))); $('micSel').value = d.some(x => x.deviceId === opt.mic) ? opt.mic : '';
    const n = (o.find(x => x.deviceId === 'default') || o[0])?.label || ''; if (n !== outName) { outName = n; ui(); } // 이름으로 블루투스 이어폰을 알아본다
  } catch {}
}

// ---- 실시간 처리 ----
// 탭이 가려지면 requestAnimationFrame이 멈추므로 Worker 타이머로도 함께 돌린다
let muted_ = false, db_ = -120, ticker = null, raf = 0, lastC = 0, tickN = 0, lastFc = -9, lastF = null;
try {
  ticker = new Worker(URL.createObjectURL(new Blob(['let i;onmessage=e=>{clearInterval(i);if(e.data)i=setInterval(()=>postMessage(0),16)}'])));
  ticker.onmessage = () => { if (ticking()) tick(); }; ticker.onerror = () => { ticker = null; };
} catch {}
function loop() { cancelAnimationFrame(raf); const on = ticking() || playing(); ticker?.postMessage(ticking() ? 1 : 0); if (!on) return; raf = requestAnimationFrame(loop2); }
function loop2() { if (ticking()) tick(); else if (playing()) { viewAt(player.currentTime + S.first); songSync(); } else return; raf = requestAnimationFrame(loop2); }
const gateDb = () => -40 - opt.sens * .45; // 감도를 올릴수록 더 작은 소리까지 듣는다: 0%는 -40dB, 50%는 -62.5dB, 100%는 -85dB
function tick() {
  const c = ctx.currentTime, dt = Math.min(.1, c - lastC);
  if (c - lastC < .012) return;
  lastC = c; tickN++;
  an.getFloatTimeDomainData(buf); fft.getFloatFrequencyData(fbuf);
  const lv = 20 * Math.log10(rms(buf, buf.length >> 1) || 1e-6);
  db_ = lv; now.lv += (clamp((lv + 65) / 55, 0, 1) - now.lv) * .3;
  if (monOn && !playing() && howl(lv, loudest(), c)) { setMon(false); toast('스피커로는 삐 소리가 나서 "내 소리 듣기"를 껐습니다.', 12000); }
  const t = run ? c - S.t0 : 0, muted = !monOn && (c < muteUntil || run && S.cues.some(q => t >= q.t0 && t < q.t1 + .1));
  muted_ = muted;
  // 방금까지 부르던 음은 조금 작아지거나 흐려져도 이어서 본다. 0.12초보다 짧은 틈은 끊긴 것으로 치지 않는다
  const near = c - lastFc < .2 ? lastF : null; let f = muted ? null : pitch.find(buf, ctx.sampleRate, 10 ** ((Math.max(gateDb(), nrOn() ? noise.lv + 3 : -99) - (near ? 5 : 0)) / 20), near);
  if (f) { if (!near) recent = []; lastF = f; lastFc = c; recent.push(hzToMidi(f, opt.a4)); if (recent.length > 3) recent.shift(); now.m = median(recent); } // 중앙값으로 순간 튐 제거
  else if (muted || c - lastFc > .12) { recent = []; now.m = null; }
  if (meas) measuring(c, lv, f);
  spectrum(c, dt, f, lv);
  const note = run && timed() ? S.notes.find(n => t - LAG >= n.t0 && t - LAG < n.t1) : null, hidden = note && S.kind === 'ear' && !shown(note);
  const nr = nearest(c, now.m), aim = note && !hidden ? noteAt(note, t - LAG) : !timed() && target !== null ? target : nr;
  const mute_ = hidden || run && S.kind === 'ear' && !note;
  const j = judge(c, now.m, aim, opt.tol * (note?.m2 === undefined ? 1 : 2), note && !hidden ? note : aim === nr ? 'n' + nr : aim);
  if (j && live()) { now.v = mute_ ? 9 : j.v; // 9: 정답을 숨긴 동안에는 맞았는지 말하지 않는다
     now.off = j.off; now.ref = aim; Object.assign(last, { m: now.m, n: nr, off: j.off, v: now.v, ref: aim }); if (now.h !== null) { last.h = now.h; last.hk = now.hk; last.x = { F: now.F, sd: now.sd, p: now.p, firm: now.firm, ring: now.ring, vw: now.vw, vb: now.vb }; } }
  if (run) {
    S.len = t; const z = S.samples[S.samples.length - 1];
    if (now.m === null ? !z || z.m !== null : f) mend(now.m); if (now.m === null ? !z || z.m !== null : f) S.samples.push({ t: t - LAG, m: now.m, n: nr, v: now.v, h: now.h, lv });
    const l = S.spec[S.spec.length - 1];
    if (!l || t - l.t >= (now.m === null ? .2 : .05)) S.spec.push({ t, b: Uint8Array.from(disp, v => clamp((v + 120) * 2, 0, 255)), m: now.m, h: now.h, F: now.F, sd: now.sd, p: now.p, firm: now.firm, ring: now.ring, vw: now.vw && Uint8Array.from(now.vw, v => v * 255), top: top_, vb: now.vb && [now.vb.r, now.vb.e] });
    if (S.len - S.first > KEEP + 10 && !rec && !timed()) { S.first = S.len - KEEP; const k = S.first; S.samples.splice(0, lower(S.samples, k)); S.spec.splice(0, lower(S.spec, k)); }
    viewT = S.len; if (timed()) step(viewT, dt);
    if (rec) { songMark(t - rec.from, c); if (c - rec.shown > .25) { rec.shown = c; recTime(); } if (c - rec.kept > 10) flushRec(); if (t - rec.from > KEEP) { recStop(); toast('녹음은 한 번에 10분까지입니다. 여기까지 저장했습니다.'); } }
  }
  if (live() && !timed() && now.m !== null && Math.abs(now.m - center) > rowsNow() / 2 - 3.5) center += (now.m - center) * Math.min(1, dt * 5);
  if (tickN % 3 === 0) readout();
  if (document.visibilityState === 'visible' || pip) draw();
}
let nearQ = [];
function nearest(c, m) { // 비브라토에 음 이름이 흔들리지 않게 최근 0.2초의 평균으로 고른다
  if (m === null) { nearQ = []; return now.n = null; }
  if (nearQ.length && Math.abs(m - avg(nearQ.map(x => x[1]))) > .9) nearQ = [];
  nearQ.push([c, m]); while (nearQ[0][0] < c - .2) nearQ.shift();
  const a = avg(nearQ.map(x => x[1])); if (now.n === null || Math.abs(a - now.n) > .6) now.n = Math.round(a);
  return now.n;
}
function keepPcm(c, d) { if (meas && c > meas.t + .3 && c < meas.t + 3.6) meas.pcm.push(d); if (rec) rec.pcm.push({ t: c - S.t0 - rec.from, d: Int16Array.from(d, v => clamp(v, -1, 1) * 32767) }); }
function spectrum(c, dt, f, lv) {
  const bw = ctx.sampleRate / fft.fftSize; let b = toBands(fbuf, bw); if (nrOn() && !meas) b = clean(b, lv);
  if (!disp) disp = b.slice();
  for (let i = 0; i < BN; i++) disp[i] += (b[i] - disp[i]) * Math.min(1, dt * (b[i] > disp[i] ? 30 : 8)); // 빠르게 오르고 천천히 내려간다
  let mx = -120; for (const v of disp) if (v > mx) mx = v;
  top_ = Math.max(mx, top_ - 3 * dt, -50); // 마이크 크기가 달라도 그래프가 화면을 채우게 기준을 따라 움직인다. 소음이 화면을 채울 만큼은 내려가지 않는다
  const h1 = now.m === null ? null : now.h ?? last.h; tintH = none(h1) ? null : tintH === null ? h1 : tintH + (h1 - tintH) * Math.min(1, dt * 12); const col = rgbOf(tintH); tint = tint ? tint.map((v, i) => v + (col[i] - v) * Math.min(1, dt * 12)) : col;
  if (now.m === null) { Object.assign(now, { h: null, hk: null, mx: null, vw: null, F: [], p: null, firm: null, ring: 0, vb: null }); hq = null; trace.push(wbuf, null, 0, c); if (!muted_ && (buf[0] || buf[99])) { quiet += dt; floor_ = lv < floor_ ? lv : Math.min(lv, floor_ + 3 * dt); if (lv > floor_ + 9) return; if (quiet > .4 && tickN % 5 === 0) pitch.learn(buf); if (quiet > .4 && tickN % 5 === 0) amb = amb ? amb.map((v, i) => v + (Math.max(-160, fbuf[i]) - v) * .15) : Float32Array.from(fbuf, v => Math.max(-160, v)); } return; } // 조용할 때의 방 소리를 알아 두면 숨소리와 가려낼 수 있다
  quiet = 0;
  if (!f) return;
  if (pitch.trill) { Object.assign(now, { h: null, hk: null, vw: null, F: [], p: null, firm: null, ring: 0, vb: null }); hq = null; return; } // 립트릴은 입술이 소리를 끊으므로 흉성·두성과 모음을 재지 않는다
  if (!pitch.shaky && (tickN % 3 === 0 || !hq)) hearVoice(bw, f, c);
  heard = { b: disp.slice(), top: top_, m: now.m, h: now.h ?? last.h };
}
// 발성 신경망(vnet.js)은 따로 돌려서 화면이 끊기지 않게 한다. 돌릴 수 없으면 null이고, 그때는 register.js의 판정을 쓴다. 첫 답은 이미 0.08초 넘게 들은 것이라 바로 보여 준다
let vnet = null, vnetN = 0; // vnet: { w: Worker, on: 답을 기다리는 중, n: 지금 부르는 소리의 번호, p: 마지막 답, t: 보낸 소리의 끝 }
try {
  const w = new Worker(URL.createObjectURL(new Blob([document.getElementById('vnet').textContent]))); vnet = { w, on: false, n: 0, p: null, t: 0 };
  w.onmessage = ({ data: d }) => { vnet.on = false; if (d.n === vnet.n) vnet.p = d.p; }; w.onerror = () => { vnet = null; };
} catch {}
function vnetSend(c, sr) { // wbuf의 끝에서 아직 보내지 않은 만큼만 보낸다
  if (hq.id !== vnet.n) Object.assign(vnet, { n: hq.id, p: null, t: 0 }); if (vnet.on) return;
  const n = Math.min(wbuf.length, Math.ceil((Math.min(c - vnet.t, c - hq.t0) + .09) * sr)), x = wbuf.slice(-n); vnet.on = true; vnet.t = c; vnet.w.postMessage({ x, sr, t: c, from: hq.t0, n: hq.id }, [x.buffer]);
}
let hq = null, amb = null, quiet = 0, floor_ = -30, // floor_: 요즘 가장 조용한 크기. 이보다 훨씬 큰 소리는 못 알아들은 목소리일 수 있으므로 방 소리로 외우지 않는다
  slip = null, wide = null; const pitch = pitchFinder(), straighten = straightener(), wbuf = new Float32Array(16384), trace = tracer();
// 부르던 음에서 한 옥타브만 잠깐(0.2초 안) 벗어났다가 돌아오면 잘못 읽은 것이므로, 이미 그은 선도 이어지게 고친다
function mend(m) {
  const a = S.samples, p = a[a.length - 1]; if (m === null || !p || p.m === null) { slip = null; return; }
  if (slip && (p.t - slip.t > .2 || a[slip.i - 1] !== slip.p)) slip = null;
  if (slip && Math.abs(m - slip.p.m) < 1.2) { for (let i = slip.i; i < a.length; i++) if (a[i].m !== null) { a[i].m -= slip.d; a[i].n -= slip.d; a[i].v = slip.p.v; } slip = null; }
  else if (!slip && Math.abs(Math.abs(m - p.m) - 12) < 1.2) slip = { t: p.t, i: a.length, p, d: Math.sign(m - p.m) * 12 };
}
function hearVoice(bw, f, c) { // 흉성↔믹스↔두성과 포먼트. 고르게 해서 떨리지 않게 한다
  const dt = hq ? Math.min(.2, c - hq.t) : .05, k = T => 1 - Math.exp(-dt / T); hq ||= { n: 0, w: 0, wp: 0, pr: [0, 0, 0], wf: 0, pf: [0, 0, 0], c: 0, on: false, mem: {}, id: ++vnetN, t0: c - .05 }; hq.t = c;
  const ref = cal ? null : vref(), room = ref && !ref.nr ? null : amb; wide.getFloatTimeDomainData(wbuf); hearVib(f, c); if (vnet) vnetSend(c, ctx.sampleRate); const st = straighten(wbuf, f, ctx.sampleRate), still = st && { db: minusRoom(st.db, room), f: st.f }; // 예전에 맞춘 기준은 방 소리를 빼지 않고 잰 것이라 그대로 견준다
  const r = analyzeVoice({ db: minusRoom(fbuf, room), binHz: bw, pcm: buf, sr: ctx.sampleRate, f0: f, amb, mem: hq.mem, dt, ref, still }), to = (a, b, T) => b === null ? a : a === null || a === undefined ? b : a + (b - a) * k(T);
  now.F = r.F.map((x, i) => x === null && i < 2 ? now.F[i] ?? null : x === null ? null : to(now.F[i], x, .15)); now.sd = to(now.sd, r.sd[0], .2); now.p = now.F[0] ? Math.log2(now.F[0] / f) : null;
  now.ring = to(now.ring, r.head === null ? null : r.ring, .3); now.firm = to(now.firm, r.firm, .3);
  now.vw = r.vw && hzToMidi(f, 440) < 70.5 ? now.vw ? r.vw.map((v, i) => now.vw[i] + (v - now.vw[i]) * k(.15)) : r.vw : null; // 라♯4보다 높으면 배음이 성겨서 모음을 가릴 수 없다
  if (vnet) { if (!vnet.p) { now.h = now.hk = null; if (cal && r.pr) calAdd(null, dt, f, c); return; } if (r.pr) { r.pr = vnet.p; if (!hq.n) { hq.n = hq.w = hq.wp = hq.wf = .35; hq.pr = r.pr.map(v => v * .35); hq.pf = [...hq.pr]; } } } const share = p => vnet ? netShare(p, ref) : headShare(p, ref);
  const ok = r.pr && f < 720 ? 1 : 0; hq.n += (1 - hq.n) * k(.3); hq.w += (ok - hq.w) * k(.3); hq.wp += (ok - hq.wp) * k(.6); const mix = (s, T) => s.map((v, i) => v + (ok * (r.pr?.[i] ?? 0) - v) * k(T)); hq.pr = mix(hq.pr, .6); if (cal && ok) calAdd(r, dt, f, c);
  // 한 발성을 이어 갈 때는 0.6초 평균으로 떨림을 막고, 0.07초 평균의 비율이 같은 쪽으로 두 번 이어서 15 넘게 다르면 발성이 바뀐 것이므로 바로 갈아탄다
  hq.wf += (ok - hq.wf) * k(.07); hq.pf = mix(hq.pf, .07); const df = hq.wf > .05 && hq.wp > .05 ? share(hq.pf.map(v => v / hq.wf)) - share(hq.pr.map(v => v / hq.wp)) : 0; hq.c = Math.abs(df) > .15 ? Math.sign(df) * hq.c > 0 ? hq.c + Math.sign(df) : Math.sign(df) : 0; if (Math.abs(hq.c) > 1) { hq.pr = [...hq.pf]; hq.wp = hq.wf; hq.c = 0; }
  hq.on = hq.n > .3 && hq.w / hq.n > (hq.on ? .3 : .6); { const p = hq.on ? hq.pr.map(v => v / hq.wp) : null; now.h = p && share(p); } // 파5보다 높은 음은 배음이 너무 성겨서 판정하지 않는다
  if (now.h === null) { now.hk = null; return; }
  const n = headK(now.h); if (now.hk === null || n !== now.hk && Math.abs(now.h - HE[n > now.hk ? now.hk : now.hk - 1]) > .02) now.hk = n; // 경계에서 이름이 깜빡이지 않게
  if (run && !timed()) { const m = String(Math.round(hzToMidi(f, opt.a4))), a = vmap[m] ||= [0, 0, 0, 0]; a[now.hk] += dt; vdirty = true; if (a[0] + a[1] + a[2] + a[3] > 60) a.forEach((v, i) => a[i] = v / 2); } // 최근에 부른 것이 더 많이 남게
}
// 비브라토: 최근 0.9초(느린 목표에서는 더 길게)로 속도와 폭을, 최근 2.5초로 얼마나 일정한지를 본다
let vibN = 0, vibAt = 0; // vibAt: 떨기 시작한 시각
function hearVib(f, c) {
  const P = trace.push(wbuf, f, ctx.sampleRate, c); if (++vibN % 2) return;
  const n = run && timed() ? S.notes.find(n => n.v && c - S.t0 >= n.t0 && c - S.t0 < n.t1 + .1) : null, T = n?.v.r, cut = s => { let i = P.length; while (i > 0 && P[i - 1].t > c - s && (i === P.length || P[i].t - P[i - 1].t < .03)) i--; return P.slice(i); };
  const w = T ? Math.max(.9, vibSpan(T)) : .9, v = vibFit(cut(w), T ? vibLo(T) : 3, T ? vibHi(T) : 10); if (!isVib(v)) { now.vb = null; return; }
  if (!now.vb) vibAt = c - w * .83; const k = now.vb ? .4 : 1, o = now.vb || v, y = vibCycles(cut(Math.min(Math.max(2.5, T ? 4 / T : 0), c - vibAt)), v.r); now.vb = { r: o.r + (v.r - o.r) * k, e: o.e + (v.e - o.e) * k, even: y ? vibEven(y) : o.even ?? null };
}
// 내 목소리에 맞추기: 말하는 목소리로 모음 일곱 개를 하나씩, 그다음 여린 가성과 센 가성을 듣고 그 평균을 판정의 기준으로 삼는다. 마이크마다 따로 기억한다
// 소리를 내는 동안만 찬다. 다 차면 멈춰 있고, 다음 소리로는 사용자가 넘긴다
let cal = null, refs = store.get('vref', {}); // refs: 마이크마다의 기준. off가 켜져 있으면 갖고만 있고 쓰지 않는다
let micKey = 'mic'; const refId = () => micKey, myRef = () => refs[refId()] || null, vref = () => { const r = myRef(); return r && !r.off ? r : null; }, calT = i => i < 7 ? 1.5 : 6, calNew = () => ({ s: new Array(24).fill(0), e: new Array(22).fill(0), n: 0, f: 0, nar: 0, hz: 0, X: [], P: [0, 0, 0] });
function calAdd(r, dt, f, c) { // r이 null이면 신경망의 첫 답을 기다리는 중 // cal: { k: 지금 소리(-1 시작 전, 0~6 모음, 7 여린 가성, 8 센 가성), d: 소리마다 { s·e: 합, n: 초, f: 두성 확률의 합 }, w: 흘려보낼 시간, hear: 마지막으로 들은 때 }
  const q = cal.d[cal.k]; if (!q || q.n >= calT(cal.k)) return;
  if (c - cal.hear > .2) cal.w = Math.max(cal.w, .2); cal.hear = c; if ((cal.w -= dt) > 0 || !r) return; // 소리를 막 내기 시작한 때는 자음과 숨이 섞이므로 뺀다
  q.n += dt; q.f += r.pr[2] * dt; r.pr.forEach((v, i) => q.P[i] += v * dt); q.nar += r.x[23] * dt; q.hz += f * dt; r.x.forEach((v, i) => q.s[i] += v * dt); r.e.forEach((v, i) => q.e[i] += v * dt); q.X.push(r.x);
}
const calDone = () => cal.d.every((q, i) => q.n >= calT(i));
function calRef() {
  const { d } = cal, V = d.slice(0, 7), m = (q, k = 's') => q[k].map(v => +(v / q.n).toFixed(4)), avg7 = g => V.reduce((s, q) => s + g(q) / q.n, 0) / 7, a = V.map(q => m(q)).reduce((s, v) => s.map((u, i) => u + v[i] / 7), new Array(24).fill(0)), b = m(d[7]), c = m(d[8]);
  const nar = d.reduce((s, q) => s + q.nar, 0) > d.reduce((s, q) => s + q.n, 0) / 2, T = V.map(q => m(q, 'e')); if (nar) { for (const v of [a, b, c]) { v[14] = v[20] = 0; v[23] = 1; } for (const t of T) t[21] = 0; }
  const ref = { a, b, c, nar, nr: 1, v: { T, lf: Math.log2(avg7(q => q.hz) / 200) }, d: Date.now() }, five = X => Array.from({ length: Math.max(1, X.length / 5 | 0) }, (_, i) => X.slice(i * 5, i * 5 + 5));
  ref.z = ownScale(ref, V.flatMap(q => five(q.X)), five(d[7].X), five(d[8].X)); if (vnet) ref.net = netScale(V.map(q => q.P), d[7].P, d[8].P); return ref;
}
const calGap = () => cal.d[7].f / cal.d[7].n - cal.d.slice(0, 7).reduce((s, q) => s + q.f / q.n / 7, 0); // 가성이 말하는 목소리보다 얼마나 더 두성으로 들리나
const setRef = r => { if (r) refs[refId()] = r; else delete refs[refId()]; store.set('vref', refs); };
// 음마다 어떤 발성으로 불렀는지(초). "내 기록"의 음역에서 보여 준다
let vmap = store.get('vmap2', {}), vdirty = false;
function keepMap() { if (!vdirty) return; vdirty = false; const o = {}; for (const m in vmap) o[m] = vmap[m].map(v => Math.round(v * 100) / 100); store.set('vmap2', o); }
setInterval(keepMap, 10000);
