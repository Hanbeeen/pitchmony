const fs=require('fs'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8').replace(/\r/g,'').trimEnd();
const out=`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>피치모니</title>
<meta name="description" content="노래하면 음정과 주파수, 흉성·믹스·두성을 바로 보여 주는 보컬 연습 앱">
<meta property="og:title" content="피치모니"><meta property="og:type" content="website"><meta property="og:url" content="https://pitchmony.pages.dev/"><meta property="og:image" content="https://pitchmony.pages.dev/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image"><meta property="og:site_name" content="피치모니"><meta property="og:description" content="노래하면 음정과 주파수, 흉성·믹스·두성을 바로 보여 주는 보컬 연습 앱">
<meta name="theme-color" content="#0e0f11">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="피치모니">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="icon" href="icon-192.png" sizes="192x192">
<link rel="apple-touch-icon" href="icon-192.png">
<script>
// 화면이 그려지기 전에 고른 모드를 켜서 번쩍이지 않게 한다
try { const t = JSON.parse(localStorage.getItem('pitch2.opt') || '{}').theme || 'dark'; document.documentElement.dataset.theme = t === 'auto' ? matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark' : t; } catch {}
</script>
<style>
${r('style.css')}
${r('train.css')}
${r('motion.css')}
</style>
</head>
<body>
${r('body.html')}
<script id="core">
// ---- 화면과 무관한 계산 ----
${r('core.js')}
${r('pitch.js')}
${r('vibrato.js')}
</script>
<script id="dn">
${r('dn.js')}
${r('mix.js')}
</script>
<script id="tap" type="text/plain">
${r('tap.js')}
${r('vox.js')}
</script>
<script id="vnet" type="text/plain">
${r('vnet-data.js')}
${r('vnet.js')}
</script>
<script id="dsp">
${r('formant.js')}
${r('net.js')}
${r('register.js')}
${r('reverb.js')}
</script>
<script>
${r('motion.js')}
${r('app1.js')}
${r('glue.js')}
${r('app2.js')}
${r('song.js')}
${r('mr.js')}
${r('eq.js')}
${r('train.js')}
${r('app3.js')}
${r('sheet.js')}
</script>
</body>
</html>
`;
fs.writeFileSync(process.argv[2],out);console.log(out.length);
