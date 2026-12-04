import test from 'node:test'
import assert from 'node:assert/strict'
import { logError } from './errorLog.ts'

test('오류 기록: 같은 오류는 한 번만, 최근 20개만 남긴다', () => {
  const saved: string[] = [], state: Record<string, string> = { 'rg.errors': JSON.stringify(Array.from({ length: 20 }, (_, i) => ({ msg: `old${i}` }))) }
  ;(globalThis as any).window = { api: { state, saveState: (_: string, v: string) => saved.push(v) } }
  const quiet = console.error; console.error = () => {}
  logError('boom', '1.0.0'); logError('boom', '1.0.0')
  console.error = quiet
  const list = JSON.parse(state['rg.errors'])
  assert.equal(saved.length, 1); assert.equal(list.length, 20); assert.equal(list.at(-1).msg, 'boom'); assert.equal(list[0].msg, 'old1')
})
