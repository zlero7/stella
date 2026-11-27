// 선셋 전면 재작업: 레트로 신스웨이브 석양 — 줄무늬 큰 해, 보랏빛 산, 원근 격자 바닥, 야자수 실루엣 · 크롬 기둥에 네온 줄 · 아래는 해 줄무늬가 지나는 검은 크롬 콘솔 · 건반은 해 빛깔 크롬 알약
import type { Art } from './skinsArt'
import { dot, fieldFill, grooves, lab, lamps2, poly, rnd, rr, sides, vg } from './skinsArt2'

type G = CanvasRenderingContext2D
const glowAt = (g: G, x: number, y: number, r: number, rgb: string, a: number) => { const k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(${rgb},${a})`); k.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2) }
// 야자수 실루엣: 휘어진 줄기와 부챗살 잎
const palm = (g: G, bx: number, by: number, h: number, lean: number, sway: number) => {
  const tx = bx + lean, ty = by - h
  g.strokeStyle = '#0a0216'; g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + lean * 0.2, by - h * 0.55, tx, ty); g.stroke()
  g.lineWidth = 3; for (let k = 0; k < 7; k++) { const a = -Math.PI + (k / 6) * Math.PI + sway * 0.06, L = 46 - Math.abs(k - 3) * 3; g.beginPath(); g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L * 0.6 - 14, tx + Math.cos(a) * L, ty + Math.sin(a) * L + 12); g.stroke() }
  g.lineCap = 'butt'
}

export const ART7: Record<string, Art> = {
  sunset: {
    back(g, x, fw, jy, pa, lit, k0) {
      fieldFill(g, x, fw, pa, k0)
      const now = performance.now(), hy = Math.round(jy * 0.62), vx = x + fw / 2
      g.save(); g.beginPath(); g.rect(x - 4, 0, fw + 8, jy); g.clip()
      const sky = vg(g, 0, hy, '#12052e', '#4a0f5e', '#c8307a', '#ff7a3d', '#ffc04a'); g.fillStyle = sky; g.fillRect(x - 4, 0, fw + 8, hy + 1)
      g.fillStyle = '#ffe9c8'; for (let i = 0; i < 28; i++) { g.globalAlpha = (0.25 + 0.6 * rnd(i + 5)) * (0.5 + 0.5 * Math.sin(now / (500 + 700 * rnd(i)) + i)); dot(g, x + 4 + rnd(i) * (fw - 8), rnd(i + 11) * hy * 0.55, 0.9 + rnd(i + 3)) } g.globalAlpha = 1
      const R = fw * 0.36, cy = hy - 26
      glowAt(g, vx, cy, R * 2, '255,110,150', 0.35)
      g.fillStyle = vg(g, cy - R, cy + R, '#fff2a0', '#ffb13b', '#ff4f7a', '#c8307a'); g.beginPath(); g.arc(vx, cy, R, 0, 7); g.fill()
      g.save(); g.beginPath(); g.arc(vx, cy, R, 0, 7); g.clip(); g.fillStyle = sky; const ph = (now / 3500) % 1
      for (let i = 0; i < 7; i++) { const t = (i + ph) / 7, by = cy + R * 0.02 + t * R * 1.0, bh = 1.5 + t * 9; g.fillRect(vx - R, by, R * 2, bh) } g.restore()
      g.fillStyle = '#240a3c'; poly(g, [[x - 4, hy], [x + 6, hy - 22], [x + 34, hy - 8], [x + 70, hy - 42], [x + 104, hy - 14], [x + 140, hy - 30], [x + 168, hy], [x + fw + 4, hy]]); g.fill()
      poly(g, [[x + fw + 4, hy], [x + fw - 18, hy - 26], [x + fw - 52, hy - 10], [x + fw - 90, hy - 46], [x + fw - 126, hy - 12], [x + 200, hy]]); g.fill()
      g.fillStyle = vg(g, hy, jy, '#2a0a48', '#12051f', '#07020e'); g.fillRect(x - 4, hy, fw + 8, jy - hy)
      g.save(); g.shadowColor = '#ff7ac8'; g.shadowBlur = 10; g.strokeStyle = '#ffa6e0'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, hy); g.lineTo(x + fw + 4, hy); g.stroke(); g.restore()
      g.lineWidth = 1; for (let i = -12; i <= 12; i++) { g.strokeStyle = `rgba(255,90,200,${0.55 - Math.abs(i) * 0.02})`; g.beginPath(); g.moveTo(vx, hy); g.lineTo(vx + i * fw * 0.24, jy + 30); g.stroke() }
      for (let j = 0; j < 11; j++) { const t = (j + (now / 1300) % 1) / 11, yy = hy + (jy - hy) * t * t; g.strokeStyle = `rgba(120,230,255,${0.12 + 0.5 * t})`; g.beginPath(); g.moveTo(x - 4, yy); g.lineTo(x + fw + 4, yy); g.stroke() }
      const sw = Math.sin(now / 1400); palm(g, x + 10, jy + 4, 250, 26, sw); palm(g, x + fw - 10, jy + 4, 215, -24, -sw); palm(g, x + 44, jy + 4, 130, 14, sw * 0.6)
      g.restore()
      for (const [, rx] of sides(x, fw)) { g.fillStyle = '#120820'; g.fillRect(rx, 0, 26, 720) }
      grooves(g, x, fw, jy, k0); lamps2(g, x, fw, lit, k0)
    },
    consoleBack(g, x, fw, jy, _d, _chibi, k0) {
      const top = jy + 22, now = performance.now()
      poly(g, [[x - 60, top], [x + fw + 60, top], [x + fw + 84, 720], [x - 84, 720]]); g.fillStyle = vg(g, top, 720, '#3a1450', '#160824', '#08030f'); g.fill()
      g.save(); poly(g, [[x - 60, top], [x + fw + 60, top], [x + fw + 84, 720], [x - 84, 720]]); g.clip()
      const cols = ['#ffb13b', '#ff4f7a', '#b030d0']
      for (const d of [-1, 1]) for (let k = 0; k < 3; k++) { const ox = d * (k * 9), bx = d < 0 ? x - 82 : x + fw + 82; g.fillStyle = cols[k]; g.globalAlpha = 0.85; poly(g, [[bx + ox + d * 2, 720], [bx + ox + d * 22, top], [bx + ox + d * 29, top], [bx + ox + d * 9, 720]].map(([a, b]) => [a - d * (d < 0 ? -2 : 2) * 0, b])); g.fill() }
      g.globalAlpha = 0.16; g.strokeStyle = '#ff7ac8'; g.lineWidth = 1; const vx = x + fw / 2; for (let i = -9; i <= 9; i++) { g.beginPath(); g.moveTo(vx, top + 18); g.lineTo(vx + i * 60, 740); g.stroke() }
      for (let j = 0; j < 5; j++) { const yy = top + 20 + j * j * 9 + ((now / 1500) % 1) * 4; g.beginPath(); g.moveTo(x - 80, yy); g.lineTo(x + fw + 80, yy); g.stroke() } g.globalAlpha = 1
      g.restore()
      g.save(); g.shadowColor = '#ff5aa0'; g.shadowBlur = 12; g.strokeStyle = '#ff7ac8'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x - 60, top); g.lineTo(x + fw + 60, top); g.lineTo(x + fw + 84, 720); g.moveTo(x - 60, top); g.lineTo(x - 84, 720); g.stroke(); g.restore()
      void k0
    },
    key(g, x, y, w, h, on, blue, label, k0) { // 해 빛깔 크롬 알약
      const sh = on ? 3 : 0, ty = y + sh, th = h - 6
      g.fillStyle = '#12051f'; g.beginPath(); g.roundRect(x, y + 6, w, h - 6, 16); g.fill()
      if (on) { g.save(); g.shadowColor = '#ffb13b'; g.shadowBlur = 26 }
      g.beginPath(); g.roundRect(x + 1, ty, w - 2, th, 16)
      g.fillStyle = on ? vg(g, ty, ty + th, '#ffffff', '#ffe27a', '#ff7a3d') : vg(g, ty, ty + th, '#fff0d0', blue ? '#d070f0' : '#ffb13b', blue ? '#5a1a8a' : '#ff4f7a', '#7a1a6a'); g.fill(); if (on) g.restore()
      g.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,.7)'; g.lineWidth = 1.4; g.beginPath(); g.roundRect(x + 1.5, ty + 0.5, w - 3, th - 1, 16); g.stroke()
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.roundRect(x + 8, ty + 4, w - 16, 8, 4); g.fill()
      g.fillStyle = 'rgba(40,5,60,.5)'; for (let i = 0; i < 3; i++) g.fillRect(x + 10, ty + th - 14 + i * 4, w - 20, 1 + i * 0.7)
      lab(g, x, ty - 3, w, th, label, on ? '#5a1a3a' : '#3a0a40')
      void k0
    },
    lcd: rr(8), chip: rr(8)
  }
}
