// 콘솔 아래 UI: 건반이 놓이는 파인 홈(건반 받침)과, 칩이 들어가는 계기판. 모든 스킨이 같은 짜임에 재질·색만 다르다.
// 스킨이 그린 콘솔 몸통 위, 건반 아래에 덮어 그린다 (gear.ts의 drawConsoleBack이 부른다)
import { mix, type GearSkin } from './gear'

type G = CanvasRenderingContext2D
const WOOD = new Set(['sakura', 'dancheong', 'sunset']), STONE = new Set(['forest']), METAL = new Set(['steel', 'ocean', 'clockwork', 'violet', 'neon', 'arcade', 'cosmos', 'crimson', 'mono'])
const r = (i: number) => ((i * 7919 + 13) % 97) / 97
const screw = (g: G, cx: number, cy: number, lt: string, dk: string) => { g.fillStyle = dk; g.beginPath(); g.arc(cx, cy + 0.8, 3.4, 0, 7); g.fill(); g.fillStyle = lt; g.beginPath(); g.arc(cx, cy, 3.2, 0, 7); g.fill(); g.strokeStyle = dk; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - 2, cy - 1); g.lineTo(cx + 2, cy + 1); g.stroke() }

export function drawDeck(g: G, x: number, fw: number, jy: number, k0: GearSkin) {
  const lt = mix(k0.light, '#ffffff', 0.2), md = mix(k0.mid, k0.accent, 0.16), dk = mix(k0.dark, '#000000', 0.3)
  // 1) 건반 받침: 건반 줄을 감싸는 파인 홈 (안쪽 그늘 + 아래 포인트 색 가는 빛)
  const bx = x - 4, by = jy + 28, bw = fw + 8, bh = 68
  g.save(); g.beginPath(); g.roundRect(bx, by, bw, bh, 12); const bg = g.createLinearGradient(0, by, 0, by + bh); bg.addColorStop(0, 'rgba(0,0,0,.65)'); bg.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = bg; g.fill()
  g.clip(); g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 4; g.beginPath(); g.roundRect(bx, by, bw, bh, 12); g.stroke(); g.restore()
  g.strokeStyle = mix(k0.accent, '#000000', 0.25); g.globalAlpha = 0.55; g.lineWidth = 1.2; g.beginPath(); g.roundRect(bx - 0.5, by - 0.5, bw + 1, bh + 1, 12.5); g.stroke(); g.globalAlpha = 1
  // 2) 아랫단: 콘솔을 건반 바로 아래에서 끊고, 얇은 재질 받침과 유리 쟁반(칩 자리)만 둔다. 그 아래는 영상이 그대로 보인다
  const lx = x + 10, cw = (fw - 20 - 18) / 4, cy = jy + 118
  const lipY = jy + 100, lg = g.createLinearGradient(0, lipY, 0, lipY + 10); lg.addColorStop(0, mix(md, lt, 0.4)); lg.addColorStop(0.5, md); lg.addColorStop(1, dk)
  g.fillStyle = lg; g.beginPath(); g.roundRect(x - 40, lipY, fw + 80, 10, 5); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x - 36, lipY + 1, fw + 72, 1.2); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1; g.beginPath(); g.roundRect(x - 40, lipY, fw + 80, 10, 5); g.stroke()
  g.save(); g.shadowColor = k0.accent; g.shadowBlur = 10; g.strokeStyle = k0.accent; g.globalAlpha = 0.8; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 30, lipY + 10.5); g.lineTo(x + fw + 30, lipY + 10.5); g.stroke(); g.restore()
  const tray = g.createLinearGradient(0, cy - 8, 0, cy + 38); tray.addColorStop(0, 'rgba(0,0,0,.62)'); tray.addColorStop(1, 'rgba(0,0,0,.38)')
  g.beginPath(); g.roundRect(x - 8, cy - 8, fw + 16, 46, 12); g.fillStyle = tray; g.fill(); g.strokeStyle = mix(k0.accent, '#000000', 0.3); g.globalAlpha = 0.7; g.lineWidth = 1.2; g.stroke(); g.globalAlpha = 1
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(x - 7.5, cy - 7, fw + 15, 44, 11.5); g.stroke()
  void cw; void lx; void screw; void r; void WOOD; void STONE; void METAL
}
