// 보컬 이펙트: EQ → 디에서 → 컴프레서 → 에코. 앞을 내다보지 않아서 소리가 늦어지지 않는다
// 출력 0은 다듬은 목소리(모노), 출력 1은 에코(스테레오). 리버브는 이 두 소리를 받아 ConvolverNode가 만든다
class Vox extends AudioWorkletProcessor {
  constructor({ processorOptions: o = {} } = {}) {
    super(); const sr = sampleRate, k = t => 1 - Math.exp(-1 / (t * sr)), F = f => Math.min(f, sr * .4), p = f => 1 - Math.exp(-2 * Math.PI * F(f) / sr);
    this.eq = this.m = o.eq ?? 1; this.cp = this.ca = o.comp ?? .5; this.dm = this.eq || this.cp ? 1 : 0; this.et = this.e = o.echo ?? 0;
    this.hp = this.bq('hp', 90, .7); this.F = F; this.bands(o.bands || [[160, 0], [450, 0], [3200, 0], [9500, 0]]); this.sib = this.bq('hp', F(5600), .7);
    this.a = new Float64Array(128); this.b = new Float64Array(128); this.s = new Float64Array(128);
    this.k = { ramp: k(.03), sa: k(.001), sr: k(.03), fa: k(.004), fr: k(.05), la: k(.003), lr: k(.05), ga: k(.004), gr: k(.11), da: k(.02), dr: k(.28) };
    this.eh = this.ef = this.lv = 1e-9; this.gd = this.gc = 1; this.R = o.ref ?? -26; this.seen = o.ref === undefined ? 0 : 1; this.live = true; this.dk = 0;
    // 에코: 양쪽을 오가는 두 줄. 되풀이될수록 낮은 소리와 높은 소리가 깎이고 조금씩 번진다
    this.n = 1 << Math.ceil(Math.log2(sr * .36)); this.L = [0, 1].map(i => ({ d: new Float32Array(this.n), t: (i ? .312 : .29) * sr, h: 0, l: 0, l2: 0, ap: [.0071, .0113].map(v => ({ b: new Float32Array(Math.round((v + i * .0013) * sr)), i: 0 })), ph: i * 1.7, y: 0 }));
    this.c0 = this.c1 = this.cw = 0; this.cx = 1; // 에코를 앞당기는 만큼(샘플). 바뀌면 0.03초 동안 겹쳐서 넘어간다
    this.w = 0; this.kh = p(260); this.kl = p(4200); this.idle = 0;
    this.port.onmessage = ({ data: d }) => { if (d.end) this.live = false; if ('eq' in d) this.eq = d.eq; if ('comp' in d) this.cp = d.comp; if (d.bands) this.bands(d.bands); if ('echo' in d) this.et = d.echo; if ('skip' in d) this.cw = Math.max(0, Math.min(Math.round(d.skip * sampleRate), Math.floor(.29 * sampleRate) - 64)); if ('ref' in d) { this.seen = d.ref === null ? 0 : 1; if (d.ref !== null) this.R = d.ref; } };
  }
  bands(B) { // 저음 선반, 종 모양 둘, 고음 선반. 드래그하는 동안에도 끊기지 않게 필터에 남은 소리는 이어 쓴다
    const o = this.fs, T = [['low', .7], ['peak', .9], ['peak', .8], ['shelf', .7]]; this.fs = B.map(([f, g], i) => { const q = this.bq(T[i][0], this.F(f), T[i][1], g); if (o) { q.z1 = o[i].z1; q.z2 = o[i].z2; } return q; });
  }
  bq(t, f, Q, dB = 0) {
    const w = 2 * Math.PI * f / sampleRate, c = Math.cos(w), al = Math.sin(w) / 2 / Q, A = 10 ** (dB / 40), q = 2 * Math.sqrt(A) * al; let b;
    if (t === 'hp') b = [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al]; else if (t === 'peak') b = [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
    else if (t === 'low') b = [A * (A + 1 - (A - 1) * c + q), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - q), A + 1 + (A - 1) * c + q, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - q];
    else b = [A * (A + 1 + (A - 1) * c + q), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - q), A + 1 - (A - 1) * c + q, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - q];
    return { b0: b[0] / b[3], b1: b[1] / b[3], b2: b[2] / b[3], a1: b[4] / b[3], a2: b[5] / b[3], z1: 0, z2: 0 };
  }
  run(f, x, y, n) { let { b0, b1, b2, a1, a2, z1, z2 } = f; for (let i = 0; i < n; i++) { const v = x[i], u = b0 * v + z1; z1 = b1 * v - a1 * u + z2; z2 = b2 * v - a2 * u + 1e-25; y[i] = u; } f.z1 = z1; f.z2 = z2; }
  process(i, o) { // 한 번에 넘어오는 길이가 128보다 길면 128씩 나눠서 언제나 똑같이 처리한다
    const x = i[0][0], D = o[0][0], [EL, ER] = o[1] || [], N = D.length; if (N <= 128) { this.step(x, D, EL, ER); return this.live; }
    for (let j = 0; j < N; j += 128) { const c = v => v && v.subarray(j, j + 128); this.step(c(x), c(D), c(EL), c(ER)); } return this.live;
  }
  step(x, D, EL, ER) {
    const n = D.length, { a, b, s, k } = this;
    if (x) this.run(this.hp, x, a, n); else { a.fill(0); this.run(this.hp, a, a, n); }
    this.run(this.fs[0], a, b, n); for (let i = 1; i < 4; i++) this.run(this.fs[i], b, b, n);
    let { eh, ef, lv, gd, gc, R, m, e, dk, ca, dm } = this; for (let j = 0; j < n; j++) { m += k.ramp * (this.eq - m); b[j] = a[j] + (b[j] - a[j]) * m; } this.run(this.sib, b, s, n); const dt = this.eq || this.cp ? 1 : 0;
    let td = this.td ?? 1, tc = this.tc ?? 1;
    for (let j = 0; j < n; j++) {
      const v = b[j], h = s[j] * s[j], f = v * v; eh += (h > eh ? k.sa : k.sr) * (h - eh); ef += (f > ef ? k.fa : k.fr) * (f - ef);
      if (j % 16 === 0) { // 'ㅅ'처럼 높은 소리가 대부분일 때만 그만큼 누른다
        const r = 10 * Math.log10((eh + 1e-12) / (ef + 1e-12)) + 9; td = r <= 0 ? 1 : 10 ** (-Math.min(11, r * 1.6) / 20);
        // 컴프레서: 지금 부르는 크기(R)를 기준으로 큰 소리는 누르고 작은 소리는 올린다. 세기(ca)를 올릴수록 낮은 크기부터 더 세게 눌러서 소리가 고르고 단단해진다
        const l = 10 * Math.log10(lv + 1e-12); if (l > -62 && l > R - 22) { this.seen += 16 / sampleRate; R += (l - R) * Math.max(16 / sampleRate / this.seen * (this.seen < 1 ? 1 : 0), 16 / sampleRate / (l > R ? .9 : 5)); }
        const H = 2 + 12 * ca, sl = 1 - 1 / (1 + 7 * ca), T = l - R + H, W = 8, u = T <= -W / 2 ? 0 : T >= W / 2 ? T : (T + W / 2) ** 2 / 2 / W, up = H * sl + 2.5 * ca;
        tc = 10 ** ((Math.max(0, up - Math.max(0, R - 26 - l) * .8) - u * sl) / 20); // 노래보다 한참 작은 소리(숨, 주변 소음)는 키우지 않는다
      }
      gd += (td < gd ? k.sa : k.sr) * (td - gd); dm += k.ramp * (dt - dm); const c = v - (1 - gd) * dm * s[j], q = c * c; lv += (q > lv ? k.la : k.lr) * (q - lv); gc += (tc < gc ? k.ga : k.gr) * (tc - gc);
      ca += k.ramp * (this.cp - ca); D[j] = c * gc;
    }
    Object.assign(this, { eh, ef, lv, gd, gc, R, m, ca, dm, td, tc });
    if (!EL) return true; if (e < 1e-5 && !this.et) { if (!this.idle) { this.idle = 1; for (const l of this.L) { l.d.fill(0); l.h = l.l = l.l2 = l.y = 0; for (const p of l.ap) p.b.fill(0); } } this.e = 0; EL.fill(0); ER.fill(0); return true; }
    this.idle = 0; const [P, Q] = this.L, M = this.n - 1, top = 10 ** ((R + 3) / 10); let w = this.w;
    const spot = l => { l.ph += 6.2832 * .37 / sampleRate; return w - l.t - Math.sin(l.ph) * sampleRate * .00022; }, fast = this.cw || this.c0 || this.c1; let cx = this.cx; if (cx >= 1 && this.cw !== this.c1) { this.c0 = this.c1; this.c1 = this.cw; cx = 0; } const { c0, c1 } = this, dx = 1 / (.03 * sampleRate);
    const read = (l, t) => { const i0 = Math.floor(t), u = t - i0, d = l.d, p = d[i0 - 1 & M], q = d[i0 & M], r = d[i0 + 1 & M], z = d[i0 + 2 & M]; return q + .5 * u * (r - p + u * (2 * p - 5 * q + 4 * r - z + u * (3 * (q - r) + z - p))); };
    const tone = (l, v) => { l.h += this.kh * (v - l.h); v -= l.h; l.l += this.kl * (v - l.l); l.l2 += this.kl * (l.l - l.l2); v = l.l2; for (const p of l.ap) { const z = p.b[p.i], u = v - .5 * z; p.b[p.i] = u; v = z + .5 * u; if (++p.i === p.b.length) p.i = 0; } return v + 1e-25; };
    for (let j = 0; j < n; j++) {
      const v = D[j], p0 = spot(P), p1 = spot(Q), y0 = read(P, p0), y1 = read(Q, p1), g = Math.min(1, v * v * 2 / top); dk += (g > dk ? k.da : k.dr) * (g - dk); e += k.ramp * (this.et - e);
      P.d[w & M] = tone(P, v + .5 * y1); Q.d[w & M] = tone(Q, v * .55 + .5 * y0); w++;
      const G = e * (1 - .38 * dk); let z0 = y0, z1 = y1; // 되풀이되는 간격은 그대로 두고, 귀로 나가는 소리만 앞당겨 꺼낸다
      if (fast) { z0 = read(P, p0 + c1); z1 = read(Q, p1 + c1); if (cx < 1) { cx += dx; const q = Math.max(0, 1 - cx); z0 += (read(P, p0 + c0) - z0) * q; z1 += (read(Q, p1 + c0) - z1) * q; } }
      EL[j] = (z0 * .92 + z1 * .38) * G; ER[j] = (z1 * .92 + z0 * .38) * G; // 부르는 동안은 에코가 조금 물러나서 가사가 또렷하다
    }
    this.w = w % (1 << 30); this.e = e; this.dk = dk; this.cx = cx; return true;
  }
}
registerProcessor('vox', Vox);
