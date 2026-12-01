import { loop, frameSummary } from '../core/GameLoop'
import { drawGraph } from '../render/statsHud'
import type { Scene, SceneManager } from '../core/SceneManager'
import { FONT, CYAN, ICE, NAVY, NOTE_COLORS, accentFill, card, chevron, chip, drawBg, fit, glow, header, hit, icon, optRow, pill, press, segBar, slant, ease, overRect } from '../render/theme'
import { settings, saveSettings, keyLabel } from '../data/Storage'
import { CVD_NAMES, applyCvd } from '../render/cvd'
import { prof } from '../data/Profile'
import { skinSprite } from '../game/noteSkins'
import { GEAR_SKINS, gearOf } from '../render/gear'

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
const ALIGNS = ['왼쪽', '가운데', '오른쪽']
const HUD_MODES = ['꺼짐', '노트 앞', '노트 뒤'] // HUD 글자를 노트 위에 그릴지(앞), 노트 아래에 그릴지(뒤)
const off = (v = 0) => `${v > 0 ? '+' : ''}${v}`
const FX = ['끔', '약', '보통']
const HITS = FX
const SCREENS = ['창모드', '전체화면 창모드', '전체화면']
// 창모드 해상도 목록: Rust의 WIN_RES와 같은 순서 [가로, 세로, 비율]
const RES_LIST: [number, number, string][] = [[1280, 720, '16:9'], [1600, 900, '16:9'], [1920, 1080, '16:9'], [2560, 1440, '16:9'], [1280, 800, '16:10'], [1680, 1050, '16:10'], [1920, 1200, '16:10'], [1024, 768, '4:3'], [1280, 960, '4:3'], [1600, 1200, '4:3'], [2560, 1080, '21:9'], [3440, 1440, '21:9']]
const S = settings as unknown as Record<string, number>
const vsyncAtLaunch = settings.vsync // 수직 동기화는 다시 켜야 적용되므로, 켤 때의 값과 달라졌는지 본다
let MONS: string[] = [] // 연결된 모니터 이름들 (앱에서만 얻는다)
const refreshMons = () => { void window.api?.monitors?.().then(v => { MONS = v }).catch(() => {}) }
refreshMons()
// 상황별 FPS 제한 한 줄: 값은 '꺼짐' 또는 'N FPS'. ←→로 자주 쓰는 값을 고르고 Enter로 숫자를 직접 쓴다. 켜 둔 것 중 지금 해당하는 가장 낮은 값이 적용된다
const FPS_STEPS = [0, 30, 60, 90, 120, 144, 165, 240] // 0 = 꺼짐
const fpsRow = (label: string, on: string, max: string): Item => ({
  label,
  value: () => (S[on] ? `${S[max]} FPS` : '꺼짐'),
  edit: { get: () => (S[on] ? String(S[max]) : ''), set: v => { if (+v >= 10) { S[max] = clamp(+v, 10, 360); S[on] = 1 } else S[on] = 0 } },
  change: d => { const c = S[on] ? S[max] : 0, n = d > 0 ? FPS_STEPS.find(x => x > c) ?? c : [...FPS_STEPS].reverse().find(x => x < c) ?? 0; S[on] = n ? 1 : 0; if (n) S[max] = n }
})
const RES_NAMES = ['자동', '1080p', '720p']
const RESUME = [0, 1, 3, 5]
const applyScreen = () => window.api?.setScreen?.(settings.screen, settings.winRes, settings.monitor) // 화면 모드를 바로 적용한다 (Rust가 창을 바꾼다)
const visibleMs = () => Math.round((590 / (settings.scroll * 100)) * 1000) // 노트가 나타나서 판정선에 닿기까지(ms). Play의 판정선 위치와 같은 590px 기준

// 분류마다 항목을 묶는다 (왼쪽에서 분류, 오른쪽에서 항목). d = 방향키로 바꾼 방향(±1), 키 항목은 Enter로 다시 지정
interface Item { label: string; off?(): boolean; value(): string; change?(d: number): void; bind?: number; frac?(): number; go?: string; act?: () => void; opts?: string[]; idx?(): number; pick?(i: number): void; edit?: { get(): string; set(v: string): void } } // frac: 0~1 값이면 값 칸에 막대로 보여 준다 · bind: 키 설정 화면에서 열 키 수
// 노트 색상은 플레이에서 실제로 쓰이는 스킨이 스틸일 때만 반영된다 (다른 스킨은 스킨 고유 색을 쓴다. 잠긴 스킨은 스틸로 대신 그려진다)
const steelSkin = () => gearOf(settings.gearSkin, prof.v).id === 'steel'
// 이펙터(미러·랜덤·페이드·판정 강도): 곡 선택의 이펙터 패널(Space)도 같은 항목을 쓴다
const OPTION_ITEMS: Item[] = [
  { label: '미러', value: () => (settings.mirror ? '켜짐' : '꺼짐'), change: () => { settings.mirror = settings.mirror ? 0 : 1 } },
  { label: '랜덤', value: () => ['꺼짐', 'RANDOM', 'HALF RANDOM', 'MAX RANDOM'][settings.random] ?? '꺼짐', change: d => { settings.random = clamp(settings.random + d, 0, 3) } },
  { label: '페이드', value: () => ['꺼짐', 'FADE IN', 'FADE OUT'][settings.fade] ?? '꺼짐', change: d => { settings.fade = clamp(settings.fade + d, 0, 2) } },
  { label: '판정 강도', value: () => ['보통', '하드', '맥스'][settings.judgeMode] ?? '보통', change: d => { settings.judgeMode = clamp(settings.judgeMode + d, 0, 2) } }
]
// 그래픽 프리셋: 느린 PC일수록 아래로. 이 항목들이 모두 일치하면 그 프리셋, 하나라도 다르면 '사용자 설정'
const PRESETS: Record<string, number>[] = [
  { aa: 2, bgBlur: 1, glowFx: 1, fx: 2, beam: 2, renderRes: 0 }, // 높음
  { aa: 1, bgBlur: 1, glowFx: 0, fx: 1, beam: 1, renderRes: 1 }, // 중간
  { aa: 0, bgBlur: 0, glowFx: 0, fx: 0, beam: 0, renderRes: 2 } // 낮음
]
const presetIdx = () => PRESETS.findIndex(p => Object.entries(p).every(([k, v]) => S[k] === v))
const applyPreset = (i: number) => { Object.assign(settings, PRESETS[i]) }
// 칸으로 나뉜 항목에서 i번째 칸을 누르면: pick이 있으면 그걸, 없으면 change로 그 칸이 될 때까지 한 칸씩 옮긴다
const pickOpt = (it: Item, i: number) => {
  if (it.pick) { it.pick(i); return }
  if (!it.opts || !it.change) return
  const cur = () => (it.idx ? it.idx() : it.opts!.indexOf(it.value()))
  for (let k = 0; k < it.opts.length && cur() !== i; k++) it.change(i > cur() ? 1 : -1)
}
const CATS: { name: string; subs: { name: string; pv?: boolean; stats?: boolean; items: Item[] }[] }[] = [ // 큰 분류 → 세부 탭 → 항목. pv: 이 세부 탭에서는 오른쪽에 미리보기를 보여 준다
  { name: '비디오', subs: [
    { name: '일반', items: [
      { label: '화면 모드', value: () => SCREENS[settings.screen] ?? SCREENS[2], change: d => { settings.screen = (settings.screen + d + 3) % 3; applyScreen() } },
      { label: '모니터', value: () => (!window.api ? '기본 (앱에서만 고를 수 있음)' : settings.monitor === 0 ? '기본 (창이 있는 모니터)' : MONS[settings.monitor - 1] ?? `${settings.monitor}번 (연결 안 됨)`), change: d => { if (!MONS.length) return; settings.monitor = clamp(settings.monitor + d, 0, MONS.length); applyScreen() } },
      { label: '해상도', value: () => { const r = RES_LIST[settings.winRes] ?? RES_LIST[0]; return `${r[0]} × ${r[1]} (${r[2]})${settings.screen === 0 ? '' : ' · 창 모드에서 적용'}` }, change: d => { settings.winRes = clamp(settings.winRes + d, 0, RES_LIST.length - 1); applyScreen() } },
      { label: '종횡비 설정', value: () => (settings.stretch ? '채우기' : '레터박스'), change: () => { settings.stretch = settings.stretch ? 0 : 1 } }
    ] },
    { name: 'FPS 제한', items: [
      fpsRow('모든 상황에서의 FPS 제한', 'fpsAllOn', 'fpsAll'),
      fpsRow('메뉴에서의 FPS 제한', 'fpsMenuOn', 'fpsMenu'),
      fpsRow('백그라운드에서의 FPS 제한', 'fpsBgOn', 'fpsBg'),
      fpsRow('배터리 사용 시 FPS 제한', 'fpsBatOn', 'fpsBat'),
      { label: '프레임 폭주 방지', value: () => (settings.fpsGuard ? '켜짐' : '꺼짐'), change: () => { settings.fpsGuard = settings.fpsGuard ? 0 : 1 } }
    ] },
    { name: '그래픽 품질', pv: true, items: [
      { label: '그래픽 프리셋', opts: ['높음', '중간', '낮음'], idx: () => presetIdx(), pick: i => applyPreset(i), value: () => ['높음', '중간', '낮음'][presetIdx()] ?? '사용자 설정' },
      { label: '수직 동기화', value: () => (settings.vsync ? '켜짐' : '꺼짐'), change: () => { settings.vsync = settings.vsync ? 0 : 1 } },
      { label: '렌더 해상도', value: () => RES_NAMES[settings.renderRes] ?? RES_NAMES[0], change: d => { settings.renderRes = clamp(settings.renderRes + d, 0, 2) } },
      { label: '이미지 부드러움', opts: ['높음', '중간', '낮음'], value: () => ['낮음', '중간', '높음'][settings.aa] ?? '높음', change: d => { settings.aa = clamp(settings.aa - d, 0, 2) } },
      { label: '배경 블러', value: () => (settings.bgBlur ? '켜짐' : '꺼짐'), change: () => { settings.bgBlur = settings.bgBlur ? 0 : 1 } },
      { label: '글로우 효과', value: () => (settings.glowFx ? '켜짐' : '꺼짐'), change: () => { settings.glowFx = settings.glowFx ? 0 : 1 } },
      { label: '이펙트', value: () => FX[settings.fx] ?? FX[2], change: d => { settings.fx = clamp(settings.fx + d, 0, 2) } },
      { label: '키빔 길이', value: () => ['끔', '짧게', '보통', '길게'][settings.beam] ?? '보통', change: d => { settings.beam = clamp(settings.beam + d, 0, 3) } },
      { label: '게임 다시 시작', act: () => window.api?.restart?.(), value: () => (settings.vsync !== vsyncAtLaunch ? '수직 동기화를 적용하려면 Enter' : '다시 켜야 적용되는 설정용') }
    ] },
    { name: '화면', pv: true, items: [
      { label: '플레이 배경', value: () => (settings.bg ? '켜짐' : '꺼짐'), change: () => { settings.bg = settings.bg ? 0 : 1 } },
      { label: '배경 밝기', value: () => `${settings.bgBright}%`, frac: () => (settings.bgBright - 30) / 70, change: d => { settings.bgBright = clamp(settings.bgBright + d * 10, 30, 100) } },
      { label: '레인 불투명도', value: () => `${settings.panelA}%`, frac: () => (settings.panelA - 50) / 45, change: d => { settings.panelA = clamp(settings.panelA + d * 5, 50, 95) } },
      { label: '색각 보정', value: () => CVD_NAMES[settings.cvd ?? 0], change: d => { settings.cvd = clamp((settings.cvd ?? 0) + d, 0, 3); applyCvd(document.getElementById('c')!) } }
    ] },
    { name: '노트', pv: true, items: [
      { label: '노트 스킨', value: () => { const s = GEAR_SKINS[settings.gearSkin] ?? GEAR_SKINS[0]; return gearOf(settings.gearSkin, prof.v) === s ? s.name : `${s.name} · 잠김 (${s.need})` }, change: d => { settings.gearSkin = (settings.gearSkin + d + GEAR_SKINS.length) % GEAR_SKINS.length } },
      { label: '노트 색상', off: () => !steelSkin(), value: () => steelSkin() ? NOTE_COLORS[settings.noteColor]?.[0] ?? NOTE_COLORS[0][0] : '스틸 스킨에서만', change: d => { if (!steelSkin()) return; settings.noteColor = (settings.noteColor + d + NOTE_COLORS.length) % NOTE_COLORS.length } }
    ] },
    { name: '통계', stats: true, items: [
      { label: 'FPS 표시', value: () => (settings.fpsShow ? '켜짐' : '꺼짐'), change: () => { settings.fpsShow = settings.fpsShow ? 0 : 1 } },
      { label: '프레임 시간 표시', value: () => (settings.msShow ? '켜짐' : '꺼짐'), change: () => { settings.msShow = settings.msShow ? 0 : 1 } },
      { label: '프레임 그래프 표시', value: () => (settings.graphShow ? '켜짐' : '꺼짐'), change: () => { settings.graphShow = settings.graphShow ? 0 : 1 } }
    ] }
  ] },
  { name: '플레이', subs: [
    { name: '일반', pv: true, items: [
      { label: '스크롤 속도', value: () => `${settings.scroll.toFixed(1)}  ·  ${visibleMs()}ms`, frac: () => (settings.scroll - 1) / 19, change: d => { settings.scroll = clamp(Math.round((settings.scroll + d * 0.1) * 10) / 10, 1, 20) } },
      { label: '필드 위치', value: () => ALIGNS[settings.align], change: d => { settings.align = clamp(settings.align + d, 0, 2) } },
      { label: '창 벗어나면 일시정지', value: () => (settings.autoPause ? '켜짐' : '꺼짐'), change: () => { settings.autoPause = settings.autoPause ? 0 : 1 } },
      { label: '재개 카운트다운', value: () => settings.resumeSec ? `${settings.resumeSec}초` : '바로 재개', change: d => { settings.resumeSec = RESUME[clamp(RESUME.indexOf(settings.resumeSec) + d, 0, RESUME.length - 1)] } },
      { label: '튜토리얼', go: 'tutorial', value: () => '단노트 · 롱노트 · 동타 연습 (기록 안 됨)' }
    ] },
    { name: '판정 · 싱크', items: [
      { label: '싱크 보정', go: 'calib', value: () => '처음이라면 여기부터 · 메트로놈으로 측정' },
      { label: '싱크 오프셋', value: () => `${settings.offset > 0 ? '+' : ''}${settings.offset} ms`, change: d => { settings.offset = clamp(settings.offset + d * 5, -300, 300) } },
      { label: '판정 오프셋', value: () => `${settings.judgeOffset > 0 ? '+' : ''}${settings.judgeOffset} ms`, change: d => { settings.judgeOffset = clamp(settings.judgeOffset + d * 5, -100, 100) } },
      { label: 'FAST/SLOW 표시', value: () => (settings.fastSlow ? '켜짐' : '꺼짐'), change: () => { settings.fastSlow = settings.fastSlow ? 0 : 1 } }
    ] },
    { name: '이펙터', items: [
      ...OPTION_ITEMS
    ] }
  ] },
  { name: 'HUD', subs: [
    { name: '표시', items: [
      { label: '콤보 표시', value: () => HUD_MODES[settings.hudCombo] ?? '꺼짐', change: d => { settings.hudCombo = clamp(settings.hudCombo + d, 0, 2) } },
      { label: '콤보 높이', value: () => off(settings.comboY), frac: () => ((settings.comboY ?? 0) + 100) / 200, change: d => { settings.comboY = clamp((settings.comboY ?? 0) + d * 10, -100, 100) } },
      { label: '판정 글자', value: () => HUD_MODES[settings.hudJudge] ?? '꺼짐', change: d => { settings.hudJudge = clamp(settings.hudJudge + d, 0, 2) } },
      { label: '판정 높이', value: () => off(settings.judgeY), frac: () => ((settings.judgeY ?? 0) + 100) / 200, change: d => { settings.judgeY = clamp((settings.judgeY ?? 0) + d * 10, -100, 100) } },
      { label: '정확도 표시', value: () => HUD_MODES[settings.hudRate] ?? '꺼짐', change: d => { settings.hudRate = clamp(settings.hudRate + d, 0, 2) } },
      { label: '점수 차이 표시', value: () => (settings.hudGap ? '켜짐' : '꺼짐'), change: () => { settings.hudGap = settings.hudGap ? 0 : 1 } },
      { label: 'HUD 높이', value: () => `${settings.hudY > 0 ? '+' : ''}${settings.hudY}`, frac: () => (settings.hudY + 100) / 200, change: d => { settings.hudY = clamp(settings.hudY + d * 10, -100, 100) } }
    ] }
  ] },
  { name: '소리', subs: [
    { name: '음량', items: [
      { label: '전체 음량', value: () => `${Math.round(settings.volume * 100)}%`, frac: () => settings.volume, change: d => { settings.volume = clamp(Math.round((settings.volume + d * 0.1) * 10) / 10, 0, 1) } },
      { label: '곡 음량', value: () => `${Math.round(settings.musicVol * 100)}%`, frac: () => settings.musicVol, change: d => { settings.musicVol = clamp(Math.round((settings.musicVol + d * 0.1) * 10) / 10, 0, 1) } },
      { label: '효과음 음량', value: () => `${Math.round(settings.uiVol * 100)}%`, frac: () => settings.uiVol, change: d => { settings.uiVol = clamp(Math.round((settings.uiVol + d * 0.1) * 10) / 10, 0, 1) } }
    ] },
    { name: '효과', items: [
      { label: '타격음', value: () => HITS[settings.hit] ?? HITS[1], change: d => { settings.hit = clamp(settings.hit + d, 0, 2) } },
      { label: '효과음', value: () => (settings.sfx ? '켜짐' : '꺼짐'), change: () => { settings.sfx = settings.sfx ? 0 : 1 } },
      { label: '곡 미리듣기', value: () => (settings.preview ? '켜짐' : '꺼짐'), change: () => { settings.preview = settings.preview ? 0 : 1 } }
    ] }
  ] },
  { name: '조작', subs: [
    { name: '키 배치', items: [
      { label: '4키 배치', go: 'keys', bind: 4, value: () => settings.keys.map(keyLabel).join('  ') },
      { label: '6키 배치', go: 'keys', bind: 6, value: () => settings.keys6.map(keyLabel).join('  ') }
    ] }
  ] }
]

// 칸으로 나눠 보여 줄 항목: 켜짐/꺼짐은 자동, 그 밖의 짧은 선택은 이름 목록을 붙인다 (값 글자가 목록의 이름과 같아야 한다)
const SEG: Record<string, string[]> = {
  '화면 모드': SCREENS, '종횡비 설정': ['레터박스', '채우기'], '렌더 해상도': RES_NAMES, '키빔 길이': ['끔', '짧게', '보통', '길게'], '이펙트': FX, '색각 보정': CVD_NAMES,
  '필드 위치': ALIGNS, '판정 강도': ['보통', '하드', '맥스'], '랜덤': ['꺼짐', 'RANDOM', 'HALF RANDOM', 'MAX RANDOM'], '페이드': ['꺼짐', 'FADE IN', 'FADE OUT'], '타격음': HITS,
  '콤보 표시': HUD_MODES, '판정 글자': HUD_MODES, '정확도 표시': HUD_MODES, '재개 카운트다운': ['바로 재개', '1초', '3초', '5초']
}
for (const c of CATS) for (const sb of c.subs) for (const it of sb.items) {
  if (it.opts) continue
  if (SEG[it.label]) it.opts = SEG[it.label]
  else if (!it.go && !it.frac && !it.edit && it.bind === undefined) { try { const v = it.value(); if (v === '켜짐' || v === '꺼짐') it.opts = ['켜짐', '꺼짐'] } catch { /* 값을 못 읽으면 화살표 방식 그대로 */ } }
}

// 항목 설명 (고른 항목의 설명이 아래 INFO 카드에 나온다)
const DESC: Record<string, string> = {
  '4키 배치': '4키 모드에서 쓰는 키입니다. Enter를 누르면 키 설정 화면이 열려 레인마다 키를 따로 바꿀 수 있습니다.',
  '6키 배치': '6키 모드에서 쓰는 키입니다. Enter를 누르면 키 설정 화면이 열려 레인마다 키를 따로 바꿀 수 있습니다.',
  '스크롤 속도': '노트가 내려오는 속도입니다. 오른쪽 미리보기의 노트 가시 시간이 짧을수록 빠릅니다. 플레이 중에도 위아래 키로 바꿀 수 있습니다.',
  '필드 위치': '플레이 화면에서 노트 필드를 왼쪽, 가운데, 오른쪽 중 어디에 둘지 정합니다.',
  'FAST/SLOW 표시': '판정할 때마다 빠르게(FAST) 또는 느리게(SLOW) 쳤는지 글자로 보여 줍니다.',
  '랜덤': 'RANDOM은 곡을 시작할 때 레인 순서를 통째로 섞고, HALF RANDOM은 왼쪽 절반과 오른쪽 절반 안에서만 섞고, MAX RANDOM은 노트마다 무작위 레인에 놓습니다. 랭킹 점수는 그대로 올라가고 순위 줄에 R·HR·XR이 붙습니다.',
  '페이드': 'FADE IN은 화면 위쪽 노트를, FADE OUT은 판정선에 가까운 노트를 가립니다. 노트를 외워서 치는 연습에 좋습니다.',
  '판정 강도': '하드는 판정 폭이 절반, 맥스는 4분의 1입니다. 더 어렵지만 같은 랭킹에 올라갑니다. 대결과 래더에서는 항상 보통입니다.',
  '점수 차이 표시': '내 최고 기록과의 점수 차이를 점수 카드 아래에 보여 줍니다.',
  '콤보 표시': '콤보 숫자를 노트 앞에 그릴지, 뒤에 그릴지, 끌지 정합니다. 뒤로 보내면 노트가 숫자를 가리지 않아 노트가 더 잘 보입니다.',
  '콤보 높이': '콤보 숫자만 따로 위아래로 옮깁니다. HUD 높이에 더해집니다.',
  '판정 글자': '판정 글자(PERFECT 등)를 노트 앞에 그릴지, 뒤에 그릴지, 끌지 정합니다.',
  '판정 높이': '판정 글자만 따로 위아래로 옮깁니다. HUD 높이에 더해집니다.',
  '정확도 표시': '판정 글자 위의 작은 RATE(정확도)를 노트 앞에 그릴지, 뒤에 그릴지, 끌지 정합니다.',
  'HUD 높이': '콤보와 판정 글자의 높이를 옮깁니다. 위로 올리면 노트와 덜 겹칩니다.',
  '미러': '노트의 좌우를 뒤집습니다. 같은 채보도 다른 손 순서로 칠 수 있어 연습에 좋습니다. 랭킹 점수는 그대로 올라갑니다.',
  '싱크 보정': 'Enter를 누르면 메트로놈 소리에 맞춰 키를 눌러 판정 오프셋을 자동으로 맞춥니다. 유선 이어폰을 권장합니다.',
  '싱크 오프셋': '소리와 화면(노트)이 어긋날 때 맞춥니다. 소리가 늦게 들리면 +, 빠르면 − (5ms 단위). 싱크 보정이 자동으로 맞춰 줍니다.',
  '판정 오프셋': '내가 치는 타이밍의 습관을 맞춥니다. SLOW가 많이 나오면 +, FAST가 많으면 − 로 맞춥니다. 결과 화면의 O 키로 자동 적용할 수도 있습니다.',
  '타격음': '플레이 중 노트를 칠 때 나는 "톡" 소리의 크기입니다. 곡이 안 들리거나 거슬리면 약으로 줄이거나 끄세요.',
  '효과음': '메뉴를 움직이거나 고를 때, 결과 화면에서 나는 소리입니다. 플레이 중 타격음은 위의 "타격음" 항목이 따로 정합니다.',
  '모니터': '게임 창이 뜰 모니터입니다. 기본은 창이 지금 있는 모니터이고, 고르면 창이 그 모니터로 옮겨 가 지금의 화면 모드대로 열립니다. 모니터를 뽑아 목록에 없으면 기본으로 돌아갑니다.',
  '해상도': '창 모드일 때 게임 창의 크기입니다. 16:9, 16:10, 4:3, 21:9 비율의 크기 중에서 고르며, 모니터보다 크면 모니터 크기로 줄어듭니다. 전체화면과 전체화면 창모드는 모니터 해상도를 씁니다. 창을 직접 끌어 키워도 됩니다.',
  '종횡비 설정': '레터박스는 게임 화면을 항상 16:9 원본 비율로 그리고 남는 곳을 검은 띠로 둡니다. 채우기는 창(또는 전체화면)을 꽉 채우도록 늘려 그리며, 창이 16:9가 아니면 화면이 늘어나 보입니다.',
  '그래픽 프리셋': '그래픽 설정을 한 번에 바꿉니다. 낮음은 이미지 부드러움·배경 블러·글로우·이펙트·키빔을 줄이고 렌더 해상도를 720p로 낮춰 느린 PC에서 가장 가볍습니다. 아래 항목을 하나라도 직접 바꾸면 사용자 설정이 됩니다.',
  '수직 동기화': '화면이 모니터 주사율에 맞춰 갱신됩니다. 켜면 화면이 찢어지지 않지만 FPS가 주사율(60Hz면 60)을 넘지 못합니다. 끄면 주사율보다 높게 그릴 수 있지만 화면이 찢어져 보일 수 있습니다. 게임을 다시 켠 뒤 적용됩니다.',
  '이미지 부드러움': '큰 그림(배경·표지)을 줄여 그릴 때 가장자리를 얼마나 매끄럽게 다듬을지입니다. 높음이 가장 선명하고, 낮음이 가장 가볍습니다.',
  '배경 블러': '플레이 배경 영상·그림을 흐리게 처리합니다. 끄면 배경이 선명해지고 계산이 크게 줄어 느린 PC에서 도움이 됩니다.',
  '글로우 효과': '노트·스킨·이펙트 둘레의 은은한 번짐 효과입니다. 끄면 화면이 조금 단조로워지는 대신 가장 큰 부담이 사라집니다.',
  '프레임 폭주 방지': '수직 동기화를 끈 채 FPS 제한이 없으면 프레임이 수백~1000까지 치솟아 렉이 생깁니다. 켜 두면 300 FPS를 넘게 달리는 걸 감지해 240으로 자동으로 묶습니다. 끄면 정말 제한 없이 그리지만 렉이 생길 수 있습니다. 수직 동기화가 켜져 있으면 모니터 주사율이 한계이므로 이 설정과 상관없습니다.',
  '게임 다시 시작': '수직 동기화처럼 다시 켜야 적용되는 설정을 바꾼 뒤 누르세요. Enter를 누르면 게임이 꺼졌다 바로 다시 켜집니다. 설정은 저장되어 있어 그대로 유지됩니다.',
  'FPS 표시': '화면 오른쪽 위에 지금 초당 프레임 수를 겹쳐 보여 줍니다. 플레이 중에도 보입니다.',
  '프레임 시간 표시': '프레임 하나를 그리는 데 걸린 평균 시간(ms)과 최근 가장 길었던 시간을 화면에 겹쳐 보여 줍니다. 이 값이 들쭉날쭉하면 화면이 끊겨 보입니다.',
  '프레임 그래프 표시': '최근 프레임 간격을 막대로 화면에 겹쳐 그립니다. 초록은 60fps 안팎, 노랑은 느림, 빨강은 끊김입니다.',
  '모든 상황에서의 FPS 제한': '언제나 이 값을 넘지 않게 그립니다. ←→로 30·60·90·120·144·165·240 중에서 고르거나, Enter를 눌러 10~360 사이 숫자를 직접 쓰세요. 비우면 꺼짐(제한 없음)입니다. 모니터 주사율보다 높게 그리려면 그래픽 품질에서 수직 동기화를 끄세요. 수직동기가 꺼진 채 제한이 없으면 프레임이 수백~1000까지 치솟아 렉이 생기므로, 그럴 땐 240으로 자동으로 묶습니다.',
  '메뉴에서의 FPS 제한': '곡 선택·설정 같은 메뉴 화면에서만 적용됩니다. 플레이 중에는 적용되지 않습니다. 값 고르는 방법은 위 항목과 같습니다.',
  '백그라운드에서의 FPS 제한': '게임 창이 다른 창 뒤에 있거나 선택되지 않았을 때만 적용됩니다. 다른 일을 하는 동안 PC 부담을 줄입니다. 값 고르는 방법은 위 항목과 같습니다.',
  '배터리 사용 시 FPS 제한': '노트북이 전원 없이 배터리로 돌아갈 때만 적용됩니다. 전원을 연결하면 풀립니다. 값 고르는 방법은 위 항목과 같습니다.',
  '렌더 해상도': '게임 화면을 그리는 해상도의 상한입니다. 자동은 화면에 맞추되 느려지면 스스로 낮춥니다. 4K 화면이 버벅이면 1080p나 720p로 고정하세요.',
  '창 벗어나면 일시정지': '다른 창으로 넘어가거나 창이 가려지면 플레이를 자동으로 일시정지합니다. 대결·래더에서는 항상 꺼져 있습니다.',
  '재개 카운트다운': '일시정지에서 계속을 누른 뒤 곡이 다시 시작되기까지의 대기 시간입니다.',
  '곡 미리듣기': '곡 선택 화면에서 곡에 머무르면 미리듣기 소리와 영상을 틉니다. 끄면 조용하게 곡만 고를 수 있습니다.',
  '화면 모드': '창모드는 일반 창, 전체화면 창모드는 테두리 없는 창으로 화면을 채우고, 전체화면은 화면 전체를 씁니다. 기본값은 전체화면입니다.',
  '플레이 배경': '플레이 화면에 곡 영상·표지 배경을 보일지 정합니다. 끄면 하늘 배경만 나옵니다.',
  '배경 밝기': '플레이 배경의 밝기입니다. 노트가 잘 안 보이면 낮추세요.',
  '레인 불투명도': '노트 레인 패널의 불투명도입니다. 높을수록 배경이 덜 비칩니다.',
  '키빔 길이': '건반을 누를 때 레인에 올라오는 빛줄기의 길이입니다. 끄면 노트가 더 잘 보입니다.',
  '이펙트': '판정 이펙트의 세기입니다. 끔 / 약 / 보통 중에서 고릅니다.',
  '색각 보정': '색을 구분하기 어려울 때 화면 색을 바꿔 줍니다. 적색약·녹색약·청색약 중에서 고르세요. 표준 근사식이라 사람마다 느낌이 다를 수 있습니다.',
  '노트 스킨': '플레이 화면 전체의 꾸밈입니다: 기어 틀·기둥 무늬·필드 무늬·날개·램프·아래 콘솔, 노트 모양, 타격 이펙트까지 스킨마다 다릅니다. (디맥의 노트 스킨) 잠긴 스킨은 미리 볼 수 있지만 조건을 채우기 전에는 스틸로 나옵니다. 조건은 내 프로필 기록(레벨·플레이 수·풀 콤보·올 퍼펙트·대결 승수)으로 정해집니다.',
  '노트 색상': '바깥 레인 노트의 색을 스텔라이브 멤버의 대표 색 중에서 고릅니다. 노트 스킨이 스틸일 때만 바꿀 수 있고, 다른 스킨은 스킨마다 정해진 색을 씁니다.',
  '전체 음량': '모든 소리(곡·타격음·메뉴 효과음)에 걸리는 전체 크기입니다. 값이 작을수록 급격히 작아지니 귀가 아프면 낮추세요.',
  '곡 음량': '곡과 미리듣기 소리만 따로 키우거나 줄입니다. 타격음이 묻히면 곡 음량을 낮추세요.',
  '효과음 음량': '메뉴를 움직이거나 고를 때, 결과 화면에서 나는 소리만 따로 조절합니다. 타격음은 "타격음" 항목이 정합니다.'
}
function wrapText(g: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = []
  let cur = ''
  for (const ch of text) { if (g.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch.trim() ? ch : '' } else cur += ch }
  if (cur) lines.push(cur)
  return lines
}

// 오른쪽 미리보기: 실제 플레이와 같은 속도·노트 색·레인 불투명도·배경 밝기로 노트가 흐른다 (0.6배 축소)
const PV = { x: 884, y: 134, w: 340, h: 200, s: 0.6, loop: 3.36 }
const PATTERN = [0, 1, 3, 2, 1, 2, 0, 3, 1, 3, 0, 2] // 0.28초 간격, 열두 개가 한 바퀴 (6키는 5·4번 레인으로 옮겨 쓴다)
function drawPreview(g: CanvasRenderingContext2D) {
  const { x, y, w, h, s } = PV, L = settings.keyMode, laneW = (L === 6 ? 64 : 80) * s, fieldX = x + (w - L * laneW) / 2, judgeY = y + h - 46
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 14); g.clip()
  const bg = g.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, '#fbe3f0'); bg.addColorStop(1, '#bfe3ff') // 밝은 영상 장면을 흉내 낸다
  g.fillStyle = bg; g.fillRect(x, y, w, h)
  g.fillStyle = `rgba(5,12,34,${1 - settings.bgBright / 100})`; g.fillRect(x, y, w, h)
  g.fillStyle = `rgba(6,12,30,${settings.panelA / 100})`; g.fillRect(fieldX - 2, y, L * laneW + 4, h)
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(fieldX - 2, y, 1.5, h); g.fillRect(fieldX + L * laneW + 0.5, y, 1.5, h)
  const col = (NOTE_COLORS[settings.noteColor] ?? NOTE_COLORS[0])[1], speed = settings.scroll * 100 * s, phase = (performance.now() / 1000) % PV.loop
  PATTERN.forEach((lane0, k) => {
    let lane = lane0
    if (L === 6) lane = lane === 3 ? 5 : lane === 2 ? 3 : lane === 1 ? 2 : lane === 0 ? (k % 2 ? 1 : 0) : lane
    const dt = (((k * 0.28 - phase) % PV.loop) + PV.loop) % PV.loop, ny = judgeY - dt * speed
    if (ny < y - 12 || ny > judgeY + 2) return
    const outer = lane === 0 || lane === L - 1, nx = fieldX + lane * laneW + 3
    const kk = L === 6 ? 0.8 : 1; g.drawImage(skinSprite((GEAR_SKINS[settings.gearSkin] ?? GEAR_SKINS[0]).id, outer, col, 1), fieldX + lane * laneW + (4 - 10 * kk) * s, ny - 22 * s, 92 * kk * s, 44 * s) // 고른 스킨(잠겨 있어도 미리 본다)
  })
  g.fillStyle = '#fff'; g.fillRect(fieldX - 4, judgeY - 1.5, L * laneW + 8, 3)
  g.restore()
  g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(x, y, w, h, 14); g.stroke()
}

// 디맥의 옵션 화면처럼: 위쪽 머리띠에 분류 탭, 항목은 비스듬한 띠 한 줄씩 (고른 줄은 주황), 값은 ◀ ▶ 사이나 칸이 나뉜 막대
const FLAT = CATS.flatMap((c, ci) => c.subs.flatMap((sb, si) => sb.items.map(item => ({ ci, si, item }))))
const firstOf = (ci: number, si = 0) => FLAT.findIndex(f => f.ci === ci && f.si === si)
const ICONS = ['display', 'game', 'display', 'sound', 'control'] as const

// 곡 선택의 이펙터 패널(Space)이 같은 항목을 쓴다: 미러·랜덤·페이드·판정 강도
export const optionItems = () => OPTION_ITEMS

export const Settings = (sm: SceneManager): Scene => {
  let sel = 0, back = 'title', backData: unknown, since = 0, editing = false, buf = '' // editing: 숫자를 직접 쓰는 중 (프레임 제한)
  const startEdit = () => { editing = true; buf = FLAT[sel].item.edit!.get() }
  const endEdit = (ok: boolean) => { if (ok) { FLAT[sel].item.edit!.set(buf); saveSettings() } editing = false }
  const open = (item: Item) => sm.go(item.go!, { back, backData, keys: item.bind })
  const jump = (d: number) => { sel = firstOf((FLAT[sel].ci + d + CATS.length) % CATS.length); since = performance.now() } // 큰 분류
  const jumpSub = (d: number) => { const { ci, si } = FLAT[sel], n = CATS[ci].subs.length; sel = firstOf(ci, (si + d + n) % n); since = performance.now() } // 같은 큰 분류 안의 세부 탭

  return {
    enter(d) { refreshMons(); const o = d as { back?: string; backData?: unknown; at?: string } | undefined; back = o?.back ?? 'title'; backData = o?.backData; sel = Math.max(FLAT.findIndex(f => f.item.label === o?.at), 0); since = performance.now() },
    render(g) {
      drawBg(g, undefined, 5)
      const ci = FLAT[sel].ci, si = FLAT[sel].si, mine = FLAT.map((f, i) => (f.ci === ci && f.si === si ? i : -1)).filter(i => i >= 0)
      const X = 48, W = 800, LW = 290
      header(g, 'SETTINGS', '환경 설정')

      // 머리띠 오른쪽: 분류 탭 (알약). 고른 탭은 하늘색으로 빛난다
      g.font = `800 15px ${FONT}`
      let tx = 326
      CATS.forEach((c, i) => {
        const on = i === ci, w = 118, hv = ease('tab' + i, on || overRect(tx, 14, w, 38))
        hit(tx, 14, w, 38, () => { sel = firstOf(i); since = performance.now() })
        pill(g, tx, 14, w, 38, on ? accentFill(g, tx, w) : `rgba(255,255,255,${0.08 + 0.12 * hv})`)
        if (on) glow(g, CYAN, 14, () => pill(g, tx, 14, w, 38, accentFill(g, tx, w)))
        icon(g, ICONS[i], tx + 22, 33, 0.8, on ? '#fff' : 'rgba(255,255,255,.75)')
        g.font = `${on ? 800 : 700} 15px ${FONT}`; g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.8)'; g.textAlign = 'left'; g.fillText(c.name, tx + 42, 39)
        tx += w + 4
      })

      // 세부 탭 줄: 큰 분류 안의 탭. 한 번에 한 탭의 항목만 보이고, 탭이 하나뿐이면 줄을 감춘다
      const subs = CATS[ci].subs
      if (subs.length > 1) {
        g.textAlign = 'left'; let sx = X
        subs.forEach((sb, i) => {
          const on = i === si; g.font = `${on ? 800 : 600} 20px ${FONT}`
          const w = g.measureText(sb.name).width + 40, hv = ease(`sub${ci}_${i}`, on || overRect(sx, 66, w, 40))
          hit(sx, 66, w, 40, () => { editing = false; sel = firstOf(ci, i); since = performance.now() })
          g.fillStyle = on ? '#fff' : `rgba(255,255,255,${0.5 + 0.3 * hv})`; g.fillText(sb.name, sx + 20, 94)
          if (on) { g.fillStyle = CYAN; g.fillRect(sx + 8, 102, w - 16, 3) }
          sx += w
        })
        g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(X, 106, W, 1.5)
      }
      const RH = 50, GAP = 8

      mine.forEach((fi, r) => {
        const y = 134 + r * (RH + GAP)
        const it = FLAT[fi].item, on = fi === sel, vx = X + LW + 14, vw = W - LW - 14
        hit(X, y, W, RH, () => { if (sel !== fi) editing = false; sel = fi; if (on && (it.go || it.act)) press('Enter') }, () => { if (!editing) sel = fi })
        const k = ease('opt' + fi, on)
        optRow(g, X + 10 * k, y, W - 10 * k, RH, k, LW + 4 - 10 * k)
        g.font = `${on ? 800 : 600} 18px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(it.label, X + 30 + 10 * k, y + RH / 2 + 6)
        const mid = vx + vw / 2, hot = on ? '#fff' : ICE
        if (it.frac) { // 막대형: 값 글자는 오른쪽 위, 막대는 칸이 나뉜 모양
          g.font = `800 16px ${FONT}`; const tw = Math.max(g.measureText(it.value()).width, 44) // 값 글자 폭에 맞춰 막대를 줄인다 ("7.5 · 787ms"처럼 긴 값이 막대를 덮지 않게)
          segBar(g, vx + 14, y + RH / 2 - 7, vw - tw - 62, 14, clamp(it.frac(), 0, 1), on)
          g.textAlign = 'right'; g.fillStyle = hot; g.fillText(it.value(), vx + vw - 18, y + RH / 2 + 6); g.textAlign = 'left'
        } else if (it.opts) { // 칸으로 나뉜 선택: 고른 칸이 밝게 (켜짐|꺼짐, 높음|중간|낮음)
          const n = it.opts.length, cur = it.idx ? it.idx() : it.opts.indexOf(it.value()), cw = (vw - 8) / n
          g.font = `${on ? 800 : 700} 15px ${FONT}`; g.textAlign = 'center'
          it.opts.forEach((nm, i) => {
            const cx = vx + 4 + i * cw, hv = ease(`seg${fi}_${i}`, overRect(cx, y, cw, RH))
            hit(cx, y, cw, RH, () => { editing = false; sel = fi; pickOpt(it, i); saveSettings() })
            if (i === cur) { g.fillStyle = on ? 'rgba(255,255,255,.36)' : 'rgba(255,255,255,.22)'; g.fillRect(cx + 1, y + 4, cw - 2, RH - 8) }
            else if (hv > 0.01) { g.fillStyle = `rgba(255,255,255,${0.1 * hv})`; g.fillRect(cx + 1, y + 4, cw - 2, RH - 8) }
            g.fillStyle = i === cur ? '#fff' : on ? 'rgba(255,255,255,.78)' : ICE; g.fillText(fit(g, nm, cw - 10), cx + cw / 2, y + RH / 2 + 6)
          })
          g.textAlign = 'left'
        } else if (it.bind !== undefined) { // 키 배치: 키캡 알약
          const keys = it.bind === 6 ? settings.keys6 : settings.keys
          g.font = `800 14px ${FONT}`
          const ws = keys.map(k2 => Math.max(g.measureText(keyLabel(k2)).width + 18, 30)), total = ws.reduce((a, b) => a + b + 6, -6)
          let kx = mid - total / 2
          keys.forEach((k2, i) => { pill(g, kx, y + (RH - 28) / 2, ws[i], 28, '#fff'); g.fillStyle = '#061224'; g.textAlign = 'center'; g.fillText(keyLabel(k2), kx + ws[i] / 2, y + RH / 2 + 6); g.textAlign = 'left'; kx += ws[i] + 6 })
        } else if (it.go || it.act) {
          g.font = `800 16px ${FONT}`; g.fillStyle = hot; g.textAlign = 'center'; g.fillText(`${it.value()}  ▶`, mid, y + RH / 2 + 6); g.textAlign = 'left'
        } else {
          g.font = `800 18px ${FONT}`; g.fillStyle = it.off?.() ? 'rgba(255,255,255,.4)' : hot; g.textAlign = 'center'; g.fillText(editing && on && it.edit ? `${buf}${Math.floor(performance.now() / 450) % 2 ? '' : '|'}${buf ? '' : '  (비우면 제한 없음)'}  — Enter 확인 · Esc 취소` : fit(g, it.value(), vw - 120), mid, y + RH / 2 + 6)
          if (it.change && !it.off?.()) { g.globalAlpha = on ? 1 : 0.35; chevron(g, vx + 28, y + RH / 2, -1, hot); chevron(g, vx + vw - 28, y + RH / 2, 1, hot); g.globalAlpha = 1 }
          g.textAlign = 'left'
        }
        if (it.change && !it.opts) {
          hit(vx, y, 60, RH, () => { sel = fi; it.change!(-1); saveSettings() })
          hit(vx + vw - 60, y, 60, RH, () => { sel = fi; it.change!(1); saveSettings() })
          if (!it.frac) hit(vx + 60, y, vw - 120, RH, () => { sel = fi; if (it.edit) { if (!editing) startEdit() } else { it.change!(1); saveSettings() } }) // 켜짐/꺼짐처럼 단순한 값은 값을 눌러도 바뀐다
        }
      })

      // 오른쪽: 실시간 미리보기(노트 속도·색·불투명도를 바꾸는 분류에서만) + 고른 항목 설명(INFO)
      const hasPv = !!subs[si].pv
      if (hasPv) {
        card(g, 868, 90, 372, 316, 'PREVIEW')
        drawPreview(g)
        g.font = `700 16px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(`노트 가시 시간 ${visibleMs()}ms`, PV.x, PV.y + PV.h + 28); g.font = `13px ${FONT}`; g.fillStyle = ICE; g.fillText('IIDX 플레이어는 보통 450~520ms로 맞춥니다', PV.x, PV.y + PV.h + 48)
      }
      const showStats = !!subs[si].stats
      if (showStats) {
        card(g, 868, 90, 372, 332, 'STATS')
        const st = frameSummary(), cv = document.getElementById('c') as HTMLCanvasElement | null, mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
        const rows: [string, string][] = [
          ['현재 FPS', `${loop.fps}`], ['평균 FPS', st.n ? st.avgFps.toFixed(0) : '-'], ['평균 프레임 시간', st.n ? `${st.avgMs.toFixed(1)} ms` : '-'],
          ['최대 프레임 시간', st.n ? `${st.maxMs.toFixed(1)} ms` : '-'], ['하위 1% FPS', st.n ? st.low1Fps.toFixed(0) : '-'], ['계산·그리기 시간', st.n ? `${st.workMs.toFixed(1)} ms` : '-'],
          ['FPS 제한 적용', loop.cap ? `${loop.cap}` : loop.auto ? `자동 ${loop.auto}` : '제한 없음'], ['렌더 해상도', cv ? `${cv.width}×${cv.height}` : '-'], ['메모리(스크립트)', mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)} MB` : '-']
        ]
        g.font = `600 14px ${FONT}`
        rows.forEach(([k, v], i) => { const yy = 152 + i * 24; g.textAlign = 'left'; g.fillStyle = ICE; g.fillText(k, 888, yy); g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(v, 1220, yy) })
        g.textAlign = 'left'; g.fillStyle = ICE; g.font = `600 12px ${FONT}`; g.fillText('프레임 간격 (최근 240프레임, 낮을수록 좋음)', 888, 366)
        drawGraph(g, 888, 374, 332, 36, 240)
      }
      const iy = hasPv ? 418 : showStats ? 436 : 90, ih = hasPv ? 244 : showStats ? 226 : 330
      card(g, 868, iy, 372, ih, 'INFO')
      g.font = `14px ${FONT}`; g.fillStyle = '#fff'; g.textAlign = 'left'
      wrapText(g, DESC[FLAT[sel].item.label] ?? '', 372 - 40).forEach((ln, i) => g.fillText(ln, 888, iy + 54 + i * 21))

      // 아래 안내 (알약 키캡, 눌러도 된다)
      let hx = 48
      for (const [k, label, real] of [['↑↓', '선택', null], ['←→', '변경', null], ['Tab', '큰 분류', undefined], ['Q E', '세부 탭', null], ['Enter', '선택', undefined], ['Esc', '닫기', undefined]] as [string, string, string | null | undefined][]) hx = chip(g, hx, 690, k, label, '#fff', real)
    },
    keydown(e) {
      if (editing) { // 숫자 입력 중에는 다른 키가 장면을 건드리지 않게 여기서 다 받는다
        if (e.key === 'Enter') endEdit(true)
        else if (e.key === 'Escape') endEdit(false)
        else if (e.key === 'Backspace') buf = buf.slice(0, -1)
        else if (/^[0-9]$/.test(e.key) && buf.length < 4) buf += e.key
        return
      }
      if (e.key === 'Escape') { sm.go(back, backData); return }
      if (e.key === 'Tab') { e.preventDefault(); jump(e.shiftKey ? -1 : 1); return }
      if (/^[qQ]$/.test(e.key) || e.key === 'PageUp') { jumpSub(-1); return }
      if (/^[eE]$/.test(e.key) || e.key === 'PageDown') { jumpSub(1); return }
      const mine = FLAT.map((f, i) => (f.ci === FLAT[sel].ci && f.si === FLAT[sel].si ? i : -1)).filter(i => i >= 0), at = mine.indexOf(sel)
      if (e.key === 'ArrowDown') sel = mine[(at + 1) % mine.length]
      else if (e.key === 'ArrowUp') sel = mine[(at + mine.length - 1) % mine.length]
      else if (e.key === 'Enter' && FLAT[sel].item.go) open(FLAT[sel].item)
      else if (e.key === 'Enter' && FLAT[sel].item.edit) startEdit()
      else if (e.key === 'Enter' && FLAT[sel].item.act) FLAT[sel].item.act!()
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { FLAT[sel].item.change?.(e.key === 'ArrowRight' ? 1 : -1); saveSettings() }
    }
  }
}
