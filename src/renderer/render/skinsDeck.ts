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
  // 2) 계기판: 재질 판 + 모서리 나사 + 새긴 눈금 + 칩 홈
  const px = x - 30, py = jy + 110, pw = fw + 60, ph = 720 - py + 6
  g.save(); g.beginPath(); g.roundRect(px, py, pw, ph, 12); g.clip()
  const pg = g.createLinearGradient(0, py, 0, py + ph); pg.addColorStop(0, mix(md, lt, 0.25)); pg.addColorStop(0.18, md); pg.addColorStop(1, dk); g.fillStyle = pg; g.fillRect(px, py, pw, ph)
  if (WOOD.has(k0.id)) { g.strokeStyle = 'rgba(0,0,0,.26)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); for (let t = 0; t <= pw; t += 16) { const yy = py + 8 + i * 12 + Math.sin(t * 0.03 + i * 1.7) * 1.6; if (t) g.lineTo(px + t, yy); else g.moveTo(px + t, yy) } g.stroke() } }
  else if (STONE.has(k0.id)) { g.fillStyle = 'rgba(120,200,90,.3)'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(px + r(i) * pw, py + r(i + 7) * ph, 1 + r(i + 2) * 2.4, 0, 7); g.fill() } g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 24; i++) g.fillRect(px + r(i + 30) * pw, py + r(i + 40) * ph, 2 + r(i) * 6, 1) }
  else if (METAL.has(k0.id)) { g.globalAlpha = 0.1; for (let i = 0; i < ph; i += 2) { g.fillStyle = i % 4 ? '#ffffff' : '#000000'; g.fillRect(px, py + i, pw, 1) } g.globalAlpha = 1 }
  else { g.globalAlpha = 0.14; g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(px, py + 8); g.lineTo(px + pw * 0.5, py + 8); g.lineTo(px + pw * 0.38, py + ph); g.lineTo(px, py + ph); g.closePath(); g.fill(); g.globalAlpha = 1 }
  // 새긴 눈금: 중앙 위 띠
  g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; const mx = x + fw / 2
  for (let i = -16; i <= 16; i++) { const h = i % 4 === 0 ? 9 : 5; g.beginPath(); g.moveTo(mx + i * 7, py + 14); g.lineTo(mx + i * 7, py + 14 + h); g.stroke() }
  g.strokeStyle = 'rgba(255,255,255,.22)'; for (let i = -16; i <= 16; i++) { const h = i % 4 === 0 ? 9 : 5; g.beginPath(); g.moveTo(mx + i * 7 + 1, py + 14); g.lineTo(mx + i * 7 + 1, py + 14 + h); g.stroke() }
  g.restore()
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(px + 12, py + 1); g.lineTo(px + pw - 12, py + 1); g.stroke()
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(px + 0.5, py + 0.5, pw - 1, ph - 1, 12); g.stroke()
  screw(g, px + 11, py + 11, lt, dk); screw(g, px + pw - 11, py + 11, lt, dk)
  // 칩 홈: drawConsoleFront의 칩 자리 네 곳 둘레를 파낸 어두운 홈
  const lx = x + 10, cw = (fw - 20 - 18) / 4, cy = jy + 156
  for (let i = 0; i < 4; i++) {
    const sx = lx + i * (cw + 6) - 5, sy = cy - 5
    g.beginPath(); g.roundRect(sx, sy, cw + 10, 42, 9); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2; g.stroke()
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.beginPath(); g.roundRect(sx + 0.5, sy + 1, cw + 9, 41, 9); g.stroke()
  }
}
