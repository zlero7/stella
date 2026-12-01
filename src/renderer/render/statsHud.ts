import { frameSeries, frameSummary, loop } from '../core/GameLoop'
import { settings } from '../data/Storage'

// 프레임 간격 막대 그래프: 막대가 낮을수록 빠르다. 초록 = 60fps 안팎, 노랑 = 느림, 빨강 = 끊김. 흰 가로선이 16.7ms(60fps)
export function drawGraph(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n = 120) {
  const s = frameSeries(n), top = 33.3, bw = w / n
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x, y, w, h)
  s.forEach((d, i) => {
    const bh = Math.max(1, Math.min(d / top, 1) * h)
    g.fillStyle = d > 25 ? '#ff8a8a' : d > 18 ? '#ffd36b' : '#8dff9b'
    g.fillRect(x + i * bw, y + h - bh, Math.max(bw - 0.4, 0.6), bh)
  })
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x, y + h - (16.7 / top) * h, w, 1)
}

// 화면 오른쪽 위에 겹쳐 그리는 프레임 표시 (설정 > 비디오 > 통계에서 켠 것만)
export function drawStatsHud(g: CanvasRenderingContext2D) {
  const rows: [string, string][] = []
  const st = frameSummary()
  if (settings.fpsShow) rows.push([`${loop.fps} FPS`, loop.fps >= 55 ? '#8dff9b' : '#ffd36b'])
  if (settings.msShow) rows.push([`${st.avgMs.toFixed(1)} ms · 최대 ${st.maxMs.toFixed(0)}`, st.maxMs > 25 ? '#ffd36b' : '#cfe8ff'])
  if (!rows.length && !settings.graphShow) return
  const W = 150, H = rows.length * 22 + (settings.graphShow ? 44 : 0) + 6
  g.save()
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(1280 - W - 6, 6, W, H)
  g.font = '700 14px sans-serif'; g.textAlign = 'right'
  rows.forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, 1280 - 12, 24 + i * 22) })
  if (settings.graphShow) drawGraph(g, 1280 - W, 6 + rows.length * 22 + 6, W - 12, 34, 120)
  g.restore()
}
