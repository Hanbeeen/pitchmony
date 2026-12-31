// ---- 목소리 길 ----
// 소리가 늦어지면 노래하기 어려우므로 지연이 생기는 처리는 하나도 쓰지 않는다. 끝에서는 갑자기 커져도 귀가 아프지 않게 부드럽게 눌러 준다
// 이펙트 설정 묶음: 내 소리 듣기는 opt를, 녹음을 다시 들을 때는 그 녹음에 붙은 것(S.fxs)을 쓴다. 녹음은 언제나 원래 소리로 보관하므로 나중에 얼마든지 바꿔 입힐 수 있다
const FXK = ['rvType', 'rvAmt', 'echo', 'eq', 'eqB', 'comp'], NOFX = { on: false, rvType: 'off', rvAmt: 0, echo: 0, eq: false, eqB: EQ0, comp: 0 };
const wetOf = ({ rvType, rvAmt: a }) => rvType === 'off' || !a ? 0 : 10 ** ((-26 + 35 * (a / 100) ** .74) / 20); // 목소리 대비 울림의 크기: 1%는 -25dB, 50%는 -5dB, 100%는 +9dB
const echoOf = a => a ? 10 ** ((-20 + 20 * (a / 100) ** .8) / 20) : 0; // 첫 메아리의 크기: 35%는 -11dB, 100%는 목소리와 같다
const voxOpt = o => ({ eq: o.eq ? 1 : 0, bands: o.eqB, comp: o.comp / 100, echo: echoOf(o.echo) });
function voiceFx(ac, ir, vox) { // vox: 보컬 이펙트 처리기(vox.js). 아직 없으면 기본 노드로 잇고, 준비되면 plug로 바꿔 끼운다
  const input = ac.createGain(), hp = ac.createBiquadFilter(), dry = ac.createGain(), send = ac.createGain(), echo = ac.createGain(), verb = ac.createConvolver(), wet = ac.createGain(), gate = ac.createGain(), fxs = ac.createGain(), pass = ac.createGain(), half = ac.createGain(), out = ac.createWaveShaper(), two = ac.createChannelMerger(2);
  hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = .7; verb.normalize = false; verb.buffer = ir; half.gain.value = .5; wet.gain.value = 0; echo.channelCount = 2; echo.channelCountMode = 'explicit';
  out.curve = Float32Array.from({ length: 4097 }, (_, i) => { const x = i / 2048 - 1, a = Math.abs(x) * 2; return Math.sign(x) * (a < .5 ? a : .5 + .45 * Math.tanh((a - .5) / .45)); }); // ±2까지 받는다
  dry.connect(half); pass.connect(half); echo.connect(fxs).connect(half); const es = ac.createGain(); es.gain.value = .45; echo.connect(es).connect(send); // 에코도 리버브에 조금 보내서 같은 공간에 있는 것처럼 들리게 한다
  // 울림으로 가는 소리만 아주 느리게 앞뒤로 흔든다(음정으로 1.5센트쯤). 왼쪽과 오른쪽이 따로 움직여서 울림이 멈춰 있지 않고 살아 있게 들린다
  const sp = ac.createChannelSplitter(2); send.channelCount = 2; send.channelCountMode = 'explicit'; send.connect(sp);
  const lfo = [.31, .47].map((f, i) => { const d = ac.createDelay(.02), o = ac.createOscillator(), g = ac.createGain(); d.delayTime.value = .002; o.frequency.value = f; g.gain.value = .00035; o.connect(g).connect(d.delayTime); o.start(); sp.connect(d, i).connect(two, 0, i); return o; });
  two.connect(verb).connect(wet).connect(gate).connect(fxs); half.connect(out);
  let node = null, plain = null;
  const plug = v => { input.disconnect(); hp.disconnect(); if (v) { plain?.forEach(n => n.disconnect()); plain = null; node = v; input.connect(v); v.connect(dry, 0); v.connect(send, 0); v.connect(echo, 1); return; }
    input.connect(hp); hp.connect(dry); hp.connect(send); const d = ac.createDelay(1), f = ac.createGain(), l = ac.createBiquadFilter(), e = ac.createGain(); d.delayTime.value = .29; f.gain.value = .4; l.frequency.value = 3600; e.gain.value = 0; hp.connect(d); d.connect(l); l.connect(f).connect(d); l.connect(e).connect(echo); plain = [d, l, f, e]; };
  plug(vox);
  let irK = '', irT = 0;
  return { in: input, out, verb, plug, pass, sum: half, // pass: 이펙트를 거치지 않는 길. sum: 다른 소리를 여기에 더하면 함께 눌러 주므로 넘치지 않는다
    end() { out.disconnect(); lfo.forEach(o => o.stop()); plain?.forEach(n => n.disconnect()); node?.port.postMessage({ end: true }); }, // 다 쓴 길을 치운다
    room(type, skip) { // 울림의 종류나 앞을 덜어 낼 만큼이 바뀌면, 울림을 잠깐 줄인 사이에 갈아 끼워서 "툭" 소리가 나지 않게 한다
      const k = type + skip, put = () => { verb.buffer = irBuffer(ac, type, skip); }; if (k === irK) return; clearTimeout(irT); if (!irK) { irK = k; return put(); } irK = k;
      gate.gain.setTargetAtTime(0, ac.currentTime, .012); irT = setTimeout(() => { put(); gate.gain.setTargetAtTime(1, ac.currentTime, .012); }, 80); },
    set(o) { node ? node.port.postMessage(o) : plain && 'echo' in o && (plain[3].gain.value = o.echo); }, mix(w, t, e = -1, late = 0) { // 울림을 키우면 목소리는 조금 물러난다. 그래야 넘치지 않으면서 울림이 확실히 들린다
      // e: 이펙트만 들을 때 에코의 크기. 목소리를 빼는 대신 이펙트를 키워서 전체 크기를 비슷하게 지킨다(많아야 6dB). late: 목소리를 이만큼 뒤에 다시 넣는다
      const only = e >= 0, s = w * w + e * e, n = (1 + w * w) ** -.25, k = only ? Math.min(2, Math.sqrt((1 + s) / (s || 1e-9))) : 1;
      for (const [p, v, d] of [[dry.gain, only ? 0 : n, only ? 0 : late], [pass.gain, n, 0], [echo.gain, n, 0], [wet.gain, w * n, 0], [fxs.gain, k, 0]]) { if (t === undefined) { p.value = v; continue; } p.cancelScheduledValues(t); p.setTargetAtTime(v, t + d, .03); } } };
}
const voxNode = (ac, o) => new AudioWorkletNode(ac, 'vox', { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [1, 2], channelCount: 1, channelCountMode: 'explicit', processorOptions: o });
// ---- 내 소리가 늦게 들리는 시간 ----
// 마이크가 소리를 모으는 시간 + 브라우저와 소리 장치가 쥐고 있는 시간의 어림. 블루투스 이어폰이 늦추는 시간은 브라우저가 대개 모르므로 따로 더한다
const BTN = /bluetooth|블루투스|hands-?free|핸즈프리|air ?pods|buds|버즈|\bW[FH]-\d/i, BTLAG = /Android/.test(navigator.userAgent) ? .25 : .16; // 재어 놓은 값들: 에어팟 0.13~0.15초, 컴퓨터 0.17~0.24초, 안드로이드 0.3초 넘게
let outName = '', micBad = '', lag = 0; // outName: 소리가 나가는 장치의 이름, micBad: 판정을 해치는 마이크 상태
const isBt = () => BTN.test(outName);
const outBig = () => (ctx?.outputLatency || 0) >= .12, btLag = () => isBt() && !outBig() ? BTLAG : 0;
const micLag = () => { const t = stream?.getAudioTracks()[0]; return clamp(Math.max(t?.getSettings?.().latency || 0, (t?.stats?.averageLatency || 0) / 1000), .01, .1) + .005; };
const lagNow = () => Math.round((micLag() + (ctx?.outputLatency || .03) + (ctx?.baseLatency || 0) / 2 + btLag()) * 100) / 100;
setInterval(() => { if (!monOn || ctx.state !== 'running') return; const v = lagNow(); if (Math.abs(v - lag) > .015) { lag = v; setFx(); ui(); }
  const u = ctx.playbackStats?.underrunEvents || 0; if (u - under_ > 1 && ++broke >= 3) store.set('calm', true); under_ = u; }, 1000); // 소리가 자꾸 끊기는 기기에서는 다음에 열 때부터 묶음을 넉넉하게 잡는다
let under_ = 1e9, broke = 0;
// ---- 싱크: 귀에 들린 반주에 맞춰 부른 소리가 녹음에 얼마나 늦게 적히나 ----
// 늦은 시간 = 앱의 소리가 귀에 닿기까지(출력) + 목소리가 처리기에 닿기까지(입력) + 브라우저도 모르는 만큼(장치). 앞의 둘은 그때그때 재고, 마지막은 앱이 낸 소리가 마이크로 새어 들어온 것을 찾아 재서 장치마다 기억한다
let lags = store.get('lags', {}), outL = 0, fifo = null; // lags: '소리 장치|마이크' → { x: 장치의 몫(초), d: 잰 날, hand: 손으로 맞춘 값 }. fifo: 마이크 소리가 처리기 앞에서 기다린 시간
const devKey = () => outName + '|' + micKey, HW = .005; // HW: 재지 못한 장치의 몫으로 잡아 두는 값
const lagSave = () => store.set('lags', Object.fromEntries(Object.entries(lags).map(([k, q]) => [k, k[0] === '|' ? { hand: q.hand, d: q.d } : q]).filter(([, q]) => q.x !== undefined || q.hand !== undefined).sort((a, b) => (b[1].d || 0) - (a[1].d || 0)).slice(0, 20))); // 소리 장치의 이름을 모르면 잰 값은 이번에만 쓴다
const outNow = () => { const v = ctx?.outputLatency || 0; if (v && Math.abs(v - outL) > .006) outL = v; return outL || .04; };
const inNow = () => { const t = stream?.getAudioTracks()[0]; return clamp((t?.stats?.averageLatency || 0) / 1000 || t?.getSettings?.().latency || .01, .003, .1) + (fifo ?? .02); };
const devX = () => lags[devKey()]?.x ?? btLag() + HW;
// 앱이 낸 소리(r)와 마이크(m)를 견줘 늦은 시간을 찾는다. 1초씩 잘라 주파수마다의 크기는 지우고 시간 차이만 모은다. 부르는 목소리는 구간마다 다른 자리에 흩어지고, 새어 들어온 소리만 늘 같은 자리에 쌓인다
// clips: [{ r, m }], lo~hi: 찾을 범위(초), win: 한 구간의 길이(초). 뚜렷하지 않으면 null. 따로 돌리므로 바깥의 것을 쓰지 않는다
function echoLag(clips, sr, lo = .002, hi = .65, win = 1) {
  const N = 2 ** Math.round(Math.log2(sr * win)), H = Math.round(hi * sr), H0 = Math.round(lo * sr), L = 2 ** Math.ceil(Math.log2(N + H)), cs = new Float64Array(L / 2), sn = new Float64Array(L / 2), segs = []; for (let i = 0; i < L / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / L); sn[i] = Math.sin(2 * Math.PI * i / L); }
  const fft = (a, b) => {
    for (let i = 1, j = 0; i < L; i++) { let q = L >> 1; for (; j & q; q >>= 1) j ^= q; j ^= q; if (i < j) { let t = a[i]; a[i] = a[j]; a[j] = t; t = b[i]; b[i] = b[j]; b[j] = t; } }
    for (let h = 1, st = L >> 1; h < L; h <<= 1, st >>= 1) for (let i = 0; i < L; i += 2 * h) for (let k = 0, w = 0; k < h; k++, w += st) { const p = i + k, q = p + h, x = a[q] * cs[w] + b[q] * sn[w], y = b[q] * cs[w] - a[q] * sn[w]; a[q] = a[p] - x; b[q] = b[p] - y; a[p] += x; b[p] += y; }
  };
  const k0 = Math.round(200 / sr * L), k1 = Math.round(Math.min(7000, sr * .4) / sr * L), ed = N >> 4, smooth = q => { const o = new Float64Array(k1); for (let k = k0; k < k1; k++) { let s = 0; for (let j = k - 3; j <= k + 3; j++) s += q[j]; o[k] = s / 7 + 1e-15; } return o; };
  for (const { r, m } of clips) for (let s = 0; s + N + H <= r.length; s += N / 2) {
    let e = 0; for (let i = s; i < s + N; i++) e += r[i] * r[i]; if (e / N < 1e-6) continue;
    const re = new Float64Array(L), im = new Float64Array(L), P = new Float64Array(k1 + 4), Q = new Float64Array(k1 + 4), X = new Float64Array(L), Y = new Float64Array(L); let mean = 0, w2 = 0;
    for (let i = 0; i < N + H; i++) { if (i < N) re[i] = r[s + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / N)); im[i] = m[s + i] * Math.min(1, i / ed, (N + H - i) / ed); }
    fft(re, im); // 두 소리를 한 번에 옮긴 뒤 나눠 쓴다
    for (let k = k0 - 3; k < k1 + 4; k++) { P[k] = ((re[k] + re[L - k]) ** 2 + (im[k] - im[L - k]) ** 2) / 4; Q[k] = ((im[k] + im[L - k]) ** 2 + (re[L - k] - re[k]) ** 2) / 4; mean += P[k] / (k1 - k0); }
    const Ps = smooth(P), Qs = smooth(Q);
    for (let k = k0; k < k1; k++) {
      const a = (re[k] + re[L - k]) / 2, b = (im[k] - im[L - k]) / 2, c = (im[k] + im[L - k]) / 2, d = (re[L - k] - re[k]) / 2, w = P[k] / (P[k] + mean * 1e-4) / (Math.sqrt(P[k] * Q[k]) + 1e-20) * (Ps[k] / Qs[k]) ** .25; // 목소리가 큰 자리는 덜 믿는다
      X[k] = (a * c + b * d) * w; Y[k] = (b * c - a * d) * w; w2 += X[k] ** 2 + Y[k] ** 2;
    }
    fft(X, Y); const g = Math.sqrt(w2 / 2) || 1; segs.push(X.slice(0, H).map(v => v / g));
  }
  if (segs.length < 3) return null;
  const A = new Float64Array(H), ms = sr / 1000; for (let i = 0; i < H; i++) { let s = 0; for (const c of segs) s += c[i]; A[i] = Math.abs(s); }
  const mid = [...A].sort((a, b) => a - b)[H >> 1] / .6745; let p = H0, two = 0; for (let i = H0; i < H; i++) if (A[i] > A[p]) p = i;
  for (let i = 0; i < H; i++) if (i < p - 4 * ms || i > p + 40 * ms) two = Math.max(two, A[i]); const top = A[p];
  for (let i = Math.max(H0, Math.round(p - 25 * ms)); i < p; i++) if (A[i] > top * .7) { p = i; while (A[p + 1] > A[p]) p++; break; } // 벽에 되비친 소리가 더 크면 먼저 온 쪽을 쓴다
  let n = 0; for (const c of segs) { let b = H0; for (let i = H0; i < H; i++) if (Math.abs(c[i]) > Math.abs(c[b])) b = i; if (b > p - 3 * ms && b < p + 40 * ms) n++; }
  return top / mid >= 7.5 && top / two >= 1.7 && n >= Math.max(3, segs.length * .2) ? p / sr : null;
}
const echoFind = (...a) => new Promise(ok => { // 화면이 멈추지 않게 따로 돌린다
  const here = () => ok(echoLag(...a)); let w; try { w = new Worker(URL.createObjectURL(new Blob([`onmessage=e=>postMessage((${echoLag})(...e.data))`]))); } catch { return here(); }
  w.onmessage = e => { w.terminate(); ok(e.data); }; w.onerror = e => { e.preventDefault?.(); w.terminate(); here(); }; w.postMessage(a);
});
const ear = { n: null, src: null, bus: null, mr: null, q: [], got: 0, busy: false, on: false, key: '', ok: '', at: 0, nth: 0, grab: null, test: null }; // ok: 이미 잰 마이크 연결
const earSr = () => ctx.sampleRate / Math.max(1, Math.round(ctx.sampleRate / 16000));
function earOn(on, all) { if (ear.on === on && !all) return; ear.on = on; ear.q = []; ear.got = 0; ear.n.port.postMessage({ on, all }); }
function earSet() { // 앱의 소리와 마이크를 잇고, 잴 것이 남았을 때만 켠다
  if (!stream || !tapNode || ctx.state !== 'running') return;
  if (!ear.n) { ear.n = new AudioWorkletNode(ctx, 'ear', { numberOfInputs: 2, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' }); ear.n.connect(ctx.destination); ear.n.port.onmessage = ({ data: d }) => { if (d.x) { ear.grab?.(d); ear.grab = null; } else earGot(d); }; }
  if (bus && ear.bus !== bus) (ear.bus = bus).connect(ear.n, 0, 0); if (mrP?.out && ear.mr !== mrP.out) (ear.mr = mrP.out).connect(ear.n, 0, 0);
  if (ear.src !== micNodes[0]) { ear.src = micNodes[0]; ear.src.connect(ear.n, 0, 1); fifo = null; ear.at = -1e9; ear.nth = 0; return; }
  if (performance.now() - ear.at > (rec?.map ? 5000 : ear.nth < 3 ? 2500 : 30000)) micWait(); // 막 켰을 때와 소리가 끊겼을 때 달라진다
  if (ear.test) return; const k = devKey(); if (ear.key !== k) { ear.key = k; ear.ok = ''; ear.q = []; ear.got = 0; } earOn(!!rec?.map && !!yt?.file || ear.ok !== stream.id);
}
function earGot(d) { // 앱이 소리를 낸 때를 6초 모을 때마다 찾아본다. 못 찾으면 36초까지 더 모아서 다시 본다
  const q = ear.q, l = q[q.length - 1]; if (l && d.s === l.s + 1) { l.s = d.s; l.r.push(d.r); l.m.push(d.m); } else q.push({ s: d.s, r: [d.r], m: [d.m] }); if (ear.test) return;
  const T = 1024 / earSr(); let n = q.reduce((s, c) => s + c.r.length, 0); while (n * T > 36 && q.length) { const c = q[0]; c.r.shift(); c.m.shift(); n--; if (!c.r.length) q.shift(); }
  if ((ear.got += T) >= 6 && !ear.busy) { ear.got = 0; earFind(); }
}
const earClips = () => { const cat = a => { const o = new Float32Array(a.length * 1024); a.forEach((x, i) => o.set(x, i * 1024)); return o; }; return ear.q.filter(c => c.r.length > 26).map(c => ({ r: cat(c.r), m: cat(c.m) })); };
async function earFind() {
  const st = stream, k = devKey(), r = rec, c = earClips(); if (!st || !c.length) return; ear.busy = true; const v = await echoFind(c, earSr(), (inNow() + outNow()) / 2); if (v !== null) await micWait(); ear.busy = false; if (v === null || st !== stream || k !== devKey() || !lagKeep(v)) return; ear.q = []; ear.ok = st.id; if (r?.map) (r.rts ||= []).push(v);
}
function lagKeep(v) { const x = v - inNow() - outNow(); if (x < -.03 || x > .5) return false; const k = devKey(); lags[k] = { ...lags[k], x: +x.toFixed(4), d: Date.now() }; lagSave(); return true; }
async function micWait() { // 브라우저가 마이크 소리를 받은 때와 처리기에 들어온 때를 같은 소리로 맞대 본다. 마이크를 켤 때마다 0.01~0.05초로 달라진다
  const st = stream, tr = st?.getAudioTracks()[0]; ear.at = performance.now(); ear.nth++; if (!window.MediaStreamTrackProcessor || !tr || !ear.n) return;
  try {
    const rd = new MediaStreamTrackProcessor({ track: tr }).readable.getReader(), F = [], t0 = performance.now(), T = setTimeout(() => rd.cancel().catch(() => {}), 1000); let lead = -1e9, G = null, asked = false, off = 1e9; const iv = setInterval(() => { lead = Math.max(lead, ctx.currentTime - performance.now() / 1000); }, 3); // ctx.currentTime은 묶음 단위로 뛰므로 막 뛴 순간을 여러 번 노린다
   
    while (performance.now() - t0 < 600) {
      const { value: v, done } = await rd.read(); if (done) break; const p = performance.now() / 1000, n = v.numberOfFrames, x = new Float32Array(n), y = new Float32Array(n), N = v.numberOfChannels;
      for (let c = 0; c < N; c++) { v.copyTo(y, { planeIndex: c, format: 'f32-planar' }); for (let i = 0; i < n; i++) x[i] += y[i] / N; } F.push({ t: v.timestamp / 1e6, x, sr: v.sampleRate }); off = Math.min(off, p - v.timestamp / 1e6); v.close();
      if (!asked && p * 1000 - t0 > 250) { asked = true; ear.grab = d => { G = d; }; ear.n.port.postMessage({ grab: 1024 }); }
    }
    clearInterval(iv); clearTimeout(T); rd.cancel().catch(() => {}); if (!G || !F.length || st !== stream) return;
    const sr = F[0].sr, q = sr / ctx.sampleRate, W = G.x, at = G.t - (lead - (ctx.baseLatency || 0)), A = []; let i0 = 0; for (const f of F) { const s = f.t + off; if (s > at - .15 && s < at + .04) { if (!A.length) i0 = s; for (const v of f.x) A.push(v); } }
    const like = (s, n) => { let u = 0, g = 0, e = 0; for (let i = 0; i < n; i++) { const p = i * q, k = p | 0, y = q === 1 ? A[s + i] : A[s + k] + (p - k) * (A[s + k + 1] - A[s + k]); u += W[i] * y; g += y * y; e += W[i] * W[i]; } return u / Math.sqrt(e * g + 1e-20); };
    if (W.every(v => Math.abs(v) < 1e-6)) return; const C = []; for (let s = 0; s + W.length * q + 2 < A.length; s++) { const c = like(s, 200); if (c > .8) C.push([c, s]); } C.sort((a, b) => b[0] - a[0]); let best = 0, bi = 0; for (const [, s] of C.slice(0, 200)) { const c = like(s, W.length); if (c > best) { best = c; bi = s; } } // 앞부분만 견줘 추린 뒤 끝까지 견준다
    if (best < (q === 1 ? .97 : .9)) return; const v = clamp(at - (i0 + bi / sr), 0, .3); fifo = v; if (rec?.map) (rec.inn ||= []).push(inNow());
  } catch {}
}
async function lagTest(live) { // 부드러운 소리를 2초 동안 훑어 내고 마이크로 돌아온 것을 찾는다. 반환: 왕복 시간 또는 null
  pausePlay(); songHush(); if (!stream && !await micOn() || !tapNode || !live()) return null; for (let i = 0; i < 20 && (!ear.n || !ear.src || ear.src !== micNodes[0]); i++) { earSet(); await new Promise(r => setTimeout(r, 60)); } if (!ear.n) return null;
  const st = stream, sr = ctx.sampleRate, n = Math.round(sr * 2), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0), o = ctx.createBufferSource(), g = ctx.createGain(); let ph = 0; // 낮은 데서 높은 데로 올라갔다가 내려온다. 처음에는 작게 시작한다
  for (let i = 0; i < n; i++) { const t = i / n, u = t < .5 ? t * 2 : 2 - t * 2; ph += 2 * Math.PI * 350 * 14 ** u / sr; d[i] = Math.sin(ph) * .16 * Math.min(1, t / .25, (1 - t) / .1) * (1 - .6 * u); }
  ear.test = o; ear.on = false; earOn(true, true); monIn.gain.setTargetAtTime(0, ctx.currentTime, .01); o.buffer = b; o.connect(g).connect(ctx.destination); g.connect(ear.n, 0, 0); o.start(ctx.currentTime + .15); // 이어폰을 마이크에 대면 삐 소리가 날 수 있어서 내 소리 듣기는 잠깐 쉰다
  for (let i = 0; i < 31; i++) { await new Promise(r => setTimeout(r, 100)); if (!live()) { o.stop(); break; } } const c = earClips(); ear.test = null; g.disconnect(); setFx(); earOn(false); if (!live() || st !== stream) return null;
  const v = await echoFind(c, earSr(), (inNow() + outNow()) / 2, .65, .5); if (v === null) return null; await micWait(); if (st !== stream || !lagKeep(v)) return null; ear.ok = st.id; return v;
}
setInterval(earSet, 1000);
navigator.mediaDevices?.addEventListener?.('devicechange', () => { for (const k in lags) if (k[0] === '|') delete lags[k].x; ear.ok = ''; ear.nth = 0; }); // 이름을 모르는 장치는 바뀌었을 수 있으므로 잰 값을 버린다
const hearOnly = () => monOn && !!stream && !playing() && opt.hear === 'fx';
// 판정이 나빠지는 상황은 그럴 때만 그래프 위의 한 줄에 적는다: [글자, 바꾸기 버튼이 할 일]
function headWarn() {
  if (!stream || !run || rec || timed() || S?.saved) return null;
  if (micBad === 'bt') return ['블루투스 마이크라서 판정이 덜 정확합니다', micSwap]; if (micBad === 'call') return ['통화용 소리 보정이 켜져서 판정이 덜 정확합니다']; return null;
}
const micState = t => { const s = t.getSettings?.() || {}; return BTN.test(t.label) || s.sampleRate && s.sampleRate <= 16000 ? 'bt' : s.echoCancellation || s.noiseSuppression || s.voiceIsolation ? 'call' : ''; };
async function micSwap() { // 휴대폰에서는 내장 마이크로 바로 바꾸고, 컴퓨터에서는 고르게 한다
  const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput' && x.deviceId && !/^(default|communications)$/.test(x.deviceId) && !BTN.test(x.label));
  if (navigator.maxTouchPoints > 1 && innerWidth <= 900 && d.length) { setOpt('mic', d[0].deviceId); micOff(); if (await openMic()) toast(micBad === 'bt' ? '마이크를 바꾸지 못했습니다.' : '마이크를 바꿨습니다.', 3500); } else { $('dSet').showModal(); listMics(); }
}
// 듣기 크기: 50%는 마이크에 들어온 그대로, 100%는 +24dB. 너무 커지지 않게 마이크 처리기(tap.js)가 눌러 준다
const volOf = v => v ? 10 ** ((-24 + .48 * v) / 20) : 0;
// 하울링 감시: 듣는 소리를 끊어 보지 않고, 스피커 되울림에만 있는 특징으로 판단한다.
// 가장 센 높이가 1.2초 동안 0.25%도 흔들리지 않으면서 아주 크거나, 덜 크더라도 배음이 없는 외줄 소리가 일정하게 이어지면 사람 목소리가 아니다
function howlWatch() {
  let q = [];
  return (lv, f, c) => {
    if (lv < (opt.monVol > 50 ? -42 : -20)) { q = []; return false; }
    q.push([c, f, lv, pure_]); while (q[0][0] < c - 1.2) q.shift();
    if (c - q[0][0] < 1.1) return false;
    let a = 1e9, b = 0; for (const x of q) { a = Math.min(a, x[1]); b = Math.max(b, x[1]); }
    const l = q.map(x => x[2]), lo = Math.min(...l); return b / a < 1.0025 && (lo > -20 || Math.max(...l) - lo < 1.5 && Math.min(...q.map(x => x[3])) > 24);
  };
}
// ---- 녹음의 노이즈 제거와 반주 합치기는 따로 돌린다. 화면이 멈추지 않고, 탭이 가려져도 느려지지 않는다 ----
const DN = document.getElementById('dn').textContent + ';onmessage=async({data:d})=>{try{const t=p=>postMessage({p}),o=await(d.mr?mixdown(d,t):denoise(d.pcm,d.shape,d.amt,t));postMessage({o},[o.buffer])}catch(e){postMessage({e:1})}}';
const cleanPcm = (pcm, shape, amt, tell) => apart({ pcm, shape, amt }, tell);
function apart(d, tell) {
  const rest = () => new Promise(r => setTimeout(r)), here = () => d.mr ? mixdown(d, tell, rest) : denoise(d.pcm, d.shape, d.amt, tell, rest);
  return new Promise((ok, no) => {
    let w; try { w = new Worker(URL.createObjectURL(new Blob([DN]))); } catch { return here().then(ok, no); }
    w.onmessage = ({ data: d }) => { if ('p' in d) return tell?.(d.p); w.terminate(); d.o ? ok(d.o) : no(new Error('denoise')); };
    w.onerror = e => { e.preventDefault?.(); w.terminate(); here().then(ok, no); }; w.postMessage(d);
  });
}
// ---- 녹음 보관함 (이 기기의 브라우저 안에만 저장) ----
const DB = {
  open: () => DB.p ||= new Promise((ok, no) => {
    const r = indexedDB.open('pitch-takes', 3);
    r.onupgradeneeded = () => { for (const [n, k] of [['meta', 'id'], ['data', 'id'], ['part', 'k'], ['file', 'k']]) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n, { keyPath: k }); };
    r.onsuccess = () => { const d = r.result; d.onclose = () => { DB.p = null; }; d.onversionchange = () => { d.close(); DB.p = null; }; ok(d); }; r.onerror = () => { DB.p = null; no(r.error); };
  }),
  async run(stores, how, f, again) {
    try { const d = await DB.open(); return await new Promise((ok, no) => { const t = d.transaction(stores, how), r = f(...[stores].flat().map(s => t.objectStore(s))); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); }
    catch (e) { DB.p = null; if (again || e?.name === 'QuotaExceededError') throw e; return DB.run(stores, how, f, true); } // 브라우저가 보관함 연결을 끊었으면 다시 연다
  },
  list: () => DB.run('meta', 'readonly', m => m.getAll()).then(a => a.sort((x, y) => y.d - x.d)),
  get: id => DB.run('data', 'readonly', d => d.get(id)),
  put: (meta, data) => DB.run(['meta', 'data'], 'readwrite', (m, d) => { m.put(meta); if (data) d.put(data); }),
  del: id => DB.run(['meta', 'data'], 'readwrite', (m, d) => { m.delete(id); d.delete(id); }),
  part: p => DB.run('part', 'readwrite', s => { s.put(p); }), parts: () => DB.run('part', 'readonly', s => s.getAll()),
  file: x => DB.run('file', 'readwrite', s => { s.put(x); }), getFile: k => DB.run('file', 'readonly', s => s.get(k)), delFile: k => DB.run('file', 'readwrite', s => { s.delete(k); }), // 노래 파일
  unpart: id => DB.run('part', 'readwrite', s => { s.delete(IDBKeyRange.bound([id, 0], [id, 1e9])); })
};
