import test from 'node:test'
import assert from 'node:assert/strict'
import { loop, slowLimit } from './GameLoop.ts'

test('느림 판단 기준: FPS 제한이나 낮은 주사율 화면은 느린 PC로 보지 않는다', () => {
  loop.cap = 0; loop.display = 0
  assert.equal(slowLimit(22), 22)
  loop.cap = 30
  assert.ok(slowLimit(22) > 1000 / 30)
  loop.cap = 0; loop.display = 1000 / 32
  assert.ok(slowLimit(24) > 1000 / 32)
  loop.display = 1000 / 240
  assert.equal(slowLimit(22), 22)
})
