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
  // ★ 당분간 다크 모드 고정 (모든 Nebula 사이트). true 인 동안은 항상 다크 + [테마] 창의 "화면 모드" 칸을 숨김.
  //   각자 저장해 둔 라이트/다크/시스템 설정은 지우지 않고 그대로 둠 → false 로 바꾸면 원래 설정대로 돌아감
  //   (되돌릴 때는 각 사이트 index.html <head>의 '다크 고정' 줄도 같이 원래대로)
  const DARK_ONLY = true
  if (DARK_ONLY) html.dataset.theme = 'dark'
  // 화면 모드도 다른 사이트에서 바꾼 값이 있으면 맞춤 (사이트 <head>의 깜빡임 방지 스크립트가 다음부터 읽도록 이 사이트 저장소에도 복사)
  else {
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
  // ── 시즌 테마 (크리스마스 → 색동·정미년 → 벚꽃 → 여름 바다) ──
  // 사이트가 시즌 색 테마를 주면(window.nebulaTheme.seasonalPalettes) 그걸 씌우고, 화면 효과 + 바 장식.
  // 원래 고른 색 테마는 그대로 저장돼 있어서, 시즌이 끝나거나 끄면 원래대로 돌아감.
  // 날짜(한국 시간)에 맞춰 자동으로만 적용 (고르거나 끄는 버튼 없음)
  // 1분마다 날짜를 다시 확인해서, 페이지를 켜 둔 채 자정을 넘겨도 새로고침 없이 바뀜
  // 주소 뒤에 ?season=christmas 처럼 붙이면 그 페이지에서만 그 시즌
  const HANBOK_STRIPE =
    'repeating-linear-gradient(90deg, #d8323f 0 14px, #f4c430 14px 28px, #2e9b5a 28px 42px, #2f6fd1 42px 56px, #f08db4 56px 70px, #f6f2e8 70px 84px)'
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
    // 색동·정미년(2027 양띠): 1/1~2월 말, 눈꽃이 내림
    // 바 아래 줄 = 색동 저고리 줄무늬 (빨강·노랑·초록·파랑·분홍·흰색)
    {
      id: 'hanbok-winter',
      label: '색동·정미년',
      variant: '눈꽃',
      icon: '🐑',
      from: '01-01',
      to: '02-29', // 평년엔 2/28이 마지막 날이라 그대로 2월 끝까지
      effect: 'snowflakes', // 육각 눈꽃 결정이 천천히 돌며 내림
      stripe: HANBOK_STRIPE,
    },
    // 벚꽃: 3/1~4/15, 벚꽃잎이 팔랑이며 흩날림. 바 아래 줄 = 진분홍·연분홍·흰 벚꽃 줄무늬
    {
      id: 'sakura',
      label: '벚꽃',
      icon: '🌸',
      from: '03-01',
      to: '04-15',
      effect: 'sakura',
      stripe: 'repeating-linear-gradient(90deg, #f4a3c0 0 20px, #ffd6e4 20px 36px, #fff4f8 36px 44px, #ffd6e4 44px 60px)',
    },
    // 여름 바다: 7/1~8/31, 화면 아래쪽에 반투명 파도가 일렁이고 물방울이 올라감. 바 아래 줄 = 바다색 물결
    {
      id: 'summer',
      label: '여름 바다',
      icon: '🌊',
      from: '07-01',
      to: '08-31',
      effect: 'waves',
      stripe: 'repeating-linear-gradient(90deg, #0e7fb8 0 18px, #2ec4d6 18px 34px, #9be8e0 34px 44px, #f2fbfb 44px 50px)',
    },
    // ── 주간 테마 (draft: 날짜가 없음) ──
    // 위 시즌 기간이 아닐 때 매주(수요일 오전 6시, 로아 주간 초기화 기준) 이 중 하나가 랜덤으로 나옴 (아래 weeklySeason)
    // 특정 기간에 고정하려면 draft 를 지우고 from/to 를 넣으면 됨
    {
      id: 'lilac',
      label: '라일락',
      icon: '💜',
      draft: true,
      effect: 'lilac', // 보라·연보라 작은 네 잎 꽃이 흩날림
      stripe: 'repeating-linear-gradient(90deg, #8b5cf6 0 18px, #c4a7f7 18px 34px, #efe6fd 34px 42px, #c4a7f7 42px 58px)',
    },
    {
      id: 'leaf',
      label: '신록',
      icon: '🌿',
      draft: true,
      effect: 'leaves', // 연두 어린 잎사귀가 살랑이며 흩날림
      stripe: 'repeating-linear-gradient(90deg, #3f9b4f 0 18px, #8fd16a 18px 34px, #e3f5c8 34px 42px, #8fd16a 42px 58px)',
    },
    {
      id: 'rain',
      label: '장마',
      icon: '☔',
      draft: true,
      effect: 'rain', // 가는 빗줄기가 비스듬히 내리고 바닥에 물결이 퍼짐
      stripe: 'repeating-linear-gradient(90deg, #3d5a80 0 18px, #8fb3d9 18px 30px, #dbe7f3 30px 36px, #8fb3d9 36px 48px)',
    },
    {
      id: 'rose',
      label: '장미',
      icon: '🌹',
      draft: true,
      effect: 'roses', // 빨강·분홍 장미 꽃잎이 흩날림
      stripe: 'repeating-linear-gradient(90deg, #b3123a 0 18px, #ef4a6a 18px 34px, #ffd0d8 34px 42px, #2f7d46 42px 50px)',
    },
  ]
  // ── 서버 시각 ── 시즌·주간 테마는 기기 시계가 아니라 서버(Cloudflare) 시각으로 계산
  // 기기 시계가 틀려 있어도 모두가 같은 순간(예: 수요일 오전 6시)에 바뀌도록, 서버 시각 - 기기 시각 차이를 기억해서 씀
  // 서버에 못 물어보면(오프라인 등) 기기 시계 그대로. 날짜는 원래도 한국 시간대(Asia/Seoul)로 계산 → 기기 시간대와 상관없음
  let clockOffset = 0
  const serverNow = () => Date.now() + clockOffset
  // 로아 서버에 한 번 물어봄 (미리 보기 허용 여부도 같은 응답에 있음 → 아래 [테마] 창에서 그대로 씀)
  const serverInfo = (() => {
    const sent = Date.now()
    return fetch('https://loa.nebula.kim/api/theme-preview', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((r) => {
        if (r && typeof r.now === 'number') {
          // 오가는 데 걸린 시간의 절반만큼 보정 (응답은 그 사이 어딘가에서 만들어짐)
          const got = Date.now()
          clockOffset = r.now + (got - sent) / 2 - got
          const next = findSeason()
          if (next?.id !== season?.id) {
            season = next
            // 페이지가 아직 다 안 그려졌으면 아래 DOMContentLoaded 의 applySeason 이 새 값으로 적용함
            if (document.readyState !== 'loading') applySeason(), announce()
          }
        }
        return r
      })
      .catch(() => null)
  })()
  const forcedSeason = new URLSearchParams(location.search).get('season')
  /** 시즌 이름 표시: "색동·정미년 (눈꽃)" */
  const seasonName = (s) => (s.variant ? `${s.label} (${s.variant})` : s.label)
  /** 날짜(한국 시간)로 정해지는 시즌 */
  // at = 기준 시각(밀리초). 안 넘기면 지금. 미리 보기 캘린더에서 고른 날은 그날 낮 12시(한국 시간)
  function dateSeason(at = serverNow()) {
    const today = new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(5) // "MM-DD"
    return SEASONS.find((s) => !s.draft && today >= s.from && today <= s.to) || weeklySeason(at)
  }
  /**
   * 시즌 기간이 아닐 때의 "이번 주 테마": 주간 테마(draft) 중 하나
   *  - 주 = 수요일 오전 6시(한국 시간)부터 다음 수요일 6시 전까지 (로아 주간 초기화와 같음)
   *  - 테마 수(n)만큼의 주를 한 묶음으로 무작위로 섞음 → n주 동안 모든 테마가 한 번씩, 같은 테마가 두 주 연속은 안 나옴
   *  - 주 번호로 섞는 순서가 정해져서 누가 언제 열어도 그 주에는 같은 테마 (새로고침해도 그대로)
   */
  function weeklySeason(at = serverNow()) {
    const pool = SEASONS.filter((s) => s.draft)
    if (pool.length === 0) return null
    const EPOCH = Date.UTC(2026, 11, 29, 21) // 2026-12-30(수) 오전 6시 한국 시간 = 전날 21시 UTC
    const week = Math.floor((at - EPOCH) / (7 * 24 * 3600 * 1000))
    const n = pool.length
    const block = Math.floor(week / n)
    const order = (b) => {
      // 묶음 번호로 정해지는 난수 (같은 b면 항상 같은 순서)
      let x = (b * 2654435761 + 12345) >>> 0
      const next = () => ((x = (Math.imul(x ^ (x >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296)
      const list = pool.map((_, i) => i)
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[list[i], list[j]] = [list[j], list[i]]
      }
      return list
    }
    const list = order(block)
    // 묶음이 바뀌는 주에 지난주와 같은 테마가 오면 앞의 둘을 바꿈
    const prevLast = order(block - 1)[n - 1]
    if (n > 1 && list[0] === prevLast) [list[0], list[1]] = [list[1], list[0]]
    return pool[list[((week % n) + n) % n]]
  }
  // ── 테마 미리 보기 ([테마] 창에 모든 테마 목록. 아래 둘 중 하나면 보임) ──
  //  1. 허용된 IP: 로아 서버가 판단 (허용 IP는 서버 설정에만 있음, 이 공개 코드에는 없음)
  //  2. 사이트가 허락: window.nebulaTheme.canPreview() 가 true (로아 = '나는 누구'가 특정 사람일 때)
  // 고른 테마는 브라우저를 닫으면 사라지는 쿠키에 저장 → 모든 Nebula 사이트에서 같이 보이고, 브라우저를 닫으면 자동으로 원래대로
  function previewId() {
    const m = document.cookie.match(/(?:^|; )nebula-preview=([^;]*)/)
    return m ? decodeURIComponent(m[1]) : null
  }
  function setPreview(id) {
    const domain = SHARED_DOMAIN ? `; domain=${SHARED_DOMAIN}` : ''
    // max-age 없음 = 브라우저를 닫으면 지워지는 쿠키. 지울 때는 max-age=0
    document.cookie = `nebula-preview=${id ? encodeURIComponent(id) : ''}; path=/; SameSite=Lax${domain}${id ? '' : '; max-age=0'}`
    season = findSeason()
    applySeason()
    announce()
  }
  /** 미리 보기 캘린더 값 'date:2027-03-25' → 그날 낮 12시(한국 시간) 시각. 아니면 null */
  function previewDate() {
    const m = /^date:(\d{4}-\d{2}-\d{2})$/.exec(previewId() || '')
    return m ? Date.parse(`${m[1]}T12:00:00+09:00`) : null
  }
  function findSeason() {
    if (forcedSeason) return SEASONS.find((s) => s.id === forcedSeason) || null
    const preview = previewId()
    const at = previewDate()
    if (at != null) return dateSeason(at)
    if (preview) return SEASONS.find((s) => s.id === preview) || dateSeason()
    return dateSeason()
  }
  let season = findSeason()
  function seasonOn() {
    return !!season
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
  // 바의 시즌 장식(로고 옆 아이콘, 바 아래 줄)과 테마 창의 시즌 칸을 지금 시즌에 맞게
  function updateSeasonUI() {
    const root = document.getElementById('nebula-switcher')?.shadowRoot
    if (!root) return
    const wrap = root.querySelector('.wrap')
    wrap.classList.toggle('season', seasonOn())
    if (season) wrap.style.setProperty('--season-stripe', season.stripe)
    root.querySelector('.season-icon').textContent = season ? season.icon : ''
    // 시즌 색 테마가 씌워져 있을 때 색 테마 칸에 보여줄 안내
    const md = (v) => v.split('-').map(Number).join('/') // '03-01' → '3/1'
    const pickedDate = !forcedSeason && previewDate() != null
    const previewing = pickedDate || (!forcedSeason && previewId() && season?.id === previewId())
    if (season)
      root.querySelector('.palette-note').textContent = pickedDate
        ? `${previewId().slice(5).replace(/-/g, '.')}에 보일 ${season.icon} ${seasonName(season)} 테마를 미리 보는 중이에요.`
        : previewing
        ? `${season.icon} ${seasonName(season)} 테마를 미리 보는 중이에요.`
        : season.draft
        ? `${season.icon} 이번 주 테마는 ${seasonName(season)}이에요. 매주 수요일 오전 6시에 바뀌어요.`
        : `${season.icon} ${seasonName(season)} 테마 기간이에요 (${md(season.from)}~${md(season.to)}). 기간이 끝나면 원래 고른 색 테마로 돌아가요.`
    // 미리 보기 목록: 지금 보고 있는 버튼 표시
    const now = pickedDate ? 'date' : previewing ? season.id : 'auto'
    root.querySelectorAll('.preview-row button').forEach((b) => b.classList.toggle('on', b.dataset.preview === now))
    // 캘린더: 고른 날짜 표시 + 그날 테마 이름
    const dateInput = root.querySelector('.preview-date')
    if (dateInput) {
      dateInput.value = pickedDate ? previewId().slice(5) : ''
      root.querySelector('.preview-date-result').textContent = pickedDate
        ? `→ ${season ? `${season.icon} ${seasonName(season)}` : '시즌 테마 없음 (원래 색 테마)'}`
        : '날짜를 고르면 그날 테마로 바뀌어요'
    }
  }

  // 화면 효과: 화면 전체를 덮는 투명 캔버스 (클릭은 통과). "동작 줄이기" 설정이면 안 그림
  //   snow       = 하얀 눈송이(동그란 점)가 흔들리며 내림 (크리스마스)
  //   snowflakes = 육각 눈꽃 결정이 천천히 돌며 내림 (색동·정미년 겨울)
  //   petals     = 분홍·흰 매화 꽃(다섯 잎)이 돌면서 흩날림 (지금은 안 씀, 남겨 둠)
  //   sakura     = 끝이 살짝 파인 벚꽃잎 한 장씩, 뒤집히듯 팔랑이며 흩날림 (벚꽃)
  //   waves      = 화면 아래쪽에 반투명 파도 3겹이 일렁이고, 작은 물방울이 위로 올라감 (여름 바다)
  //   lilac      = 보라·연보라 작은 네 잎 꽃이 흩날림 (라일락, 시안)
  //   leaves     = 연두 어린 잎사귀가 뒤집히듯 살랑이며 흩날림 (신록, 시안)
  //   rain       = 가는 빗줄기가 비스듬히 내리고 바닥에 물결이 퍼짐 (장마, 시안)
  //   roses      = 빨강·분홍 둥근 장미 꽃잎이 흩날림 (장미, 시안)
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
    const PETAL_COLORS = ['#ffc2d6', '#ffd9e6', '#ffe9f0', '#ffffff', '#f7a8c4']
    const SAKURA_COLORS = ['#ffb7cf', '#ffc9da', '#ffdbe7', '#ffeaf1', '#f9a3c1']
    // 효과별 색 목록 (없으면 매화 색)
    const COLORS = {
      sakura: SAKURA_COLORS,
      lilac: ['#c9a7f5', '#b48ef0', '#dcc6fa', '#ece1fd', '#a57ae6'],
      leaves: ['#9ad16b', '#7cc35a', '#b7e08a', '#5fae4a', '#c9ea9c'],
      roses: ['#e0384f', '#f05a6e', '#c92a44', '#ff8fa0', '#d61f45'],
    }
    // 바람에 살짝 오른쪽으로 흘러가는 효과들
    const WINDY = ['sakura', 'lilac', 'leaves', 'roses']
    let w = 0
    let h = 0
    let parts = []

    // 물방울 하나 (여름): 아래에서 생겨서 흔들리며 올라가다가 사라짐
    function newBubble(anywhere) {
      return {
        x: Math.random() * w,
        y: anywhere ? h - Math.random() * h * 0.6 : h + 10,
        r: rand(1.5, 4.5),
        speed: rand(0.35, 0.9),
        drift: Math.random() * Math.PI * 2,
        alpha: rand(0.25, 0.55),
      }
    }
    let t = 0 // 파도 움직임용 시간
    // 파도 3겹 (뒤 → 앞으로 갈수록 진하고 빠르게). 화면 아래 약 60px 안에서만 일렁임 (처음 110px → 너무 높아서 절반으로)
    function drawWaves() {
      const layers = [
        { base: 52, amp: 5, len: 340, speed: 0.008, color: 'rgba(46,196,214,0.10)' },
        { base: 38, amp: 6, len: 260, speed: -0.012, color: 'rgba(14,127,184,0.13)' },
        { base: 24, amp: 4, len: 200, speed: 0.018, color: 'rgba(155,232,224,0.16)' },
      ]
      for (const L of layers) {
        ctx.beginPath()
        ctx.moveTo(0, h)
        for (let x = 0; x <= w + 8; x += 8) {
          const y = h - L.base + Math.sin(x / L.len * Math.PI * 2 + t * L.speed * 60) * L.amp + Math.sin(x / (L.len * 0.43) + t * L.speed * 35) * L.amp * 0.35
          ctx.lineTo(x, y)
        }
        ctx.lineTo(w, h)
        ctx.closePath()
        ctx.fillStyle = L.color
        ctx.fill()
      }
    }
    function drawBubble(f) {
      ctx.beginPath()
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(190,245,250,${f.alpha})`
      ctx.lineWidth = 1
      ctx.stroke()
      // 반짝이는 점 (왼쪽 위)
      ctx.beginPath()
      ctx.arc(f.x - f.r * 0.35, f.y - f.r * 0.35, Math.max(0.6, f.r * 0.25), 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255,255,255,${f.alpha})`
      ctx.fill()
    }

    // 떨어지는 조각(눈송이·눈꽃·꽃잎) 하나
    function newFlake(anywhere) {
      const r = rand(1, 3.4) // 클수록 빠르고 진하게
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -14,
        r,
        speed: kind === 'snow' ? 0.3 + r * 0.25 : 0.3 + r * 0.16,
        drift: Math.random() * Math.PI * 2,
        alpha: 0.35 + r * 0.17,
        color: pick(COLORS[kind] || PETAL_COLORS),
        flip: Math.random() * Math.PI * 2, // 벚꽃잎이 뒤집히는 정도 (앞뒤로 팔랑)
        spin: Math.random() * Math.PI * 2,
        spinSpeed: rand(-0.04, 0.04),
      }
    }
    // 육각 눈꽃: 가지 6개 + 가지마다 작은 곁가지 2개
    function drawSnowflake(f) {
      const size = f.r * 2.08 // 처음(2.6)보다 20% 작게
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.globalAlpha = Math.min(1, f.alpha + 0.1)
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(0.7, f.r * 0.26)
      ctx.lineCap = 'round'
      ctx.beginPath()
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3)
        ctx.moveTo(0, 0)
        ctx.lineTo(0, -size)
        ctx.moveTo(0, -size * 0.55)
        ctx.lineTo(-size * 0.28, -size * 0.8)
        ctx.moveTo(0, -size * 0.55)
        ctx.lineTo(size * 0.28, -size * 0.8)
      }
      ctx.stroke()
      ctx.restore()
    }
    // 매화 꽃잎: 다섯 잎 꽃 모양 + 노란 꽃술
    function drawBlossom(f) {
      const size = f.r * 1.2 // 처음(1.5)보다 20% 작게
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.globalAlpha = Math.min(1, f.alpha + 0.15)
      ctx.fillStyle = f.color
      for (let k = 0; k < 5; k++) {
        ctx.rotate((Math.PI * 2) / 5)
        ctx.beginPath()
        ctx.ellipse(0, -size, size * 0.62, size, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#f4c430'
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.35, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // 벚꽃잎 한 장: 아래는 뾰족, 위 끝은 하트처럼 살짝 파임. 세로로 눌렸다 펴졌다 하면서 팔랑이는 느낌
    function drawSakura(f) {
      const size = f.r * 1.9
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(f.flip)))
      ctx.globalAlpha = Math.min(1, f.alpha + 0.2)
      ctx.fillStyle = f.color
      ctx.beginPath()
      ctx.moveTo(0, size) // 아래 뾰족한 끝
      ctx.bezierCurveTo(size * 0.95, size * 0.35, size * 0.75, -size * 0.85, size * 0.2, -size * 0.9)
      ctx.lineTo(0, -size * 0.62) // 위쪽 파인 곳
      ctx.lineTo(-size * 0.2, -size * 0.9)
      ctx.bezierCurveTo(-size * 0.75, -size * 0.85, -size * 0.95, size * 0.35, 0, size)
      ctx.fill()
      ctx.restore()
    }
    // 라일락: 작은 네 잎 꽃 + 가운데 흰 점
    function drawLilac(f) {
      const size = f.r * 1.15
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.globalAlpha = Math.min(1, f.alpha + 0.2)
      ctx.fillStyle = f.color
      for (let k = 0; k < 4; k++) {
        ctx.rotate(Math.PI / 2)
        ctx.beginPath()
        ctx.ellipse(0, -size * 0.75, size * 0.55, size * 0.8, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.fillStyle = '#fbf7ff'
      ctx.beginPath()
      ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // 잎사귀: 양끝이 뾰족한 잎 + 가운데 잎맥. 뒤집히듯 팔랑
    function drawLeaf(f) {
      const size = f.r * 2.2
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.scale(0.35 + 0.65 * Math.abs(Math.cos(f.flip)), 1)
      ctx.globalAlpha = Math.min(1, f.alpha + 0.2)
      ctx.fillStyle = f.color
      ctx.beginPath()
      ctx.moveTo(0, -size)
      ctx.quadraticCurveTo(size * 0.7, 0, 0, size)
      ctx.quadraticCurveTo(-size * 0.7, 0, 0, -size)
      ctx.fill()
      ctx.strokeStyle = 'rgba(40,90,30,0.45)'
      ctx.lineWidth = Math.max(0.5, f.r * 0.18)
      ctx.beginPath()
      ctx.moveTo(0, -size * 0.85)
      ctx.lineTo(0, size * 1.15) // 아래로 조금 튀어나온 꼭지
      ctx.stroke()
      ctx.restore()
    }
    // 장미 꽃잎: 위가 둥글고 아래가 좁은 꽃잎. 뒤집히듯 팔랑
    function drawRose(f) {
      const size = f.r * 2
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.spin)
      ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(f.flip)))
      ctx.globalAlpha = Math.min(1, f.alpha + 0.25)
      ctx.fillStyle = f.color
      ctx.beginPath()
      ctx.moveTo(0, size * 0.9)
      ctx.bezierCurveTo(size * 1.1, size * 0.5, size * 0.9, -size * 0.95, 0, -size * 0.8)
      ctx.bezierCurveTo(-size * 0.9, -size * 0.95, -size * 1.1, size * 0.5, 0, size * 0.9)
      ctx.fill()
      // 꽃잎 안쪽 살짝 밝은 결
      ctx.fillStyle = 'rgba(255,255,255,0.18)'
      ctx.beginPath()
      ctx.ellipse(-size * 0.2, -size * 0.25, size * 0.25, size * 0.45, -0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // 빗줄기 하나: 위에서 비스듬히 빠르게. 바닥 근처(화면 아래 0~60px)에 닿으면 물결 하나를 남김
    function newDrop(anywhere) {
      const len = rand(10, 22)
      return {
        x: Math.random() * (w + 80) - 40,
        y: anywhere ? Math.random() * h : -len,
        len,
        speed: len * 0.55 + rand(3, 5),
        floor: h - Math.random() * 60,
        alpha: rand(0.18, 0.4),
      }
    }
    let ripples = [] // 비 물결 { x, y, r, alpha }
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = innerWidth
      h = innerHeight
      canvas.width = w * dpr
      canvas.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      // 화면 넓이에 맞춰 개수 (눈 최대 110개, 눈꽃 42개, 꽃잎·벚꽃잎 32개)
      // 눈꽃·꽃잎은 처음(눈꽃 ÷22·최대 60, 꽃잎 ÷28·최대 45)보다 30% 적게
      const count =
        kind === 'snow' ? Math.min(110, Math.round(w / 14)) : kind === 'snowflakes' ? Math.min(42, Math.round((w / 22) * 0.7)) : Math.min(32, Math.round((w / 28) * 0.7))
      if (kind === 'waves') parts = Array.from({ length: Math.min(26, Math.round(w / 45)) }, () => newBubble(true))
      else if (kind === 'rain') parts = Array.from({ length: Math.min(90, Math.round(w / 13)) }, () => newDrop(true))
      else parts = Array.from({ length: count }, () => newFlake(true))
    }
    let last = performance.now()
    function frame(now) {
      if (canvas !== fxCanvas) return // 꺼졌거나 다른 효과로 바뀌었으면 멈춤
      const dt = Math.min((now - last) / 16.7, 3) // 60fps 기준 1
      last = now
      ctx.clearRect(0, 0, w, h)
      if (kind === 'rain') {
        ctx.lineCap = 'round'
        for (const f of parts) {
          f.y += f.speed * dt
          f.x -= f.speed * 0.22 * dt // 바람에 비스듬히 (왼쪽 아래로)
          if (f.y >= f.floor) {
            if (ripples.length < 40) ripples.push({ x: f.x, y: f.floor, r: 1, alpha: 0.35 })
            Object.assign(f, newDrop(false))
            continue
          }
          ctx.strokeStyle = `rgba(175,205,240,${f.alpha})`
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(f.x, f.y)
          ctx.lineTo(f.x + f.len * 0.22, f.y - f.len)
          ctx.stroke()
        }
        for (const p of ripples) {
          p.r += 0.45 * dt
          p.alpha -= 0.012 * dt
          if (p.alpha <= 0) continue
          ctx.strokeStyle = `rgba(175,205,240,${p.alpha})`
          ctx.beginPath()
          ctx.ellipse(p.x, p.y, p.r, p.r * 0.32, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        ripples = ripples.filter((p) => p.alpha > 0)
        requestAnimationFrame(frame)
        return
      }
      if (kind === 'waves') {
        t += dt / 60
        drawWaves()
        for (const f of parts) {
          f.drift += 0.03 * dt
          f.y -= f.speed * dt
          f.x += Math.sin(f.drift) * 0.3 * dt
          if (f.y < h * 0.35) f.alpha -= 0.004 * dt // 위로 갈수록 흐려짐
          if (f.alpha <= 0 || f.y < -10) Object.assign(f, newBubble(false))
          drawBubble(f)
        }
        requestAnimationFrame(frame)
        return
      }
      for (const f of parts) {
        f.drift += 0.012 * dt
        f.y += f.speed * dt
        f.x += Math.sin(f.drift) * (kind === 'petals' || WINDY.includes(kind) ? 0.9 : 0.35) * dt
        if (WINDY.includes(kind)) f.x += 0.25 * dt // 꽃잎·잎사귀는 바람에 살짝 오른쪽으로
        if (f.x > w + 14) f.x = -14 // 오른쪽으로 나가면 왼쪽에서 다시
        f.spin += f.spinSpeed * dt
        f.flip += 0.03 * dt
        if (f.y > h + 14) Object.assign(f, newFlake(false))
        if (kind === 'snowflakes') drawSnowflake(f)
        else if (kind === 'petals') drawBlossom(f)
        else if (kind === 'sakura') drawSakura(f)
        else if (kind === 'lilac') drawLilac(f)
        else if (kind === 'leaves') drawLeaf(f)
        else if (kind === 'roses') drawRose(f)
        else {
          ctx.beginPath()
          ctx.arc(f.x, f.y, f.r * 0.75, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255,255,255,${f.alpha})`
          ctx.fill()
        }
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
        .season-note { margin: 0 0 4px; font-size: 12px; color: var(--muted); line-height: 1.5; }
        /* 테마 미리 보기 목록: 2칸씩, 아래에 기간(작게) */
        .preview-sec { margin-bottom: 14px; }
        .preview-sec h3 small { font-weight: 400; }
        .preview-row { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-bottom: 6px; }
        .preview-row button { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; padding: 6px 8px; border: 0; border-radius: 8px; background: transparent; box-shadow: inset 0 0 0 1px var(--border); color: var(--fg); font: inherit; font-size: 12.5px; cursor: pointer; text-align: left; white-space: nowrap; }
        .preview-row button small { font-size: 10.5px; color: var(--muted); }
        .preview-cal { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 4px 0; font-size: 12.5px; }
        .preview-date { flex: 1; min-width: 0; padding: 5px 6px; border-radius: 8px; border: 1px solid var(--border); background: transparent; color: var(--fg); font: inherit; color-scheme: dark; }
        .preview-row button.on { box-shadow: inset 0 0 0 2px var(--accent); background: var(--active); font-weight: 700; }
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
          max-height: calc(100vh - 70px); overflow-y: auto; /* 미리 보기 목록까지 길어지면 창 안에서 스크롤 */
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
          <h3 class="palette-title">색 테마</h3>
          <p class="season-note palette-note" hidden></p>
          <div class="swatches"></div>
          <div class="mode-sec"${DARK_ONLY ? ' hidden' : ''}>
            <h3>화면 모드</h3>
            <div class="modes">${MODES.map((m) => `<button data-mode="${m.id}">${m.label}</button>`).join('')}</div>
          </div>
          <div class="preview-sec" hidden>
            <h3>테마 미리 보기 <small>(나만 보임)</small></h3>
            <div class="preview-row">
              <button data-preview="auto">📅 자동 (날짜대로)</button>
              ${SEASONS.map((s) => {
                const when = s.draft ? '주간 테마' : `${s.from.split('-').map(Number).join('/')}~${s.to.split('-').map(Number).join('/')}`
                return `<button data-preview="${s.id}">${s.icon} ${escapeHtml(seasonName(s))}<small>${when}</small></button>`
              }).join('')}
            </div>
            <label class="preview-cal">📆 날짜로 보기 <input type="date" class="preview-date" min="2026-01-01" max="2030-12-31"></label>
            <p class="season-note preview-date-result"></p>
            <p class="season-note">고른 테마는 브라우저를 닫거나 [자동]을 누르면 원래대로 돌아가요.</p>
          </div>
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

    let ipPreviewOk = false
    // 미리 보기 허용 IP인지 서버에 물어봄 → 허용이면 목록을 보여줌 (실패하면 그냥 안 보임)
    serverInfo.then((r) => {
        if (r?.allowed) (ipPreviewOk = true), (root.querySelector('.preview-sec').hidden = false)
      })
    // 캘린더에서 날짜를 고르면 그날 보여야 하는 테마로 (지우면 자동)
    root.querySelector('.preview-date').addEventListener('change', (e) => {
      setPreview(e.target.value ? `date:${e.target.value}` : null)
      refresh()
    })
    root.querySelector('.preview-row').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-preview]')
      if (b) setPreview(b.dataset.preview === 'auto' ? null : b.dataset.preview), refresh()
    })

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
      updateSeasonUI()
      // 사이트가 미리 보기를 허락하면 목록 보이기 (창을 열 때마다 확인 → '나는 누구'를 바꾸면 바로 반영)
      if (window.nebulaTheme?.canPreview?.() === true) root.querySelector('.preview-sec').hidden = false
      else if (!ipPreviewOk) root.querySelector('.preview-sec').hidden = true
      // 시즌 색 테마가 씌워져 있으면 색 테마 목록 대신 안내 문구
      const seasonCovers = seasonOn() && !!seasonalPalette()
      paletteTitle.hidden = palettes.length === 0
      swatches.hidden = palettes.length === 0 || seasonCovers
      root.querySelector('.palette-note').hidden = !seasonCovers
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
