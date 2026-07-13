import { builtinNames } from "../runtime/builtins"

// "Did you mean" の候補探し。編集距離2以内で最も近い既知の名前を返す

export function suggest(name: string, scope: Set<string>): string {
  let best: string | undefined
  let bestDistance = 3

  for (const candidate of [...scope, ...builtinNames]) {
    const d = distance(name, candidate)
    if (d < bestDistance) {
      bestDistance = d
      best = candidate
    }
  }

  return best === undefined ? "" : `. Did you mean "${best}"?`
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) {
    return 3
  }

  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) {
      next.push(
        Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)),
      )
    }
    row = next
  }
  return row[b.length]!
}
