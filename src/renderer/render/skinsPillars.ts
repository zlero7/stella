// 필드 양옆 기둥: 모든 스킨이 같은 입체 구조(원통 음영·재질 무늬·마디 띠·머리와 발·안쪽 빛 줄)를 쓰고 재질과 색만 다르다.
// 스킨이 그린 옛 기둥 위에 덮어 그린다 (기둥 폭 26, 위치는 sides()와 같다)
import { mix, type GearSkin } from './gear'

type G = CanvasRenderingContext2D
type Kind = 'metal' | 'gold' | 'wood' | 'stone' | 'crystal' | 'glass' | 'lacquer' | 'plastic'
const KIND: Record<string, Kind> = { steel: 'metal', neon: 'glass', gold: 'gold', sakura: 'wood', forest: 'stone', crimson: 'crystal', ocean: 'metal', violet: 'glass', ice: 'crystal', sunset: 'metal', mono: 'lacquer', arcade: 'plastic', cosmos: 'glass', clockwork: 'metal', candy: 'plastic', dancheong: 'wood' }
const r = (i: number) => ((i * 7919 + 13) % 97) / 97
const W = 26

export function drawPillars(g: G, k0: GearSkin, x: number, fw: number, jy: number, hit: number) {
  const kind = KIND[k0.id] ?? 'metal', H = jy + 26, now = performance.now()
  for (const [d, rx] of [[-1, x - 30], [1, x + fw + 4]] as const) {
    g.save(); g.beginPath(); g.rect(rx, 0, W, H); g.clip()
    const dk = mix(k0.dark, '#000000', 0.25), md = kind === 'gold' ? mix(k0.mid, k0.light, 0.35) : k0.mid, lt = kind === 'gold' ? mix(k0.light, '#ffffff', 0.35) : mix(k0.light, '#ffffff', 0.15)
    // 원통 음영: 가장자리는 어둡고 왼쪽 안쪽이 가장 밝다
    const cg = g.createLinearGradient(rx, 0, rx + W, 0); cg.addColorStop(0, dk); cg.addColorStop(0.28, kind === 'lacquer' ? '#20202a' : lt); cg.addColorStop(0.55, md); cg.addColorStop(1, dk); g.fillStyle = cg; g.fillRect(rx, 0, W, H)
    if (kind === 'metal') { g.globalAlpha = 0.12; for (let i = 0; i < W; i += 2) { g.fillStyle = i % 4 ? '#ffffff' : '#000000'; g.fillRect(rx + i, 0, 1, H) } g.globalAlpha = 1 }
    if (kind === 'gold') { for (const gx of [5, 10, 15, 20]) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(rx + gx, 0, 1.4, H); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(rx + gx + 1.4, 0, 1, H) } }
    if (kind === 'wood') { g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); for (let y = 0; y <= H; y += 14) { const px = rx + 3 + i * 4 + Math.sin(y * 0.03 + i * 2) * 1.6; if (y) g.lineTo(px, y); else g.moveTo(px, y) } g.stroke() } }
    if (kind === 'stone') { for (let y = 0; y < H; y += 44) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(rx, y, W, 1.6); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(rx, y + 1.6, W, 1) } g.fillStyle = 'rgba(120,200,90,.35)'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rx + r(i) * W, r(i + 9) * H, 1 + r(i + 3) * 2, 0, 7); g.fill() } }
    if (kind === 'crystal') { for (let y = -20; y < H; y += 58) { g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(rx, y + 30); g.lineTo(rx + W, y); g.lineTo(rx + W, y + 22); g.lineTo(rx, y + 52); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(rx, y + 52); g.lineTo(rx + W, y + 22); g.lineTo(rx + W, y + 34); g.lineTo(rx, y + 64); g.closePath(); g.fill() } }
    if (kind === 'glass') { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(rx + 4, 0, W - 8, H); g.fillStyle = k0.accent; for (let y = 8; y < H - 10; y += 18) { g.globalAlpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(now / 500 + y * 0.12 + d)); g.fillRect(rx + 8, y, W - 16, 3) } g.globalAlpha = 1 }
    if (kind === 'plastic') { g.save(); g.globalAlpha = 0.3; g.fillStyle = k0.light; for (let y = -W; y < H; y += 26) { g.beginPath(); g.moveTo(rx, y + W); g.lineTo(rx + W, y); g.lineTo(rx + W, y + 11); g.lineTo(rx, y + 11 + W); g.closePath(); g.fill() } g.restore() }
    if (kind === 'lacquer') { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(rx + 6, 0, 3, H) }
    // 마디 띠: 일정 간격으로 둘러진 테두리 띠 (위·아래 빛과 그늘)
    const step = kind === 'glass' ? 130 : 110
    for (let y = 70; y < jy - 20; y += step) {
      const bb = g.createLinearGradient(0, y, 0, y + 12); bb.addColorStop(0, lt); bb.addColorStop(0.45, md); bb.addColorStop(1, dk); g.fillStyle = bb; g.fillRect(rx - 1, y, W + 2, 12)
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(rx - 1, y, W + 2, 1.3); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(rx - 1, y + 12, W + 2, 1.5)
      g.fillStyle = lt; for (const bx of [5, W - 5]) { g.beginPath(); g.arc(rx + bx, y + 6, 1.6, 0, 7); g.fill() }
    }
    // 머리(위)와 발(아래): 폭이 넓은 받침
    const cap = g.createLinearGradient(0, 0, 0, 20); cap.addColorStop(0, dk); cap.addColorStop(0.5, md); cap.addColorStop(1, dk); g.fillStyle = cap; g.fillRect(rx, 0, W, 18); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(rx, 17, W, 1.3)
    const ft = g.createLinearGradient(0, jy, 0, H); ft.addColorStop(0, lt); ft.addColorStop(0.4, md); ft.addColorStop(1, dk); g.fillStyle = ft; g.fillRect(rx - 2, jy, W + 4, 26); g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(rx - 2, jy, W + 4, 1.5); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(rx - 2, H - 2, W + 4, 2)
    // 입체 가장자리: 왼쪽 하이라이트, 오른쪽 그늘
    g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(rx, 0, 1.5, H); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(rx + W - 1.5, 0, 1.5, H)
    // 안쪽 포인트 색 빛 줄 (칠 때마다 세진다)
    const ex = d < 0 ? rx + W - 2 : rx + 2; g.shadowColor = k0.accent; g.shadowBlur = 9 + 8 * hit; g.strokeStyle = k0.accent; g.globalAlpha = 0.75 + 0.25 * hit; g.lineWidth = 2; g.beginPath(); g.moveTo(ex, 18); g.lineTo(ex, jy); g.stroke()
    g.restore()
  }
}
