// 테마 모양 건반: 스틸(육각 패드)·네온(네온 사인 육각)·골드(톱니 메달)·포레스트(나뭇잎)·선셋(종이 등롱)
// 나머지 스킨의 건반은 각 skinsArt*.ts에 있다. gear.ts가 ART의 key를 이것으로 덮어쓴다 (함수 안에서만 skinsArt2를 쓰므로 순환 import가 안전하다)
import { lab, vg } from './skinsArt2'
import type { GearSkin } from './gear'

type G = CanvasRenderingContext2D
type K = (g: G, x: number, y: number, w: number, h: number, on: boolean, blue: boolean, label: string, k0: GearSkin) => void
const hex = (g: G, cx: number, cy: number, R: number) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; if (i) g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); else g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R) } g.closePath() }

export const KEYS: Record<string, K> = {
  steel(g, x, y, w, h, on, blue, label, k0) { // 육각 LED 패드
    const cx = x + w / 2, cy = y + h / 2 + (on ? 1.5 : 0), R = Math.min(w, h) / 2 + 2, c = blue ? '#ff4654' : k0.accent
    if (on) { g.save(); g.shadowColor = c; g.shadowBlur = 22 }
    hex(g, cx, cy, R); g.fillStyle = on ? vg(g, cy - R, cy + R, '#ffffff', c) : vg(g, cy - R, cy + R, '#5a6478', '#1a2030'); g.fill(); if (on) g.restore()
    g.strokeStyle = on ? '#ffffff' : c; g.lineWidth = 2.4; hex(g, cx, cy, R); g.stroke()
    g.strokeStyle = on ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.18)'; g.lineWidth = 1; hex(g, cx, cy, R - 6); g.stroke()
    g.fillStyle = on ? '#ffffff' : c; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; g.beginPath(); g.arc(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3), 1.6, 0, 7); g.fill() }
    lab(g, x, y + (on ? 1.5 : 0), w, h, label, on ? '#10303a' : '#e8f1fb')
  },
  neon(g, x, y, w, h, on, blue, label) { // 네온 사인 육각: 어두운 판에 빛나는 관
    const cx = x + w / 2, cy = y + h / 2 + (on ? 1.5 : 0), R = Math.min(w, h) / 2 + 2, c = blue ? '#37e8ff' : '#ff3ddb'
    hex(g, cx, cy, R); g.fillStyle = on ? vg(g, cy - R, cy + R, '#5a1a6a', '#1a0830') : vg(g, cy - R, cy + R, '#1c0a3a', '#08031a'); g.fill()
    g.save(); g.shadowColor = c; g.shadowBlur = on ? 26 : 12; g.strokeStyle = c; g.lineWidth = on ? 4 : 3; g.lineJoin = 'round'; hex(g, cx, cy, R - 2); g.stroke(); g.restore()
    g.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,.75)'; g.lineWidth = 1; hex(g, cx, cy, R - 2); g.stroke()
    g.strokeStyle = c; g.globalAlpha = 0.5; g.lineWidth = 1.2; hex(g, cx, cy, R - 9); g.stroke(); g.globalAlpha = 1
    g.save(); g.shadowColor = c; g.shadowBlur = 10; lab(g, x, y + (on ? 1.5 : 0), w, h, label, on ? '#ffffff' : c); g.restore()
  },
  gold(g, x, y, w, h, on, blue, label, k0) { // 톱니 메달: 둘레에 구슬이 박힌 금 동전, 윗부분에 보석
    const cx = x + w / 2, cy = y + h / 2 + (on ? 1.5 : 0), R = Math.min(w, h) / 2 + 2
    if (on) { g.save(); g.shadowColor = k0.accent; g.shadowBlur = 24 }
    g.fillStyle = on ? '#fff2b0' : '#c9a24a'; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.arc(cx + Math.cos(a) * (R - 3.5), cy + Math.sin(a) * (R - 3.5), 3.6, 0, 7); g.fill() }
    g.beginPath(); g.arc(cx, cy, R - 5, 0, 7); g.fillStyle = on ? vg(g, cy - R, cy + R, '#ffffff', '#ffd45e', '#c9962e') : vg(g, cy - R, cy + R, '#ffe9a0', '#d9a83a', '#8a5a14'); g.fill(); if (on) g.restore()
    g.strokeStyle = '#6a4210'; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, R - 5, 0, 7); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R - 10, 0, 7); g.stroke()
    g.fillStyle = blue ? '#4aa3ff' : '#ff4a5e'; g.beginPath(); g.moveTo(cx, cy - R + 5); g.lineTo(cx + 3.5, cy - R + 9); g.lineTo(cx, cy - R + 13); g.lineTo(cx - 3.5, cy - R + 9); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 0.8; g.stroke()
    lab(g, x, y + (on ? 1.5 : 0) + 2, w, h, label, '#4a2a08')
  },
  forest(g, x, y, w, h, on, blue, label, k0) { // 나뭇잎: 가운데 잎맥, 눌리면 연두빛으로 빛난다
    const cx = x + w / 2, cy = y + h / 2 + (on ? 1.5 : 0), R = Math.min(w / 2, 34), H = R * 0.78
    const path = () => { g.beginPath(); g.moveTo(cx - R, cy + 2); g.bezierCurveTo(cx - R * 0.35, cy - H * 1.3, cx + R * 0.45, cy - H * 1.25, cx + R, cy - 2); g.bezierCurveTo(cx + R * 0.45, cy + H * 1.25, cx - R * 0.35, cy + H * 1.3, cx - R, cy + 2); g.closePath() }
    if (on) { g.save(); g.shadowColor = k0.accent; g.shadowBlur = 24 }
    path(); g.fillStyle = on ? vg(g, cy - H, cy + H, '#e8ffb0', '#6fd84a') : vg(g, cy - H, cy + H, blue ? '#5fbf6a' : '#8fd07a', blue ? '#1f6a34' : '#2f7a3c'); g.fill(); if (on) g.restore()
    g.strokeStyle = '#143a1c'; g.lineWidth = 1.6; path(); g.stroke()
    g.strokeStyle = on ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - R + 2, cy + 1); g.lineTo(cx + R - 4, cy - 1); g.stroke()
    g.lineWidth = 0.9; for (const d of [-1, 1]) for (const t of [-0.45, -0.1, 0.25]) { g.beginPath(); g.moveTo(cx + t * R * 1.4, cy); g.lineTo(cx + t * R * 1.4 + R * 0.28, cy + d * H * 0.62); g.stroke() }
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(cx - R * 0.25, cy - H * 0.52, R * 0.4, H * 0.14, -0.15, 0, 7); g.fill()
    g.save(); g.shadowColor = 'rgba(0,20,0,.8)'; g.shadowBlur = 3; lab(g, x, y + (on ? 1.5 : 0), w, h, label, on ? '#10300c' : '#f2ffe6'); g.restore()
  },
  sunset(g, x, y, w, h, on, blue, label, k0) { // 종이 등롱: 갈비 무늬 몸통, 위아래 검은 뚜껑, 아래로 술
    const cx = x + w / 2, top = y + 5 + (on ? 1.5 : 0), bw = Math.min(w - 22, 50), bh = h - 20, bx = cx - bw / 2
    if (on) { g.save(); g.shadowColor = k0.accent; g.shadowBlur = 28 }
    g.beginPath(); g.moveTo(bx + 6, top); g.quadraticCurveTo(bx - 6, top + bh / 2, bx + 6, top + bh); g.lineTo(bx + bw - 6, top + bh); g.quadraticCurveTo(bx + bw + 6, top + bh / 2, bx + bw - 6, top); g.closePath()
    g.fillStyle = on ? vg(g, top, top + bh, '#fff6c0', '#ffb13b') : vg(g, top, top + bh, blue ? '#b45aa8' : '#ff9a5a', blue ? '#5a1a58' : '#d4402f'); g.fill(); if (on) g.restore()
    g.strokeStyle = 'rgba(90,20,20,.45)'; g.lineWidth = 1; for (const t of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(cx + t * (bw - 12), top); g.quadraticCurveTo(cx + t * (bw + 6), top + bh / 2, cx + t * (bw - 12), top + bh); g.stroke() }
    g.fillStyle = '#241008'; g.beginPath(); g.roundRect(bx + 4, top - 4, bw - 8, 6, 2); g.fill(); g.beginPath(); g.roundRect(bx + 4, top + bh - 2, bw - 8, 6, 2); g.fill()
    g.strokeStyle = '#ffcf5a'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, top + bh + 4); g.lineTo(cx, top + bh + 10); g.stroke(); g.fillStyle = '#ffcf5a'; g.beginPath(); g.arc(cx, top + bh + 11, 2, 0, 7); g.fill()
    g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(cx - bw * 0.22, top + bh * 0.25, 3, bh * 0.16, 0, 0, 7); g.fill()
    lab(g, x, top - 5, w, bh + 10, label, on ? '#6a1a10' : '#fff0d8')
  }
}
