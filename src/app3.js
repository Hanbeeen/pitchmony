// ---- 작은 창 (PiP) ----
let pip = null; // { c, g, dpr, close, btn? }
function paintPip() {
  const { c, g } = pip, r = pip.dpr(), w = c.width / r, h = c.height / r, top = 78, q = frame();
  g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = C.stage; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.textAlign = 'left';
  if (q && q.m !== null) {
    const s = name(q.n); g.font = font(44, 700); g.fillStyle = octCol(q.n); g.fillText(s, 14, 33);
    const x = 26 + Math.max(...KO.map((_, i) => g.measureText(name(60 + i)).width)); g.fillStyle = vCol(q.v); if (q.v && q.v !== 9) arrow(g, x + 14, 32, 22, q.v < 0); else { g.beginPath(); g.arc(x + 14, 32, 7, 0, 7); g.fill(); }
    if (q.h !== null && q.h !== undefined) { const bw = w - 28, [a, b] = ratio(q.h), k = q.hk ?? headK(q.h), m = Math.round(14 + bw * a / 100); g.fillStyle = HC[0]; g.fillRect(14, top - 22, m - 15, 6); g.fillStyle = HC[3]; g.fillRect(m + 1, top - 22, 13 + bw - m, 6); g.fillStyle = C.ink; g.font = font(12, 700); g.fillText('흉성 ' + a, 14, top - 7); g.textAlign = 'right'; g.fillText('두성 ' + b, w - 14, top - 7); g.font = font(17, 700); g.fillStyle = hTxt(q.h); g.fillText(HN[k], w - 14, 33); g.textAlign = 'left'; }
  } else { g.fillStyle = C.muted; g.font = font(15); g.fillText(stream ? '소리를 내 보세요' : '마이크가 꺼져 있습니다', 14, top / 2); }
  if (h - top > 40) { g.save(); g.beginPath(); g.rect(0, top, w, h - top); g.clip(); g.translate(0, top); paint(g, w, h - top, true); g.restore(); }
}
function pipClosed() { pip = null; ui(); }
$('pip').onclick = async () => {
  if (pip) return pip.close();
  const c = document.createElement('canvas');
  try {
    let w = null;
    if (window.documentPictureInPicture && !store.get('videoPip', false)) try { w = await documentPictureInPicture.requestWindow({ width: 380, height: 340 }); } catch { store.set('videoPip', true); }
    if (w) {
      const d = w.document, b = d.createElement('button'); d.title = '피치모니'; d.body.style.cssText = 'margin:0;height:100vh;display:flex;flex-direction:column;overflow:hidden;background:' + C.bg;
      c.style.cssText = 'flex:1;min-height:0;width:100%;display:block'; b.style.cssText = `font:600 15px ${FONT};height:42px;border:0;cursor:pointer;background:${C.ink};color:${C.inv}`; b.onclick = () => barDo('B');
      d.body.append(c, b); pip = { c, g: c.getContext('2d'), btn: b, dpr: () => w.devicePixelRatio, close: () => w.close() };
      const fit = () => { c.width = w.innerWidth * w.devicePixelRatio; c.height = (w.innerHeight - 42) * w.devicePixelRatio; if (pip) paintPip(); };
      w.addEventListener('resize', fit); w.addEventListener('pagehide', pipClosed); fit();
    } else { // 위 방식이 안 되는 브라우저: 캔버스를 영상으로 띄운다
      c.width = 760; c.height = 640; const v = document.createElement('video'); v.muted = true;
      pip = { c, g: c.getContext('2d'), dpr: () => 2, close: () => document.exitPictureInPicture() }; paintPip();
      v.srcObject = c.captureStream(30); await v.play(); await v.requestPictureInPicture(); pip.video = v; v.addEventListener('leavepictureinpicture', pipClosed);
    }
    ui();
  } catch (e) { pip = null; ui(); toast(e.name === 'NotAllowedError' ? '한 번 더 눌러 주세요.' : '이 브라우저에서는 작은 창을 띄울 수 없습니다.'); }
};
$('pip').hidden = !window.documentPictureInPicture && !document.pictureInPictureEnabled;

// ---- 내 기록: 녹음 · 점수 · 음역 ----
let tab = 'rec';
const span = t => name(t.lo) + (t.hi > t.lo ? '~' + name(t.hi) : '');
const day = d => new Date(d).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const lineSvg = a => { const v = a.filter(x => x !== null); if (!v.length) return ''; const lo = Math.min(...v), hi = Math.max(...v, lo + 4); let p = '', on = false; a.forEach((x, i) => { if (x === null) { on = false; return; } p += `${on ? 'L' : 'M'}${(i / 59 * 100).toFixed(1)} ${(33 - (x - lo) / (hi - lo) * 30).toFixed(1)}${on ? '' : 'h.1'}`; on = true; }); return `<svg class="ln" viewBox="0 0 100 36" preserveAspectRatio="none" fill="none" stroke="${C.muted}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path vector-effect="non-scaling-stroke" d="${p}"/></svg>`; };
function histUI() {
  document.querySelectorAll('#hTab button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === tab));
  const ks = [...new Set(hist.map(h => h.k))].filter(k => k === 'ear' || EXERCISES[k]);
  glide($('hist'), '.take', () => patch($('hist'), tab === 'rec' ? takesErr && !takes.length ? '<p class="empty">녹음 목록을 읽지 못했습니다.<br>새로고침해 주세요.</p>' : takes.length ? takes.map(t => `<div class="take" data-c="${t.id}" data-id="${t.id}"><div><input value="${esc(t.name)}" aria-label="녹음 이름" maxlength="60" enterkeyhint="done"><small>${t.name.includes(day(t.d)) ? '' : day(t.d) + ' · '}${mmss(t.len)}${t.lo ? ' · ' + span(t) : ''}${t.reg ? ` · 믹스 ${t.reg[1]}%` : ''}${t.total !== undefined ? ` · ${t.total}점` : ''}</small></div>${lineSvg(t.line || []) || '<i></i>'}<div><button class="btn sm" data-a="open">열기</button><button class="btn sm" data-a="del">삭제</button></div></div>`).join('') : '<p class="empty">아직 녹음이 없습니다.<br>이 기기 안에만 저장됩니다.</p>'
    : tab === 'score' ? ks.length ? ks.map(k => { const a = hist.filter(h => h.k === k).slice(-20), n = Math.max(2, a.length); return `<div class="row"><b>${k === 'ear' ? '듣고 따라하기' : EXERCISES[k].name}</b><svg viewBox="0 0 100 32" preserveAspectRatio="none" fill="none" stroke="${C.ink}" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><path vector-effect="non-scaling-stroke" d="M${a.map((h, i) => `${i / (n - 1) * 100} ${30 - h.s * .28}`).join('L')}${a.length < 2 ? 'h.1' : ''}"/></svg><i>${a[a.length - 1].s}점</i></div>`; }).join('') + `<button class="btn sm" data-a="wipe" style="margin-top:12px">점수 모두 지우기</button>` : '<p class="empty">아직 점수가 없습니다.</p>'
    : range ? `<p style="font-size:24px;font-weight:700;margin:8px 0 12px">${name(range.lo)} ~ ${name(range.hi)}</p><svg width="100%" height="48" style="display:block">${pianoSvg(range.lo, range.hi)}</svg><p class="note" style="margin:12px 0">지금까지 낸 가장 낮은 음과 높은 음</p>${vmapUI()}<button class="btn sm" data-a="range">다시 측정</button>` : '<p class="empty">아직 측정한 음역이 없습니다.<br>가장 낮은 음부터 높은 음까지 불러 보세요.</p>'));
}
function vmapUI() { // 음마다 흉성·믹스·두성을 얼마나 썼는지. 믹스가 잘 되는 음과 넘어가는 음을 찾는 데 쓴다
  const T = m => (vmap[m] || []).reduce((a, b) => a + b, 0), ms = Object.keys(vmap).map(Number).filter(m => T(m) > .4).sort((a, b) => a - b); if (ms.length < 3) return '';
  const lo = ms[0], n = ms[ms.length - 1] - lo + 1, mix = m => T(m) > .4 ? (vmap[m][1] + vmap[m][2]) / T(m) : 0; let best = null, c = null;
  for (let m = lo; m < lo + n; m++) { if (mix(m) >= .5) { c ||= [m, m, 0]; c[1] = m; c[2] += mix(m); if (!best || c[2] > best[2]) best = c.slice(); } else if (T(m) > .4) c = null; }
  const lab = Array.from({ length: n }, (_, i) => lo + i).filter(m => m === lo || m === lo + n - 1 || m % 12 === 0 && m - lo > n * .14 && lo + n - 1 - m > n * .14);
  return `<h2 style="margin-top:20px">음별 발성</h2><p class="note" style="font-size:15px;color:var(--ink);margin-top:4px">${best ? `믹스가 잘 나온 음 ${name(best[0])}${best[1] > best[0] ? ` ~ ${name(best[1])}` : ''}` : ''}</p><div class="vm">${Array.from({ length: n }, (_, i) => { const v = vmap[lo + i], t = T(lo + i); return `<div title="${name(lo + i)}">${t > .4 ? [v[3], v[1] + v[2], v[0]].map((u, j) => `<i style="flex:${(u / t).toFixed(3)};background:${ZC[2 - j]}"></i>`).join('') : ''}</div>`; }).join('')}</div><div class="vx">${lab.map(m => `<span style="left:${(m - lo + .5) / n * 100}%">${name(m)}</span>`).join('')}</div><p class="vk"><span><i style="background:${HC[3]}"></i>두성</span><span><i style="background:${C.mix}"></i>믹스</span><span><i style="background:${HC[0]}"></i>흉성</span></p><p style="margin:0 0 12px"></p>`;
}
$('hTab').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v && v !== tab) { tab = v; histUI(); move($('hist'), [{ opacity: 0 }, {}]); } };
$('hist').onclick = async e => {
  const a = e.target.closest('button')?.dataset.a, id = +e.target.closest('.take')?.dataset.id; if (!a && (!id || e.target.matches('input'))) return; // 줄의 빈 곳을 눌러도 열린다
  if (!a || a === 'open') { histTop = $('hist').scrollTop; $('dHist').close(); return loadTake(id, true); }
  if (a === 'del') return takeDel(id);
  if (a === 'range') { const r = range, v = vmap, set = (r, v) => { range = r; store.set('range', r); vmap = v; store.set('vmap2', v); if (sess.free) sess.free.sum = null; }; set(null, {}); undo('음역을 지웠습니다. 노래하면 다시 측정합니다.', () => set(r, v)); }
  if (a === 'wipe') { const h = hist, set = h => { hist = h; store.set('hist', h); }; set([]); undo('점수를 모두 지웠습니다.', () => set(h)); }
  histUI(); ui();
};
async function takeDel(id, here) { // here: 듣는 화면에서 지웠다. 되돌리면 그 녹음을 다시 연다
  const m = takes.find(t => t.id === id), d = await DB.get(id).catch(() => null); if (!await DB.del(id).then(() => true, () => false)) return toast('삭제하지 못했습니다. 다시 눌러 주세요.');
  const l = S?.list; if (S?.meta?.id === id && S.saved) here ? goBack() : closeTake(); await listTakes(); undo('녹음을 삭제했습니다.', async () => { await DB.put(m, d); await listTakes(); if (here && !rec) { document.querySelector('dialog[open]')?.close(); await loadTake(id, l); } });
}
$('hist').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) e.target.blur(); };
let histTop = 0;
const undo = (t, f) => toast(t, 8000, ['되돌리기', async () => { try { await f(); toast('되돌렸습니다.', 2000); } catch { toast('되돌리지 못했습니다.'); } histUI(); ui(); }]);
$('hist').onchange = async e => { const t = takes.find(t => t.id === +e.target.closest('.take')?.dataset.id); if (!t) return; t.name = e.target.value.trim() || t.name; e.target.value = t.name; await DB.put(t).catch(() => toast('이름을 저장하지 못했습니다.')); if (S?.meta?.id === t.id) { S.meta.name = t.name; head(); } };

const LOGO = $('brand').innerHTML.replace(/lgA/g, 'lgB'); // 시작 화면에도 같은 로고를 쓴다. 그라데이션 이름이 겹치지 않게 바꾼다
// ---- 흉성·믹스·두성 읽는 법 ----
// H와 F를 직접 움직여 보는 그림. 음을 바꾸면 H가, 모음을 바꾸면 F가 움직인다. 모음의 F1과 F2는 한국인 남녀 실측값의 평균쯤이다
const HV = [['이', 330, 2550], ['우', 370, 830], ['오', 440, 750], ['에', 530, 2200], ['아', 900, 1400]];
let hv = 4, hm = 57;
function hfUI() {
  const W = 480, B = 150, f0 = midiToHz(hm, opt.a4), [, f1, f2] = HV[hv], X = f => 14 + (W - 28) * Math.log(f / 90) / Math.log(4200 / 90), fs = Array.from({ length: 120 }, (_, i) => 90 * (4200 / 90) ** (i / 119)), Y = d => 26 + Math.min(B - 28, Math.max(0, -d) * 3), cv = tractCurve(f1, f2, fs), at = f => tractCurve(f1, f2, [f, ...fs])[0];
  const hs = []; for (let k = 1; f0 * k < 4200; k++) { const f = f0 * k, x = X(f), y = Math.min(B - 6, Y(at(f)) + 6), on = k < 3; hs.push(`<rect x="${(x - (on ? 4 : 2)).toFixed(1)}" y="${y.toFixed(1)}" width="${on ? 8 : 4}" height="${(B - y).toFixed(1)}" rx="2" fill="${on ? C.mix : C.strong}"/>${on ? `<text x="${x.toFixed(1)}" y="${B + 15}" fill="${C.ink}">H${k}</text>` : ''}`); }
  const tag = (n, f) => `<text x="${X(f).toFixed(1)}" y="${(Y(at(f)) - 8).toFixed(1)}" fill="${C.ink}">${n}</text>`;
  $('hfG').innerHTML = `${hs.join('')}<path d="M${fs.map((f, i) => `${X(f).toFixed(1)} ${Y(cv[i]).toFixed(1)}`).join('L')}" fill="none" stroke="${C.ink}" stroke-width="2" stroke-linejoin="round"/>${tag('F1', f1)}${tag('F2', f2)}`;
  [['H1', f0], ['H2', 2 * f0], ['F1', f1], ['F2', f2]].forEach(([k, v]) => $('hf' + k).textContent = Math.round(v) + 'Hz'); $('hfN').textContent = name(hm); const e = $('hfM'); e.style.setProperty('--v', (hm - 45) / 24 * 100 + '%'); $('hfV').querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', i === hv));
}
function how() { // 배음 막대(H1, H2)와 입안 울림의 봉우리(F1)가 만나는 자리로 설명한다
  const card = (k, t, sub, f1, hs) => `<div><svg viewBox="-8 -8 132 94">${hs.map((h, i) => `<rect x="${14 + i * 26}" y="${70 - h}" width="10" height="${h}" rx="2" fill="${i < 2 ? ZC[k] : C.strong}"/>`).join('')}<path d="M${f1 - 24} 66Q${f1 - 8} 62 ${f1} 10Q${f1 + 8} 62 ${f1 + 24} 66" fill="none" stroke="${C.ink}" stroke-width="1.500"/><text x="${f1}" y="5" fill="${C.ink}">F1</text><text x="19" y="82" fill="${C.muted}">H1</text><text x="45" y="82" fill="${C.muted}">H2</text></svg><b>${t}</b><span>${sub}</span></div>`;
  const ring = (t, sub, hs) => `<div><svg viewBox="-8 -8 132 94">${hs.map((h, i) => `<rect x="${7 + i * 14}" y="${70 - h}" width="8" height="${h}" rx="2" fill="${i > 4 && i < 8 && h > 20 ? C.ink : C.strong}"/>`).join('')}<text x="94" y="82" fill="${C.muted}">3kHz</text></svg><b>${t}</b><span>${sub}</span></div>`;
  const rows = [['헤비 믹스', '흉성에 가까운 믹스'], ['라이트 믹스', '두성에 가까운 믹스'], ['비율', '흉성과 두성 중 어디에 가까운지'], ['성대 접촉', '성대가 잘 붙으면 소리가 또렷하고, 덜 붙으면 숨소리가 섞입니다.']], list = a => `<div class="hw">${a.map(([a, b]) => `<b>${a}</b><span>${b}</span>`).join('')}</div>`;
  const hf = [['H1', '지금 부르는 음의 높이입니다. 성대가 1초에 몇 번 떨리는지를 나타냅니다.'], ['H2', 'H1보다 한 옥타브 높은 소리입니다. 한 음만 불러도 H2, H3, H4처럼 더 높은 소리가 같이 나는데, 이걸 배음이라고 합니다.'], ['F1', '목과 입 안에서 크게 울리는 높이 중 가장 낮은 것입니다. 입을 크게 벌리면 올라가고, 다물면 내려갑니다.'], ['F2', 'F1 다음으로 높은 것입니다. 혀를 앞쪽에 두면 올라가고, 입술을 동그랗게 모으면 내려갑니다.']];
  const terms = [['가성', '두성보다 성대가 덜 붙어서 가볍고 숨이 섞인 소리입니다.'], ['파사지오', '흉성에서 두성으로 넘어가면서 소리가 바뀌기 쉬운 음입니다. 브리지라고도 합니다.'], ['벨팅', '높은 음을 크고 힘 있게 내는 창법입니다. H2가 F1 근처에서 커지는 경우가 많습니다.'], ['트웽', '성대 바로 위를 좁혀서 내는 밝고 날카로운 음색입니다. 링이 함께 강해지기도 합니다.'], ['비음', '입천장 뒤쪽이 열려서 소리가 코로도 나가는 음색입니다.'], ['포먼트', 'F1과 F2처럼 목과 입에서 크게 울리는 주파수입니다.']];
  $('ask').innerHTML = `${askHead('발성 보는 법')}<h3>H와 F</h3><p>성대에서 난 소리(H)는 목과 입을 지나면서 일부가 더 크게 울립니다(F).<br>음을 바꾸면 H가 움직이고, 입 모양을 바꾸면 F가 움직입니다.</p><div class="hf"><svg id="hfG" viewBox="0 0 480 170"></svg><div class="hv"><span>H1<b id="hfH1"></b></span><span>H2<b id="hfH2"></b></span><span>F1<b id="hfF1"></b></span><span>F2<b id="hfF2"></b></span></div><label class="sl"><span>음</span><input type="range" id="hfM" min="45" max="69" value="${hm}"><output id="hfN"></output></label><div class="sl"><span>모음</span><div class="sg" id="hfV">${HV.map(v => `<button>${v[0]}</button>`).join('')}</div></div></div>${list(hf)}<h3>흉성, 믹스, 두성</h3><p>같은 음과 모음으로 부르면 흉성은 H2가, 두성은 H1이 더 큰 편입니다.<br>믹스는 둘의 크기가 비슷합니다.</p><div class="how">${card(0, '흉성', 'F1이 H2 근처나 그 위', 45, [34, 56, 24, 14])}${card(1, '믹스', 'F1이 H1과 H2 사이', 32, [48, 48, 18, 10])}${card(2, '두성', 'F1이 H1 근처', 19, [56, 30, 12, 6])}</div>${list(rows)}<h3>링</h3><p>3,000Hz 근처의 소리가 크면 목소리가 쨍해져서 반주에 잘 묻히지 않습니다.</p><div class="how two">${ring('먹먹한 소리', '링이 약할 때', [58, 50, 38, 26, 16, 10, 8, 5])}${ring('쨍한 소리', '링이 강할 때', [54, 48, 38, 26, 18, 38, 46, 32])}</div><h3>발성 용어</h3>${list(terms)}`;
  $('ask').onclick = e => { const b = e.target.closest('#hfV button'); if (b) { hv = [...b.parentElement.children].indexOf(b); hfUI(); } };
  $('hfM').oninput = () => { hm = +$('hfM').value; hfUI(); }; hfUI();
  $('dAsk').showModal(); $('dAsk').scrollTop = 0;
}

// ---- 내 목소리에 맞추기 ----
const CALS = [...'아에이오우어으'].map(v => [v, '말하는 목소리', '편한 높이로 길게']).concat([['우 오 아', '약한 가성', '힘 빼고 높게'], ['우 오 아', '강한 가성', '같은 음으로 강하게']]);
function calOpen() {
  if (run && timed()) return toast('연습이 끝난 뒤에 맞출 수 있습니다.');
  if (review()) pausePlay(); cal = { k: -1, w: 0, hear: -9, d: CALS.map(calNew) };
  $('ask').innerHTML = `${askHead('내 목소리에 맞추기')}<div class="cal"><div class="cs">${CALS.map((s, i) => `<button data-i="${i}">${i < 7 ? s[0] : s[1]}</button>`).join('')}</div><div class="cr"><i></i><svg viewBox="0 0 160 160"><circle cx="80" cy="80" r="74"/><circle class="p" cx="80" cy="80" r="74" pathLength="100"/></svg><b></b></div><p class="ct"><b></b><span></span></p><p class="ch" role="status"><svg class="i"><use/></svg><span></span></p></div><div class="row_"><button class="btn" data-a="re"><svg class="i"><use href="#i-again"/></svg>다시</button><button class="btn pri" data-a="go"></button></div>`;
  const go = k => { cal.k = k; cal.w = .35; cal.hear = ctx?.currentTime ?? 0; calUI(); }; // 넘기는 순간에 아직 내고 있던 소리는 흘려보낸다
  $('ask').onclick = async e => {
    const b = e.target.closest('button'), a = b?.dataset.a; if (!b || !cal || b.dataset.close !== undefined) return;
    if (cal.k < 0) { if (!stream) await openMic(); else if (ctx.state !== 'running') audio(); if (stream && cal) go(0); return; }
    if (a === 're') { cal.d[cal.k] = calNew(); return go(cal.k); }
    if (!a) return go(+b.dataset.i);
    if (calDone()) { setRef(calRef()); $('dAsk').close(); return toast('내 목소리에 맞췄습니다.', 4000); }
    const n = CALS.map((_, i) => (cal.k + 1 + i) % 9).find(i => cal.d[i].n < calT(i)); go(n);
  };
  $('dAsk').addEventListener('close', () => { cal = null; ui(); }, { once: true }); calUI(); $('dAsk').showModal(); $('ask').querySelector('[data-a=go]').focus();
}
function calUI() { // 상태는 네 가지: 기다림, 듣는 중, 멈춤, 됨
  const box = $('ask').querySelector('.cal'); if (!cal || !box) return; $('dAsk').dataset.hold = cal.k >= 0 ? '1' : '';
  const k = Math.max(0, cal.k), q = cal.d[k], full = q.n >= calT(k), all = calDone(), near = all && calGap() < .09, st = cal.k < 0 ? 'off' : full ? 'ok' : ctx.currentTime - cal.hear < .25 && now.m !== null ? 'on' : q.n > 0 ? 'stop' : 'wait', re = $('ask').querySelector('[data-a=re]'), go = $('ask').querySelector('[data-a=go]');
  if (box.dataset.s !== st) { box.dataset.s = st; box.querySelector('.ch use').setAttribute('href', { off: '#i-mic', wait: '#i-mic', on: '#i-free', stop: '#i-pause', ok: '#i-ok' }[st]); }
  put(box.querySelector('.ch span'), near ? '약한 가성이 말하는 목소리와 비슷합니다' : { off: '소리를 내는 동안 원이 채워집니다', wait: '소리를 내세요', on: '듣는 중', stop: '멈췄습니다. 계속 소리를 내세요', ok: '완료했습니다' }[st]);
  const [g, t, d] = CALS[k]; put(box.querySelector('.cr b'), g); box.querySelector('.cr').classList.toggle('w', k > 6); put(box.querySelector('.ct b'), t); put(box.querySelector('.ct span'), d);
  css(box.querySelector('.p'), 'stroke-dashoffset', (100 - Math.min(1, q.n / calT(k)) * 100).toFixed(1)); css(box.querySelector('.cr i'), 'transform', `scale(${(st === 'on' ? .96 + now.lv * .16 : .9).toFixed(3)})`);
  [...box.querySelectorAll('.cs button')].forEach((e, i) => { e.classList.toggle('on', i === cal.k); e.classList.toggle('ok', cal.d[i].n >= calT(i)); e.disabled = cal.k < 0; });
  re.hidden = cal.k < 0; re.disabled = !q.n; put(go, cal.k < 0 ? '시작' : all ? near ? '이대로 저장' : '저장' : '다음'); const off = cal.k >= 0 && !full; if (go.disabled !== off) { go.disabled = off; if (!off) go.focus({ preventScroll: true }); }
}
const calSet = () => { const r = stream && myRef(), t = r && new Date(r.d); put($('calS'), !stream ? '마이크를 켜면 보입니다' : r ? `내 목소리 · ${t.getMonth() + 1}월 ${t.getDate()}일${r.v ? '' : ' · 모음 제외'}${r.off ? ' · 사용 안 함' : ''}` : '기본'); $('calX').hidden = !r; put($('calGo'), r ? '다시 맞추기' : '맞추기'); };
$('calB').onclick = calOpen; $('calGo').onclick = () => { $('dSet').close(); calOpen(); }; $('calX').onclick = () => { const r = myRef(); setRef(null); calSet(); ui(); undo('내 목소리 기준을 지웠습니다.', () => { setRef(r); calSet(); }); };
$('calO').onclick = () => { const r = myRef(); if (!r) return; r.off = !r.off; setRef(r); ui(); };

// ---- 화면 상태 ----
const put = (e, t) => { if (e._t !== t) e.textContent = e._t = t; }, css = (e, k, v) => { const c = e._c ||= {}; if (c[k] !== v) e.style.setProperty(k, c[k] = v); };
let heldF = null;
function nameUI(m, wide) { // 큰 음 이름. 가장 넓은 이름만큼 늘 자리를 잡아 두어서 음이 바뀌어도 옆의 말과 헤르츠가 움직이지 않는다. wide: 음이 없어도 자리는 그대로 둔다
  const e = $('nName'), oct = opt.naming === 'oct', t = m === null ? wide ? '–' : '' : name(m), key = opt.naming + t; if (e._t === key) return; e._t = key; if (!t) return e.textContent = '–';
  const [, k, s, o] = m === null ? [0, '–', '', ''] : (syl(m) + (oct ? '' : Math.floor(m / 12) - 1)).match(/^([^#\d-]+)(#?)(.*)$/);
  e.innerHTML = `${oct ? `<small>${m === null ? '' : t.split(' ')[0] + ' '}</small>` : ''}<span class="nl" data-w="${opt.naming === 'en' ? 'G' : '솔'}"><span>${k}<span class="na"><i>${s}</i><i>${o}</i></span></span></span>`;
}
function readout() { // 오른쪽 칸: 지금 낸 소리. 조용해지면 마지막 값을 흐리게 남겨 둔다
  const L = live(), q = L ? now : frame(), on = !!q && q.m !== null; if (!L && on) heldF = q;
  put($('now').querySelector('h2'), L || !S ? '현재 음' : '재생 위치의 음');
  if (on && !q.v && Math.abs(q.off) > 60 && $('nSay')._t) return regUI(on, q, L); // 다음 음으로 옮겨 가는 순간에는 직전 표시를 그대로 둔다
  const hear = L && mode === 'ear' && run && S.ph === 'hear', v = on ? { m: q.m, n: q.n, off: q.off, v: q.v, ref: q.ref } : L ? last : heldF || last, has = !hear && v.m !== null && v.n !== null && v.n !== undefined, nm = has && !v.v && Math.abs((v.ref ?? 99) - v.m) < .8 ? Math.round(v.ref) : v.n;
  $('now').classList.toggle('past', !on && has); $('now').classList.toggle('none', !has); $('now').classList.toggle('hear', !!hear); $('now').classList.toggle('oct', opt.naming === 'oct');
  nameUI(has ? nm : null, hear); css($('nName'), 'color', has ? octCol(nm) : 'inherit'); put($('nHz'), has ? `${midiToHz(v.m, opt.a4).toFixed(0)}Hz` : '');
  const o = !has || v.v === 9 ? 0 : v.v ? Math.sign(v.v) * Math.max(Math.abs(v.off), opt.tol) : clamp(v.off, -opt.tol, opt.tol), far = Math.abs(o) > 60; // 음이 막 바뀐 순간에 바늘이 튀지 않게 판정과 맞춘다
  put($('nSay'), hear ? '들어 보세요' : !has ? stream ? '소리를 내 보세요' : '마이크가 꺼져 있습니다' : !on ? '방금 부른 음' : v.v === 9 ? '부르는 중' : far ? `${Math.max(1, Math.round(Math.abs(o) / 100))}반음 ${o < 0 ? '더 높게' : '더 낮게'}` : !v.v ? '정확합니다' : v.v > 0 ? '조금 높습니다' : '조금 낮습니다');
  css($('nSay'), 'color', on ? vCol(v.v) : 'var(--mut)');
  css($('ndl'), 'opacity', has && v.v !== 9 ? 1 : 0); css($('ndl'), 'left', 50 + clamp(o, -50, 50) + '%'); css($('ndl'), '--c', has && on ? vCol(v.v) : C.ink);
  css($('zone'), 'left', 50 - opt.tol + '%'); css($('zone'), 'right', 50 - opt.tol + '%');
  regUI(on, q, L); if (cal) calUI(); if ($('dSet').open) calSet();
}
// 발성 칸: 지금 믹스인지, 왜 그렇게 보았는지
const F1X = p => (clamp(p, -.2, 2.55) + .2) / 2.75 * 100;
$('wF').insertAdjacentHTML('beforeend', [1, 2, 4].map(n => `<u style="left:${F1X(Math.log2(n))}%">H${n}</u>`).join(''));
// 모음: F1이 낮은 것(입을 적게 벌림)부터 높은 것 순. 가까운 만큼 밝게 보여 준다. 순서는 한국어 단모음 실측 F1의 남녀 평균
const VO = [['이', 2], ['우', 4], ['으', 6], ['오', 3], ['에', 1], ['어', 5], ['아', 0]], VK = ['아', '에', '이', '오', '우', '어', '으'];
$('wV').innerHTML = VO.map(v => `<i>${v[0]}</i>`).join('');
const vowOf = v => { if (!v) return null; const u = v instanceof Uint8Array ? 255 : 1, o = VK.map((k, i) => [v[i] / u, k]).sort((a, b) => b[0] - a[0]); return { top: o[0], two: o[1], p: i => v[i] / u }; };
function vowUI(v) {
  const o = vowOf(v); [...$('wV').children].forEach((e, i) => { const p = o ? o.p(VO[i][1]) : 0; css(e, 'opacity', (.3 + .7 * Math.min(1, p / .55)).toFixed(2)); e.classList.toggle('on', !!o && o.top[1] === VO[i][0] && p > .34); });
}
// 비율 막대: 분홍의 길이가 흉성, 보라의 길이가 두성. 숫자의 합은 늘 100
let triV = null, triT = 0, triK = -1;
function regUI(on, q, L) {
  const h = on && q.h !== null && q.h !== undefined ? q.h : null; if (h !== null && !L) { last.h = h; last.hk = headK(h); last.x = q.x; }
  const H = h ?? last.h, k = h !== null && L ? now.hk ?? headK(h) : last.hk ?? 0, X = H === null ? null : h === null ? last.x : L ? now : q.x;
  $('reg').classList.toggle('past', h === null);
  put($('rName'), H === null ? '–' : HN[k]); css($('rName'), 'color', H === null ? C.muted : hTxt(H)); const T = performance.now(); if (H === null || !L || !triV || k !== triK || T - triT > 200 || Math.abs(ratio(H)[0] - triV[0]) > 12) { triV = H === null ? null : ratio(H); triT = T; triK = k; } // 숫자는 읽을 수 있게 1초에 다섯 번만, 이름이 바뀌거나 막대와 크게 벌어지면 바로 바꾼다
  $('zb').classList.toggle('off', H === null); css($('zb').children[0], 'width', (H === null ? 50 : 100 - clamp(H, .01, .99) * 100).toFixed(1) + '%'); put($('zA'), triV ? '흉성 ' + triV[0] : '흉성'); put($('zB'), triV ? '두성 ' + triV[1] : '두성');
  vowUI(X?.vw, h !== null || X?.vw); const vb = X?.vb && (Array.isArray(X.vb) ? X.vb : [X.vb.r, X.vb.e]); put($('wN'), vb ? `${vRate(vb[0])} · ${vExt(vb[1])}` : '–');
  const dot = (id, v) => { const e = $(id).querySelector('b'), on = v !== null && v !== undefined; css(e, 'opacity', on ? 1 : 0); if (on) css(e, 'left', v + '%'); };
  const e5 = v => v === null || v === undefined ? null : 4 + v * 92; dot('wF', X?.p === null || X?.p === undefined ? null : F1X(X.p)); dot('wB', e5(X?.firm)); dot('wR', e5(X?.ring));
  css($('lvl').firstElementChild, 'transform', `scaleX(${stream ? now.lv.toFixed(2) : 0})`);
  if ($('dSet').open) { const v = stream ? clamp((db_ + 90) / 80, 0, 1) : 0, g = clamp((gateDb() + 90) / 80, 0, 1); css($('lvm').firstElementChild, 'width', v * 100 + '%'); css($('lvm').lastElementChild, 'left', g * 100 + '%'); $('lvm').classList.toggle('ok', v >= g); put($('lvmT'), !stream ? '마이크를 켜면 보입니다' : v >= g ? '소리가 인식됩니다' : '선보다 작은 소리는 무시합니다'); }
}
function head() { // 음정 칸 위의 한 줄: 지금 무엇을 하는 화면인지
  let t = '';
  if (S?.saved) t = `${S.song ? '' : `<button class="bk" id="takeX">${ic('back')}<span>뒤로</span></button>`}<b>${esc(S.song && S.meta?.name === S.song.t ? '녹음' : S.meta?.name || '녹음')}</b><p>${[...S.reg ? [1, 0, 2].filter(i => S.reg[i] || i === 1).map(i => `${Z3[i]} ${S.reg[i]}%`) : [], S.meta?.lo ? '음역 ' + span(S.meta) : ''].filter(Boolean).join(' · ')}</p>${takes.some(q => q.id === S.meta?.id) ? '<i class="sp"></i><button class="lnk" id="takeDel">삭제</button>' : ''}`;
  else if (mode === 'free') t = `<b>음정</b><p>${rec ? '녹음 중' : target !== null ? '' : !run && S?.samples.length ? '드래그해서 지난 부분 보기' : '건반을 누르면 목표 음이 됩니다'}</p>`;
  else if (mode === 'song') t = `<b>음정</b><p>${rec ? '녹음 중' : !run && S?.samples.length ? '드래그해서 지난 부분 보기' : ''}</p>`;
  else if (mode === 'train') t = trainHead();
  else if (phase === 'run') { const r = lastR(), st = S.ph; t = `<b class="st_">${ic(st === 'sing' ? 'mic' : 'ear')}${st === 'done' ? `${r.score}점` : st === 'sing' ? '따라 부르세요' : '들어 보세요'}</b><p>${st === 'done' ? r.redo ? '한 번 더' : '다음 문제로' : phraseName(r.p)}</p><i class="sp"></i>${scored().length ? `<span class="cnt">${scored().length}문제 · 평균 ${Math.round(mean(scored().map(q => q.score)))}점</span>` : ''}`; }
  else t = `<b>듣고 따라하기</b><p>${phase === 'done' ? '결과' : ''}</p>`;
  const w = headWarn(); if (w) t = t.replace(/<p>.*<\/p>/, `<p>${w[0]}</p>${w[1] ? '<button class="lnk" id="warnB">바꾸기</button>' : ''}`);
  if ($('head')._t !== t) patch($('head'), $('head')._t = t);
}
// 아래 버튼 세 개: 상황마다 [아이콘, 글자, 하는 일, 모양]
function bar() {
  const off = !stream || ctx.state !== 'running';
  if (S?.saved) return [S.song ? ['mic', '다시 부르기', songAgain] : S.kind === 'free' && !S.list ? ['mic', '다시 부르기', closeTake] : null, [playing() ? 'pause' : 'play', playing() ? '일시정지' : opening === S ? '준비 중' : '재생', togglePlay, 'pri'], ['shot', '주파수 캡처', shoot]];
  if (rec && off) return [null, ['mic', '눌러서 계속 녹음', audio, 'on'], null];
  if (saving && !timed()) return [null, ['save', '저장 중', () => {}], null];
  if (mode === 'song') return rec ? [['again', '처음부터 다시', recAgain], ['stop', '녹음 끝내기 0:00', recEnd, 'on'], null] : [['again', '처음부터', songRestart], ytPlaying() ? ['pause', '일시정지', songToggle, 'pri'] : ['play', '재생', songToggle, 'pri'], ['rec', '녹음 시작', songRec]];
  if (mode === 'free') return off ? [null, ['mic', '마이크 켜기', () => stream ? audio() : openMic(), 'pri'], null] : [rec ? null : run ? ['pause', '화면 멈추기', freeze] : ['mic', '계속 부르기', listen], rec ? ['stop', '녹음 끝내기 0:00', recEnd, 'on'] : ['rec', '녹음 시작', recStart], ['shot', '주파수 캡처', shoot]];
  if (phase === 'ready') return [null, ['play', starting ? '준비 중' : mode === 'train' ? '연습 시작' : '시작', startTimed, 'pri'], null];
  if (phase === 'done') return [['grid', mode === 'train' ? '다른 연습' : '다시 고르기', () => { pausePlay(); phase = 'ready'; delete sess[mode]; preview(); loop(); ui(); draw(); }], ['again', '한 번 더', startTimed, 'pri'], null];
  return [mode === 'ear' ? ['again', '다시 듣기', earAgain] : null, ['stop', '그만하기', finish], mode === 'ear' ? ['skip', '다음 문제', earNext] : null];
}
const barDo = k => bar()['ABC'.indexOf(k)]?.[2]();
function recTime() { if (rec && !timed() && ctx.state === 'running') $('bB').querySelector('span').textContent = `녹음 끝내기 ${mmss(ctx.currentTime - S.t0 - rec.from)}`; }
let barSig = '';
function ui() {
  const rv = review(), pk = timed() && !run, B = bar(), sig = B.map(q => q ? q[0] + q[1] : '-').join(), glideBar = sig === barSig ? f => f() : f => glide($('bar'), '.btn', f); barSig = sig;
  document.body.dataset.panel = pk ? 'pick' : 'spec'; document.body.dataset.phase = pk ? phase : ''; document.body.dataset.rev = rv ? '1' : ''; $('spec').hidden = pk; $('pick').hidden = !pk; if (pk) pick();
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.mode === 'train' ? timed() : b.dataset.mode === mode) && !(S?.saved && mode === 'free')));
  songUI();
  glideBar(() => ['A', 'B', 'C'].forEach((k, i) => { const e = $('b' + k), q = B[i]; e.hidden = !q; if (!q) return; const t = q[0] + q[1]; if (e._t !== t) { e._t = t; e.innerHTML = `${ic(q[0])}<span>${q[1]}</span>`; } e.className = 'btn ' + (q[3] || ''); e.toggleAttribute('data-shot', q[0] === 'shot'); }));
  if (pip?.btn) pip.btn.textContent = B[1][1]; recTime();
  const asleep = stream && ctx.state !== 'running'; $('intro').hidden = !(!timed() && !S?.saved && (!stream || asleep) && !S?.samples.length); $('intro').innerHTML = asleep ? LOGO + '<b>화면을 누르면 시작합니다</b>' : LOGO + (mode === 'song' ? '<b>재생을 누르면 마이크가 켜집니다</b><span>소리는 이 기기 밖으로 나가지 않습니다.</span>' : '<b>마이크를 켜고 노래해 보세요</b><span>소리는 이 기기 밖으로 나가지 않습니다.</span>');
  $('rev').hidden = !rv; if (rv) { const p = S.pcm.length > 0; seekUI(); revUI(); $('rctl').hidden = !p; for (const k of ['pvL', 'rateL', 'save', 'takeNr', 'takeFx']) $(k).hidden = !p; $('rplay').hidden = !p || !!S.saved; $('rplay').innerHTML = `${ic(playing() ? 'pause' : 'play')}${playing() ? '일시정지' : '재생'}`; $('takeNr').setAttribute('aria-pressed', !!S.nr); $('noPcm').hidden = p || timed(); $('recNext').hidden = p || !timed(); $('rno').hidden = p; $('recNext').setAttribute('aria-checked', !!opt.rec); }
  panelHead(); navUI();
  head(); readout(); $('calO').hidden = !stream || !myRef(); $('calO').setAttribute('aria-checked', !!vref());
  $('tgt').hidden = target === null; if (target !== null) $('tgt').innerHTML = `목표 ${name(target)}${ic('x')}`;
  const chk = (id, v) => $(id).setAttribute('aria-checked', !!v); chk('mon', monOn); chk('nrSw', nrOn()); document.querySelector('[data-sw=harm]').setAttribute('aria-checked', opt.harm);
  const tk = takeFx(), fo = tk || opt; document.body.dataset.take = tk ? '1' : ''; document.body.dataset.prac = mode === 'train' || mode === 'ear' ? '1' : ''; $('snd').classList.toggle('dimfx', !!tk && !tk.on); if (tk) { chk('fxSw', tk.on); $('takeFx').setAttribute('aria-pressed', tk.on); } $('nrG').hidden = !!tk && !S.nr; $('openSound').querySelector('span').textContent = $('sndT').textContent = tk ? '이펙트' : '소리 설정'; $('sndPlay').hidden = !tk; $('sndPlay').innerHTML = `${ic(playing() ? 'pause' : 'play')}${playing() ? '일시정지' : '재생'}`;
  { const off = fo.rvType === 'off', ty = fxVal(fo, 'rvType'); document.querySelectorAll('#rvType button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === ty)); for (const id of ['rvType', 'rvN']) $(id).classList.toggle('off', off); put($('rvN'), REVERBS[ty].say); for (const [id, on] of [['rvSw', !off], ['echoSw', fo.echo > 0], ['eqSw', fo.eq], ['compSw', fo.comp > 0]]) { chk(id, on); $(id).parentElement.classList.toggle('off', !on); } put($('eqP'), EQP.find(p => String(p[1]) === String(fo.eqB))?.[0] || '직접 맞춤'); }
  for (const id of ['monVol', 'rvAmt', 'echo', 'comp', 'nrAmt', 'sens']) { const e = $(id), v = fxVal(fo, id) ?? opt[id]; e.value = v; e.style.setProperty('--v', v + '%'); e.parentElement.querySelector('output').textContent = v + '%'; }
  $('monVol').parentElement.classList.toggle('off', !monOn);
  $('hear').classList.toggle('off', !monOn); document.querySelectorAll('#hear button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === opt.hear)); put($('hearN'), !monOn ? '이어폰으로 내 목소리와 이펙트를 듣습니다' : hearOnly() && !wetOf(opt) && !opt.echo ? '리버브와 에코가 꺼져 있어 소리가 나지 않습니다' : isBt() ? '블루투스 이어폰은 소리가 늦게 들립니다' : '블루투스나 휴대폰은 늦게 들릴 수 있습니다'); $('nrAmt').parentElement.classList.toggle('off', !(tk ? S.nr : nrOn()));
  $('nrBtn').disabled = !!meas; if (!meas) put($('nrBtn'), noise ? '소음 다시 측정' : '소음 측정'); foldUI();
  $('nrNote').textContent = noise ? `마지막 측정: ${day(noise.d)} ${new Date(noise.d).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })}` : '조용할 때 측정하세요';
  put($('micS'), stream ? '마이크 사용 중' : '마이크 켜기'); $('micT').querySelector('use').setAttribute('href', stream ? '#i-mic' : '#i-micoff'); $('micT').title = stream ? '누르면 끕니다' : '누르면 켭니다'; $('micB').textContent = stream ? '끄기' : '켜기'; $('pip').setAttribute('aria-pressed', !!pip);
  document.querySelectorAll('[data-opt] button').forEach(b => b.setAttribute('aria-pressed', String(opt[b.parentElement.dataset.opt]) === b.dataset.v));
  toastAt();
}
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => toMode(b.dataset.mode));
function toMode(m) { if (m === 'train' && timed()) return; setMode(m === 'train' && opt.eTab ? 'ear' : m); }
for (const k of 'ABC') $('b' + k).onclick = () => barDo(k);
$('micT').onclick = $('micB').onclick = async () => { if (stream) micOff(); else await openMic(); };
// PC에서 창이 그리 높지 않으면 소리 설정을 하나씩 펼친다. 접힌 줄에는 지금 값을 적는다. 모두 펼쳐 두는 곳에서 이름을 누르면 전처럼 켜고 끈다
const foldQ = matchMedia('(min-width:901px) and (min-height:835px) and (max-height:1199px)'), folding = () => foldQ.matches && !takeFx();
function foldUI() {
  const f = folding(), on = [['리버브', opt.rvType !== 'off'], ['에코', opt.echo > 0], ['EQ', opt.eq], ['컴프레서', opt.comp > 0]].filter(q => q[1]).map(q => q[0]);
  const say = { mon: monOn ? opt.monVol + '%' : '', fx: on.join(', ') || '모두 꺼짐', nr: nrOn() ? opt.nrAmt + '%' : '' };
  document.querySelectorAll('#snd .ft').forEach(b => { const k = b.dataset.f, o = opt.snd === k; b.closest('.card').classList.toggle('open', o); f ? b.setAttribute('aria-expanded', o) : b.removeAttribute('aria-expanded'); put(b.querySelector('output'), say[k]); });
}
document.querySelectorAll('#snd .ft').forEach(b => b.onclick = () => { const k = b.dataset.f; if (folding()) fold([...$('sndB').children], () => { setOpt('snd', opt.snd === k ? '' : k); ui(); }, () => b.closest('.card').scrollIntoView({ block: 'nearest', behavior: calmQ.matches ? 'auto' : 'smooth' })); else if (k === 'mon') setMon(!monOn); });
foldQ.addEventListener('change', () => ui());
$('mon').onclick = () => setMon(!monOn); $('head').onclick = e => { if (e.target.id === 'warnB') headWarn()?.[1](); else if (e.target.closest('#takeX')) goBack(); else if (e.target.id === 'takeDel') takeDel(S.meta.id, true); else if (e.target.dataset.pas !== undefined) { const v = e.target.dataset.pas; setOpt('pas', v); ui(); draw(); if (!e.detail) $('head').querySelector(`[data-pas="${v}"]`)?.focus(); } };
$('hear').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) { setOpt('hear', v); setFx(); ui(); } };
$('tgt').onclick = () => { target = null; ui(); draw(); };
$('monVol').oninput = () => { setOpt('monVol', +$('monVol').value); setFx(); ui(); };
$('rvAmt').oninput = () => { setFxs('rvAmt', +$('rvAmt').value); if ((takeFx() || opt).rvType === 'off') fxTurn('rvType'); };
$('rvSw').onclick = () => fxTurn('rvType'); $('echoSw').onclick = () => fxTurn('echo'); $('compSw').onclick = () => fxTurn('comp');
$('rvType').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) setFxs('rvType', v); };
$('echo').oninput = () => setFxs('echo', +$('echo').value); $('eqSw').onclick = () => setFxs('eq', !(takeFx() || opt).eq); $('fxSw').onclick = () => setFxs('on', !takeFx().on);
$('nrAmt').onchange = () => { if (takeFx() && S.nr && playing()) { const t = viewT; player.pause(); songHush(); viewT = t; togglePlay(); } }; // 듣는 중에 세기를 바꾸면 그 자리부터 새로 들려준다
$('rvTest').onclick = rvTest; $('sndPlay').onclick = togglePlay;
$('nrSw').onclick = () => { if (meas) return; if (!noise) return measure(); setOpt('nr', !opt.nr); sendNr(); ui(); draw(); };
$('nrAmt').oninput = () => { setOpt('nrAmt', +$('nrAmt').value); sendNr(); ui(); };
$('nrBtn').onclick = measure;
document.querySelector('[data-sw=harm]').onclick = () => { setOpt('harm', !opt.harm); ui(); draw(); };
$('howB').onclick = how;
$('recNext').onclick = () => { setOpt('rec', !opt.rec); ui(); };
$('toastX').onclick = toastOff;
function reTheme() { theme(); tint = null; ui(); shotUI(); draw(); if (pip?.btn) { pip.btn.style.background = C.ink; pip.btn.style.color = C.inv; pip.btn.ownerDocument.body.style.background = C.bg; } }
sysLight.addEventListener('change', () => { if (opt.theme === 'auto') crossFade(reTheme); });
document.querySelectorAll('[data-opt] button').forEach(b => b.onclick = () => { const k = b.parentElement.dataset.opt; setOpt(k, k === 'naming' || k === 'theme' ? b.dataset.v : +b.dataset.v); if (k === 'theme') crossFade(reTheme); if (mode === 'train' && phase === 'ready') preview(); ui(); shotUI(); draw(); });
$('micSel').onchange = async () => { setOpt('mic', $('micSel').value); if (stream) { micOff(); await openMic(); } };
$('sens').oninput = () => { setOpt('sens', +$('sens').value); ui(); };
$('openSet').onclick = () => { $('dSet').showModal(); listMics(); };
$('openHist').onclick = () => { if (sess.free?.samples.length) learnRange(sess.free); histUI(); $('dHist').showModal(); };
function goBack() { // 뒤로: 목록에서 연 녹음은 보던 자리의 목록으로, 방금 녹음한 것은 부르던 화면으로 돌아간다
  if (!S?.saved) return songNew(); const l = S.list; closeTake(); if (l) { tab = 'rec'; $('openHist').onclick(); $('hist').scrollTop = histTop; }
}
let keyed = false; // 마지막 조작이 키보드였는지
addEventListener('pointerdown', () => keyed = false, true); addEventListener('keydown', e => { if (e.key !== 'Escape') keyed = true; }, true);
// ---- 그래프 조작 ----
let drag = null, ptrs = new Map(), pinch = 0;
const cv = $('cv'), sp = $('sp');
cv.onpointerdown = e => {
  const o = cvs.cv, KW = keyW(o.w), ph = o.h - STRIP, rh = ph / rowsNow();
  if (e.offsetX < KW) { if (e.offsetY < ph && !(run && timed()) && !rec) { const m = keyAt(center + (ph / 2 - e.offsetY) / rh, e.offsetX < blackW(KW)); if (m >= 24 && m <= 96) { if (!timed() && !S?.saved) { const off = target === m; target = off ? null : m; ui(); if (off) return draw(); } hear(m); draw(); } } return; }
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, e); if (ptrs.size === 2) { pinch = 0; drag = null; return; }
  if (review()) drag = { x: e.clientX, y: e.clientY, t: viewT, c: center };
};
cv.onpointermove = e => {
  if (!ptrs.has(e.pointerId)) { cv.style.cursor = e.offsetX < keyW(cvs.cv.w) ? 'pointer' : review() ? 'grab' : ''; return; }
  ptrs.set(e.pointerId, e);
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) { rows = clamp(rowsNow() * pinch / d, 7, 36); draw(); } pinch = d; return; }
  if (!drag) return;
  const o = cvs.cv, KW = keyW(o.w); center = clamp(drag.c + (e.clientY - drag.y) * rowsNow() / (o.h - STRIP), 30, 92);
  seekTo(drag.t - (e.clientX - drag.x) / ((o.w - KW) / clamp((o.w - KW) / 130, 3.5, 9)));
};
cv.onpointerup = cv.onpointercancel = e => { ptrs.delete(e.pointerId); drag = null; };
cv.addEventListener('wheel', e => { e.preventDefault(); rows = clamp(rowsNow() + Math.sign(e.deltaY) * 1.5, 7, 36); draw(); }, { passive: false });
cv.ondblclick = e => { if (e.offsetX > keyW(cvs.cv.w)) { rows = 0; draw(); } };
sp.onpointermove = e => { hover = e.offsetX; if (!live()) draw(); };
sp.onpointerleave = sp.onpointerup = e => { if (e.type === 'pointerleave' || e.pointerType !== 'mouse') { hover = null; draw(); } };
const setPh = v => document.body.style.setProperty('--ph', v + 'dvh');
if (store.get('ph', 0)) setPh(store.get('ph', 34));
$('grip').onpointerdown = e => { $('grip').setPointerCapture(e.pointerId); $('grip').onpointermove = m => { const v = clamp((innerHeight - 76 - m.clientY) / innerHeight * 100, 16, 64); setPh(v); store.set('ph', v); }; };
$('grip').onpointerup = $('grip').onpointercancel = () => { $('grip').onpointermove = null; };
$('grip').ondblclick = () => { setPh(34); store.set('ph', 34); };

// ---- 단축키 ----
document.addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); }); // 마우스로 누른 버튼에 포커스가 남아 스페이스가 엉뚱하게 눌리는 것 방지
document.addEventListener('change', e => { if (e.target.matches('input[type=range]')) e.target.blur(); });
document.addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
  if (e.code === 'Space') { if (e.target.matches?.('input[type=text]') || document.body.dataset.song === '0' || e.target.closest?.('button') && e.target.matches(':focus-visible')) return; e.preventDefault(); barDo(mode === 'free' && !S?.saved && stream && !rec ? 'A' : 'B'); return; }
  if (e.target.matches?.('input,select')) return;
  const m = { Digit1: 'free', Digit2: 'train', Digit3: 'song' }[e.code];
  if (m) toMode(m); else if (e.code === 'KeyR' && !timed() && !S?.saved && (mode === 'free' || song) && !saving) rec ? recEnd() : mode === 'song' ? songRec() : recStart(); else if (e.code === 'KeyS' && !timed() && (mode === 'free' || songView())) shoot(); else if (e.code === 'KeyM') setMon(!monOn);
  else if (review() && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); seekTo(viewT + (e.code === 'ArrowLeft' ? -1 : 1)); }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { if (stream) { ctx.resume().catch(() => {}); keepAwake(); } else if (want) lost(); draw(); } else { flushRec(); keepMap(); } });
addEventListener('pagehide', () => { flushRec(); keepMap(); });
navigator.mediaDevices?.addEventListener?.('devicechange', () => { listMics(); if (want && !stream) lost(); });
addEventListener('beforeunload', e => { if (rec) e.preventDefault(); }); // 녹음 중에 실수로 닫는 것 방지
addEventListener('error', () => toast('문제가 생겼습니다. 계속되면 새로고침해 주세요.'));

// ---- 시작 ----
if (/KAKAOTALK/i.test(navigator.userAgent) && location.protocol === 'https:') location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); // 카카오톡에서 열면 기본 브라우저로 넘긴다
for (const e of ['pointerdown', 'pointerup', 'click', 'keydown']) document.addEventListener(e, () => { if (stream && ctx.state !== 'running') ctx.resume(); }, true); // 브라우저는 첫 조작 전까지 소리 장치를 재워 둔다
ui(); draw(); listTakes().then(rescue); document.fonts?.ready.then(draw);
(async () => { // 이미 허용한 적이 있으면 바로 보여 주기 시작한다. 녹음은 하지 않는다
  try { if ((await navigator.permissions.query({ name: 'microphone' })).state === 'granted' && await micOn(true) && !timed() && !run && !S?.saved) listen(); } catch {}
})();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
