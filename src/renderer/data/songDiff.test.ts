import test from 'node:test'
import assert from 'node:assert/strict'
import { changedFiles, sigsOf } from './songDiff.ts'

test('바뀐 파일만 다시 받는다', () => {
  const old = [{ name: 'play.mp4', size: 100 }, { name: 'cover.jpg', size: 5, t: 1 }, { name: 'meta.json', size: 2, t: 1 }]
  const now = [old[0], { name: 'cover.jpg', size: 5, t: 2 }, old[2]]
  assert.deepEqual(changedFiles(now, sigsOf(old)).map(f => f.name), ['cover.jpg', 'meta.json'])
  assert.equal(changedFiles(now).length, 3)
})
