// ---- 진행: 자유 모드는 계속 흐르고 원할 때 멈춰 본다. 연습 모드는 시작 → 끝 ----
function listen() {
  pausePlay(); S = sess[mode] ||= newSess('free');
  S.t0 = ctx.currentTime - S.len; S.from = S.len; if (S.samples.length) S.samples.push({ t: S.len, m: null, v: 0, h: null }); run = true; loop(); ui(); draw();
}
function freeze() {
  if (!run) return; if (rec) recStop();
  run = false; S.len = ctx.currentTime - S.t0; viewT = S.len; learnRange(S);
  loop(); ui(); draw();
}
function learnRange(s) { // 낸 음의 폭을 내 음역으로 기억한다
  s.sum = analyze(s.samples); if (s.sum) { range = { lo: Math.min(s.sum.low, range?.lo ?? 999), hi: Math.max(s.sum.high, range?.hi ?? 0), d: Date.now() }; store.set('range', range); }
}
function setMode(m) {
  if (m === mode && !S?.saved) return; if (S?.saved) drop(S);
  if (run) timed() ? finish() : freeze();
  pausePlay(); songHush(); mode = m; phase = 'ready'; shotUI(); $('toast').hidden = true;
  if (!timed()) { S = sess[m] || null; songBack(); if (stream) return listen(); if (S) viewT = S.len; }
  else if (sess[m]) { S = sess[m]; phase = 'done'; viewT = S.at; centerOn(S.notes.filter(n => n.t1 > S.at).slice(0, 5)); } // 마지막 결과는 다시 돌아와도 남아 있다
  else preview();
  loop(); ui(); draw();
}
const wideRange = () => !!range && range.hi - range.lo >= 12; // 몇 음만 부른 것은 음역으로 치지 않는다
function rootOf(ex) { // 시작 음: 직접 고르지 않았으면 내 음역에 맞춘다
  if (opt.root !== 'auto') return opt.root;
  if (!wideRange()) return 48;
  const top = Math.max(...(ex.routine ? ex.routine.flatMap(i => EXERCISES[i].p) : ex.p).flat()), more = opt.reps - 1; // 가장 높은 음이 내 최고음을 넘지 않게 맞춘다
  return clamp(Math.max(range.lo + (opt.dir < 0 ? more : 0), Math.min(range.lo + 3, range.hi - top - (opt.dir > 0 ? more : 0))), LO, HI - 14);
}
const sayOf = i => EXERCISES[i].say && (opt.says[i] || EXERCISES[i].say);
function preview() { // 시작 전: 부를 음을 미리 보여 준다
  if (mode === 'train') {
    const ex = EXERCISES[opt.ex]; S = Object.assign(newSess('train'), buildExercise(ex, rootOf(ex), opt.reps, opt.dir, opt.bpm, opt.vr, sayOf(opt.ex)));
    centerOn(S.notes.filter(n => n.rep === 0));
  } else { S = newSess('ear'); S.rounds = []; center = (opt.eLo + opt.eHi) / 2; }
  viewT = 0;
}
const span_ = ns => { const a = ns.flatMap(n => n.m2 === undefined ? [n.m] : [n.m, n.m2]); return [Math.min(...a), Math.max(...a)]; };
function centerOn(ns, k = 1) { if (!ns.length) return; const [a, b] = span_(ns); S.fit = b - a; center += ((a + b) / 2 - center) * k; }
function begin(s) { pausePlay(); S = s; S.t0 = ctx.currentTime; run = true; phase = 'run'; viewT = 0; meas = null; if (opt.rec) rec = newRec(0); }
let starting = false;
async function startTimed() { // 기다리는 동안 다른 화면으로 갔으면 시작하지 않는다
  if (starting) return; const m = mode; if (!await openMic() || run) return; const s = S; starting = true; ui(); await pianoReady(); starting = false;
  if (stream && !run && mode === m && S === s && !S?.saved) mode === 'train' ? startTrain() : startEar(); else ui();
}
function finish() {
  if (!run) return;
  S.len = ctx.currentTime - S.t0; run = false; hush(S); let rid = 0; if (rec) { S.pcm = rec.pcm; rid = rec.id; rec = null; }
  mode === 'train' ? trainDone() : earDone();
  if (phase === 'done' && S.pcm.length) { S.sr = ctx.sampleRate; saveTake(S, S.kind === 'train' ? EXERCISES[S.ex].name : '듣고 따라하기').then(ok => { if (ok) { toast('녹음을 "내 기록"에 저장했습니다.', 3500); DB.unpart(rid).catch(() => {}); } }); } else if (rid) DB.unpart(rid).catch(() => {});
  loop(); ui(); draw();
}
function step(t, dt) {
  if (S.kind === 'train') trainStep(t); else for (const n of S.notes) if (n.score === undefined && t > n.t1 + LAG) { scoreNote(n, S.samples); reveal(n); }
  if (S.kind === 'ear') return earStep(t, dt);
  const n = S.notes.find(n => n.t1 > t);
  if (n) { centerOn(S.notes.filter(x => x.rep === n.rep), Math.min(1, dt * 4)); if (S.now !== n.rep) { S.now = n.rep; head(); } }
  if (t > S.end) finish();
}
function reveal(n) { // 숨겨 둔 음이 끝나면 부른 선을 정답과 견준 색으로 바꾼다
  const a = S.samples.slice(lower(S.samples, n.t0), lower(S.samples, n.t1)).filter(s => s.m !== null && s.v === 9);
  a.forEach((s, i) => { const o = 100 * (avg(a.slice(Math.max(0, i - 7), i + 8).map(q => q.m)) - n.m); const d = s.t - n.t0 < .15 ? n.dev ?? 0 : o; s.v = Math.abs(d) <= opt.tol + 5 ? 0 : Math.sign(d); });
}
// ---- 듣고 따라하기 ----
function startEar() { begin(Object.assign(newSess('ear'), { rounds: [], wait: null })); addRound(); loop(); ui(); }
const midOf = n => (n.t0 + n.t1) / 2; // 결과는 음의 한가운데를 보여 준다. 첫머리는 미끄러져 들어가는 중이라 다른 음으로 보인다
const lastR = () => S.rounds[S.rounds.length - 1], scored = () => S.rounds.filter(r => r.score !== undefined);
const shown = n => n.score !== undefined || opt.eShow || S.saved || S.rounds[n.rep]?.again;
let lastP = '';
function addRound(p, again) {
  for (let i = 0; !p || !again && i < 8 && p.m.join() === lastP; i++) p = genPhrase(opt.eKind, opt.eLen, opt.eLo, opt.eHi); // 바로 앞 문제가 되풀이되지 않게
  lastP = p.m.join();
  const b = 60 / opt.eBpm, i = S.rounds.length, r = { i, p, again, t0: ctx.currentTime - S.t0 + .5 };
  let t = r.t0;
  if (p.kind === 'chord') { // 코드는 한꺼번에 울린 뒤 한 음씩 들려준다
    [...new Set(p.m)].sort((a, b) => a - b).slice(0, 4).forEach((m, k) => tone(m, S.t0 + t + k * .012, 2 * b, S.oscs, undefined, .42));
    S.cues.push({ t0: t, t1: t + 2 * b, m: null, rep: i }); t += 2 * b;
  }
  p.m.forEach((m, k) => { const l = p.d[k] * b; S.cues.push({ t0: t, t1: t + l, m, rep: i }); tone(m, S.t0 + t, l, S.oscs); t += l; });
  r.t1 = t; t += b; r.s0 = t;
  r.notes = p.m.map((m, k) => { const n = { t0: t, t1: t + p.d[k] * b, m, rep: i }; t += p.d[k] * b; return n; });
  r.end = t; S.notes.push(...r.notes); S.rounds.push(r); S.wait = null;
}
const phraseName = p => `${syl(p.root)} ${p.label}`;
function earStep(t, dt) {
  const r = lastR(); centerOn(r.notes, Math.min(1, dt * 4));
  if (r.score === undefined && r.notes.every(n => n.score !== undefined)) { r.score = Math.round(mean(r.notes.map(n => n.score))); r.redo = r.score < 80 && !r.again; S.wait = t + 3; }
  const st = r.score !== undefined ? 'done' : t < r.s0 - .15 ? 'hear' : 'sing'; if (S.st !== st + r.i) { S.st = st + r.i; S.ph = st; head(); }
  if (S.wait && t > S.wait) r.redo ? addRound(r.p, true) : addRound();
}
function dropRound() { // 아직 부르지 않은 문제를 취소한다
  const r = lastR(); if (r.score !== undefined) return r.p;
  hush(S); S.rounds.pop(); S.notes = S.notes.filter(n => n.rep !== r.i); S.cues = S.cues.filter(c => c.rep !== r.i); return r.p;
}
function earAgain() { const r = lastR(); lastP = ''; dropRound(); addRound(r.p, r.again); }
function earNext() { dropRound(); addRound(); }
function earDone() {
  if (S.rounds.length && lastR().score === undefined) dropRound();
  const d = scored();
  if (!d.length) { phase = 'ready'; preview(); return; }
  phase = 'done'; S.total = Math.round(mean(d.map(r => r.score))); sess.ear = S; viewT = S.at = midOf(d[0].notes[0]); centerOn(d[0].notes);
  if (d.length >= 3) { hist.push({ d: Date.now(), k: 'ear', s: S.total }); store.set('hist', hist); }
}

// ---- 녹음: 누를 때만 시작하고, 끝내면 내 기록에 남는다 ----
const newRec = from => ({ from, pcm: [], shown: 0, id: Date.now(), kept: ctx.currentTime, sent: 0, st: 0, seq: 0 });
function flushRec() { // 녹음하는 동안 10초마다, 그리고 화면이 가려질 때 보관함에 옮겨 적는다. 앱이 갑자기 닫혀도 여기까지는 남는다
  const r = rec; if (!r || r.sent === r.pcm.length) return; const t = S.len - r.from, cut = a => a.slice(lower(a, r.from + r.st), lower(a, r.from + t)).map(s => ({ ...s, t: s.t - r.from }));
  const p = { rv: 2, k: [r.id, r.seq++], d: Date.now(), sr: ctx.sampleRate, pcm: r.pcm.slice(r.sent), samples: cut(S.samples), spec: cut(S.spec), ...songInfo(r) }; r.sent = r.pcm.length; r.st = t; r.kept = ctx.currentTime; DB.part(p).catch(() => {});
}
async function rescue() { // 지난번에 끝내지 못하고 끊긴 녹음을 살린다. 방금까지 적히던 것은 다른 탭에서 녹음 중일 수 있어 기다린다
  let ps; try { ps = await DB.parts(); } catch { return; } if (!ps.length) return;
  for (const id of new Set(ps.map(p => p.k[0]))) {
    const g = ps.filter(p => p.k[0] === id), L = g[g.length - 1]; if (Date.now() - L.d < 15000) { setTimeout(rescue, 16000); continue; } if (rec?.id === id) continue;
    const pcm = g.flatMap(p => p.pcm), z = pcm[pcm.length - 1], T = Object.assign(newSess('free'), { pcm, sr: L.sr, len: z.t + z.d.length / L.sr, samples: g.flatMap(p => p.samples), spec: g.flatMap(p => p.spec) }, L.song && { song: L.song }); blank(T);
    if (!L.rv) for (const q of [...T.samples, ...T.spec]) q.h = newH(q.h); // 예전 버전에서 끊긴 녹음
    if (await saveTake(T, L.song?.t.slice(0, 60), id)) { await DB.unpart(id).catch(() => {}); toast('지난번에 저장하지 못한 녹음을 "내 기록"에 넣었습니다.', 9000); }
  }
}
const blank = T => { if (!T.samples.length || T.samples[0].t > .05) T.samples.unshift({ t: 0, m: null, n: null, v: 0, h: null }); }; // 음이 하나도 안 잡힌 녹음도 열고 들을 수 있게
async function recStart() {
  if (!await openMic() || timed() || rec) return; if (S?.saved) closeTake(); if (!run) listen();
  if (!tapNode) return toast('이 브라우저에서는 녹음을 쓸 수 없습니다.');
  rec = newRec(ctx.currentTime - S.t0); if (mode === 'song' && song) Object.assign(rec, { song, map: [], mt: 0 }); ui();
}
let saving = null; // 저장하는 중인 녹음. 이때 버튼을 또 눌러도 새 녹음이 시작되지 않는다
const recEnd = () => { if (rec && ctx.currentTime - S.t0 - rec.from > .6) recStop(); }; // 직접 누른 끝내기. "녹음 시작"을 두 번 눌러도 바로 끝나지 않는다
function takeOf(r, end) { // 지금까지 녹음한 것을 떼어 낸다
  const T = Object.assign(newSess('free'), { len: end - r.from, pcm: r.pcm, sr: ctx.sampleRate }, songInfo(r));
  T.samples = S.samples.slice(lower(S.samples, r.from)).map(s => ({ ...s, t: s.t - r.from })); T.spec = S.spec.slice(lower(S.spec, r.from)).map(s => ({ ...s, t: s.t - r.from })); blank(T); return T;
}
function recAgain() { // 녹음하다가 처음부터 다시. 앞의 녹음은 남기지 않지만, 길게 불렀으면 바로 저장할 수 있게 한다
  const r = rec, end = ctx.currentTime - S.t0; if (!r || end - r.from < .6) return; const T = end - r.from > 5 && r.pcm.length ? takeOf(r, end) : null; rec = null; DB.unpart(r.id).catch(() => {});
  yt.seekTo(song.at, true); if (!ytPlaying()) songGo(); ear.at = -1e9; recStart(); toast('처음부터 다시 녹음합니다.', T ? 8000 : 2500, T && ['앞 녹음 저장', () => saveTake(T, r.song.t.slice(0, 60)).then(ok => ok && toast('"내 기록"에 저장했습니다.', 3000))]);
}
function recStop(say) { // say: 스스로 끝났을 때의 알림
  if (!rec) return; const r = rec, end = ctx.currentTime - S.t0; rec = null;
  if (end - r.from < .5 || !r.pcm.length) { ui(); DB.unpart(r.id).catch(() => {}); return toast('너무 짧아서 저장하지 않았습니다.', 3000); }
  const T = takeOf(r, end), m = mode; if (r.map) songHush(); saving = T; ui();
  Promise.all([saveTake(T, r.map && r.song.t.slice(0, 60)), new Promise(q => setTimeout(q, 350))]).then(([ok]) => { if (saving === T) saving = null; // 녹음을 끝내면 바로 다시 듣는 화면으로 간다. 그 사이에 다른 화면으로 갔으면 알려만 준다
    if (ok) DB.unpart(r.id).catch(() => {}); if (rec || !ok && S?.saved) return ui();
    if (mode === m && !S?.saved && (!r.map || song?.id === r.song.id)) { openTake(T); if (ok) toast(typeof say === 'string' ? say : '"내 기록"에 저장했습니다.', 3000); } else { if (ok) toast('녹음을 "내 기록"에 저장했습니다.', 10000, ['열기', () => openTake(T)]); ui(); }
  });
}
let takes = [];
async function saveTake(s, title, at) { // 저장했으면 true
  let ok = true; const d = new Date(at || Date.now()), id = d.getTime(), sum = analyze(s.samples);
  s.meta = { id, d: id, name: title || `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}`, len: s.len, kind: s.kind, total: s.total, lo: sum?.low, hi: sum?.high, reg: share(s.samples), line: thumb(s) };
  const pcm = pcmOf(s), P = new Float32Array(s.samples.length * 5); s.samples.forEach((q, i) => P.set([q.t, q.m ?? NaN, q.n ?? NaN, q.v, q.h ?? NaN], i * 5)); s.pcm = [{ t: s.first, d: pcm }];
  if (nrOn()) s.noise = { shape: noise.shape, sr: noise.sr }; s.nr = nrOn();
  try { await DB.put(s.meta, { id, rv: 3, kind: s.kind, len: s.len, first: s.first, sr: s.sr, pcm, P, spec: s.spec, notes: s.notes, cues: s.cues.map(({ ex, ...c }) => c), rounds: s.rounds, total: s.total, ex: s.ex, noise: s.noise, song: s.song }); navigator.storage?.persist?.().catch(() => {}); }
  catch { ok = false; toast('녹음을 "내 기록"에 넣지 못했습니다. "파일로 저장"을 눌러 주세요.', 12000); }
  await listTakes(); return ok;
}
function thumb(s) { const a = s.samples.filter(q => q.m !== null); if (!a.length) return []; const N = 60, o = Array(N).fill(null); for (const q of a) { const i = clamp(Math.floor((q.t - s.first) / (s.len - s.first) * N), 0, N - 1); o[i] = o[i] === null ? q.m : o[i] + (q.m - o[i]) * .3; } return o.map(v => v === null ? null : Math.round(v * 10) / 10); }
let takesErr = false;
async function listTakes() { try { takes = await DB.list(); takesErr = false; } catch { takesErr = true; } $('recN').textContent = takes.length || ''; $('recN').hidden = !takes.length; if ($('dHist').open) histUI(); }
const toShare = h => h === null || h === undefined ? null : h < .24 ? h / .24 * .3 : h > .76 ? .7 + (h - .76) / .24 * .3 : .3 + (h - .24) / .52 * .4, newH = (h, rv) => h === null || h === undefined || rv > 2 ? h ?? null : toShare(rv ? h : clamp(.5 + (h - .5) * 1.733, 0, 1)); // 예전 버전의 녹음은 구역 경계가 달랐다
async function loadTake(id, list) { // list: 목록에서 열었다
  const meta = takes.find(t => t.id === id), d = await DB.get(id).catch(() => null); if (!d) return toast('이 녹음을 찾지 못했습니다.');
  const samples = []; for (let i = 0; i < d.P.length; i += 5) { const [t, m, n, v, h] = d.P.subarray(i, i + 5); samples.push({ t, m: isNaN(m) ? null : m, n: isNaN(n) ? null : n, v, h: isNaN(h) ? null : newH(h, d.rv) }); }
  openTake(Object.assign(newSess(d.kind), { ...d, spec: d.rv > 2 ? d.spec : d.spec.map(s => ({ ...s, h: newH(s.h, d.rv), F: d.rv ? s.F : (s.F || []).slice(0, 2) })), samples, pcm: [{ t: d.first, d: d.pcm }], meta, nr: !!d.noise, rounds: d.rounds || [], list }));
}
const drop = s => { if (s?.saved && s.url) { URL.revokeObjectURL(s.url); s.url = null; } if (s?.saved) s.clean = null; }; // 닫은 녹음이 메모리에 쌓이지 않게
function openTake(T) {
  if (run) timed() ? finish() : freeze(); pausePlay(); songHush(); if (S !== T) drop(S);
  T.saved = true; mode = T.song ? 'song' : 'free'; phase = 'ready'; S = T; if (T.song) songOpen(T.song); S.sum = analyze(S.samples); S.reg = share(S.samples); viewT = S.first; const z = S.samples.find(q => q.m !== null); if (z) center = z.m; if (S.notes.length) centerOn(S.notes.slice(0, 9));
  loop(); ui(); draw();
}
function closeTake() { pausePlay(); songHush(); drop(S); S = sess[mode] || null; songBack(); if (S) viewT = S.len; if (stream) listen(); else { ui(); draw(); } }

// ---- 다시 보기 ----
const playing = () => !!player && !player.paused;
function pcmOf(s) { const sr = s.sr, o = new Int16Array(Math.max(1, Math.ceil((s.len - s.first) * sr))); for (const q of s.pcm) { let i = Math.round((q.t - s.first) * sr), d = q.d; if (i < 0) { d = d.subarray(-i); i = 0; } if (i < o.length) o.set(d.subarray(0, o.length - i), i); } return o; }
async function soundOf(s) { // 들려줄 소리: 노이즈 제거를 켰으면 잰 소음을 뺀 것. 원래 녹음은 그대로 둔다
  if (!s.nr) return pcmOf(s);
  const shape = (s.noise && s.noise.sr === s.sr ? s.noise : noise)?.shape; if (!shape) return pcmOf(s);
  const k = opt.nrAmt; if (s.clean?.k !== k) { const long = s.len > 20; if (long) toast('노이즈를 제거하는 중입니다.', 60000); s.clean = { k, p: cleanPcm(pcmOf(s), shape, k / 100, long ? p => { if (S === s) toast(`노이즈를 제거하는 중입니다. ${Math.round(p * 100)}%`, 4000); } : null) }; s.clean.p.then(() => { if (long && S === s) $('toast').hidden = true; }, () => { s.clean = null; }); }
  return s.clean.p;
}
// 다시 듣기 크기: 마이크에 작게 들어온 녹음도 노래한 부분의 평균이 LOUD가 되게 키운다. 음량 80%가 그 크기이고 100%는 거기서 6dB 더 크다
const LOUD = -17, playVolOf = v => v ? 10 ** ((v - 80) * .3 / 20) : 0;
let playG = null;
const gainOf = pcm => { const l = singLevel(pcm); return { l, g: 10 ** (clamp(LOUD - l, -6, 36) / 20) }; };
function pcmUp(pcm, g) { const o = new Int16Array(pcm.length); for (let i = 0; i < o.length; i++) { const x = pcm[i] / 32768 * g, a = Math.abs(x); o[i] = Math.sign(x) * (a < .7 ? a : .7 + .28 * Math.tanh((a - .7) / .28)) * 32767; } return o; } // 넘치는 꼭대기는 부드럽게 눌러 준다
function setPlay() { if (!playG) return; playG.gain.setTargetAtTime((S?.up?.g ?? 1) * playVolOf(opt.playVol), ctx.currentTime, .02); if (player) player.playbackRate = rate; }
function pausePlay() { if (playing()) player.pause(); setFx(); }
let opening = null; // 소리를 준비하고 있는 녹음
async function togglePlay() {
  if (playing()) { player.pause(); return; } if (!S?.pcm.length) return;
  audio(); const s = S; if (opening === s) return; opening = s; ui();
  if (!player) { player = new Audio(); player.preservesPitch = true; playG = ctx.createGain(); ctx.createMediaElementSource(player).connect(playG).connect(voice().in); player.onpause = player.onended = player.onplaying = () => { if (S?.song && !playing() && !opening) songHush(); fx.set({ ref: playing() && S?.up ? 20 * Math.log10(S.up.g) + S.up.l : null }); setFx(); loop(); ui(); }; }
  try {
  const k = s.nr ? 'n' + opt.nrAmt : 'r'; if (!s.url || s.urlK !== k) { if (s.url) URL.revokeObjectURL(s.url); const pcm = await soundOf(s); s.up = gainOf(pcm); s.url = URL.createObjectURL(wavBlob(pcm, s.sr)); s.urlK = k; }
  } catch { if (opening === s) { opening = null; ui(); toast('재생하지 못했습니다. "노이즈 제거"를 끄고 다시 눌러 주세요.'); } return; }
  if (opening !== s) return; if (S !== s) { opening = null; return ui(); }
  if (player.src !== s.url) player.src = s.url; if (s.song?.seg.length) { if (viewT >= s.len - .15) viewT = s.first; viewT = await songCue(viewT); if (S !== s) { opening = null; songHush(); return ui(); } } opening = null; ui();
  const n0 = s.notes.find(n => Math.abs(midOf(n) - viewT) < .02); if (n0) viewT = Math.max(s.first, n0.t0 - .15); // 음의 가운데를 보고 있었으면 그 음의 처음부터 들려준다
  if (s.song?.seg.length && syncG && ytSt === 1 && viewT < s.len - .15) viewT = songT();
  const at = viewT >= s.len - .15 ? 0 : viewT - s.first; player.currentTime = at; if (player.readyState < 1) player.addEventListener('loadedmetadata', () => { if (Math.abs(player.currentTime - at) > .3) player.currentTime = at; }, { once: true }); setPlay(); player.play().catch(() => toast('재생하지 못했습니다. 다시 눌러 주세요.'));
}
let rate = 1;
const RATE = [.5, 1.5]; // 배속은 0.05씩, 음높이는 그대로
function setRate(r) { rate = Math.round(clamp(r, ...RATE) * 20) / 20; setPlay(); if (S?.song?.seg.length) { yt?.setPlaybackRate?.(segAt(viewT)[3] * rate); syncD = []; syncV = null; } revUI(); }
function revUI() { $('rate').textContent = rate.toFixed(2).replace(/0$/, '') + '배속'; $('rateL').querySelector('[data-r="-1"]').disabled = rate <= RATE[0]; $('rateL').querySelector('[data-r="1"]').disabled = rate >= RATE[1]; const e = $('playVol'); e.value = opt.playVol; e.style.setProperty('--v', opt.playVol + '%'); e.parentElement.querySelector('output').textContent = opt.playVol + '%'; }
$('rateL').onclick = e => { const b = e.target.closest('button'); if (b) setRate(b.dataset.r ? rate + .05 * b.dataset.r : 1); };
$('playVol').oninput = () => { setOpt('playVol', +$('playVol').value); setPlay(); revUI(); };
$('rplay').onclick = togglePlay;
$('takeNr').onclick = async () => { if (!S.noise && !noise) return toast('먼저 주변 소음을 3초 동안 측정해야 합니다.', 15000, ['지금 측정', measure]); const p = playing(), t = viewT; if (p) { player.pause(); songHush(); } S.nr = !S.nr; ui(); if (p) { viewT = t; togglePlay(); } };
function viewAt(t) {
  if (!S) return;
  viewT = clamp(t, S.first, S.len); const s = S.samples[Math.min(lower(S.samples, viewT), S.samples.length - 1)];
  if (!drag && s && s.m !== null) center += recenter(s.m) * .15;
  seekUI(); readout(); draw();
}
function seekUI() { const e = $('seek'); e.min = S.first; e.max = S.len; e.value = viewT; e.style.setProperty('--v', 100 * (viewT - S.first) / Math.max(.01, S.len - S.first) + '%'); $('rtime').textContent = `${mmss(viewT - S.first)} / ${mmss(S.len - S.first)}`; }
function seekTo(t) { viewAt(t); if (playing()) { player.currentTime = viewT - S.first; if (S.song?.seg.length) { const m = mrAt(viewT); if (m !== null) yt?.seekTo?.(m, true); syncT = performance.now(); syncD = []; syncV = null; } } }
$('seek').oninput = () => seekTo(+$('seek').value);
// 녹음에 나중에 입히는 이펙트. 처음에는 지금 쓰는 설정으로 시작하고, 바꾸면 그 녹음에만 저장된다
function takeFx() { if (!review() || !S.pcm.length) return null; if (!S.fxs) { S.fxs = { on: true, ...S.meta?.fx }; if (S.fxs.eq === false) S.fxs.comp ??= 0; for (const k of FXK) S.fxs[k] ??= opt[k]; } return S.fxs; }
const fxNow = () => { const t = takeFx(); return !t ? opt : t.on ? t : NOFX; }, fxAny = o => wetOf(o) > 0 || o.echo > 0 || !!o.eq || o.comp > 0;
// 이펙트를 꺼도 마지막 값을 기억해 두었다가 다시 켤 때 그대로 돌려놓는다
const FXOFF = { rvType: 'off', echo: 0, comp: 0 }, FXDEF = { rvType: 'plate', echo: 40, comp: 50 };
const fxVal = (o, k) => k in FXOFF && o[k] === FXOFF[k] ? o.last?.[k] ?? (opt[k] !== FXOFF[k] ? opt[k] : opt.last?.[k] ?? FXDEF[k]) : o[k], fxTurn = k => { const o = takeFx() || opt; setFxs(k, o[k] === FXOFF[k] ? fxVal(o, k) : FXOFF[k]); };
let fxT;
function setFxs(k, v) { const t = takeFx(), o = t || opt; if (k in FXOFF && o[k] !== FXOFF[k]) o.last = { ...o.last, [k]: o[k] }; if (!t) setOpt(k, v); else { t[k] = v; if (S.meta) { const m = takes.find(q => q.id === S.meta.id) || S.meta; m.fx = S.meta.fx = { ...t }; clearTimeout(fxT); fxT = setTimeout(() => DB.put(m).catch(() => {}), 400); } } setFx(); ui(); }
$('takeFx').onclick = () => setFxs('on', !takeFx().on);
$('save').onclick = () => S.song && isFile(S.song.id) && S.song.seg.length ? saveAsk() : saveFile();
function singLevel(pcm) { const a = []; for (let i = 0; i + 2048 <= pcm.length; i += 2048) { let s = 0; for (let j = i; j < i + 2048; j += 4) s += (pcm[j] / 32768) ** 2; a.push(10 * Math.log10(s / 512 + 1e-12)); } a.sort((x, y) => x - y); const t = a[a.length - 1 - Math.min(Math.floor(a.length * .05), 23)] ?? -26, v = a.filter(x => x > t - 22); return v.length ? mean(v) : -26; } // 노래한 부분의 평균 크기(dB)
async function wetPcm(pcm, sr, o, up, tell, seg = 60) { // 긴 녹음은 1분씩 나눠 이펙트를 입힌다. 한꺼번에 하면 휴대폰의 메모리가 모자란다. 앞 12초를 겹쳐 돌려서 울림과 컴프레서가 이어지게 한다
  const N = pcm.length + Math.ceil(sr * 3.3), L = sr * seg, X = Math.round(sr * .2), out = new Int16Array(N * 2);
  for (let s = 0; s < N; s += L) {
    if (N - s < L * .4 && s) break; const last = N - s - L < L * .4, a = Math.max(0, s - sr * 12), e = last ? N : Math.min(N, s + L + X), oc = new OfflineAudioContext(2, e - a, sr), m = Math.max(1, Math.min(e, pcm.length) - a), b = oc.createBuffer(1, m, sr), d = b.getChannelData(0); if (N > L * 1.4) tell(Math.round(s / N * 100));
    for (let i = 0; i < m; i++) d[i] = (pcm[a + i] || 0) / 32768 * up.g;
    let v = null; try { await worklet(oc); v = voxNode(oc, { ...voxOpt(o), ref: up.l + 20 * Math.log10(up.g) }); } catch {} const q = voiceFx(oc, irBuffer(oc, o.rvType), v), n = oc.createBufferSource(); q.mix(wetOf(o)); if (!v) q.set(voxOpt(o)); q.out.connect(oc.destination); n.buffer = b; n.connect(q.in); n.start();
    const r = await oc.startRendering(), c = [r.getChannelData(0), r.getChannelData(1)];
    for (let i = s; i < e; i++) { const w = s && i < s + X ? (i - s) / X : 1; for (const k of [0, 1]) { const y = clamp(c[k][i - a], -1, 1) * 32767; out[2 * i + k] = w < 1 ? out[2 * i + k] * (1 - w) + y * w : y; } }
  }
  return out;
}
async function saveAsk() { // 내 파일로 부른 노래: 반주와 함께 저장할지, 목소리만 저장할지
  const s = S, f = mrF.get(s.song.id) || (await DB.getFile(s.song.id).catch(() => null))?.f; if (S !== s) return;
  $('ask').innerHTML = `${askHead('파일로 저장')}<div class="rows_"><button class="btn" data-mix${f ? '' : ' disabled'}>반주와 함께</button><button class="btn" data-dry>목소리만</button></div><p>${f ? '반주와 목소리를 지금 들리는 음량 그대로 합칩니다.' : '노래 파일이 이 기기에서 지워져서 반주를 넣을 수 없습니다.'}</p>`;
  $('ask').onclick = e => { const b = e.target.closest('.rows_ button'); if (!b) return; $('dAsk').close(); b.dataset.mix !== undefined ? saveFile(false, f) : saveFile(); }; $('dAsk').showModal();
}
function mrSegs(s) { // 녹음의 어느 때에 반주의 어디가 들렸는지: [시작, 끝, 시작할 때의 반주 자리, 빠르기]
  const q = s.song, k = 2 ** ((q.k || 0) / 12), w = r => wob(r / k) * k, y = syncOf(), G = q.seg, o = [];
  G.forEach((g, i) => { const p = G[i - 1], n = G[i + 1], t0 = p ? g[0] - p[1] < .8 ? (g[0] + p[1]) / 2 + y : g[0] + y - .15 : g[0] < .7 ? 0 : g[0] + y - .3, t1 = n ? n[0] - g[1] < .8 ? (n[0] + g[1]) / 2 + y : g[1] + y + .15 : s.len + 9, v = g[2] + (t0 - y) * g[3] - w(g[3]); o.push(v < 0 ? [t0 - v / g[3], t1, 0, g[3]] : [t0, t1, v, g[3]]); }); return o;
}
async function withMr(s, segs, f, voice, vc, tell) { // 반주는 키만큼 높거나 낮게 읽히는 속도로 풀고, 길이는 mix.js가 되돌린다
  const sr = s.sr, rate = Math.round(sr / 2 ** ((s.song.k || 0) / 12)), n = Math.ceil((s.len - s.first + 3.3) * sr), gm = (opt.mrVol / 100) ** 1.5, gv = playVolOf(opt.playVol), end = s.len - s.first;
  const b = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await f.arrayBuffer()), mr = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, i) => b.getChannelData(i));
  return apart({ voice, vc, mr, rate, sr, segs, n, gm, gv, end }, tell);
}
async function saveFile(dry, mr, s = S) { // 이펙트를 켜 두었으면 들리는 그대로 저장한다. 원래 소리로도 바로 다시 저장할 수 있다
  const sr = s.sr, o = dry ? NOFX : fxNow(), segs = mr && mrSegs(s); let blob; $('save').disabled = true; // 만드는 동안 다른 화면으로 가도 처음 값 그대로 만든다
  toast('파일을 만드는 중입니다.', 60000);
  try {
    const pcm = await soundOf(s); toast('파일을 만드는 중입니다.', 60000);
    const wet = !dry && fxAny(o), up = gainOf(pcm);
    const say = k => toast(`파일을 만드는 중입니다. ${Math.round(k)}%`, 60000); let v = wet ? await wetPcm(pcm, sr, o, up, k => say(mr ? k / 2 : k)) : pcmUp(pcm, up.g); if (mr) v = await withMr(s, segs, mr, v, wet ? 2 : 1, p => say(50 + p * 50));
    blob = wavBlob(v, sr, wet || mr ? 2 : 1);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = ((s.meta?.name || '녹음') + (mr ? ' (반주 포함)' : dry ? ' (원본)' : '')).replace(/[\\/:*?"<>|]/g, '-') + '.wav'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    const yt = s.song && !isFile(s.song.id) ? ' 유튜브 반주는 들어가지 않습니다.' : '';
    mr ? toast('반주와 함께 저장했습니다.', 3000) : wet ? toast('이펙트를 넣어 저장했습니다.' + yt, 9000, ['이펙트 없이도 저장', () => saveFile(true, null, s)]) : toast('파일로 저장했습니다.' + yt, 3000);
  } catch { toast('저장하지 못했습니다. 녹음이 길면 나눠서 저장해 보세요.'); }
  $('save').disabled = false;
}

// ---- 모양 찍기: 지금 화면에 보이는 곡선을 그대로 남긴다. 조용하면 마지막으로 소리가 났을 때의 곡선이다 ----
function shoot() {
  let q = heard; if (review()) { q = specFrame(); if (q && q.m === null) q = null; }
  if (!q) return toast(review() ? '여기에는 목소리가 없습니다. 목소리가 있는 곳으로 옮긴 뒤 캡처해 주세요.' : '먼저 소리를 내 주세요. 방금 낸 소리의 주파수가 캡처됩니다.');
  shots.push({ id: ++shotId, e: Float32Array.from(q.b, v => v - q.top), h: q.h ?? null, m: Math.round(q.m), on: true });
  if (shots.length > 4) shots.shift(); shots.forEach((s, i) => { if (i < shots.length - 2) s.on = false; }); // 새로 찍은 것과 바로 전 것만 겹쳐 보인다
  shotUI(); draw();
}
let hotShot = null;
$('shots').onpointerover = e => { hotShot = +e.target.closest('.shot')?.firstElementChild.dataset.id || null; draw(); }; $('shots').onpointerleave = () => { hotShot = null; draw(); };
function shotUI() {
  patch($('shots'), timed() ? '' : shots.map(s => `<span class="shot" data-c="${s.id}" style="--c:${headCol(s.h)}"><button data-id="${s.id}" aria-pressed="${s.on}" title="${s.on ? '숨기기' : '겹쳐 보기'}"><i></i>${name(s.m)}${s.h === null ? '' : `<em>${HN[headK(s.h)]}</em>`}</button><button data-del="${s.id}" aria-label="지우기">${ic('x')}</button></span>`).join(''));
}
$('shots').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.del) shots = shots.filter(s => s.id !== +b.dataset.del); else { const s = shots.find(s => s.id === +b.dataset.id); s.on = !s.on; } shotUI(); draw(); };

// ---- 그리기 ----
const FONT = 'Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const font = (px, w = 500) => `${w} ${px}px ${FONT}`, vCol = v => v === 9 ? C.ink : v ? C.off : C.ok, octCol = m => C.oct[clamp(Math.floor(m / 12) - 3, 0, 4)];
const cvs = { cv: null, sp: null };
for (const id of ['cv', 'sp']) { const c = $(id), o = cvs[id] = { c, g: c.getContext('2d'), w: 0, h: 0 }; new ResizeObserver(() => { const r = devicePixelRatio; o.w = c.clientWidth; o.h = c.clientHeight; c.width = o.w * r; c.height = o.h * r; o.g.setTransform(r, 0, 0, r, 0, 0); draw(); }).observe(c); }
const keyW = w => opt.naming === 'oct' ? w < 700 ? 56 : 72 : w < 700 ? 46 : 62, blackW = KW => Math.round(KW * (KW > 50 ? .56 : .4)), STRIP = 22;
const rowsNow = () => rows || (timed() && S?.fit !== undefined || S?.saved && S.notes.length ? clamp((S.fit ?? 12) + 9, 16, 30) : cvs.cv.h < 240 ? 13 : 18);
function recenter(m) { const R = rowsNow(), hi = center + R / 2 - 1.5, lo = center - R / 2 + 2; return m > hi ? m - hi : m < lo ? m - lo : 0; }
function draw() { const a = cvs.cv, b = cvs.sp; if (a.w && a.h > 40) paint(a.g, a.w, a.h); if (b.w && b.h > 30 && !$('spec').hidden) (panelOf()?.paint || paintSpec)(b.g, b.w, b.h); if (mode === 'train' && phase === 'done') paintRes(); if (pip) paintPip(); }
function frame() { // 지금 화면에 보일 순간
  if (live()) return { m: now.m, n: now.n, v: now.v, off: now.off, ref: now.ref, h: now.h, hk: now.hk, x: now, t: viewT - LAG, live: true };
  if (!review()) return null;
  const s = S.samples[Math.min(lower(S.samples, viewT), S.samples.length - 1)];
  if (s.m === null || Math.abs(s.t - viewT) > .3) return { m: null, h: null, t: viewT };
  const n = S.notes.find(n => s.t >= n.t0 && s.t < n.t1), ref = n ? noteAt(n, s.t) : s.n; return { m: s.m, n: s.n, v: s.v, off: (s.m - ref) * 100, ref, h: s.h, x: specAt(s.t), t: s.t };
}
const specAt = t => { const a = S.spec, i = Math.min(lower(a, t), a.length - 1), s = a[i]; return s && s.m !== null && Math.abs(s.t - t) < .2 ? { ...s, p: s.F?.[0] ? Math.log2(s.F[0] / midiToHz(s.m, opt.a4)) : null } : null; };
// 이어진 소리를 흉성·믹스·두성 구간으로 묶는다: [시작, 끝, 0 흉성 · 1 믹스 · 2 두성]. 경계에서 잘게 끊기지 않게 조금 버틴다
const Z3 = ['흉성', '믹스', '두성'];
function zones(a, i, end) {
  const o = []; let c = null;
  for (; i < a.length && a[i].t < end; i++) {
    const q = a[i], h = q.m === null ? null : q.h; if (h === null || h === undefined) { if (c && q.t - c[1] > .15) c = null; continue; }
    let z = h < HE[0] ? 0 : h < HE[2] ? 1 : 2; if (c && q.t - c[1] < .2) { if (z !== c[2] && Math.abs(h - HE[(z > c[2] ? c[2] : c[2] - 1) * 2]) < .04) z = c[2]; if (z === c[2]) { c[1] = q.t; continue; } c[1] = q.t; }
    o.push(c = [q.t, q.t, z]);
  }
  return o;
}
function share(a) { const n = [0, 0, 0]; for (const z of zones(a, 0, 1e9)) n[z[2]] += z[1] - z[0]; const s = n[0] + n[1] + n[2]; return s > .5 ? n.map(v => Math.round(v / s * 100)) : null; }
function keyboard(g, h, KW, y, rh, from, to, lit, col) {
  const wide = KW > 60, oct = opt.naming === 'oct', bw = blackW(KW); // 옥타브 표기는 글자가 길어서 건반을 조금 넓히고 음마다 다 적는다
  g.save(); g.beginPath(); g.rect(0, 0, KW, h); g.clip();
  g.fillStyle = C.key; g.fillRect(0, 0, KW, h);
  for (let m = from; m <= to; m++) if (!isBlack(m)) {
    const [a, b] = whiteSpan(m), t = y(b), l = y(a), on = m === lit;
    if (on || m === target) { g.fillStyle = on ? col : C.keyon; g.fillRect(0, t, KW, l - t); }
    g.fillStyle = C.keyl; g.fillRect(0, Math.round(l), KW, 1);
    if (rh > (oct ? 10 : 13) || m % 12 === 0) { g.textAlign = 'right'; g.fillStyle = on ? C.over : m === target ? '#141518' : C.keyt; g.font = font(rh < 13 ? 11 : wide ? 13 : 12, m % 12 === 0 || on ? 700 : 500); g.fillText(name(m), KW - 6, y(m) + (oct || isBlack(m + 1) === isBlack(m - 1) ? 0 : isBlack(m + 1) ? -rh * .22 : rh * .22) * .6); }
  }
  g.textAlign = 'left'; g.fillStyle = C.kedge; g.fillRect(KW - 1, 0, 1, h);
  for (let m = from; m <= to; m++) if (isBlack(m)) {
    const on = m === lit, tag = (on || m === target) && rh > 15; g.font = font(11, 700); const kw = tag && (wide || oct) ? Math.max(bw, g.measureText(name(m)).width + 9) : bw;
    g.fillStyle = on ? col : m === target ? C.keyon : C.keyb; g.beginPath(); g.roundRect(0, y(m) - rh * .4, kw, rh * .8, [0, 3, 3, 0]); g.fill(); if (tag) { g.fillStyle = on ? C.over : '#141518'; g.fillText(name(m), wide || oct ? 4 : bw + 2, y(m)); }
  }
  g.restore();
}
function arrow(g, x, y, s, up) { g.beginPath(); g.moveTo(x, y + (up ? -s : s) * .5); g.lineTo(x + s * .62, y + (up ? s : -s) * .5); g.lineTo(x - s * .62, y + (up ? s : -s) * .5); g.fill(); }
function paint(g, w, h, small) {
  const strip = small ? 0 : STRIP, ph = h - strip, KW = small ? 0 : keyW(w), R = small ? 9 : rowsNow(), rh = ph / R, y = m => ph / 2 - (m - center) * rh;
  const free = !timed() && !S?.saved, L = live(), hx = Math.round(KW + (w - KW) * (free ? .86 : S?.saved ? .5 : .3)), sc = (w - KW) / clamp((w - KW) / 130, 3.5, 9), x = t => hx + (t - viewT) * sc;
  const cur = frame(), t0 = viewT - (hx - KW) / sc - .2, t1 = viewT + (w - hx) / sc + .2, from = Math.floor(center - R / 2) - 1, to = Math.ceil(center + R / 2) + 1;
  const col = cur && cur.m !== null ? hCol(cur.h ?? (L ? last.h : null)) : C.muted, sung = cur && cur.m !== null;
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = g.lineCap = 'round';
  g.fillStyle = C.stage; g.fillRect(0, 0, w, h);
  // 지금 부르는 음(또는 정한 목표 음)의 맞는 범위를 옅게 깔아 준다
  const lane = free && target !== null ? target : free && sung ? cur.n : null, tb = rh * opt.tol / 50;
  if (lane !== null) { g.globalAlpha = target !== null ? .2 : .13; g.fillStyle = sung ? col : C.ink; g.fillRect(KW, y(lane) - tb / 2, w, tb); g.globalAlpha = 1; }
  if (mode === 'ear' && phase === 'ready') { g.fillStyle = C.ink; g.globalAlpha = .06; g.fillRect(KW, y(opt.eHi + .5), w, (opt.eHi - opt.eLo + 1) * rh); g.globalAlpha = 1; } // 문제가 나올 음역
  const pas = mode === 'train' && !S?.saved && PAS[opt.pas] || [], pasY = ([a, b]) => [Math.max(0, y(b + .5)), Math.min(ph, y(a - .5))];
  for (const p of pas) { const [a, b] = pasY(p); if (b <= a) continue; g.fillStyle = C.mix; g.globalAlpha = .13; g.fillRect(KW, a, w, b - a); g.globalAlpha = .4; for (const m of [p[0] - .5, p[1] + .5]) if (y(m) > 0 && y(m) < ph) g.fillRect(KW, Math.round(y(m)), w, 1); g.globalAlpha = 1; }
  // 가로선의 위치가 곧 정확한 음 높이
  for (let m = from; m <= to; m++) { const c0 = m % 12 === 0; g.fillStyle = c0 ? C.strong : isBlack(m) ? C.faint : C.line; g.fillRect(KW, Math.round(y(m) - .5), w, 1); }
  if (S) { g.fillStyle = C.faint; for (let s = Math.max(Math.ceil(S.first), Math.ceil(t0)); s < t1; s++) g.fillRect(Math.round(x(s)), 0, 1, ph); }
  if (free && target !== null) { g.fillStyle = C.ink; g.fillRect(KW, Math.round(y(target) - 1), w, 2); }
  g.save(); g.beginPath(); g.rect(KW, 0, w - KW, ph); g.clip();
  if (S) {
    if (rec && free) { const a = Math.max(KW, x(rec.from)); g.fillStyle = C.rec; g.globalAlpha = .07; g.fillRect(a, 0, hx - a, ph); g.globalAlpha = 1; g.fillRect(a, 0, hx - a, 3); }
    if (S.kind === 'ear' && !small) for (const r of S.rounds) for (const [a, b, sing] of [[r.t0, r.t1, 0], [r.s0, r.end, 1]]) if (b > t0 && a < t1) { g.fillStyle = sing ? C.sing : C.hear; g.fillRect(x(a), 0, (b - a) * sc, ph); g.fillStyle = sing ? C.ink : C.muted; g.font = font(13, 700); g.fillText(sing ? '따라 부르기' : '듣기', Math.max(x(a), Math.min(KW, x(b) - 80)) + 8, 15); }
    for (const c of S.cues) if (c.t1 > t0 && c.t0 < t1 && c.m !== null && (S.kind === 'train' || shown({ rep: c.rep, score: S.rounds[c.rep]?.score }))) { g.strokeStyle = C.dim; g.lineWidth = 1.5; g.setLineDash([3, 5]); g.beginPath(); if (c.v) cueWave(g, c, x, y); else g.roundRect(x(c.t0) + 1, y(c.m) - 7, Math.max(4, (c.t1 - c.t0) * sc - 3), 14, 4); g.stroke(); g.setLineDash([]); if (w < 620 && phase === 'ready' && mode === 'train' && !c.v && !c.rep) { g.fillStyle = C.muted; g.font = font(13, 500); g.fillText('피아노', x(c.t0) + 3, y(c.m) - 17); } }
    for (const n of S.notes) if (n.t1 > t0 && n.t0 < t1) {
      const a = x(n.t0) + 1, b = x(n.t1) - 2, hide = S.kind === 'ear' && !shown(n);
      if (hide) { const on = cur && cur.t >= n.t0 && cur.t < n.t1; g.fillStyle = on ? C.hideOn : C.hide; g.beginPath(); g.roundRect(a, 30, b - a, ph - 38, 6); g.fill(); continue; } // 높이는 숨기고 언제 부를지만 보여 준다
      const bh = Math.max(10, tb), y0 = y(n.m), y1 = y(n.m2 ?? n.m);
      g.fillStyle = n.score === undefined ? C.note : n.score >= 70 ? C.nOk : n.dev === null || n.v && Math.abs(n.dev) <= opt.tol + 10 ? C.nNo : n.dev > 0 ? C.nHi : C.nLo;
      if (n.v) { // 비브라토는 목표 속도의 물결로 그린다
        g.beginPath(); for (let X = a; X <= b; X += 2) { const Y = y(n.m + .5 * Math.sin(2 * Math.PI * n.v.r * (X - a) / sc)); X === a ? g.moveTo(X, Y) : g.lineTo(X, Y); } g.strokeStyle = g.fillStyle; g.lineWidth = Math.max(7, tb * .7); g.stroke(); if (n.score >= 70) { g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(); }
        g.fillStyle = C.ink; g.font = font(14, 700); if (b - a > g.measureText(n.syl).width) g.fillText(n.syl, a + 3, y(n.m + .5) - bh / 2 - 12); continue;
      }
      g.beginPath(); if (y0 === y1) g.roundRect(a, y0 - bh / 2, b - a, bh, 5); else { g.moveTo(a, y0 - bh / 2); g.lineTo(b, y1 - bh / 2); g.lineTo(b, y1 + bh / 2); g.lineTo(a, y0 + bh / 2); g.closePath(); } g.fill(); if (n.score >= 70) { g.strokeStyle = C.ink; g.lineWidth = 1.5; g.stroke(); } // 맞게 부른 음은 테두리가 켜진다
      g.fillStyle = C.ink; g.font = font(14, 700); const lab = n.syl ?? name(n.m); if (b - a > g.measureText(lab).width) g.fillText(lab, a + 3, Math.min(y0, y0 - bh / 2) - 12);
    }
    // 부른 음정: 선의 색은 그때의 흉성↔두성 비율. 판정이 없는 짧은 순간은 바로 앞의 색을 잇는다
    const a = S.samples; let open = false, pv = null, pc = null;
    g.lineWidth = small ? 3 : 3.5;
    for (let i = Math.max(1, lower(a, t0)); i < a.length && a[i].t < t1; i++) {
      const p = a[i - 1], q = a[i];
      if (p.m === null || q.m === null || q.t - p.t > .22 || Math.abs(p.m - q.m) > 3) { if (open) g.stroke(); open = false; pc = null; continue; }
      const c = q.h === null || q.h === undefined ? pc ?? hCol(null) : pc = hCol(q.h); if (!open || c !== pv) { if (open) g.stroke(); g.beginPath(); g.strokeStyle = c; g.moveTo(x(p.t), y(p.m)); open = true; pv = c; }
      g.lineTo(x(q.t), y(q.m));
    }
    if (open) g.stroke();
  }
  if (!free || !L) { g.fillStyle = C.muted; g.fillRect(hx, 0, 1, ph); }
  if (sung) {
    const cy = y(cur.m), dx = L ? hx : x(cur.t);
    g.globalAlpha = .22; g.fillStyle = col; g.beginPath(); g.arc(dx, cy, 13, 0, 7); g.fill(); g.globalAlpha = 1; g.beginPath(); g.arc(dx, cy, 6.5, 0, 7); g.fill();
  }
  g.restore();
  if (small) return;
  if (pas.length) { // 파사지오의 이름표. 둘 다 화면 밖이면 가까운 쪽이 어느 방향에 있는지 가장자리에 적는다
    const tag = (t, m, up) => { g.font = font(12, 700); const a = up === undefined ? 0 : 14, W = g.measureText(t).width + a + 12; g.fillStyle = C.stage; g.globalAlpha = .8; g.beginPath(); g.roundRect(KW + 6, m - 9, W, 18, 4); g.fill(); g.globalAlpha = 1; g.fillStyle = C.mix; if (a) arrow(g, KW + 17, m, 8, up); g.fillText(t, KW + 12 + a, m + 1); };
    const see = pas.map((p, i) => [i, ...pasY(p)]).filter(q => q[2] - q[1] > 8), up = pas[0][0] > center, i = up ? 0 : 1;
    for (const [i, a, b] of see) tag(`${i + 1}차${phase === 'run' && w < 620 ? '' : ' 파사지오'}`, (a + b) / 2);
    if (!see.length) tag(`${i + 1}차 파사지오 ${name(pas[i][up ? 0 : 1])}`, up ? 14 : ph - 14, up);
  }
  // 발성 띠: 음정과 같은 시간축에 흉성·믹스·두성을 색과 글자로 적는다. 색은 오른쪽 "발성" 칸과 같다
  g.fillStyle = C.strip; g.fillRect(0, ph, w, strip); g.font = font(12, 700); g.save(); g.beginPath(); g.rect(KW, ph, w - KW, strip); g.clip();
  if (S) for (const [a, b, z] of zones(S.samples, Math.max(0, lower(S.samples, t0 - 8)), t1)) {
    const xa = x(a), xb = Math.max(x(b), xa + 2); if (xb < KW) continue; const zc = ZC[z]; g.fillStyle = zc; g.beginPath(); g.roundRect(xa, ph + 3, xb - xa - 1, strip - 5, 4); g.fill();
    const l = Math.max(xa, KW), tw = g.measureText(Z3[z]).width; if (xb - l > tw + 12) { g.fillStyle = C.over; g.fillText(Z3[z], l + 6, ph + strip / 2 + 1); }
  }
  g.restore(); g.fillStyle = C.stage; g.fillRect(0, ph, KW, strip); g.font = font(12, 500); g.fillStyle = C.muted; g.textAlign = 'right'; g.fillText('발성', KW - 6, ph + strip / 2 + 1); g.textAlign = 'left';
  keyboard(g, ph, KW, y, rh, from, to, sung ? cur.n : null, sung ? hTxt(cur.h ?? (L ? last.h : null)) : col);
}
// ---- 주파수 화면: 내 목소리의 원래 모양이 주인공이고, 배음 표시는 옅게 얹는다 ----
const xF = (f, w) => w * bandI(f) / (BN - 1), BFS = Array.from({ length: BN }, (_, i) => bandF(i));
function specFrame() {
  if (live()) return disp && { b: disp, top: top_, m: now.m, n: now.n, h: now.h, F: now.F, sd: now.sd, ring: now.ring };
  if (!review() || !S.spec.length) return null;
  let i = Math.min(lower(S.spec, viewT), S.spec.length - 1), s = S.spec[i], past = false;
  if (s.m === null) { while (i > 0 && S.spec[i].m === null && viewT - S.spec[i].t < 5) i--; if (S.spec[i].m !== null) { s = S.spec[i]; past = true; } } // 조용한 곳에서 멈추면 방금 낸 소리를 흐리게 남긴다
  return { past, ...s, b: Float32Array.from(s.b, v => v / 2 - 120) };
}
function paintSpec(g, w, h) {
  const KH = 14, AX = 22, B = h - KH - AX, T = h > 150 ? 28 : 18, RNG = 70, q = specFrame(), y = d => T + (B - T) * clamp(-d / RNG, 0, 1), yt = d => T - (B - T) * d / RNG, X = i => w * i / (BN - 1);
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineJoin = g.lineCap = 'round';
  g.fillStyle = C.stage; g.fillRect(0, 0, w, h);
  for (let e = 10; e <= 10000; e *= 10) for (let k = 1; k < 10; k++) { const f = e * k; if (f > FLO && f < FHI) { g.fillStyle = k === 1 ? C.line : C.faint; g.fillRect(Math.round(xF(f, w)), 0, 1, B); } }
  const curve = v => { g.moveTo(0, v(0)); for (let i = 1; i < BN - 1; i++) g.quadraticCurveTo(X(i), v(i), (X(i) + X(i + 1)) / 2, (v(i) + v(i + 1)) / 2); g.lineTo(w, v(BN - 1)); };
  if (!timed()) shots.filter(s => s.on).forEach(s => { // 찍어 둔 모양은 지금 목소리 뒤에 옅게 깐다. 목록에서 짚은 것만 또렷하게
    const c = headCol(s.h), hot = s.id === hotShot, v = i => y(s.e[i]); g.beginPath(); curve(v); g.lineTo(w, B); g.lineTo(0, B); g.fillStyle = c; g.globalAlpha = hot ? .3 : .13; g.fill();
    g.save(); g.beginPath(); g.rect(0, 0, w, B - .5); g.clip(); g.beginPath(); curve(v); g.strokeStyle = c; g.lineWidth = hot ? 1.5 : 1; g.globalAlpha = hot ? 1 : .5; g.stroke(); g.restore(); g.globalAlpha = 1;
  });
  if (q) {
    if (q.past) g.globalAlpha = .45;
    const [r, gg, b] = live() && tint ? tint.map(Math.round) : rgbOf(q.m === null ? null : q.h ?? null), v = i => y(q.b[i] - q.top), gr = g.createLinearGradient(0, T, 0, B); gr.addColorStop(0, `rgba(${r},${gg},${b},${C.fill[0]})`); gr.addColorStop(1, `rgba(${r},${gg},${b},${C.fill[1]})`);
    g.beginPath(); curve(v); g.lineTo(w, B); g.lineTo(0, B); g.fillStyle = gr; g.fill();
    g.save(); g.beginPath(); g.rect(0, 0, w, B - .5); g.clip(); g.beginPath(); curve(v); g.strokeStyle = `rgb(${[r, gg, b].map(c => Math.round(c + (C.edge[0] - c) * C.edge[1]))})`; g.lineWidth = 2; g.stroke(); g.restore(); g.globalAlpha = 1;
    if (q.m !== null && q.ring > .05) { const a = xF(2300, w), z = xF(3300, w); g.save(); g.beginPath(); g.rect(a, 0, z - a, B); g.clip(); g.beginPath(); curve(v); g.lineTo(w, B); g.lineTo(0, B); g.fillStyle = C.ink; g.globalAlpha = q.ring * (q.past ? .3 : .6); g.fill(); g.restore(); } // 링이 커질수록 그 자리의 내 소리가 하얗게 켜진다
  }
  const f0 = q && q.m !== null ? midiToHz(q.m, opt.a4) : null;
  if (f0 && opt.harm) {
    const near = F => { const i = Math.round(bandI(F)); return Math.max(...q.b.subarray(Math.max(0, i - 4), i + 5)) - q.top; }, F = q.F || [], tagged = [];
    if (F[0] && F[1]) { // 입안의 울림: F1과 F2에서 볼록한 옅은 곡선. 실제 소리보다 앞에 나서지 않게 가늘게 긋는다
      const t = tractCurve(F[0], F[1], BFS), at = f => t[Math.round(bandI(f))] ?? -60; let up = -200; for (let k = 1; k <= 4 && f0 * k < 3000; k++) up = Math.max(up, near(f0 * k) - Math.max(-30, at(f0 * k)));
      up = Math.min(up + 2, (T - 6) / (B - T) * RNG); // 봉우리가 화면 위로 잘리지 않게
      const v = i => Math.min(B, yt(t[i] + up)), sd = clamp(q.sd ?? .1, .04, .5), a = xF(F[0] * Math.exp(-sd), w), b = xF(F[0] * Math.exp(sd), w);
      g.fillStyle = C.ink; g.globalAlpha = .06; g.beginPath(); g.roundRect(a, 0, b - a, B, 4); g.fill(); g.globalAlpha = .38; g.beginPath(); let on = false; for (let i = 0; i < BN; i++) if (t[i] !== null) { on ? g.lineTo(X(i), v(i)) : g.moveTo(X(i), v(i)); on = true; } g.strokeStyle = C.ink; g.lineWidth = 1.25; g.stroke(); g.globalAlpha = 1;
      F.slice(0, 2).forEach((f, i) => tagged.push([xF(f, w), clamp(yt(at(f) + up) - 2, 10, B - 12), 'F' + (i + 1), i]));
    }
    g.textAlign = 'center';
    for (let k = 1; k <= 4; k++) { const f = f0 * k, x = xF(f, w); if (f > FHI || k > 2 && x - xF(f0 * (k - 1), w) < 26) break; let Y = Math.max(8, y(near(f)) - 11); for (const [tx, ty] of tagged) if (Math.abs(tx - x) < 24 && Math.abs(ty - Y) < 18) Y = ty + 19; g.font = font(12, k < 3 ? 700 : 500); g.lineWidth = 3; g.strokeStyle = C.stage; g.strokeText('H' + k, x, Y); g.fillStyle = k < 3 ? C.ink : C.muted; g.fillText('H' + k, x, Y); }
    for (const [x, Y, t, i] of tagged) { g.fillStyle = i ? C.tag : C.ink; g.beginPath(); g.roundRect(x - 13, Y - 9, 26, 18, 5); g.fill(); g.font = font(12, 700); g.fillStyle = i ? C.ink : C.inv; g.fillText(t, x, Y + .5); }
    g.textAlign = 'left';
  }
  g.fillStyle = C.line; g.fillRect(0, B, w, 1); g.textAlign = 'center'; g.font = font(12);
  for (const [f, t] of [[100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k']]) if (xF(f, w) < w - 14 && !(f === 2000 && w < 700)) { g.fillStyle = C.dim; g.fillText(t, xF(f, w), B + AX / 2 + 1); }
  { const rs = q?.ring || 0, a = xF(2300, w), b = xF(3300, w); g.fillStyle = C.line; g.fillRect(a, B, b - a, 3); g.fillStyle = C.ink; g.globalAlpha = rs; g.fillRect(a, B, b - a, 3); g.globalAlpha = 1; g.fillStyle = rs > .5 ? C.ink : C.dim; if (w > 330) g.fillText('링', (a + b) / 2 + (w < 700 ? 4 : 0), B + AX / 2 + 1); } // 링: 소리가 뻗을 때 에너지가 모이는 자리
  g.textAlign = 'left';
  // 아래 건반: 위 그래프의 음과 같은 음이 함께 켜진다
  const K = h - KH; g.fillStyle = C.key; g.fillRect(0, K, w, KH); g.fillStyle = C.kedge; g.fillRect(0, K, w, 1);
  const lo = Math.floor(hzToMidi(FLO, opt.a4)), hi = Math.ceil(hzToMidi(FHI, opt.a4)), Z = m => xF(midiToHz(m, opt.a4), w), kw = Z(61) - Z(60), n = q && q.m !== null ? q.n ?? Math.round(q.m) : null, ncol = hCol(q ? q.h ?? (live() ? last.h : null) : null);
  for (let m = lo; m <= hi; m++) if (!isBlack(m)) { const [a, b] = whiteSpan(m), l = Z(a), r = Z(b); if (m === n) { g.fillStyle = ncol; g.fillRect(l, K, r - l, KH); } if (kw > 7 || m % 12 === 0) { g.fillStyle = C.keyl; g.fillRect(Math.round(l), K, 1, KH); } }
  for (let m = lo; m <= hi; m++) if (isBlack(m)) { g.fillStyle = m === n ? ncol : C.keyb; g.fillRect(Z(m) - kw * .4, K, Math.max(1, kw * .8), KH * .6); }
  if (hover !== null) { const f = bandF(hover / w * (BN - 1)), t = `${Math.round(f).toLocaleString()}Hz · ${name(Math.round(hzToMidi(f, opt.a4)))}`; g.fillStyle = C.strong; g.fillRect(hover, 0, 1, B); g.font = font(13, 700); const tw = g.measureText(t).width + 18, tx = clamp(hover - tw / 2, 4, w - tw - 4); g.fillStyle = C.tip; g.beginPath(); g.roundRect(tx, 8, tw, 28, 6); g.fill(); g.fillStyle = C.ink; g.fillText(t, tx + 9, 23); }
}
