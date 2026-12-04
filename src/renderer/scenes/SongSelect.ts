import type { Scene, SceneManager } from '../core/SceneManager'
import type { Chart, Song } from '../../shared/types'
import { prof } from '../data/Profile'
import { gearOf } from '../render/gear'
import { profileCard } from '../render/profileCard'
import { fetchRank, type RankRow } from '../data/Rank'
import { optBadges } from '../render/rankBadge'
import { footer, slant, FONT, CYAN, AMBER, NOTE_COLORS, accentFill, artOf, drawBg, drawCover, ease, fit, glow, hit, marquee, overRect, pill, press, starPath, chip } from '../render/theme'
import { chartFile, diffName, diffsOf, ensureSong, loadSongs, serverLevel, songUrl } from '../data/Songs'
import { needsRegen } from '../game/AutoChart'
import { optionItems } from './Settings'
import { account, getRecords, isFav, saveSettings, settings, toggleFav } from '../data/Storage'
import { pickSong } from '../core/Versus'
import { rankOf } from '../game/ScoreKeeper'
import { preview, stopPreview, tickPreview } from '../core/Preview'
import { aliasOf } from '../data/alias'

const SHOW = 4 // 선택 곡 위아래로 보이는 줄 수
const DIFF_COLOR: Record<string, string> = { easy: '#2ecc71', normal: '#f1c40f', hard: '#e74c3c', stella: '#a855f7' } // 난이도 이름 대신 칸 색으로 구분
// 램프: 올 퍼펙트 = 금색 별, 풀 콤보 = 하늘색 마름모, 그냥 클리어 = 흰 점 (색만이 아니라 모양으로도 구분한다)
function drawLamp(g: CanvasRenderingContext2D, badge: string | undefined, x: number, y: number, k = 1) {
  if (badge === 'ALL PERFECT') glow(g, AMBER, 8, () => { starPath(g, x, y, 10 * k); g.fillStyle = '#ffe27a'; g.fill() })
  else if (badge === 'FULL COMBO') { g.fillStyle = '#9aeaff'; g.beginPath(); g.moveTo(x, y - 8 * k); g.lineTo(x + 8 * k, y); g.lineTo(x, y + 8 * k); g.lineTo(x - 8 * k, y); g.fill() }
  else { g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc(x, y, 4 * k, 0, Math.PI * 2); g.fill() }
}
const wrap = (i: number, n: number) => ((i % n) + n) % n
const col0 = (d: string) => DIFF_COLOR[d] ?? CYAN
// 분류(가수)마다 정해진 색: 이름에서 색상을 뽑아서 늘 같은 색. 전체는 기존 노랑·주황. 탭·고른 곡 띠·왼쪽 패널 선이 이 색을 따른다 (디맥의 분류별 색)
function catColor(c: string) {
  if (c === 'ALL') return { a: '#ffd84a', b: '#ffae2b', c: '#ff8a1f', glow: '#ff9f1a', tab: '#ffffff' }
  let h = 7; for (const ch of c) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  const hue = h % 360
  return { a: `hsl(${hue} 95% 70%)`, b: `hsl(${hue} 90% 60%)`, c: `hsl(${(hue + 24) % 360} 85% 52%)`, glow: `hsl(${hue} 90% 58%)`, tab: `hsl(${hue} 95% 72%)` }
}

export const SongSelect = (sm: SceneManager): Scene => {
  let all: Song[] = [], songs: Song[] = [], idx = 0, target = 0, pos = 0, di = 0, vsMode = false, note = '', noteAt = 0, lastIdx = -1, selSince = 0 // selSince: 지금 고른 곡이 선택된 시각 (긴 곡명이 흐르기 시작하는 기준)
  let cats: string[] = ['ALL'], cat = 'ALL' // 부른 사람별 분류. Tab으로 넘긴다 (Shift+Tab은 거꾸로)
  let levels: Record<string, number> = {} // 선택 곡의 난이도별 레벨 (채보가 만들어진 난이도만)
  let timer: ReturnType<typeof setTimeout> | undefined, genTimer: ReturnType<typeof setTimeout> | undefined
  let worker: Worker | undefined
  let query = '', searching = false, sortMode = 0 // 검색어(제목·가수 포함) · F2로 입력 중인지 · F4 정렬: 0 서버 순서, 1 제목, 2 가수
  let inp: HTMLInputElement | undefined // 한글(IME)도 받으려고 화면 밖 입력칸을 쓴다. 캔버스에는 검색창만 그린다
  const SORTS = ['기본 순서', '제목순', '가수순', '내 점수순', '최근 플레이순', '레벨 낮은 순', '레벨 높은 순'] // 레벨순은 HARD 기준
  let moreHints = false // F9: 곡 선택 아래 안내 칩 펼치기
  let fxOpen = false, fxSel = 0 // Space: 이펙터 패널 (설정의 OPTION 항목을 곡 고를 때 바로 바꾼다)
  let rankOpen = false, rankKey = '', rankRows: RankRow[] | undefined // F8: 고른 곡·난이도의 온라인 순위 (undefined = 받는 중)
  const FILTERS = ['전체 곡', '즐겨찾기만', '안 쳐 본 곡만']; let fmode = 0 // F6 즐겨찾기 넣고 빼기 · F7 목록 거르기
  const PRACTICE = [0, 0.25, 0.5, 0.75]; let prac = 0 // F5: 연습 시작 위치 (곡의 0·25·50·75%). 0이 아니면 점수·EXP는 기록되지 않는다
  const pending = new Set<string>() // 워커가 만드는 중인 곡+난이도+키 수
  const pk = (dir: string, d: string, keys = settings.keyMode) => `${keys}|${dir}|${d}`
  let media: HTMLMediaElement | undefined
  let shade: CanvasGradient | undefined // 매 프레임 새로 만들지 않도록 한 번만 만든다

  const singers = (s: Song) => s.meta.singers ?? s.meta.artist.split(' x ')
  // 곡의 최고 기록(모든 난이도 중 점수가 가장 높은 것): 램프와 등급을 목록에 보여 준다
  const bestOf = (s: Song) => {
    let best: { score: number; badge?: string; accuracy: number } | undefined
    for (const d of diffsOf(s)) { const b = getRecords(s.dir, d)[0]; if (b && (!best || b.score > best.score)) best = b }
    return best && { badge: best.badge, rank: rankOf(best.accuracy), score: best.score }
  }
  const diffs = () => (songs[idx] ? diffsOf(songs[idx]) : [])
  // 곡을 빠르게 넘길 때는 멈췄다가 0.3초 뒤에 미리듣기(소리+영상)를 시작
  const schedulePreview = () => {
    clearTimeout(timer); stopPreview(); media = undefined
    timer = setTimeout(() => { if (settings.preview) media = preview(songs[idx]) }, 300)
    clearTimeout(genTimer)
    const s = songs[idx], mine: Record<string, number> = levels = {}
    if (!s) return
    if (s.remote) { // 아직 받지 않은 곡: 채보 파일(작다)만 서버에서 읽어 레벨을 보여 준다. 음원이 없어 새로 만들지는 못한다
      genTimer = setTimeout(() => diffsOf(s).forEach(d => fetch(songUrl(s.dir, chartFile(d))).then(r => r.ok ? r.json() : Promise.reject()).then((c: Chart) => { if (!needsRegen(c)) mine[d] = c.level }, () => { /* 서버에 채보 없음 */ })), 300) // 곡을 계속 넘기거나 검색어를 치는 중에는 요청하지 않는다
      return
    }
    if (!window.api) return
    const api = window.api, ds = diffsOf(s)
    // 옛 알고리즘 번호의 자동 채보는 레벨을 비워 두고 아래에서 새로 만든다 (에디터로 고친 채보는 그대로)
    Promise.all(ds.map(d => api.readFile(s.dir, chartFile(d)).then(b => { const c = JSON.parse(new TextDecoder().decode(b)); if (!needsRegen(c)) mine[d] = c.level }, () => { /* 채보 없음 */ }))).then(() => {
      const todo = ds.filter(d => !mine[d] && !pending.has(pk(s.dir, d)))
      if (todo.length) genTimer = setTimeout(() => generate(s, todo), 600) // 곡을 계속 넘기는 중이면 만들지 않는다
    })
  }
  // 채보가 없는 난이도는 따로 만들어 저장하고 레벨을 보여 준다 (Play가 같은 파일을 쓴다)
  const generate = async (s: Song, todo: string[]) => {
    try {
      const buf = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await window.api!.readFile(s.dir, s.meta.audio))
      const x = buf.getChannelData(0).slice() // 워커로 넘기며 원본을 비운다
      const keys = settings.keyMode // 만드는 동안 모드를 바꿔도 이 키 수로 끝까지 만든다
      todo.forEach(d => pending.add(pk(s.dir, d, keys)))
      worker ??= new Worker(new URL('../game/chartWorker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = e => {
        const { dir, diff, keys, chart } = e.data as { dir: string; diff: string; keys: number; chart: Chart }
        pending.delete(pk(dir, diff, keys))
        window.api?.writeFile(dir, chartFile(diff, keys), JSON.stringify(chart)).catch(() => { /* 저장 실패해도 다음에 다시 만든다 */ })
        if (songs[idx]?.dir === dir && keys === settings.keyMode) levels[diff] = chart.level
      }
      worker.postMessage({ dir: s.dir, x, sr: buf.sampleRate, diffs: todo, hl: s.meta.highlights, keys }, [x.buffer])
    } catch { /* 음원 없음 */ }
  }
  // 분류에 맞는 곡만 추리고, 보던 곡이 남아 있으면 그대로 두고 아니면 맨 위로
  const applyCat = (focus = songs[idx]?.dir) => {
    const q = query.trim().toLowerCase()
    songs = cat === 'ALL' && !q && !fmode ? all : all.filter(s => (cat === 'ALL' || singers(s).includes(cat)) && (fmode === 0 || (fmode === 1 ? isFav(s.dir) : !bestOf(s))) && (!q || [s.meta.title, s.meta.artist, ...singers(s), aliasOf(s.meta.title, s.meta.artist)].join(' ').toLowerCase().includes(q)))
    if (sortMode) {
      const byTitle = (a: Song, b: Song) => a.meta.title.localeCompare(b.meta.title, 'ko')
      if (sortMode < 3) songs = [...songs].sort((a, b) => (sortMode === 2 ? a.meta.artist.localeCompare(b.meta.artist, 'ko') : 0) || byTitle(a, b))
      else if (sortMode > 4) { // 레벨순: HARD 레벨(서버 목록), 레벨을 모르는 곡은 맨 뒤
        const lv = (x: Song) => serverLevel(x.dir, 'hard') || (sortMode === 5 ? 99 : -1)
        songs = [...songs].sort((a, b) => (sortMode === 5 ? lv(a) - lv(b) : lv(b) - lv(a)) || byTitle(a, b))
      } else { // 내 점수순(안 쳐 본 곡은 맨 뒤) · 최근 플레이순: 곡마다 한 번만 계산해 둔다
        const key = new Map(songs.map(x => [x.dir, sortMode === 3 ? bestOf(x)?.score ?? -1 : Math.max(0, ...diffsOf(x).flatMap(d => getRecords(x.dir, d).map(r => r.at ?? 0)))]))
        songs = [...songs].sort((a, b) => key.get(b.dir)! - key.get(a.dir)! || byTitle(a, b))
      }
    }
    idx = Math.max(songs.findIndex(s => s.dir === focus), 0)
    target = pos = idx; di = Math.max(Math.min(di, diffs().length - 1), 0) // 고른 난이도는 유지
    schedulePreview()
  }
  const openSearch = (v: boolean) => {
    if (!inp) {
      inp = document.createElement('input'); inp.style.cssText = 'position:fixed;left:-1000px;top:0;opacity:0'; inp.autocomplete = 'off'
      inp.addEventListener('input', () => { query = inp!.value; applyCat() })
      inp.addEventListener('blur', () => { searching = false })
      document.body.appendChild(inp)
    }
    searching = v; inp.value = query
    if (v) inp.focus(); else inp.blur()
  }
  const leave = (name: string, data?: unknown) => { openSearch(false); clearTimeout(timer); clearTimeout(genTimer); stopPreview(); media = undefined; sm.go(name, data) }
  // 영상이 실제로 재생 중일 때만 true
  const videoOn = () => media instanceof HTMLVideoElement && media.readyState >= 2 && media.videoWidth > 0 && !media.paused

  return {
    async enter(d) {
      const { mode, focus } = (d ?? {}) as { mode?: string; focus?: string }
      if (d) { vsMode = mode === 'versus' }
      all = await loadSongs()
      if (!all.length) { note = '서버에서 곡 목록을 받지 못했습니다. 인터넷 연결을 확인하세요'; noteAt = performance.now() + 6000 }
      const counts = new Map<string, number>()
      for (const s of all) for (const a of singers(s)) counts.set(a, (counts.get(a) ?? 0) + 1)
      cats = ['ALL', ...[...counts].sort((a, b) => b[1] - a[1]).map(c => c[0])] // 곡이 많은 가수부터
      if (!cats.includes(cat) || (focus && !all.some(s => s.dir === focus && (cat === 'ALL' || singers(s).includes(cat))))) cat = 'ALL'
      applyCat(focus) // 방금 추가한 곡으로 이동
    },
    update(dt) {
      pos += (target - pos) * Math.min(dt * 14, 1) // 목록이 부드럽게 따라온다
      tickPreview()
    },
    render(g) {
      const song = songs[idx], on = videoOn(), t = performance.now() / 1000
      if (idx !== lastIdx) { lastIdx = idx; selSince = performance.now() }
      drawBg(g, song)
      if (on) { // 영상은 배경으로만: 전체 화면에 깔고, 글씨가 읽히도록 왼쪽을 더 어둡게
        const v = media as HTMLVideoElement
        drawCover(g, v, v.videoWidth, v.videoHeight, 0, 0, 1280, 720)
        if (!shade) {
          shade = g.createLinearGradient(0, 0, 1280, 0)
          shade.addColorStop(0, 'rgba(6,12,32,.88)'); shade.addColorStop(0.5, 'rgba(6,12,32,.4)'); shade.addColorStop(1, 'rgba(6,12,32,.72)')
        }
        g.fillStyle = shade; g.fillRect(0, 0, 1280, 720)
      }
      const lerp = (u: number, v: number, k: number) => u + (v - u) * k
      // 위쪽 띠: 로고 · 가수 분류 알약(Tab으로 넘긴다) · 모드
      g.fillStyle = 'rgba(2,6,16,.86)'; g.fillRect(0, 0, 1280, 68)
      const hdg = g.createLinearGradient(0, 0, 1280, 0); hdg.addColorStop(0, CYAN); hdg.addColorStop(0.55, '#7a6bff'); hdg.addColorStop(1, '#ff3fa4'); g.fillStyle = hdg; g.fillRect(0, 67, 1280, 2)
      glow(g, CYAN, 10, () => { slant(g, 30, 22, 12, 24, 7); g.fillStyle = CYAN; g.fill(); slant(g, 47, 22, 7, 24, 7); g.fillStyle = '#ff3fa4'; g.fill() })
      g.font = `300 22px ${FONT}`; g.fillStyle = '#fff'; g.fillText('BUTTON TUNES', 78, 34); g.font = `900 26px ${FONT}`; g.fillText(String(settings.keyMode), 78, 60)
      if (searching || query) {
        hit(262, 16, 668, 36, () => openSearch(true))
        pill(g, 262, 16, 668, 36, 'rgba(6,11,28,.7)'); g.strokeStyle = searching ? CYAN : 'rgba(255,255,255,.45)'; g.lineWidth = searching ? 2.5 : 1.5; g.stroke()
        g.font = `800 14px ${FONT}`; g.fillStyle = CYAN; g.fillText('SEARCH', 282, 40)
        g.font = `700 18px ${FONT}`; g.fillStyle = '#fff'
        const shown = fit(g, query, 500) + (searching && Math.floor(performance.now() / 500) % 2 === 0 ? '|' : '')
        g.fillText(shown || (searching ? '' : '(검색어 없음)'), 360, 41)
        g.font = `700 13px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.7)'; g.textAlign = 'right'; g.fillText(`${songs.length}곡  ·  ${searching ? 'Enter 확인  Esc 지우기' : 'F2 수정  Esc 지우기'}`, 916, 40); g.textAlign = 'left'
      } else {
        const ci = Math.max(cats.indexOf(cat), 0)
        g.font = `800 16px ${FONT}`
        for (let k = cats.length > 1 ? -1 : 0; k <= 5 && k < cats.length; k++) { // 왼쪽 세로 분류 탭 (디맥의 ALL TRACK 탭): 고른 탭은 흰 사선 띠
          const c = cats[(ci + k + cats.length) % cats.length], label = fit(g, c === 'ALL' ? 'ALL TRACK' : c, 118), ty = 96 + (k + 1) * 40
          if (k !== 0) hit(0, ty, 150, 34, () => { cat = c; applyCat() })
          if (k === 0) { slant(g, -20, ty, 170, 34, 12); g.fillStyle = '#fff'; g.fill(); g.fillStyle = '#10141f'; g.fillText(label, 14, ty + 23) }
          else { g.fillStyle = catColor(c).b; g.fillRect(0, ty + 8, 4, 18); g.fillStyle = 'rgba(255,255,255,.78)'; g.fillText(label, 14, ty + 23) }
        }
        g.font = `700 12px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.7)'; g.fillText('TAB', 14, 90)
      }
      hit(940, 2, 300, 64, () => leave('collection')) // 오른쪽 위 프로필 카드 (디맥처럼): 누르면 컬렉션
      profileCard(g, 940, 2, prof.v); g.textAlign = 'left'

      if (!song) {
        g.textAlign = 'center'; g.font = `700 26px ${FONT}`; g.fillStyle = '#fff'
        g.fillText(fmode || query ? '조건에 맞는 곡이 없습니다' : '곡이 없습니다', 640, 360)
        g.font = `16px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.7)'
        g.fillText(fmode || query ? 'F7로 보기를 바꾸거나 Esc로 검색을 지워 보세요' : '서버에 연결하지 못했거나 아직 올라온 곡이 없습니다. 인터넷 연결을 확인하고 다시 들어와 주세요', 640, 396)
        g.textAlign = 'left'
        footer(g); let hx = 24 // 빈 목록에서도 나갈 길이 보이게
        for (const [k, label] of [['F2', '검색'], ['F7', '필터'], ['F1', '설정'], ['Esc', '뒤로']]) hx = chip(g, hx, 692, k, label, '#fff')
        return
      }
      const cur = song.meta, ds = diffs(), n = songs.length

      // 왼쪽 패널 (디맥의 곡 정보 카드): 모드 머리글 → 곡 그림(제목이 그림 위에) → 별 줄 → 난이도 패드 → 기록 → 옵션
      const PX = 700, PW = 540
      const art = artOf(song)!, im = art.wide ?? art.img // 큰 배경 그림이 있으면 그것을 (480px 표지를 가로로 늘려 뭉개지 않게)
      // 디맥 곡 선택 왼쪽 카드의 구성: 큰 숫자 머리글 → 곡 그림 위에 얇고 큰 제목·가수·BPM → 네모난 난이도 칸 → 색색의 레벨 별 → 기록 → 옵션
      g.fillStyle = 'rgba(6,18,56,.62)'; g.fillRect(PX, 84, PW, 584); g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.strokeRect(PX + 0.5, 84.5, PW - 1, 583)
      // 머리글: 곡 그림을 어둡게 깐 띠에 큰 "4" + BUTTON TUNES
      const HT = 84, HH = 56
      g.save(); g.beginPath(); g.rect(PX, HT, PW, HH); g.clip(); g.fillStyle = '#0b0f20'; g.fillRect(PX, HT, PW, HH)
      g.globalAlpha = 0.55; drawCover(g, im, im.width, im.height, PX, HT, PW, HH); g.globalAlpha = 1
      const hg = g.createLinearGradient(PX, 0, PX + PW, 0); hg.addColorStop(0, 'rgba(8,12,34,.95)'); hg.addColorStop(0.5, 'rgba(8,12,34,.55)'); hg.addColorStop(1, 'rgba(8,12,34,.8)'); g.fillStyle = hg; g.fillRect(PX, HT, PW, HH)
      g.restore()
      g.fillStyle = accentFill(g, PX, PW); g.fillRect(PX, HT + HH - 3, PW, 3)
      g.font = `900 58px ${FONT}`; g.fillStyle = '#fff'; g.fillText(String(settings.keyMode), PX + 14, HT + 46)
      g.font = `900 22px ${FONT}`; g.fillText('BUTTON', PX + 64, HT + 28); g.font = `300 17px ${FONT}`; g.fillStyle = '#d6ecff'; g.fillText('TUNES', PX + 64, HT + 47)
      g.font = `800 13px ${FONT}`; g.fillStyle = AMBER; g.textAlign = 'right'; g.fillText(vsMode ? 'VERSUS' : 'FREESTYLE', PX + PW - 14, HT + 33); g.textAlign = 'left'
      // 곡 그림: 위쪽에 어두운 막을 깔고 그 위에 제목(얇고 크게)·가수·BPM
      const AT = HT + HH, AB = 374
      g.save(); g.beginPath(); g.rect(PX, AT, PW, AB - AT); g.clip(); g.fillStyle = '#000'; g.fillRect(PX, AT, PW, AB - AT); drawCover(g, im, im.width, im.height, PX, AT, PW, AB - AT)
      const tg = g.createLinearGradient(0, AT, 0, AT + 150); tg.addColorStop(0, 'rgba(4,8,24,.82)'); tg.addColorStop(1, 'rgba(4,8,24,0)'); g.fillStyle = tg; g.fillRect(PX, AT, PW, 150)
      const bgd = g.createLinearGradient(0, AB - 50, 0, AB); bgd.addColorStop(0, 'rgba(8,10,20,0)'); bgd.addColorStop(1, 'rgba(8,10,20,.85)'); g.fillStyle = bgd; g.fillRect(PX, AB - 50, PW, 50)
      const lx = PX - 160 + ((t * 120) % (PW + 320)); g.fillStyle = 'rgba(255,255,255,.07)'; g.beginPath(); g.moveTo(lx, AT); g.lineTo(lx + 70, AT); g.lineTo(lx + 10, AB); g.lineTo(lx - 60, AB); g.fill()
      g.restore()
      { // 분류 이름표 (디맥의 RESPECT/V 자리): 지금 보는 가수
        const cn = (cat === 'ALL' ? singers(song)[0] : cat) ?? '', cc = catColor(cat === 'ALL' ? cn : cat); g.font = `800 13px ${FONT}`; const w0 = Math.min(g.measureText(cn).width + 22, 300)
        g.fillStyle = 'rgba(4,8,24,.85)'; g.fillRect(PX, AT + 8, w0, 22); g.fillStyle = cc.b; g.fillRect(PX, AT + 8, 4, 22); g.fillStyle = '#fff'; g.fillText(fit(g, cn, 280), PX + 12, AT + 24)
      }
      g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 10; g.shadowOffsetY = 2
      g.font = `300 44px ${FONT}`; g.fillStyle = '#fff'; marquee(g, cur.title, PX + 18, AT + 82, PW - 36, 44, selSince)
      g.font = `700 20px ${FONT}`; g.fillStyle = '#e8f1ff'; marquee(g, cur.artist, PX + 18, AT + 112, PW - 36, 20, selSince)
      g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0
      if (cur.bpm > 0) { g.font = `700 14px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.65)'; g.fillText('BPM', PX + 18, AT + 138); g.font = `800 18px ${FONT}`; g.fillStyle = '#fff'; g.fillText(String(Math.round(cur.bpm)), PX + 54, AT + 139) }
      glow(g, AMBER, 12, () => { starPath(g, PX + PW - 26, AT + 52, 11 * (0.6 + 0.4 * Math.sin(t * 2.6))); g.fillStyle = '#fff6d6'; g.fill() })
      // 난이도 칸: 네모난 테두리 칸. 고른 칸은 그 색으로 꽉 채운다 (디맥 NORMAL·HARD·MAXIMUM·SC 칸)
      const TY = 388, TH = 34, TW = (PW - 3 * 8) / 4
      ds.forEach((d, i) => {
        const sel = i === di, x = PX + i * (TW + 8), col = col0(d)
        hit(x, TY, TW, TH, () => { di = i })
        g.fillStyle = sel ? col : 'rgba(6,9,20,.9)'; if (sel) glow(g, col, 12, () => g.fillRect(x, TY, TW, TH)); else g.fillRect(x, TY, TW, TH)
        g.strokeStyle = col; g.lineWidth = 2; g.strokeRect(x + 1, TY + 1, TW - 2, TH - 2)
        g.font = `800 14px ${FONT}`; g.fillStyle = sel ? '#0a1020' : col; g.fillText(diffName(d), x + 11, TY + 22)
        g.font = `900 17px ${FONT}`; g.fillStyle = sel ? '#0a1020' : '#fff'; g.textAlign = 'right'; g.fillText((levels[d] || serverLevel(song.dir, d)) ? String(levels[d] || serverLevel(song.dir, d)) : pending.has(pk(song.dir, d)) ? '…' : '-', x + TW - 10, TY + 23); g.textAlign = 'left'
        const r = getRecords(song.dir, d)[0]
        if (r) { g.fillStyle = sel ? '#0a1020' : col; g.fillRect(x + 4, TY + TH + 3, TW - 8, 3); if (r.badge) drawLamp(g, r.badge, x + TW / 2, TY + TH + 14, 0.45) } // 기록이 있는 난이도는 칸 밑에 선(풀콤보 이상은 램프)
      })
      // 레벨 별: 색이 이어지는 별 열 칸 (디맥의 색색의 레벨 표시)
      {
        const lv = levels[ds[di]] || serverLevel(song.dir, ds[di]), filled = Math.min(10, Math.round(lv / 1.5)), sy = 454
        g.font = `700 12px ${FONT}`; g.fillStyle = CYAN; g.fillText('LEVEL', PX + 16, sy + 4)
        for (let k = 0; k < 10; k++) { starPath(g, PX + 86 + k * 24, sy, 9); g.fillStyle = k < filled ? `hsl(${335 - k * 14} 92% 62%)` : 'rgba(255,255,255,.16)'; g.fill() }
        g.font = `900 20px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'right'; g.fillText(lv ? String(lv) : '-', PX + PW - 16, sy + 7); g.textAlign = 'left'
      }
      // ── 기록 카드: 왼쪽에 정확도 링(안에 등급), 오른쪽에 점수를 크게, 아래에 정확도와 최대 콤보
      const dcol = col0(ds[di]), top = getRecords(song.dir, ds[di])[0]
      {
        const RY = 470, RH = 112, rx = PX + 62, ry = RY + RH / 2, dim = 'rgba(255,255,255,.32)'
        g.fillStyle = 'rgba(4,9,28,.8)'; g.fillRect(PX + 8, RY, PW - 16, RH); g.fillStyle = dcol; g.fillRect(PX + 8, RY, 4, RH)
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(PX + 8, RY, PW - 16, 1)
        g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(rx, ry, 38, 0, Math.PI * 2); g.stroke()
        if (top) { g.save(); g.strokeStyle = top.accuracy >= 99 ? '#ffd84a' : dcol; g.shadowColor = g.strokeStyle; g.shadowBlur = 10; g.beginPath(); g.arc(rx, ry, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(top.accuracy / 100, 1)); g.stroke(); g.restore() }
        g.lineCap = 'butt'; g.textAlign = 'center'; g.font = `900 ${top ? 30 : 24}px ${FONT}`; g.fillStyle = top ? '#fff' : dim; g.fillText(top ? rankOf(top.accuracy) : '-', rx, ry + (top ? 11 : 9)); g.textAlign = 'left'
        const sx = PX + 128
        g.font = `700 12px ${FONT}`; g.fillStyle = CYAN; g.fillText('SCORE', sx, RY + 28)
        if (top?.badge) { g.font = `800 12px ${FONT}`; g.fillStyle = top.badge === 'ALL PERFECT' ? '#ffd84a' : '#9aeaff'; g.textAlign = 'right'; g.fillText(top.badge, PX + PW - 20, RY + 28); g.textAlign = 'left' }
        g.font = `800 46px ${FONT}`; g.fillStyle = top ? '#fff' : dim; g.fillText(top ? String(top.score).padStart(7, '0') : '0000000', sx - 2, RY + 72)
        g.font = `700 12px ${FONT}`; g.fillStyle = CYAN; g.fillText('RATE', sx, RY + 98); g.fillText('MAX COMBO', sx + 130, RY + 98)
        g.font = `800 16px ${FONT}`; g.fillStyle = top ? '#fff' : dim; g.fillText(top ? `${top.accuracy.toFixed(2)}%` : '--.--%', sx + 46, RY + 99); g.fillText(top ? String(top.maxCombo) : '-', sx + 214, RY + 99)
      }
      // 옵션: 스크롤 속도 칸(눌러서 설정으로) · 노트 색 · 필드 위치
      g.font = `700 12px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.75)'; g.fillText('OPTIONS', PX + 10, 598)
      ;([['SPEED', settings.scroll.toFixed(1), '스크롤', true], ['NOTE', (() => { const gs = gearOf(settings.gearSkin, prof.v); return gs.id === 'steel' ? NOTE_COLORS[settings.noteColor]?.[0] ?? NOTE_COLORS[0][0] : gs.name })(), '', false], ['FIELD', ['왼쪽', '가운데', '오른쪽'][settings.align] ?? '가운데', '', false]] as [string, string, string, boolean][]).forEach(([lab, val, sub, hot], k) => {
        const x = PX + 8 + k * 112, y = 604, w = 104, h = 58, hv = ease('opt' + k, overRect(x, y, w, h))
        hit(x, y, w, h, () => leave('settings', { back: 'select', backData: vsMode ? { mode: 'versus' } : undefined, at: lab === 'SPEED' ? '스크롤 속도' : lab === 'NOTE' ? (gearOf(settings.gearSkin, prof.v).id === 'steel' ? '노트 색상' : '노트 스킨') : '필드 위치' }))
        if (hot) { const og = g.createLinearGradient(x, y, x, y + h); og.addColorStop(0, '#ff6a4d'); og.addColorStop(1, '#c0392b'); g.fillStyle = og } else g.fillStyle = `rgba(${14 + 30 * hv},${34 + 50 * hv},${90 + 90 * hv},.85)`
        g.fillRect(x, y, w, h); g.strokeStyle = `rgba(255,255,255,${0.35 + 0.5 * hv})`; g.lineWidth = 1.5; g.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5)
        if (!hot) { g.fillStyle = CYAN; g.fillRect(x, y, 3, h) }
        g.font = `800 11px ${FONT}`; g.fillStyle = hot ? '#ffe9e0' : CYAN; g.fillText(lab, x + 10, y + 17)
        g.font = `900 ${hot ? 26 : 16}px ${FONT}`; g.fillStyle = '#fff'; g.fillText(fit(g, val, w - 16), x + 10, y + (hot ? 44 : 42))
        if (sub) { g.font = `700 11px ${FONT}`; g.fillStyle = '#ffe9e0'; g.fillText(sub, x + 10, y + 54) }
      })

      // 오른쪽: 디맥처럼 세로로 긴 곡 목록. 줄은 얇게(11줄쯤 보인다), 선택한 줄만 주황 띠로 크게 (끝에서 처음으로 이어진다)
      const span = Math.min(6, Math.floor((n - 1) / 2) + 1)
      g.save(); g.beginPath(); g.rect(120, 78, 560, 600); g.clip()
      for (let i = Math.round(pos) - span; i <= Math.round(pos) + span; i++) {
        const d = i - pos, ad = Math.abs(d), near = Math.min(ad, 1)
        const s = songs[wrap(i, n)], sel = ad < 0.5
        const h = lerp(66, 46, near), yc = 378 + Math.sign(d) * (ad <= 1 ? 72 * ad - 10 * ad * ad : 62 + 52 * (ad - 1)), y = yc - h / 2 // 줄 높이를 적분해 중심을 정한다: 넘길 때도 줄끼리 겹치지 않는다
        const x = 160 + Math.min(ad, 3) * 8, w = 500 - Math.min(ad, 3) * 8
        { const hy = Math.max(y, 78), hb = Math.min(y + h, 678) // 목록 칸 밖으로 잘린 부분은 누를 수 없다
          if (hb > hy) hit(x, hy, w, hb - hy, () => { if (sel) press('Enter'); else { target = i; idx = wrap(i, n); di = Math.min(di, diffs().length - 1); schedulePreview() } }) }
        g.globalAlpha = Math.max(0, 1 - ad * 0.13)
        if (sel) {
          const cc = catColor(cat), og = g.createLinearGradient(x, 0, x + w, 0); og.addColorStop(0, '#ff4f6d'); og.addColorStop(1, '#ff2a85'); void cc // 디맥 곡 목록: 선택 줄은 분홍~빨강
          const cut = () => slant(g, x, y, w, h, 14) // 디맥처럼 오른쪽 끝이 사선으로 잘린 띠
          g.fillStyle = og; glow(g, '#ff2a6d', 18, () => { cut(); g.fill() })
          g.save(); cut(); g.clip()
          // 지나가는 빛줄기
          const sx = x - 100 + ((t * 300) % 900)
          g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + 40, y); g.lineTo(sx + 6, y + h); g.lineTo(sx - 34, y + h); g.fill()
          g.restore()
        } else { g.fillStyle = 'rgba(6,11,28,.74)'; slant(g, x, y, w, h, 14); g.fill(); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.stroke() }
        const rec = bestOf(s), th = h - 12, tx = x + 12, thumb = artOf(s)?.img // 왼쪽 썸네일
        if (thumb) { g.save(); g.beginPath(); g.roundRect(tx, y + 6, th, th, 8); g.clip(); drawCover(g, thumb, thumb.width, thumb.height, tx, y + 6, th, th); g.restore(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(tx, y + 6, th, th, 8); g.stroke() }
        if (isFav(s.dir)) { g.font = `900 18px ${FONT}`; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = 'rgba(4,9,24,.9)'; g.strokeText('★', tx + 3, y + 25); g.fillStyle = AMBER; g.fillText('★', tx + 3, y + 25) } // 즐겨찾기 별
        const lx0 = tx + th + 16, tw = w - 190 - (lx0 - x)
        g.font = `800 ${sel ? 22 : 19}px ${FONT}`; g.fillStyle = sel ? '#fff' : '#fff'
        if (sel) marquee(g, s.meta.title, lx0, y + 28, tw, 22, selSince); else g.fillText(fit(g, s.meta.title, tw), lx0, y + 21) // 고른 곡만 긴 이름이 흐른다
        g.font = `${sel ? 15 : 13}px ${FONT}`; g.fillStyle = sel ? 'rgba(255,255,255,.85)' : '#cfe6ff'
        if (sel) marquee(g, s.meta.artist, lx0, y + 50, tw, 15, selSince); else g.fillText(fit(g, s.meta.artist, tw), lx0, y + 38)
        diffsOf(s).slice(0, 4).forEach((d, k) => { // 난이도별 기록 배지 (디맥 목록의 NM·HD·MX 열): 친 난이도는 등급 글자가 든 색 동그라미, 안 쳤으면 가는 줄
          const b = getRecords(s.dir, d)[0], cx = x + w - 150 + k * 36 + 14, cy = y + h / 2
          if (b) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill(); g.strokeStyle = col0(d); g.lineWidth = 2; g.stroke(); g.font = `900 13px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(rankOf(b.accuracy)[0], cx, cy + 5); g.textAlign = 'left' }
          else { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(cx - 6, cy, 12, 2) }
        })
        if (false) { g.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { const bh = 6 + 18 * Math.abs(Math.sin(t * 5 + k * 1.7)); g.fillRect(x + w - 40 + k * 8, y + h - 12 - bh, 5, bh) } } // 소리 막대
      }
      g.restore()
      g.globalAlpha = 1
      // 스크롤 위치 바
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(668, 90, 4, 560)
      g.fillStyle = '#fff'; g.fillRect(668, 90 + (n > 1 ? idx / (n - 1) : 0) * 520, 4, 40)

      // 아래 안내
      footer(g)
      {
        const base: [string, string][] = [['↑↓', '곡'], ['←→', '난이도'], ['Enter', '시작'], ['F2', '검색'], ['Esc', '뒤로'], ['F9', moreHints ? '접기' : '더 보기']] // 처음 보는 사람에게는 소음이라 다섯 개만 항상 보인다
        const more: [string, string][] = [['Space', '이펙터'], ['Tab', '가수'], ['F4', '정렬'], ['1 2', '속도'], ['F3', '4/6키'], ['F5', '연습'], ['F6', '즐겨찾기'], ['F7', '필터'], ['F8', '순위'], ['F1', '설정']]
        let hx = 24
        for (const [k, label] of base) hx = chip(g, hx, 692, k, label, '#fff', k === '↑↓' || k === '←→' ? null : undefined)
        if (moreHints) { g.fillStyle = 'rgba(6,12,28,.94)'; g.fillRect(0, 650, 1280, 34); g.fillStyle = CYAN; g.fillRect(0, 650, 1280, 1); hx = 24; for (const [k, label] of more) hx = chip(g, hx, 657, k, label, '#fff') }
      }
      { const st = [SORTS[sortMode], FILTERS[fmode]].filter((x, i) => x && !(i === 0 && sortMode === 0) && !(i === 1 && fmode === 0)).join('  ·  '); if (st) { g.font = `700 12px ${FONT}`; g.fillStyle = AMBER; g.textAlign = 'right'; g.fillText(st, 1240, 77); g.textAlign = 'left' } } // 정렬·필터·연습 시작 위치가 기본이 아니면 항상 보인다
      g.font = `700 13px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.75)'; g.textAlign = 'right' // 곡 번호는 아래 오른쪽 구석 (위쪽 띠 오른쪽은 프로필 카드 자리)
      g.fillText(`${idx + 1} / ${n}`, 1240, 706); g.textAlign = 'left'
      if (rankOpen && songs[idx]) { // F8 순위 창: 고른 곡·난이도가 바뀌면 다시 받는다
        const s0 = songs[idx], d0 = diffs()[di] ?? 'hard', k0 = `${s0.dir}|${d0}|${settings.keyMode}`
        if (k0 !== rankKey) { rankKey = k0; rankRows = undefined; void fetchRank(s0.dir, d0, settings.keyMode).then(r => { if (rankKey === k0) rankRows = r ?? [] }) }
        const X = 330, Y = 96, W = 620, H = 560
        g.fillStyle = 'rgba(0,0,0,.96)'; g.fillRect(X, Y, W, H); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1)
        slant(g, X + 24, Y + 18, 214, 34, 10); g.fillStyle = 'rgba(120,128,142,.6)'; g.fill(); g.textAlign = 'center'; g.font = `300 22px ${FONT}`; g.fillStyle = '#fff'; g.fillText('ONLINE RANKING', X + 24 + 107, Y + 42)
        g.textAlign = 'left'; g.font = `700 14px ${FONT}`; g.fillStyle = 'rgba(230,240,255,.8)'; g.fillText(fit(g, `${s0.meta.title}  ·  ${settings.keyMode}K ${diffName(d0)}`, 340), X + 256, Y + 41)
        g.textAlign = 'right'; g.font = `600 12px ${FONT}`; g.fillStyle = 'rgba(230,240,255,.6)'; g.fillText('F8 · Esc 닫기', X + W - 20, Y + 41)
        if (!rankRows?.length) { g.textAlign = 'center'; g.font = `15px ${FONT}`; g.fillStyle = '#e6f6ff'; g.fillText(rankRows ? '아직 기록이 없습니다' : '순위를 불러오는 중…', X + W / 2, Y + 250) }
        rankRows?.slice(0, 10).forEach((r, i) => {
          const y = Y + 70 + i * 47, mine = !!account.token && r.nick === account.nick
          g.fillStyle = mine ? 'rgba(255,159,26,.35)' : 'rgba(255,255,255,.07)'; g.fillRect(X + 20, y, W - 40, 42)
          g.textAlign = 'center'; g.font = `800 16px ${FONT}`; g.fillStyle = i < 3 ? '#ffe27a' : '#fff'; g.fillText(String(i + 1), X + 48, y + 27)
          g.textAlign = 'left'; g.font = `700 15px ${FONT}`; g.fillStyle = '#fff'; g.fillText(fit(g, r.nick, 170), X + 80, y + 19)
          g.font = `600 11px ${FONT}`; g.fillStyle = 'rgba(230,240,255,.7)'; g.fillText(`${r.acc.toFixed(2)}%  ·  ${r.mc}콤보${r.lv ? `  ·  Lv ${r.lv}` : ''}`, X + 80, y + 35)
          optBadges(g, X + W - 150, y + 27, r.opt)
          if (r.badge) { g.font = `800 12px ${FONT}`; g.fillStyle = r.badge === 'ALL PERFECT' ? '#f2b705' : '#7ad8ff'; g.fillText(r.badge === 'ALL PERFECT' ? 'ALL PERFECT' : 'FULL COMBO', X + 330, y + 27) }
          g.textAlign = 'right'; g.font = `800 20px ${FONT}`; g.fillStyle = '#ffd84a'; g.fillText(String(r.score).padStart(7, '0'), X + W - 36, y + 29)
        })
        g.textAlign = 'left'
      }
      if (fxOpen) { // 이펙터 패널
        const X = 380, Y = 170, W = 520, H = 330, items = optionItems()
        g.fillStyle = 'rgba(0,0,0,.96)'; g.fillRect(X, Y, W, H); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1)
        slant(g, X + 24, Y + 18, 190, 34, 10); g.fillStyle = 'rgba(120,128,142,.6)'; g.fill(); g.textAlign = 'center'; g.font = `300 22px ${FONT}`; g.fillStyle = '#fff'; g.fillText('EFFECTOR', X + 24 + 95, Y + 42)
        g.textAlign = 'right'; g.font = `600 12px ${FONT}`; g.fillStyle = 'rgba(230,240,255,.6)'; g.fillText('←→ 바꾸기 · Space/Esc 닫기', X + W - 20, Y + 41)
        items.forEach((it, i) => {
          const y = Y + 70 + i * 56, on = i === fxSel
          g.fillStyle = on ? 'rgba(255,159,26,.35)' : 'rgba(255,255,255,.07)'; g.fillRect(X + 20, y, W - 40, 48)
          g.textAlign = 'left'; g.font = `700 17px ${FONT}`; g.fillStyle = '#fff'; g.fillText(it.label, X + 40, y + 30)
          g.textAlign = 'right'; g.font = `800 17px ${FONT}`; g.fillStyle = on ? '#ffd84a' : '#e6f6ff'; g.fillText(`◀  ${it.value()}  ▶`, X + W - 40, y + 30)
        })
        g.textAlign = 'left'
      }
      if (note && performance.now() < noteAt) { g.font = `800 18px ${FONT}`; const w = g.measureText(note).width + 48; pill(g, 640 - w / 2, 84, w, 40, 'rgba(6,11,28,.92)'); g.fillStyle = AMBER; g.textAlign = 'center'; g.fillText(note, 640, 110); g.textAlign = 'left' }
    },
    wheel(dy) { // 휠로 곡 넘기기
      if (!songs.length) return
      target += dy > 0 ? 1 : -1; idx = wrap(target, songs.length); di = Math.min(di, diffs().length - 1); schedulePreview()
    },
    keydown(e) {
      const move = (d: number) => {
        if (!songs.length) return
        target += d; idx = wrap(target, songs.length); di = Math.min(di, diffs().length - 1); schedulePreview()
      }
      if (searching) { // 검색 중: 글자는 입력칸이 받고, 여기서는 방향키(곡 이동)·Enter(확인)·Esc(지우고 닫기)만 처리
        if (e.key === 'Enter') openSearch(false)
        else if (e.key === 'Escape') { query = ''; openSearch(false); applyCat() }
        else if (e.key === 'ArrowDown') move(1)
        else if (e.key === 'ArrowUp') move(-1)
        else if (e.key === 'Tab') e.preventDefault()
        return
      }
      if (e.key === 'F2') { e.preventDefault(); openSearch(true); return }
      if (e.key === 'F4') { sortMode = (sortMode + 1) % SORTS.length; applyCat(); note = `정렬: ${SORTS[sortMode]}`; noteAt = performance.now() + 1500; return }
      if (e.key === 'F9') { moreHints = !moreHints; return }
      if (fxOpen) { // 이펙터 패널이 열려 있으면 키는 여기서만 쓴다
        const items = optionItems()
        if (e.key === 'ArrowDown') fxSel = (fxSel + 1) % items.length
        else if (e.key === 'ArrowUp') fxSel = (fxSel + items.length - 1) % items.length
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { items[fxSel].change?.(e.key === 'ArrowRight' ? 1 : -1); saveSettings() }
        else if (e.key === ' ' || e.key === 'Escape' || e.key === 'Enter') fxOpen = false
        e.preventDefault(); return
      }
      if (e.key === ' ') { e.preventDefault(); fxOpen = true; fxSel = 0; return }
      if (e.key === 'F8') { e.preventDefault(); rankOpen = !rankOpen; rankKey = ''; return }
      if (rankOpen && e.key === 'Escape') { rankOpen = false; return }
      if (e.key === 'Escape' && query) { query = ''; applyCat(); return } // 검색어가 있으면 Esc는 먼저 검색을 지운다
      if (e.key === 'ArrowDown') move(1)
      else if (e.key === 'ArrowUp') move(-1)
      else if (e.key === 'ArrowRight') di = Math.min(di + 1, diffs().length - 1)
      else if (e.key === 'ArrowLeft') di = Math.max(di - 1, 0)
      else if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) { cat = cats[(cats.indexOf(cat) + (e.shiftKey ? cats.length - 1 : 1)) % cats.length]; applyCat() } }
      else if (e.key === 'Enter' && songs[idx]) { // 서버에서 받아야 하는 곡·대결은 로딩 화면을 거친다 (대결은 손님에게 곡을 알리고, 손님이 받아 두면 시작)
        const s = songs[idx], d = diffs()[di], keys = settings.keyMode
        const fromPct = vsMode ? 0 : PRACTICE[prac]
        if (!s.remote && !vsMode) { leave('play', { song: s, diff: d, fromPct }); return }
        leave('loading', {
          song: s, sub: `${keys}K · ${diffName(d)}`, next: 'play', nextData: vsMode ? { song: s, diff: d, vs: true, keys } : { song: s, diff: d, fromPct },
          back: 'select', backData: { mode: vsMode ? 'versus' : 'play', focus: s.dir },
          run: async (progress: (p: number) => void, signal: AbortSignal) => {
            await ensureSong(s, progress, signal)
            if (vsMode && !(await pickSong(s, d))) throw new Error('상대가 이 곡을 받지 못했습니다')
          }
        })
      }
      else if (e.key === 'F3') { settings.keyMode = settings.keyMode === 6 ? 4 : 6; saveSettings(); di = Math.min(di, diffs().length - 1); schedulePreview() } // 4키 ↔ 6키
      else if (e.key === 'F6' && songs[idx]) { note = toggleFav(songs[idx].dir) ? '즐겨찾기에 넣었습니다 ★' : '즐겨찾기에서 뺐습니다'; noteAt = performance.now() + 1500; if (fmode === 1) applyCat() }
      else if (e.key === 'F7') { fmode = (fmode + 1) % FILTERS.length; applyCat(); note = `보기: ${FILTERS[fmode]} (${songs.length}곡)`; noteAt = performance.now() + 1800 }
      else if (e.key === 'F5' && !vsMode) { prac = (prac + 1) % PRACTICE.length; note = prac ? `연습: 곡의 ${PRACTICE[prac] * 100}%부터 (기록 안 됨)` : '연습 끔'; noteAt = performance.now() + 1500 }
      else if (e.key === '1' || e.key === '2') { settings.scroll = Math.min(Math.max(Math.round((settings.scroll + (e.key === '2' ? 0.1 : -0.1)) * 10) / 10, 1), 20); saveSettings(); note = `스크롤 속도 ${settings.scroll.toFixed(1)}`; noteAt = performance.now() + 1500 } // 1 느리게 · 2 빠르게
      else if (e.key === 'F1') leave('settings', { back: 'select', backData: vsMode ? { mode: 'versus' } : undefined })
      else if (e.key === 'Escape') leave(vsMode ? 'vs' : 'title')
      else if (/^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && songs.length > 1) { // 글자·숫자 키: 그 글자로 시작하는 다음 곡으로 건너뛴다
        const j = songs.findIndex((s, k) => k > idx && s.meta.title.toLowerCase().startsWith(e.key.toLowerCase())), w = j >= 0 ? j : songs.findIndex(s => s.meta.title.toLowerCase().startsWith(e.key.toLowerCase()))
        if (w >= 0 && w !== idx) move(w - idx)
      }
    }
  }
}
