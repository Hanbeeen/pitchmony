// 보컬 리버브용 임펄스 응답을 계산으로 만든다. 순수 함수. 브라우저 script와 node에서 모두 쓴다
//  - 처음 울림: 방의 벽에 비친 소리의 거리와 방향을 실제 크기로 계산한다(거울상 방법). 좌우 귀에 닿는 시간과 세기가 달라 넓게 들린다
//  - 뒤 울림: 다섯 음역이 저마다 다른 빠르기로 사라진다. 낮은 음역은 좌우가 비슷하고 높은 음역은 서로 달라서 실제 공간처럼 둘러싼다
(function (root) {
  // pre: 첫 울림까지(ms), rt: 다섯 음역이 60dB 줄어드는 시간(초), box: 방 크기(m), wall: 벽에 부딪힐 때 남는 비율, er: 처음 울림의 비중, on: 뒤 울림이 차오르는 구간(ms), lo/hi: 저역·고역 차단(Hz), tone: 음색 [높이(Hz), 폭, dB], say: 화면에 적는 설명
  // 네 종류가 바꾸자마자 구분되도록 벌려 둔다. 방은 짧고, 노래방은 벽에 반사된 소리와 가운데 음역이 많고, 스튜디오는 벽 없이 밝고, 공연장은 늦게 차올라 길게 남는다
  const REVERBS = {
    room:  { name: '방', say: '짧고 또렷하게',     pre: 2,  rt: [.48, .52, .48, .4, .3], box: [4.4, 3.5, 2.6], wall: .8, er: .55, on: [4, 18], lo: 180, hi: 8000, tone: [700, .7, 1.5] },
    song:  { name: '노래방', say: '가까운 벽에서 울리듯',   pre: 8,  rt: [.9, 1.05, 1.05, .85, .5], box: [7.2, 5.2, 2.8], wall: .86, er: .5, on: [8, 40], lo: 240, hi: 6500, tone: [1300, .8, 3.5] },
    plate: { name: '스튜디오', say: '음원처럼 매끈하게', pre: 26, rt: [1.3, 1.7, 1.95, 1.7, 1.1], box: null, wall: 0, er: 0, on: [0, 5], lo: 260, hi: 12000, tone: [5000, .7, 1.5] },
    hall:  { name: '공연장', say: '길고 웅장하게',   pre: 30, rt: [3.3, 3.3, 2.9, 1.9, .95], box: [32, 20, 13], wall: .86, er: .2, on: [10, 130], lo: 150, hi: 7000, tone: [320, .7, 1] },
    piano: { name: '피아노', pre: 4,  rt: [.55, .6, .55, .45, .32], box: [5.2, 4.1, 2.8], wall: .82, er: .42, on: [6, 28], lo: 170, hi: 9500 } // 연습과 안내음의 피아노에 옅게 깐다
  };
  const EDGE = [200, 700, 2200, 6000], SAME = [.75, .4, .12, 0, 0]; // 음역의 경계, 좌우가 같은 정도
  function filt(x, sr, f, kind, Q = Math.SQRT1_2, dB = 0) {
    const w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / (2 * Q), A = 10 ** (dB / 40); let b0, b1, b2, a0, a1, a2;
    if (kind === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = b1; a2 = 1 - al / A; }
    else { const h = kind === 'hp'; b0 = (h ? 1 + c : 1 - c) / 2; b1 = (h ? -2 : 2) * b0; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
    return x;
  }
  const energy = x => { let s = 0; for (const v of x) s += v * v; return s; };
  function mirrors(p, sr, rnd) { // 벽에 비친 소리들: { t: 직접음보다 늦은 시간(초), g: [왼쪽, 오른쪽] 세기, n: 부딪힌 횟수, d: [왼쪽, 오른쪽] 시간차 }
    const [L, W, H] = p.box, S = [L * .5, W * .29, Math.min(1.6, H * .5)], R = [L * .43, W * .71, Math.min(1.6, H * .5)], o = [], d0 = Math.hypot(S[0] - R[0], S[1] - R[1], S[2] - R[2]);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -2; c <= 2; c++) {
      const n = Math.abs(a) + Math.abs(b) + Math.abs(c); if (!n || n > 5) continue;
      const at = (k, D, s) => k % 2 ? (k + 1) * D - s : k * D + s, dx = at(a, L, S[0]) - R[0], dy = at(b, W, S[1]) - R[1], dz = at(c, H, S[2]) - R[2], d = Math.hypot(dx, dy, dz) * (1 + (rnd() - .5) * .04), side = dx / (Math.hypot(dx, dy) + 1e-6); // -1 왼쪽 ~ 1 오른쪽
      o.push({ t: (d - d0) / 343, g: [-1, 1].map(e => p.wall ** n * d0 / d * Math.sqrt((1 + .8 * side * e) / 2)), d: [-1, 1].map(e => Math.max(0, -side * e) * .0006), n });
    }
    return o;
  }
  // 반환: [왼쪽, 오른쪽] Float32Array. 노래 목소리를 넣었을 때 나오는 울림의 크기가 원래 소리와 같도록 맞춘다. ConvolverNode.normalize = false로 두고 쓴다
  function makeReverb(type, sr, seed = 11) {
    const p = REVERBS[type], pre = Math.round(p.pre * sr / 1000), N = pre + Math.ceil(Math.max(...p.rt) * 1.05 * sr), M = N - pre, step = sr / 12000;
    const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    const velvet = () => { const y = new Float64Array(M); for (let g = 0; g + step < M; g += step) y[Math.floor(g + rnd() * step)] = rnd() < .5 ? -1 : 1; return y; }; // 고르게 나눈 칸마다 ±1을 하나씩, 자리만 무작위. 규칙이 없어 쇳소리가 나지 않는다
    const both = velvet(), late = [0, 1].map(() => new Float64Array(M)), [t0, t1] = p.on.map(v => v * sr / 1000);
    late.forEach(x => {
      const own = velvet();
      p.rt.forEach((rt, b) => {
        const s = SAME[b], a = Math.sqrt(s), c = Math.sqrt(1 - s), y = Float64Array.from(own, (v, i) => a * both[i] + c * v), d = Math.exp(-6.9078 / (rt * sr)); let e = 1;
        for (const Q of [.541, 1.307]) { if (b) filt(y, sr, EDGE[b - 1], 'hp', Q); if (b < 4) filt(y, sr, EDGE[b], 'lp', Q); }
        for (let i = 0; i < M; i++, e *= d) { const u = Math.min(1, Math.max(0, (i - t0) / (t1 - t0))); x[i] += y[i] * e * u * u * (3 - 2 * u); }
      });
    });
    const el = Math.sqrt((1 - p.er) * 2 / (energy(late[0]) + energy(late[1]))), out = late.map(x => { const y = new Float64Array(N); for (let i = 0; i < M; i++) y[pre + i] = x[i] * el; return y; });
    if (p.er) {
      const er = [0, 1].map(() => new Float64Array(N));
      for (const m of mirrors(p, sr, rnd)) {
        const spread = m.n > 1 ? [0, .0007, .0016, .0027, .0041].map(v => v * (.7 + rnd() * .6)) : [0, .0005]; // 벽이 울퉁불퉁한 만큼 조금 번지게 해서 "딱딱" 끊겨 들리지 않게 한다
        er.forEach((x, s) => { const f = 9000 * .72 ** m.n, w = 1 - Math.exp(-2 * Math.PI * f / sr); spread.forEach((v, j) => { const i0 = pre + Math.round((m.t + m.d[s] + v) * sr), g = m.g[s] * .62 ** j * (j && rnd() < .5 ? -1 : 1); for (let j2 = 0, y = 0; j2 < sr * .0012 && i0 + j2 < N; j2++) { y += w * ((j2 ? 0 : 1) - y); x[i0 + j2] += g * y / Math.sqrt(w / (2 - w)); } }); });
      }
      const k = Math.sqrt(p.er * 2 / (energy(er[0]) + energy(er[1]))); er.forEach((x, s) => { for (let i = 0; i < N; i++) out[s][i] += x[i] * k; });
    }
    const fade = Math.round(sr * .05);
    // 낮은 웅웅거림과 답답한 400Hz를 덜고, 'ㅅ' 소리가 튀지 않게 높은 쪽을 부드럽게 깎는다
    for (const x of out) { filt(x, sr, p.lo, 'hp'); filt(x, sr, 420, 'peak', .9, -2.5); if (p.tone) filt(x, sr, p.tone[0], 'peak', p.tone[1], p.tone[2]); filt(x, sr, Math.min(p.hi, sr * .45), 'lp', .6); for (let i = 0; i < fade; i++) x[N - 1 - i] *= i / fade; }
    const voice = x => { const y = Float64Array.from(x), w = 1 - Math.exp(-2 * Math.PI * 650 / sr); let a = 0; for (let i = 0; i < y.length; i++) y[i] = a += w * (y[i] - a); return filt(y, sr, 160, 'hp'); }, one = new Float64Array(4096); one[0] = 1; // 노래 목소리의 평균 세기: 650Hz 위로 갈수록 작아진다
    const k = Math.sqrt(energy(voice(one)) * 2 / (energy(voice(out[0])) + energy(voice(out[1]))));
    return out.map(x => Float32Array.from(x, v => v * k));
  }
  // 앞부분을 덜어 낸 울림. 소리가 늦게 들리는 만큼 앞을 덜면, 늦지 않았을 때와 같은 자리에서 이어진다. 처음 15ms는 부드럽게 차오르게 해서 "또 하나의 목소리"로 들리지 않게 하고, 덜어 낸 만큼 크기를 되돌린다
  function cutReverb(ir, sr, skip) {
    const n = Math.round(skip * sr), f = Math.round(sr * .015), E = x => { let s = 0; for (const v of x) s += v * v; return s; }, o = ir.map(x => { const y = x.slice(n); for (let i = 0; i < f; i++) y[i] *= .5 - .5 * Math.cos(Math.PI * i / f); return y; });
    const k = Math.min(4, Math.sqrt((E(ir[0]) + E(ir[1])) / (E(o[0]) + E(o[1])))); for (const y of o) for (let i = 0; i < y.length; i++) y[i] *= k; return o;
  }
  Object.assign(root, { REVERBS, makeReverb, cutReverb });
})(typeof module === 'object' ? module.exports : window);
