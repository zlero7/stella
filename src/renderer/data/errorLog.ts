// 오류 기록: 친구 PC에서 "멈췄다"고 할 때 원인을 볼 수 있게 최근 20개를 설정 파일(state.json의 rg.errors)에 남긴다
const KEY = 'rg.errors'
const seen = new Set<string>() // 매 프레임 같은 오류가 나도 파일은 한 번만 쓴다
export function logError(e: unknown, version = '') {
  const err = e as { stack?: string; message?: string } | undefined
  const msg = String(err?.stack ?? err?.message ?? e).slice(0, 600)
  if (seen.has(msg) || seen.size >= 20) return
  seen.add(msg)
  console.error(e)
  try {
    const api = (globalThis as { window?: Window }).window?.api
    let old: unknown[] = []
    try { old = JSON.parse(api?.state?.[KEY] ?? '[]') } catch { /* 깨진 기록은 버린다 */ }
    const text = JSON.stringify([...old, { at: new Date().toISOString(), v: version, msg }].slice(-20))
    if (api?.state) api.state[KEY] = text
    api?.saveState?.(KEY, text)
  } catch { /* 기록하지 못해도 게임은 계속 */ }
}
