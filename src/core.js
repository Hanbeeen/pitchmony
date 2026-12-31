// ---- 화면과 무관한 계산 ----
function rms(buf, s = 0) { let e = 0; for (let i = s; i < buf.length; i++) e += buf[i] * buf[i]; return Math.sqrt(e / (buf.length - s)); }
const hzToMidi = (f, a4 = 440) => 69 + 12 * Math.log2(f / a4);
const midiToHz = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
// samples는 시간순: t 이상인 첫 위치
function lower(samples, t) { let a = 0, b = samples.length; while (a < b) { const k = (a + b) >> 1; samples[k].t < t ? a = k + 1 : b = k; } return a; }
// 앞뒤 0.1초 이동평균: 비브라토를 걷어 낸 중심 음정
function smooth(p) {
  let a = 0, b = 0, s = 0;
  return p.map(q => {
    while (b < p.length && p[b].t <= q.t + .1) s += p[b++].m;
    while (p[a].t < q.t - .1) s -= p[a++].m;
    return s / (b - a);
  });
}
// 비브라토: {rate(Hz), ext(±센트)} 또는 null
function vibrato(p) {
  if (p.length < 20 || p[p.length - 1].t - p[0].t < .6) return null;
  const c = smooth(p), t0 = p[0].t + .1, t1 = p[p.length - 1].t - .1;
  const d = p.map((q, i) => ({ t: q.t, v: (q.m - c[i]) * 100 })).filter(q => q.t >= t0 && q.t <= t1);
  const ext = Math.sqrt(avg(d.map(q => q.v * q.v))) * Math.SQRT2;
  if (ext < 12) return null;
  const z = [];
  let sign = 0;
  for (const q of d) { const s = q.v > ext * .3 ? 1 : q.v < -ext * .3 ? -1 : 0; if (s && s !== sign) { if (sign) z.push(q.t); sign = s; } }
  if (z.length < 5) return null;
  const gaps = z.slice(1).map((t, i) => t - z[i]), g = avg(gaps), rate = 1 / (2 * g);
  if (rate < 3.5 || rate > 9 || Math.sqrt(avg(gaps.map(x => (x - g) ** 2))) / g > .35) return null;
  return { rate, ext };
}
// 음정 곡선을 음표 단위로 나눈다
function segment(samples) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length > 3) {
      const c = smooth(run);
      let n = Math.round(c[0]), from = 0;
      const push = to => {
        const p = run.slice(from, to);
        if (p.length < 4 || p[p.length - 1].t - p[0].t < .15) return;
        const k = Math.floor(p.length * .15), core = p.slice(k, p.length - k), mean = avg(core.map(q => q.m)), nn = Math.round(mean);
        out.push({ t0: p[0].t, t1: p[p.length - 1].t, n: nn, dev: (mean - nn) * 100, sd: Math.sqrt(avg(core.map(q => (q.m - mean) ** 2))) * 100, vib: vibrato(p) });
      };
      for (let i = 1; i < run.length; i++) if (Math.abs(c[i] - n) > .6) { push(i); from = i; n = Math.round(c[i]); }
      push(run.length);
    }
    run = [];
  };
  for (const s of samples) {
    if (s.m === null || run.length && (s.t - run[run.length - 1].t > .12 || Math.abs(s.m - run[run.length - 1].m) > 3)) flush();
    if (s.m !== null) run.push(s);
  }
  flush();
  return out;
}
// 한 번 부른 구간의 요약: 음역과 음마다의 평균 오차(센트)
function analyze(samples) {
  const segs = segment(samples), len = s => s.t1 - s.t0, held = segs.filter(s => len(s) >= .25), per = {};
  if (!held.length) return null;
  held.forEach(s => { const p = per[s.n] ||= { n: s.n, sec: 0, d: 0 }; p.sec += len(s); p.d += s.dev * len(s); });
  return { low: Math.min(...held.map(s => s.n)), high: Math.max(...held.map(s => s.n)), sec: held.reduce((a, s) => a + len(s), 0), per: Object.values(per).map(p => ({ n: p.n, sec: p.sec, dev: p.d / p.sec })) };
}
// 높낮이 판정: 최근 0.36초(비브라토 두 주기쯤)의 평균으로 하고, 음이 바뀌면 새로 시작한다.
// 벗어났다고 바꾸려면 5센트를 더 넘어야 해서 경계에서 깜빡이지 않는다. id가 같으면 같은 음으로 본다
function makeJudge() {
  let id = null, q = [], v = 0, at = 0;
  return (t, m, ref, tol, key = ref) => {
    if (m === null) { id = null; return null; }
    if (key !== id) { id = key; q = []; v = 0; at = t; }
    const o = (m - ref) * 100; if (Math.abs(o) < 50) q = q.filter(x => Math.abs(x[1]) < 80); // 음으로 미끄러져 들어오던 구간은 도착하면 잊는다
    q.push([t, o]); while (q[0][0] < t - .36) q.shift();
    const off = avg(q.map(x => x[1])); v = Math.abs(off) <= tol + (v ? 0 : 5) ? 0 : Math.sign(off);
    return { off, v: t - at < .12 ? 0 : v }; // 음이 바뀌는 순간은 틀린 것이 아니다
  };
}
// p: 반음 단위 음 목록([시작, 끝]은 미끄러지는 음), len: 음 길이(박), last: 마지막 음 길이, gate: 소리 내는 비율
// aim: 이 연습에서 보는 것. 연습마다 결과에 나오는 값이 다르다. say: 발음을 고를 수 있는 연습의 기본 발음
const EXERCISES = [
  { name: '립트릴', aim: 'flow', p: [0, 2, 4, 5, 7, 5, 4, 2, 0], syl: '브르', tip: '입술을 "브르르" 떨면서 끊기지 않게' },
  { name: '허밍', aim: 'flow', p: [0, 2, 4, 2, 0], syl: '음', tip: '입을 다물고 "음" 소리로 이어서' },
  { name: '사이렌', aim: 'slide', p: [[0, 12], [12, 0]], len: 4, last: 4, tip: '한 옥타브를 끊지 않고 미끄러지듯' },
  { name: '마메미모무', aim: 'scale', p: [0, 0, 0, 0, 0], syl: ['마', '메', '미', '모', '무'], tip: '같은 음에서 모음만 바꾸기' },
  { name: '네이 내려오기', aim: 'mix', p: [7, 5, 4, 2, 0], say: '네', tip: '높은 음에서 시작해 다섯 음 내려오기' },
  { name: '스타카토', aim: 'attack', p: [0, 4, 7, 12, 7, 4, 0], gate: .5, last: 1, say: '하', tip: '짧게 끊어서, 소리를 내자마자 음을 맞추기' },
  { name: '롱톤', aim: 'hold', p: [0], last: 8, say: '아', tip: '한 음을 8박 동안 흔들리지 않게' },
  { name: '작게 크게', aim: 'swell', p: [0], last: 12, say: '아', tip: '한 음을 12박 동안 작게, 크게, 다시 작게' },
  { name: '5음 스케일', aim: 'scale', p: [0, 2, 4, 5, 7, 5, 4, 2, 0], say: '아', tip: '다섯 음 올라갔다 내려오기' },
  { name: '볼 부풀리기', aim: 'flow', p: [0, 2, 4, 5, 7, 5, 4, 2, 0], syl: '우', tip: '볼을 부풀리고 좁은 입술로 "우"' },
  { name: '한 옥타브', aim: 'scale', p: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], say: '아', tip: '한 옥타브 올라갔다 내려오기' },
  { name: '아르페지오', aim: 'scale', p: [0, 4, 7, 12, 7, 4, 0], say: '아', tip: '화음을 따라 한 옥타브' },
  { name: '진성↔가성', aim: 'flip', p: [0, 0, 0], len: 4, last: 4, syl: ['진성', '가성', '진성'], tip: '같은 음에서 진성, 가성, 진성' },
  { name: '옥타브 점프', aim: 'scale', p: [0, 12, 0], len: 2, say: '아', tip: '한 옥타브를 한 번에' },
  { name: '반음 스케일', aim: 'scale', p: [0, 1, 2, 3, 4, 3, 2, 1, 0], say: '아', tip: '반음씩 오르내리기' }
];
EXERCISES.push({ name: '워밍업 세트', aim: 'scale', routine: [1, 0, 2, 8, 4, 11], tip: '허밍부터 아르페지오까지 여섯 가지를 이어서' });
// 비브라토: vib는 음마다의 목표 속도(고른 속도의 몇 배인지). null은 곧게 부르는 음. 길이는 빠르기와 상관없이 초로 센다
EXERCISES.push(
  { name: '비브라토', aim: 'vib', p: [0, 0], len: 2, last: 4, vib: [null, 1], tol: 1, syl: ['곧게', '비브라토'], tip: '2초 동안 곧게 부르다가 비브라토' },
  { name: '비브라토 속도', aim: 'vib', p: [0, 0, 0], len: 2, last: 2, vib: [.5, .75, 1], tol: .5, tip: '한 음에서 세 단계로 점점 빠르게' },
  { name: '고음 반복', aim: 'mix', p: [0, 4, 7, 12, 12, 12, 12, 7, 4, 0], say: '네', tip: '한 옥타브 위의 음을 네 번 반복하고 내려오기' });
EXERCISES[2].say = '우'; // 사이렌도 발음을 고를 수 있다
EXERCISES.push(
  { name: '내려오는 사이렌', aim: 'slide', p: [[12, 0]], len: 4, last: 4, say: '우', tip: '한 옥타브를 끊지 않고 내려오기' },
  { name: '한 옥타브 반', aim: 'mix', p: [0, 4, 7, 12, 16, 19, 17, 14, 11, 7, 5, 2, 0], say: '구', tip: '화음을 따라 올라갔다 내려오기' });
// 고르는 화면의 묶음. 번호는 기록과 이어져 있으므로 바꾸지 않는다(3번과 9번은 발음 고르기로 옮겨서 목록에서 뺐다)
const CATS = [['warm', '목 풀기', [0, 1, 2, 15]], ['hold', '호흡', [6, 7]], ['pitch', '음정', [8, 10, 11, 13, 14, 5]], ['mix', '믹스', [4, 19, 18, 20, 12]], ['vib', '비브라토', [16, 17]], ['ear', '듣고 따라하기', []]];
const catOf = i => CATS.find(c => c[2].includes(i))?.[0] ?? 'pitch';
const SYLS = [['아', '아'], ['에', '에'], ['이', '이'], ['오', '오'], ['우', '우'], ['네', '네'], ['구', '구'], ['멈', '멈'], ['하', '하'], ['마메미모무', '마메미모무'], ['음', '허밍 (음)'], ['브르', '립트릴 (브르)']];
// 파사지오(소리가 바뀌기 쉬운 음)의 대략적인 자리. 보컬 교육 단체 IVA의 값: 남자 D#4~E4, G#4~A4, 여자 G#4~A4, D#5~E5
const PAS = { m: [[63, 64], [68, 69]], f: [[68, 69], [75, 76]] };
const pasRoot = (ex, k, reps, dir) => PAS[k][0][1] - exTop(ex) - Math.floor(((ex.routine ? Math.min(reps, 5) : reps) - 1) / 2) * dir; // 반복의 가운데에서 가장 높은 음이 1차 파사지오에 오는 시작 음
const parts = ex => ex.routine ? ex.routine.map(i => EXERCISES[i]) : [ex];
const exTop = ex => Math.max(...parts(ex).flatMap(e => e.p.flat()));
const noteAt = (n, t) => n.m2 === undefined ? n.m : n.m + (n.m2 - n.m) * Math.max(0, Math.min(1, (t - n.t0) / (n.t1 - n.t0)));
// 비브라토의 속도와 길이. 떨림은 음마다 위로 올라가는 데서 시작하고, 횟수가 딱 떨어지게 길이를 맞춰서 다음 음으로 자연스럽게 이어진다
const VIBE = 50, VIBN = 5, vibRate = (vr, k) => { const lo = Math.max(1, vr / 2); return k === 1 ? vr : Math.round((lo + (vr - lo) * (2 * k - 1)) * 4) / 4; }; // VIBE: 들려주고 그리는 폭(±센트), VIBN: 한 음에서 적어도 떠는 횟수. 중간 속도는 0.25 단위로 맞추고, 초당 한 번보다 느린 속도는 쓰지 않는다
const vibLen = (r, sec, n) => Math.ceil(Math.max(sec * r, n) - 1e-6) / r; // 적어도 sec초, n번
const vibCents = (r, t) => r ? VIBE * Math.sin(2 * Math.PI * r * t) : 0;
function vibDemo(e, vr) { // 부르기 전에 들려줄 떨림: [{ d 길이(초), r 초당 횟수(0은 곧게) }]
  const R = e.vib.filter(k => k !== null).map(k => vibRate(vr, k)), one = R.length === 1; return [...(e.vib[0] === null ? [{ d: .8, r: 0 }] : []), ...R.map(r => ({ d: one ? vibLen(r, 2, 5) : vibLen(r, 1.2, r < 2 ? 3 : 4), r }))];
}
function buildExercise(ex, root, reps, dir, bpm, vr = 4, say) { // say: 고른 발음
  const b = ex.vib ? 1 : 60 / bpm, notes = [], cues = [];
  let t = 1, rep = 0;
  if (ex.routine) reps = Math.min(reps, 5);
  for (const e of parts(ex)) {
    for (let r = 0; r < reps; r++, rep++) {
      const base = root + r * dir, first = [e.p[0]].flat()[0];
      const v = e.vib && vibDemo(e, vr), L = v ? v.reduce((s, q) => s + q.d, 0) : 1.5 * b;
      cues.push({ t0: t, t1: t + L, m: base + first, base, rep, ex: e, ...(v && { v }) });
      t += L + (v ? 1 : .5 * b);
      e.p.forEach((x, i) => {
        const r = e.vib && e.vib[i] !== null ? vibRate(vr, e.vib[i]) : 0, l0 = (i === e.p.length - 1 ? e.last || 2 : e.len || 1) * b, l = r ? vibLen(r, l0, VIBN) : l0, [m, m2] = [x].flat();
        const n = { t0: t, t1: t + l * (e.gate || 1), m: base + m, rep, syl: (Array.isArray(e.syl) ? e.syl[i] : e.syl) || (say && !ex.routine ? say.length > 2 ? say[i % say.length] : say : e.say) || '아' };
        if (r) { n.v = { r, tol: Math.min(e.tol, r / 4) }; if (!e.syl) n.syl = `초당 ${r}번`; } // 느릴수록 조금만 달라도 다른 박자가 된다
        if (m2 !== undefined) n.m2 = base + m2;
        notes.push(n); t += l;
      });
      t += b;
    }
    if (ex.routine) t += 2 * b;
  }
  return { notes, cues, end: t };
}
// ---- 연습을 재는 도구 ----
// 여기서 쓰는 D: { samples 화면의 음정 { t, m 음높이, h 두성의 몫, lv 크기 }, lev 소리가 없을 때까지 다 적은 크기 { t, lv }, P 5ms마다 잰 음높이 { t, c 센트 }, lag 노래가 밀린 시간(초), tol 맞다고 보는 범위(센트), a4 }
const sd_ = a => { if (a.length < 3) return 0; const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); }, ramp01 = (x, a, b) => Math.max(0, Math.min(1, (x - a) / (b - a))), HLAG = .13; // HLAG: 발성 판정이 음정보다 늦게 따라오는 시간
const cutOf = (a, t0, t1) => a.slice(lower(a, t0), lower(a, t1)), repsOf = ns => [...new Set(ns.map(n => n.rep))].map(r => ns.filter(n => n.rep === r));
// 블루투스 이어폰이나 늦은 반응 때문에 노래 전체가 밀려도 음정이 틀렸다고 보지 않게, 음표와 가장 잘 겹치는 시간 차이(-0.1~0.45초)를 찾는다. 옥타브가 달라도 겹친 것으로 본다
function lagOf(notes, samples) {
  if (!notes.length) return 0; const q = []; let sum = 0, best = 0, bl = 0; const J = [];
  for (let i = lower(samples, notes[0].t0 - .4), e = notes[notes.length - 1].t1 + .6; i < samples.length && samples[i].t < e; i++) { const s = samples[i], x = samples[i + 1]; if (s.m === null) continue; const d = x ? Math.min(.1, x.t - s.t) : .016; q.push([s.t, s.m, d]); sum += d; }
  if (sum < .3) return 0;
  for (let L = -.1; L < .451; L += .01) {
    let j = 0, v = 0; for (const [t, m, d] of q) { const u = t - L; while (j < notes.length - 1 && notes[j].t1 <= u) j++; const n = notes[j]; if (u < n.t0 || u >= n.t1) { v -= .35 * d; continue; } let o = m - noteAt(n, u); o -= 12 * Math.round(o / 12); v += d * Math.max(0, 1 - Math.abs(o) / 1.2); }
    J.push([L, v]); if (v > best) { best = v; bl = L; }
  }
  if (best < sum * .25) return 0; // 다른 노래를 불렀다
  return J.filter(x => x[1] >= best - sum * .008).reduce((a, x) => Math.abs(x[0]) < Math.abs(a) ? x[0] : a, bl);
}
// 앞뒤 w초 이동평균(voiced 표본만). 음정 차이는 센트로 돌려준다
function centers(q, ref, w = .1) { let a = 0, b = 0, s = 0; const v = q.map(x => (x.m - (typeof ref === 'function' ? ref(x.t) : ref)) * 100); return q.map((x, i) => { while (b < q.length && q[b].t <= x.t + w) s += v[b++]; while (q[a].t < x.t - w) s -= v[a++]; return s / (b - a); }); }
// 소리가 이어진 토막과 끊긴 곳. 화면이 잠깐 멈춰서 표본이 빈 것은 끊긴 것이 아니다. 크기도 함께 봐서 0.1초쯤 짧게 끊긴 것까지 찾고, 크기가 그대로인데 음정만 놓친 것은 이어진 것으로 본다
function soundOf_(D, a, b, drop = 13) { // drop: 크기가 이만큼(dB) 꺼지면 끊긴 것
  const S_ = D.samples, lev = D.lev ? cutOf(D.lev, a - .3, b + .1) : [], dips = [], fl = D.floor ?? -90; let ref = -120, last = null, dip = null;
  for (const x of lev) { const dt = last ? Math.min(.05, x.t - last) : 0; last = x.t; ref = Math.max(ref - 9 * dt, x.lv); const th = Math.max(ref - drop, fl + 5), low = x.lv < th && ref > fl + 12; if (low) { if (!dip) dips.push(dip = [x.t, x.t]); dip[1] = x.t; } else dip = null; }
  const gaps = [], runs = []; let s0 = null, e0 = null, off = false;
  for (let i = lower(S_, a); i < S_.length && S_[i].t < b; i++) { const q = S_[i]; if (q.m === null) { off = true; continue; } if (e0 === null) s0 = q.t; else if (off && q.t - e0 > .15) gaps.push([e0, q.t]); e0 = q.t; off = false; }
  if (e0 === null) return { runs: [], breaks: [], best: 0, sum: 0, t0: null, t1: null };
  const live = g => lev.length > 5 && g[1] - g[0] < .4 && !dips.some(d => d[1] - d[0] > .045 && d[1] > g[0] && d[0] < g[1]); // 크기는 그대로였다
  const br = [...gaps.filter(g => !live(g)), ...dips.filter(d => d[1] - d[0] > .055 && d[0] > s0 + .05 && d[1] < e0 - .03)].sort((x, y) => x[0] - y[0]), M = []; for (const g of br) { const p = M[M.length - 1]; if (p && g[0] < p[1] + .06) p[1] = Math.max(p[1], g[1]); else M.push([...g]); }
  let c = s0; for (const g of M) { runs.push([c, g[0]]); c = g[1]; } runs.push([c, e0]); const len = runs.map(r => Math.max(0, r[1] - r[0]));
  return { runs, breaks: M, best: Math.max(...len), sum: len.reduce((x, y) => x + y, 0), t0: s0, t1: e0 };
}
// 크기 곡선: 방 소리를 빼고 앞뒤 w초로 고르게 한다 [{ t, v dB }]
function loudOf(D, a, b, w = .12, runs) { // runs: 이어진 토막 안쪽만 본다
  let x = cutOf(D.lev?.length ? D.lev : D.samples.filter(s => s.m !== null), a, b); if (runs) x = x.filter(s => runs.some(r => s.t > r[0] + .14 && s.t < r[1] - .1)); const fl = 10 ** ((D.floor ?? -120) / 10), p = x.map(s => 10 * Math.log10(Math.max(10 ** ((s.lv ?? -90) / 10) - fl, fl * .3, 1e-12))); let i = 0, j = 0, s = 0;
  return x.map(q => { while (j < x.length && x[j].t <= q.t + w) s += p[j++]; while (x[i].t < q.t - w) s -= p[i++]; return { t: q.t, v: s / (j - i) }; });
}
const onOf = (f, T) => f.t0 === null ? 0 : Math.min(1, (f.t1 - f.t0) / Math.max(.2, T - .25)) * f.sum / Math.max(.01, f.t1 - f.t0); // 부른 시간 가운데 소리가 난 비율. 앞뒤로 조금 짧은 것은 봐준다
const flat_ = (l, runs, w = .5) => { const q = l.filter(x => runs.some(r => x.t > r[0] + .1 && x.t < r[1] - .1)); if (q.length < 20) return 0; let i = 0, j = 0, s = 0; return sd_(q.map(x => { while (j < q.length && q[j].t <= x.t + w) s += q[j++].v; while (q[i].t < x.t - w) s -= q[i++].v; return x.v - s / (j - i); })); }; // 느린 변화(음을 따라 커지는 것)를 뺀 출렁임
const midH = (D, a, b) => { const q = cutOf(D.samples, a, b).filter(s => s.m !== null && s.h !== null && s.h !== undefined).map(s => s.h); return q.length > 4 ? median(q) : null; };
const inMix = h => ramp01(h, .15, .3) * (1 - ramp01(h, .7, .85)); // 믹스 범위(0.3~0.7)면 1, 흉성이나 두성 끝으로 갈수록 0
// ---- 연습마다 보는 것 하나. 한 번(rep)을 읽어서 부르는 동안의 그림과 결과가 같은 값을 쓴다 ----
const READ = {
  flow(r, D, a, b) { const f = soundOf_(D, a, b + .05); return { ...f, on: onOf(f, b - a), ld: flat_(loudOf(D, a, b), f.runs) }; },
  slide(r, D, a, b) { // 음을 따라 발성이 어디에서 바뀌는지, 음이 갑자기 튄 곳
    const f = soundOf_(D, a, b + .05), way = r.map(n => { const up = n.m2 > n.m, q = cutOf(D.samples, n.t0 + D.lag, n.t1 + D.lag + HLAG).filter(s => s.m !== null), hs = q.filter(s => s.h !== null && s.h !== undefined), pts = []; for (const s of hs) { const p = q[lower(q, s.t - HLAG)]; if (p && Math.abs(p.t - s.t + HLAG) < .06) pts.push([p.m, s.h, p.t]); }
      let z = null, c = 0, flip = null; for (let i = 0; i < pts.length && !flip; i++) { const k = pts[i][1] >= .5; if (z === null) z = k; else if (k === z) c = 0; else if (++c > 4) { let j = i - 4, best = .2; const at = pts[j][2]; for (let x = i; x > 3 && pts[x][2] > at - .9; x--) { const u = pts[x][1], d = k ? u - pts[x - 3][1] : pts[x - 3][1] - u; if (d > best && (k ? u > .38 : u < .62)) { best = d; j = x - 1; } } flip = { m: Math.round(pts[j][0]), t: pts[j][2], up }; } } return { up, pts, flip }; }); // 갑자기 바뀐 자리가 있으면 그 음, 서서히 바뀌었으면 반을 넘은 음
    const P = cutOf(D.P || [], a, b), jumps = []; let i = 0; for (let j = 1; j < P.length; j++) { while (P[i].t < P[j].t - .045) i++; const d = P[j].c - P[i].c, n = r.find(n => P[j].t < n.t1 + D.lag) || r[r.length - 1], sl = 100 * (n.m2 - n.m) / (n.t1 - n.t0) * (P[j].t - P[i].t); if (Math.abs(d - sl) > 140 && Math.abs(d) < 1100 && !(jumps.length && P[j].t - jumps[jumps.length - 1].e < .3)) jumps.push({ t: P[i].t, e: P[j].t, m: 69 + (P[i].c - 1200 * Math.log2((D.a4 || 440) / 440)) / 100, d }); else if (jumps.length && Math.abs(d - sl) > 140) jumps[jumps.length - 1].e = P[j].t; }
    const m = cutOf(D.samples, a, b).filter(s => s.m !== null).map(s => s.m).sort((x, y) => x - y), lo = m.length ? m[Math.floor(m.length * .02)] : null, hi = m.length ? m[Math.floor(m.length * .98)] : null, T = r.flatMap(n => [n.m, n.m2]), reach = m.length ? ramp01(Math.min(hi, Math.max(...T)) - Math.max(lo, Math.min(...T)), 2, Math.max(...T) - Math.min(...T) - 1) : 0;
    return { ...f, on: onOf(f, b - a), way, jumps, lo, hi, reach }; },
  hold(r, D, a, b) { const n = r[0], f = soundOf_(D, a, b + .05), q = cutOf(D.samples, a, b).filter(s => s.m !== null), c = centers(q, n.m, .11), pts = q.map((s, i) => ({ t: s.t, v: c[i] })), core = pts.filter(p => f.runs.some(r => p.t > r[0] + (r[0] === f.t0 ? .35 : .15) && p.t < r[1] - .12)), v = core.map(p => p.v); // 첫머리에서 끌어올리는 것은 흔들림이 아니다
    return { ...f, pts, sd: sd_(v), dev: v.length ? median(v) : null, drift: v.length > 40 ? avg(v.slice(-20)) - avg(v.slice(0, 20)) : 0, ld: flat_(loudOf(D, a, b), f.runs, 9), need: b - a }; },
  swell(r, D, a, b) { const z = READ.hold(r, D, a, b), q = loudOf(D, a, b, .15, z.runs); if (q.length < 8) return { ...z, l: q, up: 0, at: .5, base: null }; const T = b - a, lo = (x, y) => { const w = q.filter(p => p.t >= a + x * T && p.t <= a + y * T).map(p => p.v); return w.length ? Math.min(...w) : null; }, pk = q.reduce((x, p) => p.v > x.v ? p : x), s = lo(0, .25) ?? pk.v, e = lo(.75, 1);
    const at = (pk.t - a) / T, hot = [], cold = []; for (const p of z.pts) { const w = q[Math.min(q.length - 1, lower(q, p.t))].v; if (p.t > z.t0 + .35) (w > pk.v - (pk.v - s) * .3 ? hot : w < s + (pk.v - s) * .4 ? cold : []).push(p.v); }
    return { ...z, l: q, base: s, pk, up: pk.v - (e === null ? s : (s + e) / 2), at, lean: hot.length > 10 && cold.length > 10 ? median(hot) - median(cold) : null }; },
  scale(r) { return { n: r }; },
  attack(r, D, a, b) { // 음마다 소리가 난 순간부터. d: 첫 0.1초의 음정 차이, w: 음에 닿기까지 걸린 시간, tied: 앞 음과 붙여 부름
    const ref = 1200 * Math.log2((D.a4 || 440) / 440), P = cutOf(D.P || [], a - .25, b + .2), cutAt = soundOf_(D, a - .2, b + .2, 8).breaks, segs = []; for (const p of P) { const s = segs[segs.length - 1], z = s?.[s.length - 1]; z && p.t - z.t < .045 ? s.push(p) : segs.push([p]); }
    return { n: r.map((n, i) => { const t0 = n.t0 + D.lag, t1 = n.t1 + D.lag, s = segs.map(s => [s, Math.min(t1, s[s.length - 1].t) - Math.max(t0 - .12, s[0].t)]).filter(x => x[1] > .04 && x[0].length > 7).sort((x, y) => y[1] - x[1])[0]?.[0]; if (!s) return { n, none: true }; const tied = i > 0 && !cutAt.some(g => g[1] > r[i - 1].t0 + D.lag + .05 && g[0] < s[0].t + .05 && g[1] < t1), on = tied ? t0 : s[0].t, c = s.filter(p => p.t >= on && p.t < on + .3).map(p => ({ t: p.t - on, v: p.c - ref - (n.m - 69) * 100 })), h = c.filter(p => p.t >= .015 && p.t < .1).map(p => p.v), lim = (D.tol || 25) + 12; let k = c.length - 1; while (k >= 0 && Math.abs(c[k].v) <= lim) k--; const d = h.length > 3 ? median(h) : null; return { n, on, tied, c, d, w: k < 0 ? 0 : k > c.length - 6 ? null : c[k].t, ok: d !== null && !tied && Math.abs(d) <= lim }; }) }; },
  mix(r, D) { const M = r.map(n => n.m), top = Math.max(...M), w = Math.max(3, (top - Math.min(...M)) / 4); return { n: r.map(n => ({ n, hi: n.m > top - w, h: midH(D, n.t0 + D.lag + Math.min(.25, (n.t1 - n.t0) * .4), n.t1 + D.lag + HLAG / 2) })) }; },
  flip(r, D, a, b) { // turn: 두 소리의 사이를 1/4에서 3/4까지 지나는 데 걸린 시간
    const pts = cutOf(D.samples, a, b + HLAG).filter(s => s.m !== null && s.h !== null && s.h !== undefined).map(s => ({ t: s.t - HLAG, v: s.h })), seg = r.map((n, i) => { const w = i % 2 === 1, q = pts.filter(p => p.t > n.t0 + D.lag + (i ? .35 : .2) && p.t < n.t1 + D.lag - .1).map(p => p.v); return { n, w, h: q.length > 4 ? avg(q) : null, ok: q.length > 4 ? q.filter(v => w ? v > .6 : v < .4).length / q.length : null }; });
    const turn = r.slice(1).map((n, i) => { const w = i % 2 === 0, x = n.t0 + D.lag, q = pts.filter(p => p.t > x - .8 && p.t < Math.min(n.t1 + D.lag, x + 2)), A = seg[i].h, Z = seg[i + 1].h; if (A === null || Z === null || (w ? Z - A : A - Z) < .2) return null; const u = p => (p.v - A) / (Z - A), on = q.findIndex((p, i) => u(p) > .75 && q.slice(i, i + 5).every(p => u(p) > .6)); if (on < 1) return null; let k = on; while (k > 0 && u(q[k]) > .25) k--; return { t: q[k].t, d: Math.max(0, q[on].t - q[k].t) }; }); return { pts, seg, turn }; },
  vib(r) { return { n: r }; }
};
const spanOf = (r, D) => [r[0].t0 + D.lag, r[r.length - 1].t1 + D.lag], readRep = (aim, r, D) => (READ[aim] || READ.scale)(r, D, ...spanOf(r, D));
// ---- 연습마다 다른 결과 ----
// 반환: rows [[이름, 값의 종류, 값, 기록에 남길 열쇠]], k: 점수에 섞는 몫 [비중, 0~1], say: 한 줄 [열쇠, 값...], spots: 다시 볼 곳 [{ t 시각, r 몇 번째, w 얼마나 큰지, k 열쇠, v 값, n 음 }]
function aimStats(aim, notes, D) {
  if (Array.isArray(D)) D = { samples: D, lag: 0, tol: 25 }; const N = notes.filter(n => n.score !== undefined), R = repsOf(N), M = a => a.length ? avg(a) : 0, ok = a => a.filter(v => v !== null && v !== undefined), Z = R.map(r => readRep(aim, r, D)), spots = [], add = (r, t, w, k, v, n) => spots.push({ r, t, w, k, v, n });
  const P = N.filter(n => n.dev !== null && n.dev !== undefined && n.m2 === undefined), off = ['음정 차이', 'cent', P.length ? avg(P.map(n => Math.abs(n.dev))) : null, 'dv'], brk = () => Z.forEach((z, i) => z.breaks.forEach(g => add(i, g[0], 1 + g[1], 'gap', g[1] - g[0], R[i].find(n => (g[0] + g[1]) / 2 < n.t1 + D.lag) || R[i][R[i].length - 1])));
  const miss = () => P.filter(n => n.score < 70).forEach(n => add(R.findIndex(r => r.includes(n)), (n.t0 + n.t1) / 2 + D.lag, Math.abs(n.dev) / 100, 'dev', n.dev, n)), done = (rows, k, say) => ({ rows, k, say, spots: spots.sort((a, b) => b.w - a.w) });
  if (aim === 'flow') { const on = M(Z.map(z => z.on)), g = Z.reduce((s, z) => s + z.breaks.length, 0); brk(); return done([['이어진 비율', 'pct', on, 'on'], ['끊긴 횟수', 'n', g, 'gap'], ['크기 흔들림', 'db', M(Z.map(z => z.ld)), 'ld'], off], [.6, Math.max(0, ramp01(on, .3, .97) - .5 * Math.min(1, g / R.length / 3))], g ? ['gaps', g] : on > .9 ? ['smooth'] : ['weak']); }
  if (aim === 'slide') {
    const on = M(Z.map(z => z.on)), f = up => { const v = Z.flatMap(z => z.way.filter(w => w.up === up && w.flip).map(w => w.flip.m)); return v.length ? median(v) : null; }, J = Z.reduce((s, z) => s + z.jumps.length, 0), g = Z.reduce((s, z) => s + z.breaks.length, 0); brk(); Z.forEach((z, i) => z.jumps.forEach(j => add(i, j.t, Math.abs(j.d) / 200, 'jump', j.d, { m: Math.round(j.m) })));
    return done([['끊긴 횟수', 'n', g, 'gap'], ['음이 튄 곳', 'n', J, 'jp'], ['올라갈 때 바뀐 음', 'note', f(true), 'fu'], ['내려올 때 바뀐 음', 'note', f(false), 'fd']], [.7, M(Z.map(z => z.reach * ramp01(z.on, .3, .97) * Math.max(0, 1 - .2 * z.breaks.length - .2 * z.jumps.length)))], g ? ['gaps', g] : J ? ['jumps', J] : M(Z.map(z => z.reach)) < .8 ? ['short_'] : ['smooth']);
  }
  if (aim === 'hold') { const sd = M(Z.map(z => z.sd)), k = M(Z.map(z => Math.min(1, z.best / (z.need - .3)))), i = Z.findIndex(z => z.best === Math.max(...Z.map(z => z.best))); brk(); Z.forEach((z, i) => { if (z.sd > 12) { const p = z.pts.filter(p => p.t > z.t0 + .35 && p.t < z.t1 - .12).reduce((a, p) => Math.abs(p.v - z.dev) > Math.abs(a.v - z.dev) ? p : a, { v: z.dev, t: z.t0 }); if (Math.abs(p.v - z.dev) > 20) add(i, p.t, Math.abs(p.v - z.dev) / 100, 'sway', p.v - z.dev, R[i][0]); } }); return done([['한 번에 이어진 시간', 'sec', i < 0 ? null : Z[i].best, 'best'], ['음 흔들림', 'cent', sd, 'sd'], off, ['크기 흔들림', 'db', M(Z.map(z => z.ld)), 'ld']], [.7, k * (1 - .8 * ramp01(sd, 8, 45))], k < .8 ? ['short'] : Math.abs(M(Z.map(z => z.drift))) > 25 ? ['drift', M(Z.map(z => z.drift))] : sd < 12 ? ['steady'] : ['wobble']); }
  if (aim === 'swell') { const up = M(Z.map(z => z.up)), at = M(Z.map(z => z.at)), k = M(Z.map(z => Math.min(1, z.sum / (z.need - .4)))), ln = ok(Z.map(z => z.lean)), lean = ln.length ? avg(ln) : null; brk(); Z.forEach((z, i) => { if (z.pk && (z.at < .3 || z.at > .7)) add(i, z.pk.t, .8, z.at < .5 ? 'early' : 'late', z.at, R[i][0]); }); return done([['크기 차이', 'db', up, 'up'], ['가장 큰 때', 'at', at, 'at'], ['음 흔들림', 'cent', M(Z.map(z => z.sd)), 'sd'], ['커질 때 음정', 'lean', lean, 'lean']], [.7, k * ramp01(up, 1, 9) * (1 - ramp01(Math.abs(at - .5), .15, .45)) * (1 - .3 * ramp01(Math.abs(lean || 0), 15, 60))], up < 5 ? ['flat'] : at < .3 ? ['early'] : at > .7 ? ['late'] : k < .85 ? ['fade'] : ['arch']); }
  if (aim === 'attack') {
    const A = Z.flatMap((z, i) => z.n.map(x => ({ ...x, r: i }))), g = A.filter(x => !x.none), n = A.filter(x => x.ok).length, d = ok(g.map(x => x.d)), tie = g.filter(x => x.tied).length, gap = Z.flatMap(z => { const v = z.n.filter(x => !x.none && !x.tied).map(x => x.on - x.n.t0), m = v.length ? median(v) : 0; return v.map(x => x - m); }); // 밀린 시간은 빼고 음끼리의 간격만 본다
    for (const x of g) if (!x.ok) add(x.r, x.on + .02, x.tied ? .4 : Math.min(3, Math.abs(x.d ?? 50) / 100), x.tied ? 'tied' : 'start', x.d, x.n); return done([['바로 맞춘 음', 'of', [n, A.length], 'ok'], ['첫소리 음정 차이', 'cent', d.length ? avg(d.map(Math.abs)) : null, 'sd'], ['박자 차이', 'sec', gap.length > 2 ? sd_(gap) : null, 'gap'], ['붙여 부른 음', 'n', tie, 'tie']], [.7, n / Math.max(1, A.length)], tie > A.length * .3 ? ['tied'] : n > A.length * .8 ? ['hit'] : d.length && median(d) < 0 ? ['under'] : ['over']);
  }
  if (aim === 'mix') {
    const A = Z.flatMap((z, i) => z.n.map(x => ({ ...x, r: i }))), H = A.filter(x => x.hi && x.h !== null), n = H.filter(x => x.h >= .3 && x.h < .7).length, h = H.length ? avg(H.map(x => x.h)) : null, lowN = A.filter(x => !x.hi && x.h !== null).map(x => x.h); for (const x of H) if (inMix(x.h) < .8) add(x.r, (x.n.t0 + x.n.t1) / 2 + D.lag, 2 - inMix(x.h), 'reg', x.h, x.n); miss();
    return done([['높은 음에서 믹스', 'of', H.length ? [n, H.length] : null, 'mx'], ['높은 음의 비율', 'ratio', h, 'h'], ['낮은 음의 비율', 'ratio', lowN.length ? avg(lowN) : null, 'l'], off], H.length ? [.5, avg(H.map(x => inMix(x.h)))] : null, h === null ? ['none'] : n >= H.length * .6 ? ['mixed'] : h < .3 ? ['chesty'] : h >= .7 ? ['heady'] : ['part', n, H.length]);
  }
  if (aim === 'flip') {
    const G = Z.flatMap((z, i) => z.seg.map(s => ({ ...s, r: i }))), m = w => { const v = ok(G.filter(s => s.w === w).map(s => s.h)); return v.length ? avg(v) : null; }, c = m(false), h = m(true), T = ok(Z.flatMap(z => z.turn)), all = R.length && Z.reduce((s, z) => s + z.turn.length, 0); for (const s of G) if (s.ok !== null && s.ok < .5) add(s.r, (s.n.t0 + s.n.t1) / 2 + D.lag, 1 - s.ok, 'reg', s.h, s.n); miss();
    return done([['진성에서 흉성', 'pct', c === null ? null : 1 - c, 'c'], ['가성에서 두성', 'pct', h, 'h'], ['바꾸는 데 걸린 시간', 'sec', T.length ? median(T.map(x => x.d)) : null, 'tn'], off], c === null || h === null ? null : [.6, .5 * ramp01(h - c, .05, .5) + .5 * M(ok(G.map(s => s.ok)))], c === null || h === null ? ['none'] : h - c > .3 ? ['clear'] : ['same']);
  }
  miss(); const up = N.filter(n => n.score >= 70).length, bias = P.length ? median(P.map(n => n.dev)) : null, pos = []; // 키를 바꿔도 같은 자리에서 되풀이되는 것
  R[0]?.forEach((n, i) => { const v = R.map(r => r[i]).filter(n => n && n.dev !== null && n.dev !== undefined && n.score < 70); for (const s of [1, -1]) { const k = v.filter(n => Math.sign(n.dev) === s).length; if (k > 1 && k >= R.length * .6) pos.push([k, i, s]); } }); pos.sort((a, b) => b[0] - a[0]);
  const w = P.filter(n => n.score < 70).sort((a, b) => Math.abs(b.dev) - Math.abs(a.dev))[0], oct = P.filter(n => Math.abs(Math.abs(n.dev) - 1200) < 150).length > N.length * .6;
  return done([['맞은 음', 'of', [up, N.length], 'ok'], off, ['전체 음정', 'bias', oct ? null : bias, 'bias']], null, oct ? ['oct', Math.sign(bias)] : pos[0] ? ['again', pos[0][1] + 1, R.length, pos[0][0], pos[0][2]] : w ? ['worst', w.m, w.dev] : up === N.length ? ['all'] : null);
}
// ---- 피아노 음색: 배음마다 세기와 사라지는 속도가 다른 현의 울림 + 해머 소리
function pianoNote(f, sr, sec = 3.2) {
  const N = Math.floor(sr * sec), out = new Float32Array(N), B = 8e-6 * f / 130, slow = 2.6 * (220 / f) ** .45;
  for (let n = 1; n <= 30; n++) {
    const fn = n * f * Math.sqrt(1 + B * n * n); // 현이 뻣뻣해서 높은 배음이 아주 조금 높다. 기준음이 높게 들리지 않을 만큼만 넣는다
    if (fn > Math.min(9000, sr * .45)) break;
    const amp = (Math.abs(Math.sin(Math.PI * n / 7.6)) + .06) * n ** -.75 * Math.exp(-fn / 2600), t2 = slow / (1 + .16 * (n - 1)), t1 = t2 * .2;
    for (const cents of [-.7, .7]) { // 두 줄이 미세하게 어긋나 울림이 살아난다
      const w = 2 * Math.PI * fn * 2 ** (cents / 1200) / sr, k = 2 * Math.cos(w), ph = n * 1.7 + cents;
      let a = Math.sin(ph - w), b = Math.sin(ph), e1 = .62 * amp, e2 = .38 * amp;
      const d1 = Math.exp(-1 / (t1 * sr)), d2 = Math.exp(-1 / (t2 * sr));
      for (let i = 0; i < N; i++) { out[i] += b * (e1 + e2); const c = k * b - a; a = b; b = c; e1 *= d1; e2 *= d2; }
    }
  }
  let peak = 0, lp = 0, seed = 7;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(out[i]));
  const at = sr * .004, fade = sr * .05;
  for (let i = 0; i < N; i++) {
    seed = seed * 16807 % 2147483647; lp += (seed / 1073741823.5 - 1 - lp) * .12; // 해머가 현을 치는 둔한 소리
    out[i] = (out[i] / peak + lp * .5 * Math.exp(-i / (sr * .012))) * Math.min(1, i / at) * Math.min(1, (N - i) / fade);
  }
  return out;
}
// ---- 듣고 따라 부르기: 무작위 악구
const CHORDS = [['메이저 코드', [0, 4, 7]], ['마이너 코드', [0, 3, 7]], ['세븐스 코드', [0, 4, 7, 10]], ['메이저7 코드', [0, 4, 7, 11]], ['마이너7 코드', [0, 3, 7, 10]], ['디미니시드 코드', [0, 3, 6]], ['sus4 코드', [0, 5, 7]]];
const SCALES = [['메이저 스케일', [0, 2, 4, 5, 7, 9, 11]], ['마이너 스케일', [0, 2, 3, 5, 7, 8, 10]], ['하모닉 마이너 스케일', [0, 2, 3, 5, 7, 8, 11]], ['메이저 펜타토닉', [0, 2, 4, 7, 9]], ['마이너 펜타토닉', [0, 3, 5, 7, 10]], ['블루스 스케일', [0, 3, 5, 6, 7, 10]], ['도리안', [0, 2, 3, 5, 7, 9, 10]], ['믹솔리디안', [0, 2, 4, 5, 7, 9, 10]]];
// 반환: { kind, root(0~11), label, m: [음], d: [박] }. 모든 음은 lo~hi 안에 있다
function genPhrase(kind, count, lo, hi, rnd = Math.random) {
  const pick = a => a[Math.floor(rnd() * a.length)];
  if (kind === 'mix') kind = pick(['melody', 'chord', 'scale']);
  for (;;) {
    const root = Math.floor(rnd() * 12), [label, set] = pick(kind === 'chord' ? CHORDS : kind === 'scale' ? SCALES : SCALES.slice(0, 2));
    const pool = []; for (let m = lo; m <= hi; m++) if (set.includes((m - root + 120) % 12)) pool.push(m);
    if (pool.length < 3) continue;
    let i = Math.floor(rnd() * pool.length), dir = rnd() < .5 ? 1 : -1;
    const m = [pool[i]], d = [];
    while (m.length < count) {
      let s = dir;
      if (kind === 'melody') { const r = rnd(); s = (r < .62 ? 1 : r < .85 ? 2 : r < .93 ? 3 : 0) * (rnd() < .65 ? dir : -dir); if (s) dir = Math.sign(s); }
      else if (kind === 'chord' && rnd() < .2) s = dir = -dir;
      if (i + s < 0 || i + s >= pool.length) { dir = s > 0 ? -1 : 1; s = dir; }
      i += s; m.push(pool[i]);
    }
    if (kind === 'chord' && new Set(m.map(x => x % 12)).size < Math.min(3, count)) continue; // 화음의 성격이 드러나야 한다
    if (kind === 'melody') { // 으뜸화음의 음으로 끝맺고, 리듬을 섞는다
      const third = set[2], end = pool.filter(x => [0, third, 7].includes((x - root + 120) % 12) && Math.abs(x - m[count - 2]) <= 7 && x !== m[count - 2]);
      if (!end.length || new Set(m).size < Math.min(3, count)) continue;
      m[count - 1] = pick(end);
      for (let k = 0; k < count - 1;) { if (count - 1 - k >= 2 && rnd() < .25) { d.push(.5, .5); k += 2; } else { d.push(rnd() < .15 ? 2 : 1); k++; } }
    } else for (let k = 0; k < count - 1; k++) d.push(1);
    d.push(2);
    return { kind, root, label: kind === 'melody' ? (label === '메이저 스케일' ? '메이저 멜로디' : '마이너 멜로디') : label, set, m, d };
  }
}
// 맞다고 보는 범위(tol)까지 만점, 거기서 10센트 더 벗어나면 70점, 100센트(반음)에서 0점. 비브라토는 가운데 음정으로 보고, 앞 음에서 옮겨 오는 동안은 빼고, 소리를 내지 않은 만큼 깎는다
// 미끄러지는 음은 0.35초쯤 앞서거나 늦어도 맞게 본다. arr: 음에 닿기까지 걸린 시간, lag: 노래가 밀린 시간
const hitOf = (c, tol) => c <= tol ? 1 : c <= tol + 10 ? 1 - .03 * (c - tol) : Math.max(0, .7 * (100 - c) / (90 - tol));
function scoreNote(n, samples, lag = 0, tol = 25) {
  const L = n.t1 - n.t0, glide = n.m2 !== undefined, a = n.t0 + lag + Math.min(.12, L * .2), b = n.t1 + lag - Math.min(.08, L * .1), w = cutOf(samples, a, b), q = w.filter(s => s.m !== null); n.dev = null; n.arr = null; n.score = 0; if (q.length < 3) return n;
  let on = 0, p = null, gap = !samples[Math.max(0, lower(samples, a) - 1)] || samples[Math.max(0, lower(samples, a) - 1)].m === null; for (const s of w) { if (s.m === null) { gap = true; continue; } const d = s.t - (p ?? a); if (d < .13 || !gap && d < .6) on += d; p = s.t; gap = false; } if (b - p < .13) on += b - p; const cov = Math.min(1, on / (b - a));
  const c = centers(q, glide ? t => noteAt(n, t - lag) : n.m), slack = glide ? 35 * Math.abs(n.m2 - n.m) / L : 0; let k = 0;
  if (!glide) { const fin = median(c.slice(c.length >> 1)); while (k < c.length - 2 && (Math.abs(c[k] - fin) > 40 || Math.abs(c[k + 1] - fin) > 40)) k++; if (q[k].t > a + (b - a) * .45) k = 0; n.arr = q[k].t - n.t0 - lag; }
  const v = c.slice(k); n.score = 100 * avg(v.map(x => hitOf(Math.max(0, Math.abs(x) - slack), tol))) * Math.min(1, cov / .7); n.dev = cov > .3 ? median(v) : null; return n;
}
// ---- 주파수 분포: 60Hz~12kHz를 로그 간격으로 나눈 dB
const BN = 400, FLO = 60, FHI = 12000;
const bandF = i => FLO * (FHI / FLO) ** (i / (BN - 1)), bandI = f => (BN - 1) * Math.log(f / FLO) / Math.log(FHI / FLO);
function toBands(db, binHz) {
  const v = i => Math.max(-120, db[Math.max(0, i)] ?? -120);
  const at = x => { // Catmull-Rom 보간: 낮은 주파수에서도 곡선이 매끄럽다
    const i = Math.floor(x), k = x - i, a = v(i - 1), b = v(i), c = v(i + 1), d = v(i + 2);
    return Math.max(-120, b + .5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a))));
  };
  return Float32Array.from({ length: BN }, (_, i) => {
    let m = at(bandF(i) / binHz);
    for (let k = Math.ceil(bandF(i - .5) / binHz); k <= bandF(i + .5) / binHz; k++) m = Math.max(m, v(k));
    return m;
  });
}
// 16비트 PCM 앞에 WAV 머리말을 붙인다
function wavBlob(pcm, sr, ch = 1) {
  const v = new DataView(new ArrayBuffer(44)), s = (o, x) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))), n = pcm.length * 2;
  s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2 * ch, true); v.setUint16(32, 2 * ch, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n, true);
  return new Blob([v, pcm], { type: 'audio/wav' });
}
// 건반 그림과 누른 위치 판정이 같은 규칙을 쓰도록 여기서 한 번만 정한다. 흰 건반은 옆 검은 건반의 절반까지 차지한다
const isBlack = m => [1, 3, 6, 8, 10].includes((m % 12 + 12) % 12);
const whiteSpan = m => [m - (isBlack(m - 1) ? 1 : .5), m + (isBlack(m + 1) ? 1 : .5)];
function keyAt(pos, onBlack) { // pos: 소수로 나타낸 음 높이
  const n = Math.round(pos);
  if (isBlack(n) && onBlack && Math.abs(pos - n) <= .4) return n;
  for (const m of [n, n - 1, n + 1]) if (!isBlack(m)) { const [a, b] = whiteSpan(m); if (pos >= a && pos < b) return m; }
  return n;
}
