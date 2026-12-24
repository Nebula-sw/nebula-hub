/**
 * Nebula 사이트 전환 바 + 테마 선택 (모든 *.nebula.kim 사이트 공용)
 *
 * 사용법: 각 사이트의 index.html <body> 안에 한 줄만 넣으면 됩니다.
 *   <script src="https://nebula.kim/switcher.js" defer></script>
 *
 * 동작:
 *   1. 이 파일과 같은 곳의 sites.json(사이트 목록)을 불러옴
 *   2. 페이지 맨 위에 바를 끼워 넣고, 사이트들을 게임 이름 버튼으로 나열
 *   3. 지금 보고 있는 사이트는 강조 표시 (주소의 도메인으로 판별)
 *   4. 바 오른쪽 [테마] 버튼: 화면 모드(라이트/다크/시스템) + 그 사이트의 색 테마 선택
 * → 새 사이트를 추가할 때는 sites.json 에 한 줄만 추가하면 모든 사이트의 바에 자동으로 나타남
 *
 * 선택 옵션 (script 태그 속성):
 *   data-site="loa"           지금 사이트 id를 직접 지정 (localhost 개발 중일 때 등)
 *   data-sites="/sites.json"  목록 파일 주소를 바꿀 때 (개발·테스트용)
 *
 * ── 테마 약속 (사이트가 지킬 것) ──
 *   화면 모드: <html data-theme="light|dark"> (속성 없음 = 시스템 설정 따라감), localStorage 'theme'
 *   색 테마:   <html data-palette="id">, localStorage 'palette'
 *   → 사이트 CSS가 이 두 속성을 보고 색을 바꾸면 됩니다. 바는 속성을 바꾸고 저장만 함.
 *   색 테마 목록은 사이트가 알려줌 (없으면 화면 모드만 보임):
 *     window.nebulaTheme = { palettes: [{ id: 'red', name: '레드', color: '#ff4655' }, ...], defaultPalette: 'red' }
 *   글꼴:     <html data-font="id">, localStorage 'font' (기본 = 제목 경기천년제목 + 본문 Pretendard)
 *   글꼴·화면 모드는 nebula.kim 쿠키에도 저장해서 모든 Nebula 사이트가 같이 씀 (색 테마는 사이트마다 따로)
 *   바꿀 때마다 window 에 'nebula:theme' 이벤트를 보냄 (detail: { mode, palette, font })
 *   새로고침 때 깜빡임이 없도록 각 사이트 <head>에 저장값을 먼저 적용하는 짧은 스크립트를 넣어 두세요 (README 참고)
 *
 * 색은 사이트의 CSS 변수를 따라갑니다 (없으면 기본 어두운 색):
 *   --nebula-bar-bg / --nebula-bar-fg / --nebula-bar-muted / --nebula-bar-border / --nebula-bar-active / --nebula-bar-accent
 *   네뷸라 레이드처럼 --color-night-* / --color-lav-* 테마 변수가 있는 사이트는 자동으로 그 테마 색을 씀
 *
 * 사이트 스타일과 섞이지 않도록 Shadow DOM(바 안쪽만의 독립된 스타일 공간)에 그립니다.
 *
 * ── 공용 알림창 ──
 *   window.nebula.alert('메시지')  → 화면 가운데 사이트 디자인 알림창 (브라우저 기본 alert 대신)
 *   - 닫히면 끝나는 Promise를 돌려줌 (await nebula.alert('...') 가능)
 *   - [확인]·Enter·Esc·바깥 클릭으로 닫힘, 여러 개면 순서대로 하나씩, 휴대폰에서도 같은 모양
 *   - 색은 바와 같은 CSS 변수를 따라감 (--nebula-bar-*, 없으면 --color-night-* / --color-lav-*)
 *   window.nebula.confirm('메시지', { ok: '초기화', danger: true })  → [취소]/[확인] 확인창
 *   - 확인 누르면 true, 취소·Esc·바깥 클릭이면 false 인 Promise (if (await nebula.confirm('...')) { ... })
 *   - Enter = 확인, ok = 확인 버튼 글자, danger = 확인 버튼을 빨간색으로 (지우기 같은 되돌릴 수 없는 작업)
 *   window.nebula.toast('조합을 복사했어요.')  → 화면 아래에 잠깐 떴다 사라지는 짧은 안내 (누를 필요 없음)
 *   - 두 번째 값 { icon: 요소 } 를 주면 앞의 ✓ 대신 그 요소(아이콘·애니메이션)를 붙임
 */
;(() => {
  // 같은 페이지에서 두 번 실행되지 않게
  if (window.__nebulaSwitcher) return
  window.__nebulaSwitcher = true

  const script = document.currentScript
  const sitesUrl = script?.dataset.sites || new URL('sites.json', script?.src || 'https://nebula.kim/').href
  const hubUrl = new URL('/', script?.src || 'https://nebula.kim/').href
  const logoUrl = new URL('logo.svg', script?.src || 'https://nebula.kim/').href // 구름+별 로고
  const forcedId = script?.dataset.site
  const html = document.documentElement

  // ── 공용 알림창 (window.nebula.alert) ── 바를 못 그려도(목록 실패 등) 알림창은 쓸 수 있게 먼저 준비
  window.nebula = window.nebula || {}
  const alertQueue = []
  let alertHost = null
  window.nebula.alert = (message) =>
    new Promise((resolve) => {
      alertQueue.push({ message: String(message ?? ''), resolve })
      if (alertQueue.length === 1) showNextAlert()
    })
  // 확인창: 알림창과 같은 줄(큐)에 서서 차례대로 뜸. confirm 정보가 있으면 [취소] 버튼이 추가됨
  window.nebula.confirm = (message, options = {}) =>
    new Promise((resolve) => {
      alertQueue.push({ message: String(message ?? ''), resolve, confirm: { ok: options.ok || '확인', danger: !!options.danger } })
      if (alertQueue.length === 1) showNextAlert()
    })

  function showNextAlert() {
    const item = alertQueue[0]
    if (!item) return
    if (!alertHost) {
      alertHost = document.createElement('div')
      alertHost.id = 'nebula-alert'
      alertHost.attachShadow({ mode: 'open' })
      document.body.appendChild(alertHost)
    }
    const root = alertHost.shadowRoot
    root.innerHTML = `
      <style>
        :host { all: initial; }
        .back {
          --panel: var(--nebula-bar-panel, var(--color-night-900, #1b1828));
          --fg: var(--nebula-bar-fg, var(--color-night-100, #f1eef8));
          --border: var(--nebula-bar-border, var(--color-night-700, #3a3450));
          --accent: var(--nebula-bar-accent, var(--color-lav-600, #7f65e3));
          position: fixed; inset: 0; z-index: 2147483600; display: flex; align-items: center; justify-content: center;
          padding: 24px; box-sizing: border-box; background: rgba(0, 0, 0, .5); backdrop-filter: blur(2px);
          font: 14px/1.6 system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif;
          animation: fade .12s ease-out;
        }
        .box {
          width: 100%; max-width: 360px; box-sizing: border-box; padding: 20px; border-radius: 16px;
          background: var(--panel); color: var(--fg); border: 1px solid var(--border); box-shadow: 0 20px 50px rgba(0, 0, 0, .35);
        }
        p { margin: 0; white-space: pre-line; word-break: keep-all; }
        button {
          margin-top: 18px; width: 100%; padding: 10px; border: 0; border-radius: 10px; cursor: pointer;
          background: var(--accent); color: #fff; font: inherit; font-weight: 700;
        }
        button:hover { filter: brightness(1.08); }
        .row { display: flex; gap: 8px; margin-top: 18px; }
        .row button { margin-top: 0; }
        button.cancel { background: transparent; color: var(--fg); border: 1px solid var(--border); font-weight: 500; }
        button.danger { background: #e5484d; }
        @keyframes fade { from { opacity: 0; } }
      </style>
      <div class="back" part="backdrop">
        <div class="box" role="alertdialog" aria-modal="true"><p></p>${
          item.confirm
            ? `<div class="row"><button type="button" class="cancel">취소</button><button type="button" class="ok${item.confirm.danger ? ' danger' : ''}"></button></div>`
            : '<button type="button" class="ok">확인</button>'
        }</div>
      </div>`
    root.querySelector('p').textContent = item.message // 글자 그대로 (HTML로 해석하지 않음)
    const ok = root.querySelector('.ok')
    if (item.confirm) ok.textContent = item.confirm.ok
    // answer: 확인창이면 true/false, 알림창이면 그냥 닫힘
    const close = (answer) => {
      document.removeEventListener('keydown', onKey, true)
      root.innerHTML = ''
      alertQueue.shift()
      item.resolve(item.confirm ? answer : undefined)
      showNextAlert()
    }
    const onKey = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        close(e.key === 'Enter')
      }
    }
    root.querySelector('.back').addEventListener('click', (e) => e.target === e.currentTarget && close(false))
    ok.addEventListener('click', () => close(true))
    root.querySelector('.cancel')?.addEventListener('click', () => close(false))
    document.addEventListener('keydown', onKey, true)
    ok.focus()
  }

  // ── 토스트 (window.nebula.toast) ── 화면 아래 가운데에 약 2초 떴다가 사라짐. 새로 오면 이전 것을 바꿈
  let toastHost = null
  let toastTimer = 0
  window.nebula.toast = (message, options = {}) => {
    if (!toastHost) {
      toastHost = document.createElement('div')
      toastHost.id = 'nebula-toast'
      toastHost.attachShadow({ mode: 'open' }).innerHTML = `
        <style>
          :host { all: initial; }
          .toast {
            position: fixed; left: 50%; bottom: calc(32px + env(safe-area-inset-bottom)); z-index: 2147483601;
            transform: translate(-50%, 16px) scale(.96); opacity: 0; pointer-events: none;
            width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; padding: 13px 22px; border-radius: 14px;
            display: flex; align-items: center; gap: 10px;
            /* 사이트 강조색 바탕 + 흰 글씨 (눈에 잘 띄게) */
            background: var(--nebula-bar-accent, var(--color-lav-600, #7f65e3)); color: #fff;
            box-shadow: 0 12px 32px rgba(0, 0, 0, .4), 0 0 0 1px rgba(255, 255, 255, .12) inset;
            font: 600 16px/1.4 system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif; white-space: pre-line; text-align: center;
            transition: opacity .2s, transform .25s cubic-bezier(.2, .9, .3, 1.2);
          }
          /* 앞에 붙는 동그란 체크 표시 */
          .toast::before {
            content: '✓'; flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%;
            background: rgba(255, 255, 255, .25); font-size: 13px; font-weight: 800;
          }
          .toast.has-icon::before { display: none; } /* 사이트가 준 아이콘이 있으면 ✓ 대신 */
          .icon { flex: none; display: grid; place-items: center; }
          .toast.show { opacity: 1; transform: translate(-50%, 0) scale(1); }
        </style>
        <div class="toast" role="status" aria-live="polite"></div>`
      document.body.appendChild(toastHost)
    }
    const el = toastHost.shadowRoot.querySelector('.toast')
    el.textContent = String(message ?? '')
    el.classList.toggle('has-icon', !!options.icon)
    if (options.icon) {
      const icon = document.createElement('span')
      icon.className = 'icon'
      icon.appendChild(options.icon)
      el.prepend(icon) // 글자 왼쪽에
    }
    // 다음 그림 차례에 show를 붙여야 아래에서 올라오는 움직임이 보임
    requestAnimationFrame(() => el.classList.add('show'))
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200)
  }

  // ── 글꼴 ── 모든 사이트에 같은 글꼴을 입힘. 테마 창에서 고르면 localStorage 'font' 에 저장
  //  - 무료 글꼴: Pretendard·SUIT (SIL OFL), 경기천년제목 (경기도 무료 배포). 파일은 jsDelivr CDN에서 필요할 때만 받음
  //  - 제목(h1~h3)과 본문 글꼴을 따로 정할 수 있어서 '기본'은 제목만 경기천년제목, 나머지는 Pretendard
  const FONT_FILES = {
    pretendard: { family: "'Pretendard Variable', Pretendard", css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' },
    suit: {
      family: "'SUIT Variable'",
      face: "@font-face { font-family: 'SUIT Variable'; font-weight: 100 900; font-display: swap; src: url('https://cdn.jsdelivr.net/gh/sun-typeface/SUIT@2/fonts/variable/woff2/SUIT-Variable.woff2') format('woff2-variations'); }",
    },
    gyeonggi: {
      family: "'GyeonggiTitleM'",
      face: "@font-face { font-family: 'GyeonggiTitleM'; font-weight: normal; font-display: swap; src: url('https://cdn.jsdelivr.net/gh/projectnoonnu/noonfonts_one@1.0/GyeonggiTitleM.woff') format('woff'); }",
    },
  }
  const FONTS = [
    { id: 'default', label: '기본', hint: '제목 경기천년제목', title: 'gyeonggi', body: 'pretendard' },
    { id: 'pretendard', label: 'Pretendard', title: 'pretendard', body: 'pretendard' },
    { id: 'suit', label: 'SUIT', title: 'suit', body: 'suit' },
    { id: 'gyeonggi', label: '경기천년제목', title: 'gyeonggi', body: 'gyeonggi' },
    { id: 'system', label: '시스템', title: null, body: null },
  ]
  const FALLBACK = "system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif"
  const loadedFonts = new Set()
  /** 글꼴 파일 불러오기 (한 번만) */
  function ensureFont(key) {
    if (!key || loadedFonts.has(key)) return
    loadedFonts.add(key)
    const file = FONT_FILES[key]
    if (file.css) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = file.css
      document.head.appendChild(link)
    } else {
      const style = document.createElement('style')
      style.textContent = file.face
      document.head.appendChild(style)
    }
  }
  function currentFont() {
    const id = html.dataset.font
    return FONTS.find((f) => f.id === id) || FONTS[0]
  }
  /** 글꼴 적용: 글꼴 파일을 불러오고 CSS 변수에 이름을 넣음 (실제 덮어쓰기 규칙은 아래 fontStyle) */
  function applyFont(id) {
    const font = FONTS.find((f) => f.id === id) || FONTS[0]
    html.dataset.font = font.id
    ensureFont(font.title)
    ensureFont(font.body)
    html.style.setProperty('--nebula-font-title', font.title ? `${FONT_FILES[font.title].family}, ${FALLBACK}` : FALLBACK)
    html.style.setProperty('--nebula-font-body', font.body ? `${FONT_FILES[font.body].family}, ${FALLBACK}` : FALLBACK)
  }
  // 사이트 글꼴을 덮어쓰는 규칙 (시스템을 고르면 사이트 원래 글꼴 그대로)
  const fontStyle = document.createElement('style')
  fontStyle.id = 'nebula-font'
  fontStyle.textContent = `
    html:not([data-font='system']) body, html:not([data-font='system']) body *:not(svg *) { font-family: var(--nebula-font-body) !important; }
    html:not([data-font='system']) body :is(h1, h2, h3) { font-family: var(--nebula-font-title) !important; }`
  document.head.appendChild(fontStyle)
  // 스크립트가 실행되자마자 저장된 글꼴(없으면 기본) 적용. 글꼴·화면 모드는 모든 Nebula 사이트 공통 (아래 loadShared)
  applyFont(loadShared('font'))
  // 화면 모드도 다른 사이트에서 바꾼 값이 있으면 맞춤 (사이트 <head>의 깜빡임 방지 스크립트가 다음부터 읽도록 이 사이트 저장소에도 복사)
  {
    const shared = loadShared('theme')
    const mine = html.dataset.theme || null
    if (shared !== mine) {
      if (shared === 'light' || shared === 'dark') html.dataset.theme = shared
      else delete html.dataset.theme
      save('theme', shared)
    }
  }
  function setFont(id) {
    applyFont(id)
    saveShared('font', id === FONTS[0].id ? null : id)
    announce()
  }

  const MODES = [
    { id: 'light', label: '라이트' },
    { id: 'dark', label: '다크' },
    { id: 'system', label: '시스템' },
  ]

  fetch(sitesUrl, { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
    .then(render)
    .catch(() => {
      // 목록을 못 불러오면 바를 그리지 않음 (사이트 자체는 정상 동작)
    })

  // ── 테마 읽기/쓰기 (localStorage = 브라우저 저장소. 사생활 보호 모드 등에서 실패해도 동작은 하게 try) ──
  function load(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  // ── 모든 Nebula 사이트 공통 설정 (글꼴·화면 모드) ──
  // localStorage 는 사이트(주소)마다 따로라서, nebula.kim 과 그 하위 주소(loa., nikke. …)가 같이 읽는 쿠키에 저장
  // 쿠키가 없으면(예전 설정·로컬 개발) 이 사이트의 localStorage 값을 씀
  const SHARED_DOMAIN = /(^|\.)nebula\.kim$/.test(location.hostname) ? 'nebula.kim' : null
  function loadShared(key) {
    const m = document.cookie.match(new RegExp('(?:^|; )nebula-' + key + '=([^;]*)'))
    if (m) return m[1] === 'none' ? null : decodeURIComponent(m[1])
    return load(key)
  }
  function saveShared(key, value) {
    save(key, value)
    // 1년 보관. 'none' = 기본값으로 되돌림(쿠키를 지우면 예전 localStorage 값이 다시 읽힐 수 있어서 명시적으로 표시)
    const domain = SHARED_DOMAIN ? `; domain=${SHARED_DOMAIN}` : ''
    document.cookie = `nebula-${key}=${value == null ? 'none' : encodeURIComponent(value)}; path=/; max-age=31536000; SameSite=Lax${domain}`
  }
  function save(key, value) {
    try {
      if (value == null) localStorage.removeItem(key)
      else localStorage.setItem(key, value)
    } catch {}
  }
  function themeConfig() {
    const c = window.nebulaTheme || {}
    return { palettes: Array.isArray(c.palettes) ? c.palettes : [], defaultPalette: c.defaultPalette }
  }
  function currentMode() {
    const t = html.dataset.theme
    return t === 'light' || t === 'dark' ? t : 'system'
  }
  function currentPalette() {
    const { palettes, defaultPalette } = themeConfig()
    const id = html.dataset.palette
    return palettes.some((p) => p.id === id) ? id : defaultPalette || palettes[0]?.id
  }
  function setMode(mode) {
    if (mode === 'system') delete html.dataset.theme
    else html.dataset.theme = mode
    saveShared('theme', mode === 'system' ? null : mode)
    announce()
  }
  function setPalette(id) {
    html.dataset.palette = id
    save('palette', id)
    announce()
  }
  // ── 시즌 테마 (크리스마스 → 신년) ──
  // 기간 안이면 자동으로 켜짐: 사이트가 시즌 색 테마를 주면(window.nebulaTheme.seasonalPalettes) 그걸 씌우고, 화면 효과 + 바 장식.
  // 원래 고른 색 테마는 그대로 저장돼 있어서, 기간이 끝나거나 [끄기]를 누르면 원래대로 돌아감.
  // 끄기는 모든 Nebula 사이트 공통이고 시즌마다 따로 (쿠키 'nebula-season' = 끈 시즌 id → 크리스마스를 꺼도 신년은 켜짐)
  // 1분마다 날짜를 다시 확인해서, 페이지를 켜 둔 채 자정(한국 시간)을 넘겨도 새로고침 없이 바뀜
  // 미리 보기: 주소 뒤에 ?season=christmas / ?season=newyear
  const SEASONS = [
    {
      id: 'christmas',
      label: '크리스마스',
      icon: '🎄',
      from: '12-20',
      to: '12-31',
      effect: 'snow', // 눈 내림
      stripe: 'repeating-linear-gradient(90deg, #d23040 0 18px, #f4f1ea 18px 24px, #1f8a4c 24px 42px, #f4f1ea 42px 48px)',
    },
    {
      id: 'newyear',
      label: '신년',
      icon: '🎉',
      from: '01-01',
      to: '01-07',
      effect: 'confetti', // 금색 반짝이 꽃가루
      stripe: 'linear-gradient(90deg, #a8741a, #f5c94a, #fff1bf, #f5c94a, #a8741a)',
    },
    // ── 신년 시안 (preview: 날짜로는 안 켜지고 ?season=id 로만 미리 보기) ──
    {
      id: 'newyear-fireworks',
      label: '신년 (불꽃놀이)',
      icon: '🎆',
      from: '01-01',
      to: '01-07',
      preview: true,
      effect: 'fireworks', // 밤하늘에 불꽃이 올라가서 터짐
      stripe: 'linear-gradient(90deg, #f5c94a, #ff6b8b, #7cc8ff, #b48cff, #f5c94a)',
    },
    {
      id: 'newyear-sunrise',
      label: '신년 (해돋이)',
      icon: '🌅',
      from: '01-01',
      to: '01-07',
      preview: true,
      effect: 'sunrise', // 화면 아래에서 첫 해가 떠오르는 빛 + 위로 떠오르는 따뜻한 빛 알갱이
      stripe: 'linear-gradient(90deg, #ff8a3d, #ffc861, #fff0c2, #ffc861, #ff6f61)',
    },
    {
      id: 'newyear-hanbok',
      label: '신년 (색동·정미년)',
      icon: '🐑',
      from: '01-01',
      to: '01-07',
      preview: true,
      effect: 'petals', // 매화 꽃잎이 흩날림
      // 색동 저고리 줄무늬 (빨강·노랑·초록·파랑·분홍·흰색)
      stripe:
        'repeating-linear-gradient(90deg, #d8323f 0 14px, #f4c430 14px 28px, #2e9b5a 28px 42px, #2f6fd1 42px 56px, #f08db4 56px 70px, #f6f2e8 70px 84px)',
    },
  ]
  const forcedSeason = new URLSearchParams(location.search).get('season')
  function findSeason() {
    if (forcedSeason) return SEASONS.find((s) => s.id === forcedSeason) || null
    // 한국 시간 기준 오늘 "MM-DD" (sv-SE 형식 = YYYY-MM-DD)
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5)
    return SEASONS.find((s) => !s.preview && today >= s.from && today <= s.to) || null
  }
  let season = findSeason()
  function seasonOn() {
    if (!season) return false
    const off = loadShared('season')
    // 'off' = 예전 버전에서 크리스마스를 끈 값
    return off !== season.id && !(off === 'off' && season.id === 'christmas')
  }
  function seasonalPalette() {
    return season ? window.nebulaTheme?.seasonalPalettes?.[season.id] : undefined
  }
  function applySeason() {
    const on = seasonOn()
    if (on) html.dataset.season = season.id
    else delete html.dataset.season
    const sp = on ? seasonalPalette() : undefined
    const allSeasonal = Object.values(window.nebulaTheme?.seasonalPalettes || {})
    if (sp) html.dataset.palette = sp
    else if (allSeasonal.includes(html.dataset.palette)) {
      // 시즌 색 테마가 씌워져 있었으면 원래 고른 색 테마로 되돌림
      const saved = load('palette')
      if (saved) html.dataset.palette = saved
      else delete html.dataset.palette
    }
    updateSeasonUI()
    seasonEffect(on ? season.effect : null)
  }
  function setSeason(on) {
    saveShared('season', on ? null : season.id)
    applySeason()
    announce()
  }
  // 바의 시즌 장식(로고 옆 아이콘, 바 아래 줄)과 테마 창의 시즌 칸을 지금 시즌에 맞게
  function updateSeasonUI() {
    const root = document.getElementById('nebula-switcher')?.shadowRoot
    if (!root) return
    const wrap = root.querySelector('.wrap')
    wrap.classList.toggle('season', seasonOn())
    if (season) wrap.style.setProperty('--season-stripe', season.stripe)
    root.querySelector('.season-icon').textContent = season ? season.icon : ''
    root.querySelector('.season-sec').hidden = !season
    if (season) {
      root.querySelector('.season-title').textContent = `${season.icon} ${season.label} 테마`
      root.querySelector('.season-until').textContent = `${season.to.split('-').map(Number).join('/')}까지` // '01-07' → '1/7'
      root.querySelector('.season-note').textContent = `${season.label} 테마를 쓰는 중이에요. 끄면 원래 고른 색 테마로 돌아가요.`
    }
  }

  // 화면 효과: 화면 전체를 덮는 투명 캔버스 (클릭은 통과). "동작 줄이기" 설정이면 안 그림
  //   snow      = 하얀 눈송이가 흔들리며 내림
  //   confetti  = 금색·흰색 반짝이 조각이 빙글빙글 돌며 내림
  //   fireworks = 불꽃이 아래에서 올라가 터지고, 불티가 중력으로 떨어지며 사라짐
  //   sunrise   = 화면 아래쪽이 해 뜨는 색으로 은은하게 밝아졌다 어두워짐 + 따뜻한 빛 알갱이가 위로 떠오름
  //   petals    = 분홍·흰 매화 꽃잎(다섯 잎)이 돌면서 흩날림
  let fxCanvas = null
  let fxKind = null
  function seasonEffect(kind) {
    if (!kind || matchMedia('(prefers-reduced-motion: reduce)').matches) kind = null
    if (kind === fxKind) return
    fxCanvas?.remove()
    fxCanvas = null
    fxKind = kind
    if (!kind) return
    const canvas = (fxCanvas = document.createElement('canvas'))
    canvas.setAttribute('aria-hidden', 'true')
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147482000'
    document.body.appendChild(canvas)
    const ctx = canvas.getContext('2d')
    const rand = (a, b) => a + Math.random() * (b - a)
    const pick = (list) => list[Math.floor(Math.random() * list.length)]
    const GOLDS = ['#f5c94a', '#ffe08a', '#fff4cf', '#e0a82e', '#ffffff']
    const FIREWORK_COLORS = ['#ffd166', '#ff6b8b', '#7cc8ff', '#b48cff', '#7dffb0', '#ffffff']
    const PETAL_COLORS = ['#ffc2d6', '#ffd9e6', '#ffe9f0', '#ffffff', '#f7a8c4']
    let w = 0
    let h = 0
    let parts = []
    let t = 0 // 흐른 시간 (프레임 단위)
    let nextRocket = 0

    // 떨어지는 조각(눈·꽃가루·꽃잎) 하나
    function newFaller(anywhere) {
      const r = rand(1, 3.4)
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -10,
        r,
        speed: kind === 'snow' ? 0.3 + r * 0.25 : kind === 'petals' ? 0.35 + r * 0.18 : 0.5 + r * 0.3,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.35 + r * 0.17,
        color: pick(kind === 'petals' ? PETAL_COLORS : GOLDS),
        spin: Math.random() * Math.PI * 2,
        spinSpeed: rand(-0.06, 0.06),
      }
    }
    // 해돋이 빛 알갱이 하나 (아래에서 위로)
    function newMote(anywhere) {
      return { x: Math.random() * w, y: anywhere ? rand(h * 0.3, h) : h + 5, r: rand(0.8, 2.2), speed: rand(0.15, 0.45), drift: Math.random() * 6, life: rand(0.4, 1) }
    }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = innerWidth
      h = innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (kind === 'snow') parts = Array.from({ length: Math.min(110, Math.round(w / 14)) }, () => newFaller(true))
      else if (kind === 'confetti') parts = Array.from({ length: Math.min(70, Math.round(w / 20)) }, () => newFaller(true))
      else if (kind === 'petals') parts = Array.from({ length: Math.min(45, Math.round(w / 28)) }, () => newFaller(true))
      else if (kind === 'sunrise') parts = Array.from({ length: Math.min(50, Math.round(w / 26)) }, () => newMote(true))
      else parts = []
    }
    // 불꽃 하나 쏘기: 아래에서 올라가는 로켓
    function launch() {
      parts.push({ type: 'rocket', x: rand(w * 0.15, w * 0.85), y: h + 10, vy: -rand(7, 9.5) * (h / 900 + 0.35), vx: rand(-0.6, 0.6), color: pick(FIREWORK_COLORS) })
    }
    let pending = [] // 이번 프레임에 터져서 새로 생긴 불티 (목록을 거르는 도중이라 따로 모았다가 합침)
    function burst(x, y, color) {
      const n = Math.round(rand(46, 70))
      const power = rand(2.2, 3.6)
      for (let k = 0; k < n; k++) {
        const a = (Math.PI * 2 * k) / n + rand(-0.05, 0.05)
        const v = power * rand(0.55, 1)
        pending.push({ type: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: rand(0.010, 0.016), color: Math.random() < 0.15 ? '#ffffff' : color })
      }
    }
    // 매화 꽃잎: 다섯 잎 꽃 모양
    function drawBlossom(f) {
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.globalAlpha = Math.min(1, f.alpha + 0.15)
      ctx.fillStyle = f.color
      const size = f.r * 1.5
      for (let k = 0; k < 5; k++) {
        ctx.rotate((Math.PI * 2) / 5)
        ctx.beginPath()
        ctx.ellipse(0, -size, size * 0.62, size, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#f4c430' // 꽃술
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    let last = performance.now()
    function frame(now) {
      if (canvas !== fxCanvas) return // 꺼졌거나 다른 효과로 바뀌었으면 멈춤
      const dt = Math.min((now - last) / 16.7, 3) // 60fps 기준 1
      last = now
      t += dt
      ctx.clearRect(0, 0, w, h)

      if (kind === 'snow' || kind === 'confetti' || kind === 'petals') {
        for (const f of parts) {
          f.drift += 0.012 * dt
          f.y += f.speed * dt
          f.x += Math.sin(f.drift) * (kind === 'petals' ? 0.9 : 0.35) * dt
          if (f.y > h + 10) Object.assign(f, newFaller(false))
          if (kind === 'snow') {
            ctx.beginPath()
            ctx.arc(f.x, f.y, f.r * 0.75, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(255,255,255,${f.alpha})`
            ctx.fill()
          } else if (kind === 'petals') {
            f.spin += f.spinSpeed * dt
            drawBlossom(f)
          } else {
            // 꽃가루: 납작한 직사각형이 돌면서(가로 폭이 cos로 줄었다 늘었다) 반짝이는 느낌
            f.spin += f.spinSpeed * 2 * dt
            ctx.save()
            ctx.translate(f.x, f.y)
            ctx.rotate(f.spin)
            ctx.globalAlpha = Math.min(1, f.alpha + 0.2)
            ctx.fillStyle = f.color
            const pw = f.r * 1.9 * Math.abs(Math.cos(f.spin * 1.7)) + 0.6
            ctx.fillRect(-pw / 2, -f.r * 0.6, pw, f.r * 1.2)
            ctx.restore()
          }
        }
      } else if (kind === 'fireworks') {
        // 1.1~2.2초마다 하나씩 (가끔 두 개)
        if (t >= nextRocket) {
          launch()
          if (Math.random() < 0.25) launch()
          nextRocket = t + rand(65, 130)
        }
        ctx.globalCompositeOperation = 'lighter' // 겹치는 빛이 더 밝게
        parts = parts.filter((p) => {
          if (p.type === 'rocket') {
            p.x += p.vx * dt
            p.y += p.vy * dt
            p.vy += 0.09 * dt
            ctx.fillStyle = p.color
            ctx.globalAlpha = 0.9
            ctx.fillRect(p.x - 1, p.y, 2, 7)
            if (p.vy >= -1.2) {
              burst(p.x, p.y, p.color)
              return false
            }
            return true
          }
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vx *= 0.985
          p.vy = p.vy * 0.985 + 0.035 * dt
          p.life -= p.decay * dt
          if (p.life <= 0) return false
          ctx.globalAlpha = p.life
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, 2, 0, Math.PI * 2)
          ctx.fill()
          return true
        })
        if (pending.length) {
          parts = parts.concat(pending)
          pending = []
        }
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = 1
      } else if (kind === 'sunrise') {
        // 화면 아래 가운데에서 퍼지는 해 뜨는 빛 (6초 주기로 은은하게 숨쉬듯)
        const pulse = 0.85 + 0.15 * Math.sin(t / 60)
        const g = ctx.createRadialGradient(w / 2, h * 1.05, 0, w / 2, h * 1.05, Math.max(w, h) * 0.75)
        g.addColorStop(0, `rgba(255,190,90,${0.42 * pulse})`)
        g.addColorStop(0.25, `rgba(255,120,80,${0.22 * pulse})`)
        g.addColorStop(0.55, `rgba(255,95,120,${0.08 * pulse})`)
        g.addColorStop(1, 'rgba(255,95,120,0)')
        ctx.fillStyle = g
        ctx.fillRect(0, 0, w, h)
        // 아래쪽에 살짝 보이는 해
        const sun = ctx.createRadialGradient(w / 2, h + 30, 10, w / 2, h + 30, 120)
        sun.addColorStop(0, 'rgba(255,236,170,0.95)')
        sun.addColorStop(0.5, 'rgba(255,190,100,0.55)')
        sun.addColorStop(1, 'rgba(255,170,90,0)')
        ctx.fillStyle = sun
        ctx.fillRect(w / 2 - 130, h - 100, 260, 140)
        for (const m of parts) {
          m.y -= m.speed * dt
          m.drift += 0.01 * dt
          m.x += Math.sin(m.drift) * 0.25 * dt
          if (m.y < h * 0.15) Object.assign(m, newMote(false))
          // 위로 갈수록 흐려짐
          ctx.globalAlpha = Math.max(0, Math.min(1, (m.y / h - 0.15) * 1.4)) * m.life
          ctx.fillStyle = '#ffd89a'
          ctx.beginPath()
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.globalAlpha = 1
      }
      requestAnimationFrame(frame)
    }
    resize()
    addEventListener('resize', () => canvas === fxCanvas && resize())
    requestAnimationFrame(frame)
  }
  // 사이트 스크립트(window.nebulaTheme 설정)가 다 실행된 뒤에 적용
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applySeason)
  else applySeason()
  // 1분마다 날짜 확인 → 시즌이 바뀌었으면(예: 12/31 → 1/1 자정) 바로 적용
  setInterval(() => {
    const next = findSeason()
    if (next?.id !== season?.id) {
      season = next
      applySeason()
      announce()
    }
  }, 60_000)

  function announce() {
    window.dispatchEvent(new CustomEvent('nebula:theme', { detail: { mode: currentMode(), palette: currentPalette(), font: currentFont().id, season: seasonOn() ? season.id : null } }))
  }

  function render(sites) {
    if (!Array.isArray(sites) || sites.length === 0) return
    const currentId = forcedId || sites.find((s) => hostOf(s.url) === location.hostname)?.id

    const host = document.createElement('div')
    host.id = 'nebula-switcher'
    const root = host.attachShadow({ mode: 'open' })
    root.innerHTML = `
      <style>
        /* position + z-index: 펼친 테마 창이 사이트의 고정 헤더보다 위에 보이게 */
        :host { all: initial; display: block; position: relative; z-index: 2147483000; }
        .wrap {
          --bg: var(--nebula-bar-bg, var(--color-night-950, #0f0d16));
          --fg: var(--nebula-bar-fg, var(--color-night-100, #f1eef8));
          --muted: var(--nebula-bar-muted, var(--color-night-400, #9a93b0));
          --border: var(--nebula-bar-border, var(--color-night-800, #2a2638));
          --active: var(--nebula-bar-active, var(--color-night-800, #2a2638));
          --panel: var(--nebula-bar-panel, var(--color-night-900, var(--bg)));
          --accent: var(--nebula-bar-accent, var(--color-lav-500, #9680f2));
          font: 500 14px/1 var(--nebula-font-body, system-ui, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif);
          color: var(--fg);
        }
        nav {
          display: flex; align-items: center; gap: 4px;
          height: 51px; padding: 0 16px; box-sizing: border-box;
          background: var(--bg); border-bottom: 1px solid var(--border);
          overflow-x: auto; scrollbar-width: none;
        }
        nav::-webkit-scrollbar { display: none; }
        a { color: inherit; text-decoration: none; }
        button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
        .brand {
          display: flex; align-items: center; gap: 6px; padding-right: 14px; margin-right: 6px;
          border-right: 1px solid var(--border); font-weight: 800; font-size: 15px; letter-spacing: .02em;
          white-space: nowrap;
        }
        .brand img { width: 24px; height: 24px; display: block; }
        /* 시즌(크리스마스) 장식: 바 아래 빨강·초록·금색 줄 + 로고 옆 아이콘 */
        .brand .season-icon { display: none; font-size: 15px; margin-left: -2px; }
        .wrap.season .brand .season-icon { display: inline; }
        /* 바 아래 줄 무늬는 시즌마다 다름 (--season-stripe, updateSeasonUI 에서 넣음) */
        .wrap.season nav { position: relative; }
        .wrap.season nav::after {
          content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 3px; pointer-events: none;
          background: var(--season-stripe);
        }
        .season-row button.on { box-shadow: inset 0 0 0 2px var(--accent); background: var(--active); color: var(--fg); font-weight: 700; }
        .season-note { margin: 0 0 4px; font-size: 12px; color: var(--muted); line-height: 1.5; }
        .brand { color: var(--fg); }
        .brand:hover { filter: brightness(1.12); }
        .site, .theme-btn {
          display: flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px;
          border-radius: 8px; color: var(--muted); white-space: nowrap;
        }
        .site:hover, .theme-btn:hover, .theme-btn[aria-expanded='true'] {
          color: var(--fg); background: color-mix(in srgb, var(--active) 60%, transparent);
        }
        .site.current { color: var(--fg); background: var(--active); font-weight: 700; }
        .dot { width: 9px; height: 9px; border-radius: 50%; flex: none; }
        .theme-btn { margin-left: auto; flex: none; }
        .theme-btn .dot { background: var(--accent); }

        /* ── 펼쳐지는 테마 창 ── */
        .pop {
          position: absolute; top: calc(100% + 6px); right: 12px; width: 264px; box-sizing: border-box;
          padding: 14px; border-radius: 12px; background: var(--panel); border: 1px solid var(--border);
          box-shadow: 0 12px 32px rgba(0, 0, 0, .28);
        }
        [hidden] { display: none !important; }
        .pop h3 { margin: 0 0 8px; font-size: 12px; font-weight: 600; color: var(--muted); }
        .pop h3 + * { margin-bottom: 14px; }
        .pop > :last-child { margin-bottom: 0; }
        .modes { display: flex; gap: 3px; padding: 3px; border-radius: 9px; background: var(--active); }
        .modes button { flex: 1; height: 30px; border-radius: 7px; font-size: 13px; color: var(--muted); }
        .modes button:hover { color: var(--fg); }
        .modes button.on { background: var(--accent); color: #fff; font-weight: 700; }
        .swatches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
        .swatches button {
          display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 8px 4px;
          border-radius: 9px; font-size: 12px; color: var(--muted);
        }
        .swatches button:hover { background: var(--active); }
        .swatches button.on { background: var(--active); color: var(--fg); font-weight: 700; box-shadow: inset 0 0 0 2px var(--accent); }
        .swatches .chip { width: 20px; height: 20px; border-radius: 50%; }
        .fonts { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px; }
        .fonts button {
          display: flex; flex-direction: column; align-items: flex-start; gap: 3px; padding: 8px 10px;
          border-radius: 9px; font-size: 14px; color: var(--muted); text-align: left;
        }
        .fonts button small { font-size: 10px; opacity: .7; font-family: inherit; }
        .fonts button:hover { background: var(--active); color: var(--fg); }
        .fonts button.on { background: var(--active); color: var(--fg); font-weight: 700; box-shadow: inset 0 0 0 2px var(--accent); }
        @media (max-width: 480px) { .theme-btn .label { display: none; } .theme-btn { padding: 0 11px; } }
      </style>
      <div class="wrap">
        <nav aria-label="Nebula 사이트">
          <a class="brand" href="${hubUrl}" title="Nebula 사이트 모음"><img src="${logoUrl}" alt=""><span>Nebula</span><span class="season-icon"></span></a>
          ${sites
            .map((s) => {
              const current = s.id === currentId
              return `<a class="site${current ? ' current' : ''}" href="${current ? '#' : escapeHtml(s.url)}" ${
                current ? 'aria-current="page"' : ''
              } title="${escapeHtml(s.name)} · ${escapeHtml(s.description || '')}">
                <span class="dot" style="background:${escapeHtml(s.color || '#888')}"></span>
                ${escapeHtml(s.game || s.name)}
              </a>`
            })
            .join('')}
          <button class="theme-btn" aria-expanded="false" title="테마 바꾸기"><span class="dot"></span><span class="label">테마</span></button>
        </nav>
        <div class="pop" hidden>
          <div class="season-sec" hidden>
            <h3><span class="season-title"></span> <small class="season-until" style="font-weight:400;color:var(--muted)"></small></h3>
            <div class="modes season-row"><button data-season="on">켜기</button><button data-season="off">끄기</button></div>
          </div>
          <h3 class="palette-title">색 테마</h3>
          <p class="season-note" hidden></p>
          <div class="swatches"></div>
          <h3>화면 모드</h3>
          <div class="modes">${MODES.map((m) => `<button data-mode="${m.id}">${m.label}</button>`).join('')}</div>
          <h3>글꼴</h3>
          <div class="fonts">${FONTS.map(
            (f) => `<button data-font="${f.id}" style="font-family:${
              f.body ? `${FONT_FILES[f.title].family}, ${FALLBACK}` : FALLBACK
            }">${f.label}${f.hint ? `<small>${f.hint}</small>` : ''}</button>`,
          ).join('')}</div>
        </div>
      </div>`

    // 지금 사이트 버튼은 눌러도 이동하지 않게
    root.querySelector('.site.current')?.addEventListener('click', (e) => e.preventDefault())

    const btn = root.querySelector('.theme-btn')
    const pop = root.querySelector('.pop')
    const swatches = root.querySelector('.swatches')
    const paletteTitle = root.querySelector('.palette-title')

    // 창 안의 선택 표시를 지금 값으로 다시 그림
    function refresh() {
      const mode = currentMode()
      root.querySelectorAll('.modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode))
      const font = currentFont().id
      root.querySelectorAll('.fonts button').forEach((b) => b.classList.toggle('on', b.dataset.font === font))
      // 글꼴 버튼을 각 글꼴 모양으로 미리 보여주려고, 창을 열 때 글꼴 파일을 모두 불러옴
      Object.keys(FONT_FILES).forEach(ensureFont)
      // 색 테마 목록은 창을 열 때 읽음 (사이트가 window.nebulaTheme 을 늦게 정해도 괜찮게)
      const { palettes } = themeConfig()
      const palette = currentPalette()
      root.querySelectorAll('.season-row button').forEach((b) => b.classList.toggle('on', (b.dataset.season === 'on') === seasonOn()))
      // 시즌 색 테마가 씌워져 있으면 색 테마 목록 대신 안내 문구
      const seasonCovers = seasonOn() && !!seasonalPalette()
      paletteTitle.hidden = palettes.length === 0
      swatches.hidden = palettes.length === 0 || seasonCovers
      root.querySelector('.season-note').hidden = !seasonCovers
      swatches.innerHTML = palettes
        .map(
          (p) => `<button data-palette="${escapeHtml(p.id)}" class="${p.id === palette ? 'on' : ''}">
            <span class="chip" style="background:${escapeHtml(p.color)}"></span>${escapeHtml(p.name)}
          </button>`,
        )
        .join('')
    }
    function open(next) {
      pop.hidden = !next
      btn.setAttribute('aria-expanded', String(next))
      if (next) refresh()
    }

    btn.addEventListener('click', () => open(pop.hidden))
    root.querySelector('.modes').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]')
      if (b) setMode(b.dataset.mode), refresh()
    })
    root.querySelector('.fonts').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-font]')
      if (b) setFont(b.dataset.font), refresh()
    })
    root.querySelector('.season-row').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-season]')
      if (b) setSeason(b.dataset.season === 'on'), refresh()
    })
    swatches.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-palette]')
      if (b) setPalette(b.dataset.palette), refresh()
    })
    // 바깥 클릭·Esc로 닫기 (composedPath = Shadow DOM 안쪽까지 포함한 클릭 경로)
    document.addEventListener('click', (e) => {
      if (!pop.hidden && !e.composedPath().includes(host)) open(false)
    })
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') open(false)
    })

    document.body.prepend(host) // body 맨 앞(= 화면 맨 위)에 끼워 넣기
    updateSeasonUI()
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname
    } catch {
      return ''
    }
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  }
})()
