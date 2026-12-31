<div align="center">

<a href="https://pitchmony.pages.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/pitchmony-dark.svg">
    <img src="logo/pitchmony-light.svg" alt="Pitchmony" width="380">
  </picture>
</a>

<h3>노래하면서 음정과 발성을 바로 확인하는 보컬 연습 웹앱</h3>

[앱 열기](https://pitchmony.pages.dev) · [사용 설명서](docs/GUIDE.md) · [개발하기](#개발하기) · [문제 신고](https://github.com/Hanbeeen/pitchmony/issues)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/free-dark.webp">
  <img src="docs/images/free-light.webp" alt="자유롭게 부르기 화면: 음정 그래프, 주파수, 흉성과 두성의 비율" width="100%">
</picture>

</div>

<br>

피치모니(Pitchmony)는 마이크로 들어온 목소리를 분석해서 음정, 주파수, 흉성과 두성의 비율을 실시간으로 보여 줍니다.

- **설치와 가입이 없습니다.** PC와 휴대폰의 브라우저에서 주소만 열면 됩니다.
- **목소리가 기기 밖으로 나가지 않습니다.** 분석과 녹음은 모두 브라우저 안에서 처리합니다.
- **인터넷이 끊겨도 열립니다.** 한 번 연 뒤에는 유튜브를 뺀 모든 기능을 그대로 쓸 수 있습니다.

## 주요 기능

### 실시간 분석

| 항목 | 보여 주는 것 |
|:--|:--|
| 음정 | 지금 내는 음, 목표 음과의 차이, 시간에 따른 음정 그래프 |
| 발성 | 흉성, 믹스, 두성의 판정과 비율 |
| 주파수 | 배음(H1~H4)과 포먼트(F1, F2)의 위치 |
| 소리의 특징 | 모음, 성대 접촉, 링, 비브라토의 속도 |

### 연습

목 풀기, 호흡, 음정, 믹스, 비브라토, 듣고 따라하기로 나뉜 연습을 피아노 소리에 맞춰 부르고 음마다 결과를 확인합니다. 남자와 여자의 파사지오 구간을 그래프에 겹쳐 볼 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/practice-dark.webp">
  <img src="docs/images/practice-light.webp" alt="연습 화면: 불러야 할 음과 부른 음, 파사지오 구간, 음마다의 음정 차이" width="100%">
</picture>

### 노래 부르기

유튜브 노래방 영상이나 내 음악 파일을 틀고 부릅니다. 내 파일은 키를 바꿀 수 있고, 녹음한 목소리를 반주와 합쳐 저장할 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/song-dark.webp">
  <img src="docs/images/song-light.webp" alt="노래 부르기 화면: 반주, 키 조절, 부르는 동안의 음정 그래프" width="100%">
</picture>

### 녹음과 이펙트

녹음은 원래 소리로 저장합니다. 리버브, 에코, EQ, 컴프레서는 다시 들을 때 입히므로 언제든 바꾸거나 끌 수 있습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/recording-dark.webp">
  <img src="docs/images/recording-light.webp" alt="녹음 다시 듣기 화면: 음정 그래프, 발성 비율, 보컬 이펙트" width="100%">
</picture>

### 휴대폰

휴대폰에서는 세로 화면에 맞게 배치가 바뀝니다. 홈 화면에 추가하면 앱처럼 열립니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/mobile-dark.webp">
  <img src="docs/images/mobile-light.webp" alt="휴대폰 화면: 자유롭게 부르기, 연습, 노래 부르기, 녹음 다시 듣기" width="100%">
</picture>

## 시작하기

1. [pitchmony.pages.dev](https://pitchmony.pages.dev)를 엽니다.
2. 마이크를 허용합니다.
3. 노래합니다. 음정과 발성이 바로 화면에 나옵니다.

> [!TIP]
> 반주를 틀 때는 이어폰을 쓰세요. 스피커로 들으면 반주가 마이크로 들어가 함께 분석됩니다.

> [!NOTE]
> 카카오톡 같은 메신저 안에서 열면 마이크가 안 될 수 있습니다. 메뉴에서 "다른 브라우저로 열기"를 누르세요.

화면 보는 법, 녹음과 이펙트, 단축키는 [사용 설명서](docs/GUIDE.md)에 있습니다.

## 개인정보

- 목소리와 녹음, 내 음악 파일은 브라우저 안에만 저장하고 서버로 보내지 않습니다.
- "노래 부르기"에서 유튜브를 쓸 때만 유튜브에 연결합니다. 이때는 [YouTube 서비스 약관](https://www.youtube.com/t/terms)과 [Google 개인정보처리방침](https://policies.google.com/privacy)을 따릅니다.
- 브라우저의 사이트 데이터를 지우면 녹음과 기록도 함께 지워집니다. 남겨 둘 녹음은 파일로 저장하세요.

## 개발하기

프레임워크와 외부 라이브러리 없이 HTML, CSS, JavaScript로 만들었습니다. [Node.js](https://nodejs.org)만 있으면 되고 `npm install`은 필요 없습니다.

```bash
git clone https://github.com/Hanbeeen/pitchmony.git
cd pitchmony

# src의 파일을 app/index.html 하나로 합칩니다
node src/build.js app/index.html

# http://localhost:8000 에서 확인합니다
python -m http.server 8000 -d app
```

Windows에서는 `피치모니 실행.cmd`를 더블클릭해도 됩니다.

> [!IMPORTANT]
> 브라우저는 `https`와 `localhost`에서만 마이크를 허용합니다. `index.html`을 파일로 바로 열면 동작하지 않습니다.

배포할 때는 `app` 폴더를 통째로 정적 호스팅에 올립니다.

### 폴더 구조

```
pitchmony
├─ app     배포하는 파일. index.html은 빌드 결과이므로 직접 고치지 않습니다
├─ docs    사용 설명서와 화면 그림
├─ logo    로고와 로고를 만드는 스크립트
└─ src     소스
```

<details>
<summary><b>src의 파일 보기</b></summary>

<br>

| 구분 | 파일 | 내용 |
|:--|:--|:--|
| 분석 | `pitch.js` | 음높이 인식 |
| | `formant.js` | 포먼트 계산 |
| | `vnet.js`, `vnet-data.js` | 발성 판정 신경망, 학습한 값 |
| | `register.js`, `net.js` | 배음 분석과 모음 판정, 학습한 값 |
| | `vibrato.js` | 비브라토의 속도와 폭 |
| 소리 | `tap.js` | 마이크 입력과 녹음 |
| | `vox.js`, `reverb.js`, `glue.js` | 보컬 이펙트와 소리의 연결 |
| | `dn.js` | 노이즈 제거 |
| | `mr.js`, `mix.js` | 내 파일 재생과 키 조절, 반주와 합쳐 저장 |
| 화면 | `core.js` | 연습 목록과 공통 계산 |
| | `app1.js`, `app2.js`, `app3.js` | 상태와 저장, 그래프와 녹음, 기록과 설정 |
| | `train.js`, `song.js` | 연습, 노래 부르기 |
| | `eq.js`, `sheet.js`, `motion.js` | EQ 창, 창을 여닫는 동작, 화면의 움직임 |
| | `body.html`, `style.css`, `train.css`, `motion.css` | 화면의 뼈대와 모양 |
| 빌드 | `build.js` | 파일을 하나로 합치기 |

</details>

문제나 제안은 [Issues](https://github.com/Hanbeeen/pitchmony/issues)에 남겨 주세요.

## 라이선스와 사용한 자료

| 자료 | 쓰인 곳 | 라이선스 |
|:--|:--|:--|
| [Salamander Grand Piano](https://github.com/sfzinstruments/SalamanderGrandPiano) (Alexander Holm) | 피아노 소리. 일부 음만 골라 mp3로 바꿨습니다 | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| [Pretendard](https://github.com/orioncactus/pretendard) | 글꼴 | [SIL OFL 1.1](app/font/LICENSE.txt) |
| [GTSinger](https://huggingface.co/datasets/AaronZ345/GTSinger) | 발성·모음 판정의 학습 | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ko) |
| [Saarbrücken Voice Database](https://zenodo.org/records/16874898) | 발성 판정의 학습. 일반인의 목소리와 성대 신호 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ko) |
| [VocalSet](https://zenodo.org/records/1193957) | 발성 판정의 학습. 벨팅과 성악 발성 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ko) |
| [HuBERT](https://huggingface.co/facebook/hubert-base-ls960) | 발성 판정을 학습할 때의 본보기. 앱에는 들어 있지 않습니다 | [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| [CCMusic Chest-Falsetto](https://huggingface.co/datasets/ccmusic-database/chest_falsetto) | 발성 판정의 학습 | [CC BY-NC-ND 4.0](https://creativecommons.org/licenses/by-nc-nd/4.0/deed.ko) |

한국어 모음은 논문에 실린 한국인 포먼트 측정값(한국음향학회지 23권 6호 2004, 말소리와 음성과학 9권 2호 2017)으로 만든 소리도 함께 학습했습니다. 학습에 쓴 녹음 파일은 이 저장소에 들어 있지 않습니다.

> [!WARNING]
> 발성과 모음을 판정하는 값(`src/vnet-data.js`, `src/net.js`, `src/register.js`)은 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ko)을 따르며 **비영리로만** 쓸 수 있습니다. 빌드한 `app/index.html`에도 이 값이 들어 있습니다.
