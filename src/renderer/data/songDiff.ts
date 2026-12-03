// 곡이 바뀌었을 때 다시 받을 파일만 고른다 (표지 하나 바꿨다고 영상까지 다시 받지 않게). t: 서버가 주는 수정 시각, 영상·음원은 없다(크기로만 본다)
export interface SongFile { name: string; size: number; t?: number }
export const sigsOf = (files: SongFile[]) => Object.fromEntries(files.map(f => [f.name, `${f.size}:${f.t ?? 0}`]))
// had: 이 PC에 받아 둔 파일들의 지문. 모르면 전부 받는다. meta.json은 항상 받는다 (마지막에 받아 완료를 표시)
export const changedFiles = (files: SongFile[], had: Record<string, string> = {}) => files.filter(f => f.name === 'meta.json' || had[f.name] !== `${f.size}:${f.t ?? 0}`)
