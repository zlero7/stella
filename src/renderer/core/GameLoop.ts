// 프레임 시작 시각(requestAnimationFrame이 주는 값, 화면 갱신에 맞춰 일정하다). 노트 위치는 이 시각 기준으로 그린다
export let frameT = performance.now()

// 화면 갱신 상한(fps, 0이면 모니터 주사율 그대로)과 실제로 그려진 fps. 상한은 모니터 주사율보다 높게는 못 올린다
export const loop = { cap: 0, fps: 0 }
export function startLoop(update: (dt: number) => void, render: () => void) {
  let last = performance.now(), next = last, count = 0, since = last
  const frame = (now: number) => {
    const iv = 1000 / (loop.cap || 1000)
    if (loop.cap && now < next - 1) { requestAnimationFrame(frame); return } // 상한보다 빠르면 이번 프레임은 건너뛴다 (1ms 여유: 주사율과 딱 맞을 때 한 프레임씩 거르지 않게)
    next = loop.cap ? Math.max(next + iv, now - iv) : now; count++ // 다음 그릴 시각을 간격만큼씩 밀어 평균이 상한에 맞는다 (144Hz에서 60 제한이 48로 떨어지지 않게). 오래 멈췄다 오면 따라잡지 않고 다시 맞춘다
    if (now - since >= 500) { loop.fps = Math.round(count * 1000 / (now - since)); count = 0; since = now }
    frameT = now
    update((now - last) / 1000)
    last = now
    render()
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
