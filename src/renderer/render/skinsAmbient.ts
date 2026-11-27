// 필드 안 분위기 층: 레인 바탕 위, 노트 아래에 깔린다. 스킨마다 다른 움직이는 배경 (별가루·반딧불·불씨·오로라…)과 공통 마감(가장자리 어둡힘·판정선 쪽 번짐)
// gear.ts의 drawGearBack이 틀을 그린 뒤 부른다. 새로 그린 코스모스·태엽·캔디·단청은 틀 안에서 직접 그려서 여기 없다
import { mix, type GearSkin } from './gear'

type G = CanvasRenderingContext2D
const rnd = (i: number) => ((i * 7919 + 13) % 97) / 97
const dot = (g: G, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill() }
const glowDot = (g: G, x: number, y: number, r: number, col: string, a: number) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, col); k.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1 }
const sparkle = (g: G, x: number, y: number, r: number) => { g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 0.28); g.lineTo(x + r, y); g.lineTo(x, y + r * 0.28); g.closePath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.28, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.28, y); g.closePath(); g.fill() }

type Layer = (g: G, x0: number, w: number, jy: number, k0: GearSkin, now: number) => void
const LAYERS: Record<string, Layer> = {
  crimson(g, x0, w, jy, k0, now) { // 바닥에서 달아오르는 붉은 열기와 솟는 불씨
    const hg = g.createLinearGradient(0, jy, 0, jy * 0.45); hg.addColorStop(0, 'rgba(255,60,50,.28)'); hg.addColorStop(1, 'rgba(255,60,50,0)'); g.fillStyle = hg; g.fillRect(x0, jy * 0.45, w, jy * 0.55)
    g.fillStyle = '#ffb13b'; for (let i = 0; i < 22; i++) { const k = ((now / (3000 + 2200 * rnd(i)) + rnd(i + 7)) % 1), px = x0 + rnd(i) * w + Math.sin(k * 9 + i) * 10, py = jy - k * jy * 0.95; g.globalAlpha = (1 - k) * 0.8; dot(g, px, py, 1 + 1.8 * rnd(i + 3) * (1 - k)) } g.globalAlpha = 1
  },
}

// 공통 마감: 모든 스킨의 필드에 같은 유리 질감을 얹는다 (노트와 같은 번짐·광택·테두리 빛)
const finish = (g: G, x0: number, w: number, jy: number, k0: GearSkin, hit: number, now: number) => {
  // 멀리(위) 갈수록 어둡게 해 깊이를 주고, 양옆도 살짝 어둡힌다
  const dg = g.createLinearGradient(0, 0, 0, jy * 0.55); dg.addColorStop(0, 'rgba(0,0,0,.42)'); dg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = dg; g.fillRect(x0, 0, w, jy * 0.55)
  const eg = g.createLinearGradient(x0, 0, x0 + w, 0); eg.addColorStop(0, 'rgba(0,0,0,.34)'); eg.addColorStop(0.12, 'rgba(0,0,0,0)'); eg.addColorStop(0.88, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = eg; g.fillRect(x0, 0, w, jy)
  // 스킨의 중간색으로 필드 아래쪽을 물들여 회색빛 탁함을 없앤다
  const mc = mix(k0.mid, k0.dark, 0.35), tg = g.createLinearGradient(0, jy * 0.2, 0, jy); tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(1, mc); g.globalAlpha = 0.45; g.fillStyle = tg; g.fillRect(x0, jy * 0.2, w, jy * 0.8); g.globalAlpha = 1
  // 유리 위를 천천히 지나가는 비스듬한 반사광
  const sx = x0 + ((now / 90) % (w * 3)) - w, sg = g.createLinearGradient(sx, 0, sx + w * 0.5, jy); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,.07)'); sg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sg; g.fillRect(x0, 0, w, jy)
  // 판정선으로 갈수록 포인트 색이 번진다 (칠 때마다 조금 더 세진다)
  const bg = g.createLinearGradient(0, jy - 170, 0, jy); bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, k0.accent); g.globalAlpha = 0.18 + 0.2 * hit; g.fillStyle = bg; g.fillRect(x0, jy - 170, w, 170); g.globalAlpha = 1
  // 필드 양쪽 안쪽 테두리: 포인트 색 빛 + 흰 심지
  g.save(); g.shadowColor = k0.accent; g.shadowBlur = 10 + 8 * hit
  for (const lx of [x0 + 4, x0 + w - 4]) { g.strokeStyle = k0.accent; g.globalAlpha = 0.5 + 0.3 * hit; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, jy); g.stroke() }
  g.restore(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1; g.globalAlpha = 1; for (const lx of [x0 + 4, x0 + w - 4]) { g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, jy); g.stroke() }
}

export function drawAmbient(g: G, k0: GearSkin, x: number, fw: number, jy: number, hit = 0) {
  const layer = LAYERS[k0.id]
  g.save(); g.beginPath(); g.rect(x - 4, 0, fw + 8, jy); g.clip()
  const now = performance.now(); layer?.(g, x - 4, fw + 8, jy, k0, now); finish(g, x - 4, fw + 8, jy, k0, hit, now)
  g.restore()
}

// 양옆 기둥에 노트와 같은 광택을 얹는다: 왼쪽 모서리의 하얀 하이라이트, 바깥쪽 그늘, 안쪽 포인트 색 테두리 빛, 위·아래 끝 반사
export function drawRailGloss(g: G, k0: GearSkin, x: number, fw: number, jy: number, hit: number) {
  for (const [d, rx] of [[-1, x - 30], [1, x + fw + 4]] as const) {
    g.save(); g.beginPath(); g.rect(rx, 0, 26, jy + 26); g.clip()
    const hg = g.createLinearGradient(rx, 0, rx + 26, 0); hg.addColorStop(0, 'rgba(255,255,255,.30)'); hg.addColorStop(0.28, 'rgba(255,255,255,.06)'); hg.addColorStop(0.6, 'rgba(0,0,0,0)'); hg.addColorStop(1, 'rgba(0,0,0,.32)'); g.fillStyle = hg; g.fillRect(rx, 0, 26, jy + 26)
    const vg2 = g.createLinearGradient(0, 0, 0, jy + 26); vg2.addColorStop(0, 'rgba(0,0,0,.35)'); vg2.addColorStop(0.5, 'rgba(0,0,0,0)'); vg2.addColorStop(1, 'rgba(255,255,255,.12)'); g.fillStyle = vg2; g.fillRect(rx, 0, 26, jy + 26)
    const ex = d < 0 ? rx + 25 : rx + 1; g.shadowColor = k0.accent; g.shadowBlur = 9 + 8 * hit; g.strokeStyle = k0.accent; g.globalAlpha = 0.7 + 0.3 * hit; g.lineWidth = 2; g.beginPath(); g.moveTo(ex, 0); g.lineTo(ex, jy + 26); g.stroke()
    g.restore()
  }
}
