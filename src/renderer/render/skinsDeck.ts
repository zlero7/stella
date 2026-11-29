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
  // 2) 윗턱: 콘솔 윗면 가장자리의 비스듬한 면 (빛 받는 선 + 그늘)
  const lip = g.createLinearGradient(0, jy + 22, 0, jy + 29); lip.addColorStop(0, 'rgba(255,255,255,.4)'); lip.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = lip; g.fillRect(x - 30, jy + 22, fw + 60, 7)
  // 3) 이름판: 건반 받침과 칩 사이 가운데, 나사 두 개로 고정된 파인 판에 포인트 색 글자
  const cx = x + fw / 2, pw = Math.min(150, fw - 40), px = cx - pw / 2, py = jy + 108
  g.beginPath(); g.roundRect(px, py, pw, 32, 7); const pg = g.createLinearGradient(0, py, 0, py + 32); pg.addColorStop(0, md); pg.addColorStop(1, dk); g.fillStyle = pg; g.fill()
  g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.roundRect(px + 1, py + 1, pw - 2, 30, 6); g.stroke()
  screw(g, px + 9, py + 16, lt, dk); screw(g, px + pw - 9, py + 16, lt, dk)
  g.save(); g.font = '800 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; if ('letterSpacing' in g) (g as any).letterSpacing = '5px'
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText('STELLA', cx + 2.5, py + 17.5); g.shadowColor = k0.accent; g.shadowBlur = 8; g.fillStyle = k0.accent; g.fillText('STELLA', cx + 2.5, py + 16); g.restore()
  void r; void WOOD; void STONE; void METAL
  // 4) 바닥 쟁반: 칩 네 곳을 한 판으로 묶는 솟은 테두리 판 (모서리 나사 + 포인트 색 아래 빛줄)
  { const tx = x - 6, ty = jy + 146, tw = fw + 12, th = 62
    g.beginPath(); g.roundRect(tx, ty, tw, th, 12); const tg = g.createLinearGradient(0, ty, 0, ty + th); tg.addColorStop(0, 'rgba(255,255,255,.14)'); tg.addColorStop(0.2, 'rgba(0,0,0,.18)'); tg.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = tg; g.fill()
    g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 2; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1; g.beginPath(); g.roundRect(tx + 1, ty + 1, tw - 2, th - 2, 11); g.stroke()
    for (const [sx, sy] of [[tx + 8, ty + 8], [tx + tw - 8, ty + 8], [tx + 8, ty + th - 8], [tx + tw - 8, ty + th - 8]]) screw(g, sx, sy, lt, dk) }
  // 칩 홈: drawConsoleFront의 칩 자리 네 곳 둘레를 파낸 어두운 홈
  const lx = x + 10, cw = (fw - 20 - 18) / 4, cy = jy + 156
  for (let i = 0; i < 4; i++) {
    const sx = lx + i * (cw + 6) - 5, sy = cy - 5
    g.beginPath(); g.roundRect(sx, sy, cw + 10, 42, 9); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill(); g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2; g.stroke()
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.beginPath(); g.roundRect(sx + 0.5, sy + 1, cw + 9, 41, 9); g.stroke()
  }
}

// 콘솔 몸통 재질 덧칠: 스킨이 그린 몸통 모양(알파)에만 입체 조명·재질 무늬·이음매·못을 얹는다 (c는 몸통을 막 그린 임시 캔버스, 좌표는 화면과 같다)
export function materialOver(c: G, x: number, fw: number, jy: number, k0: GearSkin) {
  const x0 = x - 110, w = fw + 220, top = jy + 22, h = 720 - top
  c.save(); c.globalCompositeOperation = 'source-atop'
  const wood = WOOD.has(k0.id), stone = STONE.has(k0.id)
  // 조명: 위에서 빛이 떨어져 윗면이 밝고 아래로 어두워진다
  const lg = c.createLinearGradient(0, top, 0, 720); lg.addColorStop(0, 'rgba(255,255,255,.22)'); lg.addColorStop(0.12, 'rgba(255,255,255,.06)'); lg.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = lg; c.fillRect(x0, top, w, h)
  const eg = c.createLinearGradient(x0, 0, x0 + w, 0); eg.addColorStop(0, 'rgba(0,0,0,.4)'); eg.addColorStop(0.2, 'rgba(0,0,0,0)'); eg.addColorStop(0.8, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.4)'); c.fillStyle = eg; c.fillRect(x0, top, w, h)
  if (wood) { // 널빤지: 이음매 + 나뭇결 + 못
    for (let i = 0, y = top + 30; y < 720; i++, y += 36) {
      c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x0, y, w, 1.8); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x0, y + 1.8, w, 1)
      c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1; c.beginPath(); for (let t = 0; t <= w; t += 14) { const yy = y + 10 + Math.sin(t * 0.04 + i * 2.3) * 1.8; if (t) c.lineTo(x0 + t, yy); else c.moveTo(x0 + t, yy) } c.stroke()
      c.beginPath(); for (let t = 0; t <= w; t += 14) { const yy = y + 22 + Math.sin(t * 0.05 + i * 1.1) * 1.5; if (t) c.lineTo(x0 + t, yy); else c.moveTo(x0 + t, yy) } c.stroke()
      c.fillStyle = 'rgba(0,0,0,.5)'; for (const nx of [x - 40 + (i % 2) * 8, x + fw + 40 - (i % 2) * 8]) { c.beginPath(); c.arc(nx, y + 18, 1.8, 0, 7); c.fill() }
    }
  } else if (stone) {
    c.fillStyle = 'rgba(120,200,90,.3)'; for (let i = 0; i < 70; i++) { c.beginPath(); c.arc(x0 + r(i) * w, top + r(i + 7) * h, 1 + r(i + 2) * 2.6, 0, 7); c.fill() }
    c.fillStyle = 'rgba(0,0,0,.3)'; for (let y = top + 40; y < 720; y += 52) c.fillRect(x0, y, w, 1.6)
  } else { // 금속·유리: 솔질 줄무늬 + 판 이음매 + 리벳
    c.globalAlpha = 0.1; for (let i = 0; i < h; i += 2) { c.fillStyle = i % 4 ? '#ffffff' : '#000000'; c.fillRect(x0, top + i, w, 1) } c.globalAlpha = 1
    for (const y of [top + 62, top + 128]) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x0, y, w, 1.6); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x0, y + 1.6, w, 1) }
    c.fillStyle = 'rgba(255,255,255,.35)'; for (const y of [top + 12, top + 70, top + 136]) for (let rx = x0 + 30; rx < x0 + w; rx += 38) { c.beginPath(); c.arc(rx, y, 1.6, 0, 7); c.fill() }
  }
  // 바닥 쪽 포인트 색 빛
  const rg = c.createRadialGradient(x + fw / 2, 720, 10, x + fw / 2, 720, fw * 0.8); rg.addColorStop(0, k0.accent + '55'); rg.addColorStop(1, k0.accent + '00'); c.fillStyle = rg; c.fillRect(x0, top, w, h)
  c.restore()
}

// 새 콘솔 몸통: 가운데는 건반이 놓인 솟은 판, 양옆은 비스듬히 내려가는 날개판(환기구 + 포인트 색 빛줄). 모든 스킨이 같은 짜임에 색·재질만 다르다
export function drawBody(c: G, x: number, fw: number, jy: number, k0: GearSkin) {
  const top = jy + 22, L = x - 30, R = x + fw + 30, WL = x - 100, WR = x + fw + 100
  const hi = mix(k0.mid, k0.light, 0.3), lo = mix(k0.dark, '#000000', 0.35)
  const body = (): void => { c.beginPath(); c.moveTo(L, top); c.lineTo(R, top); c.lineTo(R, top + 26); c.lineTo(WR, top + 58); c.lineTo(WR, 720); c.lineTo(WL, 720); c.lineTo(WL, top + 58); c.lineTo(L, top + 26); c.closePath() }
  // 날개 + 바닥 (어두운 아랫판)
  body(); const bg = c.createLinearGradient(0, top, 0, 720); bg.addColorStop(0, mix(k0.mid, k0.dark, 0.3)); bg.addColorStop(1, lo); c.fillStyle = bg; c.fill()
  // 가운데 솟은 판: 건반 폭보다 넓고 아래로 갈수록 좁아지는 사다리꼴
  c.beginPath(); c.moveTo(L, top); c.lineTo(R, top); c.lineTo(R + 10, 720); c.lineTo(L - 10, 720); c.closePath()
  const cg = c.createLinearGradient(0, top, 0, 720); cg.addColorStop(0, hi); cg.addColorStop(0.35, k0.mid); cg.addColorStop(1, mix(k0.dark, k0.mid, 0.25)); c.fillStyle = cg; c.fill()
  c.strokeStyle = 'rgba(0,0,0,.65)'; c.lineWidth = 3; c.stroke(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(L + 2, top + 1.5); c.lineTo(R - 2, top + 1.5); c.stroke()
  // 날개 환기구: 비스듬한 틈 네 줄
  for (const d of [-1, 1]) {
    const ex = d < 0 ? L : R
    for (let i = 0; i < 4; i++) { const sx = ex + d * (20 + i * 15); c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.moveTo(sx, top + 78); c.lineTo(sx + d * 9, top + 78); c.lineTo(sx + d * 9 + d * 10, top + 150); c.lineTo(sx + d * 10, top + 150); c.closePath(); c.fill() }
    // 날개 윗모서리 포인트 색 빛줄
    c.save(); c.shadowColor = k0.accent; c.shadowBlur = 10; c.strokeStyle = k0.accent; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(ex + d * 4, top + 28); c.lineTo(d < 0 ? WL : WR, top + 58); c.stroke(); c.restore()
  }
  body(); c.strokeStyle = mix(k0.mid, k0.light, 0.4); c.lineWidth = 1.5; c.stroke()
}

// 콘솔 맨 아래 받침: 바닥을 따라 흐르는 밝은 모서리 띠 + 포인트 색 빛줄 + 날개 아래 발
export function drawBase(g: G, x: number, fw: number, jy: number, k0: GearSkin) {
  const lt = mix(k0.light, '#ffffff', 0.2), md = mix(k0.mid, k0.accent, 0.16), dk = mix(k0.dark, '#000000', 0.3)
  const bx = x - 100, bw = fw + 200, by = 704
  const bg = g.createLinearGradient(0, by, 0, 720); bg.addColorStop(0, lt); bg.addColorStop(0.25, md); bg.addColorStop(1, dk); g.fillStyle = bg; g.fillRect(bx, by, bw, 16)
  g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(bx, by, bw, 1.5); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(bx, by + 1.5, bw, 1.5)
  g.save(); g.shadowColor = k0.accent; g.shadowBlur = 8; g.strokeStyle = k0.accent; g.globalAlpha = 0.8; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 20, by + 9); g.lineTo(x + fw + 20, by + 9); g.stroke(); g.restore()
  for (const d of [-1, 1]) { const fx = d < 0 ? bx : bx + bw - 44; g.fillStyle = dk; g.fillRect(fx, by - 22, 44, 38); g.fillStyle = md; g.fillRect(fx + 2, by - 20, 40, 5); g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 3; i++) g.fillRect(fx + 8, by - 10 + i * 6, 28, 2) }
}
