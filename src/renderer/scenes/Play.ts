import type { Scene, SceneManager } from '../core/SceneManager'
import type { Chart, Note, Song } from '../../shared/types'
import { AudioClock } from '../core/AudioClock'
import { slowLimit } from '../core/GameLoop'
import { HIT_WIN, JUDGES, MAX_WIN, MISS, ScoreKeeper, judgeMul, judgeOf, pickTarget } from '../game/ScoreKeeper'
import { buildChart } from '../game/AutoChart'
import { randomize } from '../game/randomize'
import { HOLD_TICK, cleanChart, judgeCount, posAt, speedTable, ticksOf } from '../game/chartCheck'
import { chartFile, diffName } from '../data/Songs'
import { getBest, keyLabel, saveSettings, settings, type Best } from '../data/Storage'
import { sfx } from '../core/Sfx'
import { closeVersus, send, vs, waitFor } from '../core/Versus'
import { startPlay } from '../data/Rank'
import { skinSprite } from '../game/noteSkins'
import { prof } from '../data/Profile'
import { drawConsoleBack, drawConsoleFront, drawGearBack, gearOf, keyArt } from '../render/gear'
import { FX_OF, drawHit } from '../render/hitfx'
import { drawLoading } from '../render/loading'
import { FONT, CYAN, AMBER, accentFill, ICE, NOTE_COLORS, artOf, drawBg, fit, fitFont, lighten, menuRow, rgbOf, slant, glow, card, meter, starPath, hit, press as pressKey, ease } from '../render/theme'

let LANES = 4, LANE_W = 80 // 4키는 레인 80px, 6키는 64px (enter에서 설정의 키 모드로 정한다)
const JUDGE_Y = 520, BASE_PX = JUDGE_Y / 5.9 // 판정선은 화면의 72% 높이 (아래는 콘솔). 노트가 보이는 시간은 590px·100px/s 때와 같게 맞춘다
const fieldX = (align: number) => [70, (1280 - LANES * LANE_W) / 2, 1280 - LANES * LANE_W - 70][align] ?? 70 // 설정의 화면 위치: 왼쪽/가운데/오른쪽
let FIELD_X = 70, CX = FIELD_X + LANES * LANE_W / 2
const activeKeys = () => (LANES === 6 ? settings.keys6 : settings.keys)
const JUDGE_COLORS = ['#7fe3ff', '#7dff9a', '#ffe27a', '#ffb066', '#ff8a8a', '#ff4d6d']
const PAUSE_ITEMS = ['계속', '다시 시작', '설정', '나가기']
const BEAMS = [0, 150, 300, 450] // 키빔 길이(px): 설정의 끔·짧게·보통·길게
const beamLen = () => BEAMS[settings.beam] ?? 300
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const isBlue =(lane: number) => lane === 0 || lane === LANES - 1

// wait: 아직 안 침 / hold: 롱노트 누르는 중 / done: 처리 끝
interface N extends Note { state: 'wait' | 'hold' | 'done'; tk?: number } // tk: 이미 나온 홀드 틱 수
// vs: 대결 중 (키 수는 방장이 정한 keys, 채보도 방장이 보낸 것)
export interface PlayData { song: Song; diff: string; from?: number; fromPct?: number; vs?: boolean; keys?: number; ladder?: boolean }

// 노트 그림은 한 번만 만들어 두고 drawImage로 찍는다: 노트마다 shadowBlur/그라데이션을 새로 만드는 비용이 없다
// 바깥 두 레인은 시안, 안쪽 두 레인은 흰색 (디맥 4K의 색 구분)
const noteColor = () => (NOTE_COLORS[settings.noteColor] ?? NOTE_COLORS[0])[1]
// 노트 모양은 노트 스킨(기어 스킨)이 정한다 (game/noteSkins.ts). 안 풀린 스킨을 골랐으면 스틸
const noteSprite = (outer: boolean, scale: number) => skinSprite(gearOf(settings.gearSkin, prof.v).id, outer, noteColor(), scale)
let laneGlow: Record<'o' | 'i', CanvasGradient> | undefined, fieldGr: CanvasGradient | undefined, edgeGr: CanvasGradient | undefined

// 배경을 은은하게 흐리게: 원본 해상도 그대로 그리면서 블러 필터를 약하게 건다 (줄였다 늘리면 네모 도트가 보인다). 가장자리가 투명해지지 않게 3% 크게 그린다
function blurred(g: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, blur = true) {
  const k = Math.max(1280 / sw, 720 / sh) * 1.03
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = (['low', 'medium', 'high'] as const)[settings.aa] ?? 'high'
  if (blur) g.filter = 'blur(3px)'
  g.drawImage(src, (1280 - sw * k) / 2, (720 - sh * k) / 2, sw * k, sh * k)
  g.filter = 'none'
  g.fillStyle = `rgba(5,12,34,${1 - settings.bgBright / 100})`; g.fillRect(0, 0, 1280, 720) // 설정의 배경 밝기
}

// 흐린 배경 캐시: 영상은 초당 20~30장만 바뀌는데 프레임마다 블러 필터로 다시 흐리면 FPS가 높을수록 낭비가 크다(수직 동기화를 끄면 특히).
// 영상은 최대 초당 30번만(그림은 바뀔 때만) 1280x720 판에 흐려 두고, 매 프레임은 그 판을 붙이기만 한다
const bgCv = document.createElement('canvas'); bgCv.width = 1280; bgCv.height = 720
const bgG = bgCv.getContext('2d')!
let bgSrc: CanvasImageSource | undefined, bgAt = 0 // bgSrc: 마지막으로 흐려 둔 원본, bgAt: 그때의 시각(ms)
function blurredCached(g: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, isVideo: boolean) {
  const now = performance.now()
  if (bgSrc !== src || (isVideo && now - bgAt >= 33)) {
    const k = Math.max(1280 / sw, 720 / sh) * 1.03
    bgG.imageSmoothingEnabled = true; bgG.imageSmoothingQuality = (['low', 'medium', 'high'] as const)[settings.aa] ?? 'high'
    bgG.clearRect(0, 0, 1280, 720); bgG.filter = 'blur(3px)'
    bgG.drawImage(src, (1280 - sw * k) / 2, (720 - sh * k) / 2, sw * k, sh * k); bgG.filter = 'none'
    bgSrc = src; bgAt = now
  }
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = (['low', 'medium', 'high'] as const)[settings.aa] ?? 'high'
  g.drawImage(bgCv, 0, 0, 1280, 720)
  g.fillStyle = `rgba(5,12,34,${1 - settings.bgBright / 100})`; g.fillRect(0, 0, 1280, 720) // 설정의 배경 밝기
}
// 채보도 음원도 없을 때 쓰는 데모 노트
const demoNotes = (): Note[] =>
  Array.from({ length: 48 }, (_, i): Note => ({ time: 1 + i * 0.4, lane: (i * 3 + (i >> 2)) % LANES, ...(i % 9 === 8 ? { duration: 0.8 } : {}) }))

export const Play = (sm: SceneManager): Scene => {
  const clock = new AudioClock()
  let data: PlayData, song: Song, ns: N[] = [], endTime = 1, dur = 1, sk = new ScoreKeeper(0)
  let fullNotes: Note[] = [], audioBuf: AudioBuffer | undefined, bestRec: Best | undefined // 전체 노트 · 음원 / 최고 기록(점수 차이 표시)
  let giveUpAt = -1e9 // 대결 중 Esc를 처음 누른 시각: 2초 안에 한 번 더 눌러야 기권한다
  let practice = false, ready = false, finished = false, paused = false, pSel = 0, token = 0
  // 체력이 다하면 DIE_S초 동안 노트 속도와 소리가 점점 느려지다가 결과 화면으로 넘어간다. dying = 시작한 시각(ms), dyT0 = 그때의 곡 시각
  const DIE_S = 1.6
  let dying = 0, dyT0 = 0, sentAt = 0
  const dieTime = (now: number) => { const x = Math.min((now - dying) / 1000, DIE_S); return dyT0 + x - (x * x) / (2 * DIE_S) } // 속도가 1에서 0으로 줄어드는 동안 흐른 시간의 합
  let speedAt = -1e9
  let spd = speedTable() // 변속 표 (노트 화면 위치 = posAt(spd, 시각))
  const posOf = (time: number) => posAt(spd, time)
  let resumeAt = 0 // 일시정지에서 계속을 누른 뒤 곡이 다시 흐르기 시작할 시각(performance.now). 그 전까지 3초 카운트다운
  let slowMs = 16.7, lowQ = false // 프레임 시간(ms)의 이동평균. 24ms를 넘으면(약 40fps 미만) 이 곡은 배경 블러를 끈다
  let chartOffset = 0 // 채보 자체의 오프셋(초). 설정에서 싱크 오프셋을 바꾸고 돌아오면 다시 합친다
  let dispHp = 100 // 체력바에 보이는 값 (실제 체력을 부드럽게 따라간다)
  let head = 0 // 처리가 끝난 앞쪽 노트는 건너뛰기 위한 시작 위치
  let flash = { j: 0, dt: 0, at: -1e9, gain: 0 } // gain: 그 판정으로 오른 점수
  const down = new Set<number>()
  const laneOf = (e: KeyboardEvent) => activeKeys().indexOf(e.code)

  // 칠 때 효과: 판정선에서 빛기둥·고리·별·불꽃이 터진다. 판정이 좋을수록 크고 밝다 (MISS는 없음)
  const fx: { lane: number; at: number; j: number }[] = []
  const judge = (j: number, dt = 0, lane = -1, at = -1) => {
    const s0 = sk.score; sk.add(j, at); flash = { j, dt, at: performance.now(), gain: sk.score - s0 }
    if (lane >= 0 && j !== MISS) { fx.push({ lane, at: performance.now(), j }); if (fx.length > 32) fx.shift() }
  }
  function drawFx(g: CanvasRenderingContext2D, t: number) {
    const lv = settings.fx
    if (!lv) return
    const now = performance.now(), base = noteColor(), gs = gearOf(settings.gearSkin, prof.v), style = FX_OF[gs.id] ?? 'burst', ar = rgbOf(gs.accent) // 이펙트 모양은 노트 스킨(기어 스킨)마다 다르다
    g.save(); g.globalCompositeOperation = 'lighter'
    for (const e of fx) {
      const k = (now - e.at) / 400
      if (k >= 1) continue
      const cx = FIELD_X + e.lane * LANE_W + LANE_W / 2, big = ([1, 0.85, 0.7, 0.55, 0.45][e.j] ?? 0.5) * (lv === 1 ? 0.6 : 1) * (LANE_W / 80) // 약: 60% 크기, 빛기둥·불꽃 없음
      const rgb = rgbOf(e.j === 0 ? lighten(isBlue(e.lane) ? base : '#ffffff', 0.45) : JUDGE_COLORS[e.j]), ease = 1 - (1 - k) * (1 - k)
      if (lv === 2) {
        const bh = 160 * big * (1 - k * 0.3), lg = g.createLinearGradient(0, JUDGE_Y, 0, JUDGE_Y - bh) // 빛기둥
        lg.addColorStop(0, `rgba(${rgb},${0.38 * big * (1 - k)})`); lg.addColorStop(1, `rgba(${rgb},0)`)
        g.fillStyle = lg; g.fillRect(cx - LANE_W / 2 + 6, JUDGE_Y - bh, LANE_W - 12, bh)
      }
      drawHit(g, style, cx, JUDGE_Y, k, big, rgb, ar, lv)
    }
    for (let i = head; i < ns.length && ns[i].time <= t; i++) { // 롱노트를 잡고 있는 동안은 판정선에서 계속 빛난다 (head 앞은 끝난 노트, t 뒤는 아직 안 온 노트)
      const n = ns[i]
      if (n.state !== 'hold') continue
      const cx = FIELD_X + n.lane * LANE_W + LANE_W / 2, r = (44 + 6 * Math.sin(now / 60)) * (LANE_W / 80), rgb = rgbOf(isBlue(n.lane) ? lighten(base, 0.4) : '#ffffff')
      const rg = g.createRadialGradient(cx, JUDGE_Y, 0, cx, JUDGE_Y, r)
      rg.addColorStop(0, `rgba(${rgb},.8)`); rg.addColorStop(1, `rgba(${rgb},0)`)
      g.fillStyle = rg; g.fillRect(cx - r, JUDGE_Y - r, r * 2, r * 2)
      g.fillStyle = 'rgba(255,255,255,.85)'; starPath(g, cx, JUDGE_Y, 14 + 5 * Math.sin(now / 45)); g.fill()
    }
    g.restore()
  }

  function press(lane: number, t: number) {
    const n = pickTarget(ns, head, lane, t) // 누른 시각에 가장 가까운 노트
    if (!n) return
    const dt = n.time - t // 양수 = 빠르게 누름(Fast)
    if (dt > HIT_WIN) return // 너무 이른 입력은 무시
    const j = judgeOf(dt)
    if (j === MISS) return // 하드·맥스에서 좁아진 판정 폭 밖의 입력은 무시 (노트는 남는다). 이미 지난 노트는 update()가 Miss 처리
    judge(j, dt, lane, n.time); sk.press(dt); sfx.hit()
    n.state = n.duration ? 'hold' : 'done'
  }

  // 잡고 있는 롱노트의 틱 중 지금까지 와야 할 것을 PERFECT로 올린다
  function dueTicks(n: N, t: number) {
    const due = Math.min(ticksOf(n.duration), Math.floor((t - n.time) / HOLD_TICK))
    while ((n.tk ?? 0) < due) { n.tk = (n.tk ?? 0) + 1; sk.add(0, -1, true) }
  }

  function release(lane: number, t: number) {
    const n = ns.find(n => n.lane === lane && n.state === 'hold')
    if (!n) return
    const dt = n.time + n.duration! - t
    dueTicks(n, t)
    for (let k = n.tk ?? 0; k < ticksOf(n.duration); k++) sk.add(dt > HIT_WIN ? MISS : 0, -1, true) // 일찍 떼면 남은 틱은 Miss (체력은 안 깎는다), 끝 판정 폭 안에서 떼면 PERFECT
    judge(dt > HIT_WIN ? MISS : judgeOf(dt), dt, lane, n.time + n.duration!) // 일찍 떼면 끝 판정 Miss
    n.state = 'done'
  }

  addEventListener('blur', () => { if (settings.autoPause && ready && !paused && !finished && !dying && !resumeAt && !data.vs) { paused = true; sk.pauses++; pSel = 0; down.clear(); clock.pause() } })

  function leave(name: string, d?: unknown) {
    token++; finished = true; clock.stop(); clock.resume(); dropVideo()
    sm.go(name, d)
  }
  const quit = () => leave('select')

  // 배경 영상: 소리는 AudioClock이 내므로 영상은 음소거하고 곡 시각에 맞춰 따라가게 한다
  let video: HTMLVideoElement | undefined
  function dropVideo() {
    if (!video) return
    video.pause(); URL.revokeObjectURL(video.src); video.removeAttribute('src'); video.load(); video = undefined
  }

  async function load() {
    const my = ++token
    let buf: AudioBuffer | undefined
    try {
      const raw = await window.api.readFile(song.dir, song.meta.audio)
      // decodeAudioData가 버퍼를 가져가므로 영상용 Blob을 먼저 만든다
      const v = settings.bg && song.meta.video === song.meta.audio ? document.createElement('video') : undefined
      if (v) { v.muted = true; v.src = URL.createObjectURL(new Blob([raw], { type: 'video/mp4' })); if (my === token) { video = v; bgSrc = undefined } else URL.revokeObjectURL(v.src) }
      buf = await clock.decode(raw)
    } catch { /* 음원 없음 */ }
    if (my !== token) return // 로딩 중 나갔음: 아래의 song·data는 이미 다음 곡의 것일 수 있다
    audioBuf = buf
    let chart: Chart | undefined
    if (data.vs && vs.role === 'guest') { // 손님: 방장이 보내는 채보로 친다 (두 사람이 똑같은 채보여야 공정하다)
      await waitFor(() => vs.chart, 15000)
      chart = vs.chart
      if (!chart) { if (my === token) leave(data.ladder ? 'ladder' : 'vs'); return }
    } else try { chart = JSON.parse(new TextDecoder().decode(await window.api.readFile(song.dir, chartFile(data.diff)))) } catch { /* 채보 없음 */ }
    if (my !== token) return
    if (!chart && buf) { // 채보가 없으면 음원에서 자동 생성해 저장
      chart = buildChart(buf, data.diff, song.meta.highlights, LANES)
      try { await window.api.writeFile(song.dir, chartFile(data.diff), JSON.stringify(chart)) } catch { /* 저장 실패해도 이번 플레이는 가능 */ }
    }
    if (my !== token) return // 로딩 중 나갔음
    if (data.vs && vs.role === 'host' && chart) send({ t: 'chart', chart })
    const from = data.from ?? (data.fromPct ? Math.floor((buf?.duration ?? 0) * data.fromPct) : undefined) // 연습: 곡의 몇 %부터
    practice = from !== undefined
    spd = speedTable(chart?.speeds)
    const rmode = data.vs ? 0 : Math.min(Math.max(settings.random | 0, 0), 3) // 랜덤 변형: 곡을 시작할 때 한 번 섞는다 (대결·래더는 끔)
    judgeMul.v = data.vs ? 1 : [1, 0.5, 0.25][settings.judgeMode] ?? 1 // 대결·래더는 모두 같은 판정으로
    { const cn = cleanChart(chart?.notes ?? demoNotes(), LANES).notes; fullNotes = rmode ? randomize(cn, LANES, rmode) : settings.mirror ? cn.map(n => ({ ...n, lane: LANES - 1 - n.lane })) : cn } // 랜덤이 미러보다 먼저 (둘 다 켜면 랜덤만)
    const notes = fullNotes.filter(n => from === undefined || n.time >= from + 0.5)
    bestRec = !data.vs && from === undefined ? getBest(song.dir, data.diff) : undefined // 점수 차이는 내 최고 기록과 비교
    ns = notes.map(n => ({ ...n, state: 'wait' as const })).sort((a, b) => a.time - b.time)
    head = 0
    sk = new ScoreKeeper(ns.reduce((s, n) => s + judgeCount(n), 0))
    sk.opt = { r: rmode as 0 | 1 | 2 | 3, m: !rmode && settings.mirror ? 1 : 0, f: settings.fade === 1 || settings.fade === 2 ? settings.fade : 0 }
    endTime = Math.max(...ns.map(n => n.time + (n.duration ?? 0)), (from ?? 0) + 1) + 2
    dur = buf?.duration ?? endTime
    chartOffset = chart?.offset ?? 0
    clock.offset = chartOffset + settings.offset / 1000
    clock.volume = settings.volume * settings.musicVol // 곡 음량은 전체 볼륨에 곡 음량을 곱한다
    if (video) await waitFor(() => (video?.readyState ?? 4) >= 2, 4000) // 배경 영상의 첫 장면이 뜰 때까지 로딩 화면을 유지한다 (필드가 먼저 나오고 배경이 뒤늦게 켜지지 않게)
    if (my !== token) return
    if (data.vs) { // 둘 다 준비될 때까지 기다렸다가 같이 출발
      send({ t: 'ready' })
      if (!(await waitFor(() => vs.peerReady, 20000)) || my !== token) { if (my === token) leave(data.ladder ? 'ladder' : 'vs'); return }
    }
    if (buf) clock.play(buf, 2, from ?? 0); else clock.start(2, from ?? 0)
    if (!data.vs && from === undefined) startPlay(song.dir, data.diff, LANES) // 랭킹 점수는 시작 기록이 있어야 받는다 (연습 구간 재생은 기록하지 않는다)
    ready = true
  }

  return {
    enter(d) {
      if ((d as { resume?: boolean }).resume && ready) { // 일시정지에서 설정을 열었다가 돌아옴: 곡은 그대로 두고 바뀐 설정만 다시 적용한다
        FIELD_X = fieldX(settings.align); CX = FIELD_X + LANES * LANE_W / 2
        laneGlow = undefined; clock.offset = chartOffset + settings.offset / 1000; clock.volume = settings.volume * settings.musicVol
        return
      }
      data = d as PlayData; song = data.song
      LANES = data.keys ?? settings.keyMode; LANE_W = LANES === 6 ? 64 : 80
      FIELD_X = fieldX(settings.align); CX = FIELD_X + LANES * LANE_W / 2
      down.clear(); fx.length = 0; slowMs = 16.7; lowQ = false; resumeAt = 0; dispHp = 100; laneGlow = undefined; ready = false; finished = false; paused = false; pSel = 0; flash.at = -1e9; dying = 0
      clock.stop(); clock.resume(); dropVideo()
      void load()
    },
    update(dt) {
      if (ready && !paused && !resumeAt && !finished && settings.bg && dt < 0.25) { slowMs += (dt * 1000 - slowMs) * 0.05; if (slowMs > slowLimit(24)) lowQ = true } // 큰 dt(창 전환·멈춤)는 느린 컴퓨터 탓이 아니므로 제외
      if (video && ready) {
        const t = clock.songTime
        if (paused || resumeAt || t < 0) video.pause()
        else if (dying) video.playbackRate = Math.max(1 - (performance.now() - dying) / 1000 / DIE_S, 0.0625) // 영상도 같이 느려진다
        else {
          if (video.paused) void video.play().catch(() => {})
          if (Math.abs(video.currentTime - t) > 0.2) video.currentTime = t // 어긋나면 곡 시각으로 되감기/건너뛰기
        }
      }
      if (resumeAt && performance.now() >= resumeAt) {
        resumeAt = 0; clock.resume()
        for (const n of ns) if (n.state === 'hold' && !down.has(n.lane)) release(n.lane, clock.songTime - settings.judgeOffset / 1000) // 멈춘 동안 손을 뗀 롱노트는 뗀 것으로 친다
      }
      if (!ready || paused || resumeAt || finished) return
      if (dying) { // 느려지는 중: 판정은 멈추고, 끝나면 결과로
        if (performance.now() - dying > (DIE_S + 0.4) * 1000) { finished = true; clock.stop(); dropVideo(); sm.go(data.vs ? 'vsresult' : 'result', { song, diff: data.diff, sk, failed: true, keys: LANES, practice, fromPct: data.fromPct }) }
        return
      }
      if (data.vs) { // 점수를 상대에게 알린다 (0.15초마다). 상대가 나가 버리면 지금까지의 결과로 끝낸다
        if (vs.closed) { finished = true; clock.stop(); dropVideo(); sm.go('vsresult', { song, diff: data.diff, sk, failed: sk.failed, keys: LANES }); return }
        if (performance.now() - sentAt > 150) { sentAt = performance.now(); send({ t: 'score', s: sk.score, c: sk.combo, hp: sk.hp, a: sk.accuracy }) }
      }
      const t = clock.songTime
      while (head < ns.length && ns[head].state === 'done') head++
      for (let i = head; i < ns.length; i++) {
        const n = ns[i]
        if (n.time - t > 1) break // 아직 1초 넘게 남은 노트부터는 판정할 게 없다
        if (n.state === 'wait' && t - n.time > HIT_WIN) {
          judge(MISS, 0, -1, n.time); if (n.duration) { for (let k = 0; k < ticksOf(n.duration); k++) sk.add(MISS, -1, true); judge(MISS, 0, -1, n.time + n.duration) } // 롱노트는 시작을 놓치면 틱·끝도 Miss
          n.state = 'done'
        } else if (n.state === 'hold') {
          dueTicks(n, t)
          if (t >= n.time + n.duration!) { judge(0, 0, n.lane, n.time + n.duration!); n.state = 'done' } // 끝까지 유지하면 떼지 않아도 끝 판정 Perfect
        }
      }
      if (sk.failed) { dying = performance.now(); dyT0 = t; down.clear(); clock.slowStop(DIE_S); return }
      if (t > endTime) {
        finished = true; clock.stop(); dropVideo()
        sm.go(data.vs ? 'vsresult' : 'result', { song, diff: data.diff, sk, keys: LANES, practice, fromPct: data.fromPct })
      }
    },
    render(g) {
      if (!ready) {
        drawLoading(g, song, undefined, data.vs ? (performance.now() - giveUpAt < 2000 ? 'Esc를 한 번 더 누르면 나갑니다' : '상대를 기다리는 중…') : undefined, `${LANES}K · ${diffName(data.diff)}`)
        return
      }
      const t = dying ? dieTime(performance.now()) : clock.songTime, speed = settings.scroll * BASE_PX
      g.fillStyle = '#02050d'; g.fillRect(0, 0, 1280, 720) // 바닥을 먼저 칠한다: 배경 영상이 아직 첫 장면을 못 그렸을 때 앞 화면(로딩)이 비쳐 보이지 않게
      if (!settings.bg) drawBg(g) // 배경 끄기: 곡 영상·표지 없이 하늘 배경만
      else if (video && video.readyState >= 2 && video.videoWidth) (!lowQ && !!settings.bgBlur) ? blurredCached(g, video, video.videoWidth, video.videoHeight, true) : blurred(g, video, video.videoWidth, video.videoHeight, false)
      else { const a = artOf(song); if (a) (!lowQ && !!settings.bgBlur) ? blurredCached(g, a.bg, 1280, 720, false) : blurred(g, a.bg, 1280, 720, false); else drawBg(g) }
      // 레인: 위는 투명하게 밝아지고 아래로 짙어지는 유리 띠 + 시안→보라 경계선. 그라데이션은 처음에 한 번만 만든다
      const fw = LANES * LANE_W
      if (!laneGlow) {
        laneGlow = { o: g.createLinearGradient(0, JUDGE_Y - beamLen(), 0, JUDGE_Y), i: g.createLinearGradient(0, JUDGE_Y - beamLen(), 0, JUDGE_Y) }
        laneGlow.o.addColorStop(0, `rgba(${rgbOf(noteColor())},0)`); laneGlow.o.addColorStop(1, `rgba(${rgbOf(noteColor())},.55)`)
        laneGlow.i.addColorStop(0, 'rgba(255,255,255,0)'); laneGlow.i.addColorStop(1, 'rgba(255,255,255,.4)')
        fieldGr = g.createLinearGradient(0, 0, 0, 720); const pa = settings.panelA / 100; fieldGr.addColorStop(0, `rgba(6,16,38,${pa * 0.8})`); fieldGr.addColorStop(0.7, `rgba(6,12,30,${pa})`); fieldGr.addColorStop(1, `rgba(6,11,28,${Math.min(pa + 0.08, 1)})`)
        edgeGr = g.createLinearGradient(0, 0, 0, 720); edgeGr.addColorStop(0, 'rgba(255,255,255,.1)'); edgeGr.addColorStop(0.7, 'rgba(255,255,255,.85)'); edgeGr.addColorStop(1, 'rgba(170,220,255,.95)')
       
      }
      const diffCol = ({ easy: '#2ecc71', normal: '#f1c40f', hard: '#e74c3c', stella: '#a855f7' } as Record<string, string>)[data.diff] ?? CYAN
      const age0 = performance.now() - flash.at, lit = { hit: flash.j !== MISS && flash.j <= 2 ? Math.max(0, 1 - age0 / 220) : 0, miss: flash.j === MISS ? Math.max(0, 1 - age0 / 300) : 0, combo: sk.combo >= 200 ? 3 : sk.combo >= 100 ? 2 : sk.combo >= 30 ? 1 : 0 } // 램프를 켜는 값
      const gs = gearOf(settings.gearSkin, prof.v)
      drawGearBack(g, FIELD_X, fw, JUDGE_Y, settings.panelA / 100, lit, gs)
      g.save(); g.font = `900 30px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.06)'; g.textAlign = 'center'
      for (const [sx, dir] of [[FIELD_X + 20, -1], [FIELD_X + fw - 20, 1]] as const) { g.save(); g.translate(sx, 340); g.rotate(dir * Math.PI / 2); g.fillText('C O M B O   X ' + sk.mult.toFixed(2), 0, 10); g.restore() }
      g.restore()
      g.fillStyle = 'rgba(255,255,255,.07)'
      for (let l = 1; l < LANES; l++) g.fillRect(FIELD_X + l * LANE_W, 0, 1, 720)
      if (beamLen()) down.forEach(l => { g.fillStyle = laneGlow![isBlue(l) ? 'o' : 'i']; g.fillRect(FIELD_X + l * LANE_W, JUDGE_Y - beamLen(), LANE_W, beamLen()) })
      g.globalAlpha = 0.35; g.fillStyle = gs.accent; g.fillRect(FIELD_X - 4, JUDGE_Y - 9, fw + 8, 18); g.globalAlpha = 1 // 판정선 번짐: 스킨 포인트 색
      g.fillStyle = lighten(gs.accent, 0.55); g.fillRect(FIELD_X - 4, JUDGE_Y - 2, fw + 8, 4)
      // HUD 요소는 설정에 따라 노트 앞(1)이나 뒤(2)에 그린다 (0은 끔)
      const drawRate = () => {
      if (sk.counts.some(n => n)) { // 디맥: 판정 글자 바로 위에 작은 RATE 글자와 정확도
        g.textAlign = 'right'; g.font = `700 11px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.6)'; g.fillText('RATE', FIELD_X + fw / 2 - 6, JUDGE_Y - 134)
        g.textAlign = 'left'; g.font = `700 15px ${FONT}`; g.fillStyle = sk.accuracy >= 100 ? '#ffe27a' : '#fff'; g.fillText(`${sk.accuracy.toFixed(2)}%`, FIELD_X + fw / 2 + 2, JUDGE_Y - 133)
      }
      }
      const drawCombo = () => {
        g.textAlign = 'center'; g.save(); g.translate(0, settings.hudY + (settings.comboY ?? 0))
      if (sk.combo > 1) {
        // 콤보 숫자 색과 글자로 지금 올 퍼펙트(금색)·풀 콤보(하늘색)가 가능한지 알린다 (색만으로 전하지 않는다)
        const ap = sk.counts.slice(1).every(c => c === 0), fc = sk.counts[MISS] === 0
        const pop = 1 + 0.18 * Math.max(0, 1 - (performance.now() - flash.at) / 120) // 칠 때마다 살짝 커졌다 돌아온다
        // 디맥: 필드 위쪽에 아주 큰 반투명 콤보 숫자, 그 아래 금색 큰 배율 글자
        g.save(); g.translate(CX, 214); g.scale(pop, pop)
        g.globalAlpha = 0.4; g.font = `900 66px ${FONT}`; g.lineJoin = 'round'; g.lineWidth = 6; g.strokeStyle = 'rgba(2,5,12,.9)'; g.strokeText(String(sk.combo), 0, 0)
        const cg = g.createLinearGradient(0, -90, 0, 6); if (ap) { cg.addColorStop(0, '#fff6c2'); cg.addColorStop(1, '#ffb52e') } else if (fc) { cg.addColorStop(0, '#f2fcff'); cg.addColorStop(1, '#8fdcff') } else { cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#c4cbd8') }
        g.fillStyle = cg; g.fillText(String(sk.combo), 0, 0); g.globalAlpha = 1; g.restore()
        g.font = `800 15px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.9)'; g.globalAlpha = 0.6; g.fillText(ap ? 'ALL PERFECT' : fc ? 'FULL COMBO' : 'COMBO', CX, 150); g.globalAlpha = 1 // 필드 위쪽에 작은 COMBO 글자와 흐린 숫자 (디맥)
      } // 배율(x1.00) 큰 글자는 시야를 가려 뺐다: 배율은 옆 기어의 COMBO 칩에 남아 있다
        g.restore(); g.textAlign = 'left'
      }
      const drawJudge = () => {
        g.textAlign = 'center'; g.save(); g.translate(0, settings.hudY + (settings.judgeY ?? 0))
      const age = performance.now() - flash.at
      if (age < 380) { // 판정 글자: 정확도(%) 글자(y484) 위에 겹치지 않게 그보다 60px 위에 짧게 떴다 사라진다
        g.globalAlpha = 0.75 * (1 - age / 380) // 디맥: 필드 폭의 6할쯤 되는 큰 글자를 반투명하게
        const jn = flash.j === 0 && Math.abs(flash.dt) <= MAX_WIN * sk.mul ? 'MAX' : JUDGES[flash.j].name // PERFECT 중 ±25ms 이내는 MAX
        const pct = `${Math.round(JUDGES[flash.j].weight * 100)}%` // 판정명 뒤에 정확도 반영 비율
        g.font = `900 36px ${FONT}`; const nw = g.measureText(jn).width; const pw = nw + 8 + g.measureText(pct).width; g.textAlign = 'left' // 디맥: MAX 100% 처럼 이름과 %가 같은 크기
        g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = 'rgba(4,9,24,.85)'; g.strokeText(jn, CX - pw / 2, 438)
        if (flash.j === 0) { const gg = g.createLinearGradient(0, 412, 0, 442); gg.addColorStop(0, '#fff6c2'); gg.addColorStop(0.55, '#ffd04a'); gg.addColorStop(1, '#d98a00'); g.fillStyle = gg } else g.fillStyle = JUDGE_COLORS[flash.j] // PERFECT는 금색
        g.fillText(jn, CX - pw / 2, 438)
        g.strokeText(pct, CX - pw / 2 + nw + 8, 438); g.fillText(pct, CX - pw / 2 + nw + 8, 438); g.textAlign = 'center'
        if (flash.gain > 0) { g.font = `700 13px ${FONT}`; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(`+${flash.gain}`, CX, 410) } // 디맥: 판정 글자 위에 그 노트로 오른 점수
        if (settings.fastSlow && flash.j !== MISS && flash.j !== 0) {
          g.font = `700 18px ${FONT}`; g.fillStyle = flash.dt > 0 ? CYAN : AMBER
          g.fillText(flash.dt > 0 ? 'FAST' : 'SLOW', CX, 462)
        }
        g.globalAlpha = 1
      }
        g.restore(); g.textAlign = 'left'
      }
      if (settings.hudRate === 2) drawRate()
      if (settings.hudCombo === 2) drawCombo()
      if (settings.hudJudge === 2) drawJudge()
      const curPos = posOf(t)
      for (let i = head; i < ns.length; i++) {
        const n = ns[i]
        if (n.state === 'done') continue
        const holding = n.state === 'hold'
        const y = holding ? JUDGE_Y : JUDGE_Y - (posOf(n.time) - curPos) * speed
        if (y < -40) break // 시간 순 정렬이라 여기서부터는 전부 화면 위쪽 밖
        if (!holding && y > JUDGE_Y + 14) continue // 판정선을 넘어가면 사라진다
        const sc = LANE_W / 80, x = FIELD_X + n.lane * LANE_W + 4 * sc
        const len = n.duration ? (posOf(n.time + n.duration) - (holding ? curPos : posOf(n.time))) * speed : 0
        if (y - len > 740) continue
        if (len > 0) { g.fillStyle = isBlue(n.lane) ? `rgba(${rgbOf(gs.id === 'steel' ? noteColor() : gs.accent)},.55)` : 'rgba(255,255,255,.4)'; g.fillRect(x + 14 * sc, y - len, LANE_W - 36 * sc, len) }
        const fr = holding || !settings.fade ? 1 : settings.fade === 1 ? Math.min(Math.max((y / JUDGE_Y - 0.4) / 0.2, 0), 1) : Math.min(Math.max(1 - (y / JUDGE_Y - 0.45) / 0.25, 0), 1) // 페이드: IN은 위쪽, OUT은 판정선 쪽을 가린다
        if (fr <= 0) continue
        g.globalAlpha = fr
        g.drawImage(noteSprite(isBlue(n.lane), g.getTransform().a * Math.max(sc, 1)), x - 10 * sc, y - 22, 92 * sc, 44)
        g.globalAlpha = 1
      }
      drawConsoleBack(g, FIELD_X, fw, JUDGE_Y, diffCol, !!settings.char, gs)
      drawFx(g, t)
      activeKeys().slice(0, LANES).forEach((k, i) => {
        const on = down.has(i), blue = isBlue(i), x = FIELD_X + i * LANE_W + 4, w = LANE_W - 8, y = JUDGE_Y + 32 + (on ? 2 : 0), h = 60 - (on ? 2 : 0) // 디맥 키처럼 반듯한 네모 건반: 누르면 가라앉으며 빛난다
        if (on) { const kx = x + w / 2, ky = y + h / 2, rg2 = g.createRadialGradient(kx, ky, 4, kx, ky, w * 1.1); rg2.addColorStop(0, `rgba(${rgbOf(gs.accent)},.55)`); rg2.addColorStop(1, `rgba(${rgbOf(gs.accent)},0)`); g.fillStyle = rg2; g.fillRect(kx - w * 1.1, ky - w * 1.1, w * 2.2, w * 2.2) } // 누른 건반 둘레에 포인트 색 번짐
        const ka = keyArt(gs.id); if (ka) { ka(g, x, y, w, h, on, blue, keyLabel(k), gs, noteColor()); return } // 스틸이 아니면 건반 모양도 스킨이 그린다
        // 디맥 RESPECT V 기본 기어처럼 다이아몬드 모양 키: 평소엔 어두운 청록 테두리, 누르면 안이 켜진다
        const cx = x + w / 2, cy = y + h / 2 + 2, r = Math.min(w, h) / 2 + 8, col = blue ? noteColor() : '#ffffff'
        const dia = () => { g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath() }
        const kg = g.createLinearGradient(0, cy - r, 0, cy + r); kg.addColorStop(0, on ? lighten(col, 0.6) : '#0c3a46'); kg.addColorStop(1, on ? col : '#04161c')
        if (on) glow(g, col, 24, () => { dia(); g.fillStyle = kg; g.fill() }); else { dia(); g.fillStyle = kg; g.fill() }
        dia(); g.strokeStyle = on ? '#fff' : gs.accent; g.lineWidth = 2.5; g.stroke()
        g.save(); g.translate(cx, cy); g.scale(0.62, 0.62); g.translate(-cx, -cy); dia(); g.strokeStyle = on ? 'rgba(255,255,255,.7)' : 'rgba(80,240,220,.35)'; g.lineWidth = 2; g.stroke(); g.restore()
        g.font = `900 ${keyLabel(k).length > 2 ? 12 : 18}px ${FONT}`; g.fillStyle = on ? '#061224' : gs.accent; g.textAlign = 'center'
        g.fillText(keyLabel(k), cx, cy + 6)
      })
      drawConsoleFront(g, FIELD_X, fw, JUDGE_Y, { score: sk.score, scroll: settings.scroll, mult: sk.mult, hp: sk.hp, hpLow: sk.hp <= 25, acc: sk.accuracy }, gs)
      if (settings.hudRate === 1) drawRate()
      g.textAlign = 'left'
      // 체력 게이지: 기어 양옆 틀 안의 세로 막대 두 줄. 가득 → 하늘색, 절반 아래 → 금색, 25% 아래 → 깜빡이는 빨강
      dispHp += (sk.hp - dispHp) * 0.2
      const hy = 90, hh = JUDGE_Y - hy, fillH = (hh * dispHp) / 100
      for (const gx of [FIELD_X - 21, FIELD_X + fw + 13]) {
        g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(gx, hy, 8, hh)
        g.fillStyle = dispHp > 50 ? gs.accent : dispHp > 25 ? AMBER : (Math.floor(performance.now() / 160) % 2 ? '#ff5a6e' : '#ff9aa6')
        g.fillRect(gx, hy + hh - fillH, 8, fillH)
        g.fillStyle = 'rgba(4,9,24,.9)'; for (const q of [0.25, 0.5, 0.75]) g.fillRect(gx, hy + hh * q, 8, 1.5) // 눈금
      }
      g.fillStyle = AMBER; g.fillRect(0, 0, 1280 * Math.min(Math.max(t / endTime, 0), 1), 5)
      // 점수 카드: 곡 정보 카드와 같은 모양. 필드가 오른쪽이면 왼쪽 끝으로 옮긴다
      const qx = settings.align !== 2 ? 1280 - 24 - 300 : 24, qy = 24, qi = 260
      g.save(); g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 8 // 상자 없이 영상 위에 바로 (디맥)
      slant(g, qx + 20, qy, 80, 20, 8); g.fillStyle = 'rgba(120,128,150,.75)'; g.fill(); g.font = `800 12px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText('SCORE', qx + 36, qy + 15)
      g.font = `300 60px ${FONT}`; g.fillStyle = '#fff'; g.fillText(String(sk.score).padStart(7, '0'), qx + 18, qy + 82)
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(qx + 20, qy + 94, qi, 2); g.fillStyle = AMBER; g.fillRect(qx + 20, qy + 94, qi * Math.min(sk.accuracy / 100, 1), 2)
      g.font = `600 13px ${FONT}`; g.fillStyle = ICE; g.fillText('ACCURACY', qx + 20, qy + 118)
      g.textAlign = 'right'; g.fillText(sk.counts.some(n => n) ? `${sk.accuracy.toFixed(2)}%` : '--.--%', qx + 20 + qi, qy + 118); g.restore()
      if (bestRec && settings.hudGap) { // 내 최고 기록과의 점수 차이: 같은 진행도(판정 수 기준)에서 최고 기록을 쳤을 때의 점수와 비교
        const judged = sk.counts.reduce((a, b) => a + b, 0), pc = bestRec.pace
        g.font = `700 14px ${FONT}`; g.textAlign = 'left'; g.fillStyle = ICE; g.fillText(`BEST ${bestRec.score.toLocaleString()}`, qx + 20, qy + 152)
        if (pc?.length && sk.total > 0 && judged > 0) {
          const q = (judged / sk.total) * 20, i = Math.min(Math.floor(q), 19), lo = i ? pc[i - 1] ?? 0 : 0, hi = pc[i] ?? pc[pc.length - 1] ?? lo, d = sk.score - Math.round(lo + (hi - lo) * (q - i))
          g.textAlign = 'right'; g.fillStyle = d >= 0 ? AMBER : '#ff8a9a'; g.fillText(`${d >= 0 ? '+' : '-'}${Math.abs(d).toLocaleString()}`, qx + 20 + qi, qy + 152); g.textAlign = 'left'
        }
      }
      if (data.vs) { // 상대 카드: 점수·점수 차이·체력
        const ry = qy + 144, p = vs.peer, diff = sk.score - p.s
        card(g, qx, ry, 300, 112, `RIVAL  ·  ${vs.peerNick || 'PLAYER'}`)
        g.textAlign = 'left'; g.font = `800 38px ${FONT}`; g.fillStyle = '#fff'; g.fillText(String(p.s).padStart(7, '0'), qx + 20, ry + 72)
        g.textAlign = 'right'; g.font = `800 15px ${FONT}`; g.fillStyle = diff >= 0 ? AMBER : '#ff8a9a'; g.fillText(`${diff >= 0 ? '+' : '-'}${Math.abs(diff).toLocaleString()}`, qx + 20 + qi, ry + 30)
        g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.roundRect(qx + 20, ry + 88, qi, 4, 2); g.fill()
        g.fillStyle = p.hp > 50 ? CYAN : p.hp > 25 ? AMBER : '#ff5a6e'; g.beginPath(); g.roundRect(qx + 20, ry + 88, Math.max(qi * p.hp / 100, 0), 4, 2); g.fill()
        const gx = qx + 20, gy = ry + 99, hw = qi / 2, lead = Math.tanh(diff / 40000) * hw // 점수 차 게이지: 가운데가 동점, 오른쪽 금색이 내가 앞, 왼쪽 붉은색이 뒤 (4만 점 차에서 76%)
        g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(gx, gy, qi, 6)
        g.fillStyle = diff >= 0 ? AMBER : '#ff8a9a'; g.fillRect(lead >= 0 ? gx + hw : gx + hw + lead, gy, Math.abs(lead), 6)
        g.fillStyle = '#fff'; g.fillRect(gx + hw - 1, gy - 2, 2, 10)
        g.textAlign = 'left'
      }
      g.textAlign = 'center'
      if (settings.hudCombo === 1) drawCombo()
      if (settings.hudJudge === 1) drawJudge()
      g.textAlign = 'left'
      // 곡 정보 카드: 필드와 안 겹치는 빈 쪽에 둔다 (가운데=왼쪽 끝, 왼쪽 필드=필드 오른쪽, 오른쪽 필드=점수 카드 옆)
      const px = [FIELD_X + fw + 100, 24, 380][settings.align] ?? 24, pw = [400, 320, 340][settings.align] ?? 400, py = 24, iw = pw - 40
      g.save(); g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 8 // 상자 없이 영상 위에 바로
      const tag = `${data.vs ? 'VERSUS' : practice ? 'PRACTICE · 기록 안 됨' : `${LANES}B TUNES`}  ·  ${diffName(data.diff)}`
      g.font = `800 12px ${FONT}`; slant(g, px + 4, py, g.measureText(tag).width + 28, 20, 8); g.fillStyle = 'rgba(120,128,150,.75)'; g.fill(); g.fillStyle = '#fff'; g.fillText(tag, px + 18, py + 15)
      const line = song.meta.title
      g.font = `300 30px ${FONT}`; g.fillStyle = '#fff'
      const tw = g.measureText(line).width
      g.save(); g.beginPath(); g.rect(px + 4, py + 28, pw, 44); g.clip() // 긴 곡명은 옆으로 흘러간다
      if (tw <= pw) g.fillText(line, px + 4, py + 62)
      else { const o = (performance.now() / 1000 * 45) % (tw + 60); g.fillText(line, px + 4 - o, py + 62); g.fillText(line, px + 4 - o + tw + 60, py + 62) }
      g.restore()
      const cur = Math.min(Math.max(t, 0), dur)
      g.font = `700 15px ${FONT}`; g.fillStyle = '#e8f1ff'; g.fillText(fit(g, song.meta.artist, pw - 110), px + 4, py + 88)
      g.font = `600 13px ${FONT}`; g.fillStyle = ICE; g.textAlign = 'right'; g.fillText(`${mmss(cur)} / ${mmss(dur)}`, px + pw, py + 88); g.textAlign = 'left'
      g.restore()
      const hx = px
      g.font = `16px ${FONT}`; g.fillStyle = `rgba(255,255,255,${t < 10 ? 0.85 : 0.35})`; g.fillText(data.vs ? 'Esc 두 번 기권   ↑↓ 속도' : 'Esc 일시정지   F5 다시   ↑↓ 속도', hx, 700)
      if (data.vs && performance.now() - giveUpAt < 2000) { g.font = `800 24px ${FONT}`; g.fillStyle = '#ff8a8a'; g.textAlign = 'center'; g.fillText('Esc를 한 번 더 누르면 기권합니다', CX, 330); g.textAlign = 'left' }
      if (performance.now() - speedAt < 1200) { // 속도를 바꾼 직후에만 잠깐 표시
        g.font = `800 22px ${FONT}`; g.fillStyle = AMBER; g.textAlign = 'center'
        g.fillText(`속도 ${settings.scroll.toFixed(1)}`, CX, 330); g.textAlign = 'left'
      }

      if (dying) { // 실패 연출: 붉게 물들며 FAILED
        const k = Math.min((performance.now() - dying) / 1000 / DIE_S, 1)
        g.fillStyle = `rgba(120,10,30,${0.45 * k})`; g.fillRect(0, 0, 1280, 720)
        g.globalAlpha = k; g.font = `900 56px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'
        glow(g, 'rgba(255,90,110,.8)', 24, () => g.fillText('FAILED', CX, 330)); g.textAlign = 'left'; g.globalAlpha = 1
      }
      if (resumeAt) {
        const left = Math.ceil((resumeAt - performance.now()) / 1000)
        g.fillStyle = 'rgba(5,12,34,.45)'; g.fillRect(0, 0, 1280, 720)
        g.font = `900 140px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; glow(g, 'rgba(122,216,255,.8)', 30, () => g.fillText(String(Math.max(left, 1)), CX, 400))
        g.font = `700 18px ${FONT}`; g.fillStyle = ICE; g.fillText('곧 다시 시작합니다', CX, 450); g.textAlign = 'left'
      }
      if (paused) {
        // 디맥 일시정지: 어둡게 가린 화면 위에 얇은 큰 PAUSE 글자, 아래에 납작한 메뉴 막대 (고른 것은 노랑→분홍 막대에 검은 굵은 글자)
        g.fillStyle = 'rgba(2,4,12,.72)'; g.fillRect(0, 0, 1280, 720)
        g.font = `300 72px ${FONT}`; g.textAlign = 'center'
        const pg = g.createLinearGradient(0, 130, 0, 250); pg.addColorStop(0, '#ff9a3c'); pg.addColorStop(1, '#ffd45e'); g.fillStyle = pg
        g.fillText('PAUSE', CX, 230)
        PAUSE_ITEMS.forEach((p, i) => {
          const y = 270 + i * 60, bx = CX - 150, on = i === pSel, k = ease('pause' + i, on)
          hit(bx, y, 300, 52, () => { pSel = i; pressKey('Enter') }, () => { pSel = i }) // 올리면 고르고, 누르면 실행
          g.fillStyle = 'rgba(8,12,28,.8)'; g.fillRect(bx, y, 300, 52)
          if (k > 0.01) { const og = g.createLinearGradient(bx, 0, bx + 300, 0); og.addColorStop(0, '#ffd23a'); og.addColorStop(1, '#ff8fa6'); g.save(); g.globalAlpha = k; g.fillStyle = og; g.fillRect(bx, y, 300, 52); g.restore() }
          g.font = `800 22px ${FONT}`; g.fillStyle = k > 0.5 ? '#12131a' : '#fff'; g.fillText(p, CX, y + 34)
        })
        g.textAlign = 'left'
      }
    },
    keydown(e) {
      if (!ready) {
        if (e.key !== 'Escape') return
        if (!data.vs) quit()
        else if (performance.now() - giveUpAt < 2000) { closeVersus(); leave('title') } // 대결·래더 로딩 중: 연결을 끊고 나간다 (실수로 지지 않게 두 번)
        else giveUpAt = performance.now()
        return
      }
      if (paused) {
        if (e.key === 'ArrowDown') pSel = (pSel + 1) % PAUSE_ITEMS.length
        else if (e.key === 'ArrowUp') pSel = (pSel + PAUSE_ITEMS.length - 1) % PAUSE_ITEMS.length
        else if (e.key === 'Escape' || (e.key === 'Enter' && pSel === 0)) { paused = false; resumeAt = performance.now() + settings.resumeSec * 1000 } // 곡은 멈춘 채 설정한 초만큼 센 뒤 재개 (기본 3초)
        else if (e.key === 'Enter') {
          if (pSel === 1) { clock.resume(); sm.go('play', data) }
          else if (pSel === 2) sm.go('settings', { back: 'play', backData: { ...data, resume: true } }) // 곡은 멈춘 채로 설정을 연다
          else quit()
        }
        return
      }
      if (dying) return // 실패 연출 중에는 일시정지 불가
      if (e.key === 'F5' && !data.vs) { e.preventDefault(); sm.go('play', data); return } // 빠른 재시작: 일시정지 메뉴를 거치지 않고 처음부터 (대결·래더는 제외)
      if (data.vs && e.key === 'Escape') { if (performance.now() - giveUpAt < 2000) sk.hp = 0; else giveUpAt = performance.now(); return } // 대결 중에는 멈출 수 없다: Esc를 두 번 누르면 기권(실패 처리)
      if (e.key === 'Escape') { paused = true; sk.pauses++; resumeAt = 0; pSel = 0; down.clear(); clock.pause(); return }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { // 플레이 중 스크롤 속도 조절: 한 번에 0.1, 꾹 누르면 이어서 바뀐다 (디맥과 같은 단위)
        settings.scroll = Math.min(Math.max(Math.round((settings.scroll + (e.key === 'ArrowUp' ? 0.1 : -0.1)) * 10) / 10, 1), 20)
        saveSettings(); speedAt = performance.now(); return
      }
      const l = laneOf(e)
      if (l >= 0 && l < LANES && !e.repeat) { down.add(l); if (!finished && !resumeAt && !dying) press(l, clock.timeAt(e.timeStamp) - settings.judgeOffset / 1000) }
    },
    keyup(e) {
      const l = laneOf(e)
      if (l < 0 || l >= LANES) return
      down.delete(l)
      if (ready && !paused && !resumeAt && !finished && !dying) release(l, clock.timeAt(e.timeStamp) - settings.judgeOffset / 1000)
    }
  }
}
