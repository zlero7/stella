// 프레임 시작 시각(requestAnimationFrame이 주는 값, 화면 갱신에 맞춰 일정하다). 노트 위치는 이 시각 기준으로 그린다
export let frameT = performance.now()

// 화면 갱신 상한(fps, 0이면 제한 없음)과 실제로 그려진 fps.
// auto: 제한이 없는데 수직동기가 꺼져 있어 requestAnimationFrame이 주사율을 넘어 폭주할 때(1000fps 안팎) 걸리는 안전 상한.
// 그리기 명령이 화면보다 훨씬 빨리 쌓이면 입력과 화면이 몇십~몇백 ms씩 밀려 게임이 안 되므로, 폭주를 감지하면 스스로 묶는다
export const loop = { cap: 0, fps: 0, auto: 0, guard: true, free: false, display: 0, onError: undefined as ((e: unknown) => void) | undefined } // free: 수직동기를 끄고 켠 실행 · display: 제한 없을 때 본 가장 짧은 평균 프레임 간격(ms), 이 화면이 낼 수 있는 속도
// '느린 PC'로 볼 프레임 간격(ms): FPS 제한이나 낮은 주사율(원격 화면 32Hz 등) 때문에 긴 것은 느린 게 아니다
export const slowLimit = (base: number) => Math.max(base, loop.cap ? 1300 / loop.cap : 0, loop.display * 1.3)
// guard: 폭주 방지를 쓸지 (설정)
const AUTO_CAP = 240, RUNAWAY_FPS = 300

// 최근 프레임 기록 (통계 탭·화면 표시용): 프레임 간격(dt)과 한 프레임에 계산+그리기에 쓴 시간(work), ms 단위
const N = 240
const dts = new Float32Array(N), works = new Float32Array(N)
let wi = 0, wn = 0
const sum = { at: 0, avgMs: 0, avgFps: 0, maxMs: 0, low1Fps: 0, workMs: 0, n: 0 }

export function frameSummary() {
  const t = performance.now()
  if (t - sum.at < 250) return sum // 숫자가 눈에 안 읽히게 휙휙 바뀌지 않도록 0.25초마다
  sum.at = t
  const n = Math.min(wn, N)
  if (!n) return sum
  let s = 0, w = 0, mx = 0
  for (let i = 0; i < n; i++) { s += dts[i]; w += works[i]; if (dts[i] > mx) mx = dts[i] }
  const worst = Array.from(dts.subarray(0, n)).sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(n * 0.01)))
  const wavg = worst.reduce((a, b) => a + b, 0) / worst.length
  sum.n = n; sum.avgMs = s / n; sum.avgFps = 1000 / (s / n); sum.maxMs = mx; sum.workMs = w / n; sum.low1Fps = 1000 / wavg
  return sum
}

// 최근 count개 프레임 간격(ms), 오래된 것부터
export function frameSeries(count = 120) {
  const n = Math.min(wn, N, count), out: number[] = []
  for (let i = n; i > 0; i--) out.push(dts[(wi - i + N) % N])
  return out
}

export function startLoop(update: (dt: number) => void, render: () => void) {
  let last = performance.now(), next = last, count = 0, since = last
  // 수직동기를 끈 WebView2는 쉬었다 부른 rAF를 18ms쯤 늦춘다. 그래서 그때 상한은 rAF 없이 직접 기다렸다가 그린다
  const port = new MessageChannel()
  const wait = () => {
    const left = next - 1 - performance.now()
    if (left <= 0) frame(performance.now())
    else if (left > 5) setTimeout(wait, left - 4)
    else port.port2.postMessage(0)
  }
  port.port1.onmessage = wait
  const frame = (now: number) => {
    const auto = loop.guard && loop.free ? loop.auto : 0, cap = loop.cap || auto, iv = 1000 / (cap || 1000) // 폭주는 수직동기를 껐을 때만 있다 (360Hz 모니터를 240으로 묶지 않게)
    if (cap && now < next - 1) { if (loop.free) wait(); else requestAnimationFrame(frame); return } // 상한보다 빠르면 이번 프레임은 건너뛴다 (1ms 여유: 주사율과 딱 맞을 때 한 프레임씩 거르지 않게)
    next = cap ? Math.max(next + iv, now - iv) : now; count++ // 다음 그릴 시각을 간격만큼씩 밀어 평균이 상한에 맞는다 (144Hz에서 60 제한이 48로 떨어지지 않게). 오래 멈췄다 오면 따라잡지 않고 다시 맞춘다
    if (now - since >= 500) {
      loop.fps = Math.round(count * 1000 / (now - since)); count = 0; since = now
      if (!loop.cap && !auto && loop.fps) loop.display = Math.min(loop.display || Infinity, 1000 / loop.fps)
      if (loop.guard && loop.free && !loop.cap && !loop.auto && loop.fps > RUNAWAY_FPS) loop.auto = AUTO_CAP // 제한을 안 걸었는데 주사율보다 한참 빠르게 돈다 = 수직동기 꺼짐
    }
    const w0 = performance.now(), dt = now - last
    frameT = now
    // 예외가 한 번 나도 다음 프레임은 계속 예약한다: 여기서 빠지면 화면이 그대로 멈춘다
    try { update(dt / 1000) } catch (e) { loop.onError?.(e) }
    last = now
    try { render() } catch (e) { loop.onError?.(e) }
    dts[wi] = Math.min(dt, 1000); works[wi] = performance.now() - w0; wi = (wi + 1) % N; wn++
    if (loop.free && (loop.cap || (loop.guard && loop.auto))) wait()
    else requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
