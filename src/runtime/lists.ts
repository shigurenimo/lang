import { functionOf, listOf, numberOf } from "./guards"
import { eq } from "./ops"
import { containsFunction, show } from "./show"

// リスト操作。高階のものは名前付き関数 (またはその空欄適用) を取り、
// アリティは functionOf が呼び出し前に検査する

export function map(f: (x: unknown) => unknown, list: unknown[]): unknown[] {
  const fn = functionOf("map", f, 1)
  return listOf("map", list).map((item) => fn(item))
}

export function filter(f: (x: unknown) => unknown, list: unknown[]): unknown[] {
  const fn = functionOf("filter", f, 1)
  return listOf("filter", list).filter((item) => {
    const keep = fn(item)
    if (typeof keep !== "boolean") {
      throw new Error(
        `"filter" expects the function to return true or false, but got ${show(keep)}`,
      )
    }
    return keep
  })
}

export function length(list: unknown[]): number {
  return listOf("length", list).length
}

export function range(from: number, to: number): number[] {
  const start = numberOf("range", from)
  const end = numberOf("range", to)
  if (start > end) {
    return []
  }

  const count = Math.floor(end - start) + 1
  if (!Number.isFinite(count) || count > MAX_RANGE_ITEMS) {
    throw new Error(
      `"range" cannot create more than ${MAX_RANGE_ITEMS} items, but got ${show(start)} to ${show(end)}`,
    )
  }

  const items: number[] = []
  for (let index = 0; index < count; index += 1) {
    const n = start + index
    if (items.length > 0 && n === items[items.length - 1]) {
      throw new Error(`"range" cannot step by 1 from ${show(n)}`)
    }
    items.push(n)
  }
  return items
}

const MAX_RANGE_ITEMS = 1_000_000

// fold f start list — f は (これまでの値, 要素) の2引数。JS の reduce と同じ向き
export function fold(
  f: (accumulated: unknown, item: unknown) => unknown,
  start: unknown,
  list: unknown[],
): unknown {
  const fn = functionOf("fold", f, 2)
  return listOf("fold", list).reduce((accumulated, item) => fn(accumulated, item), start)
}

// 構造比較 (is) でリストに値が含まれるか。言語では中置 (list contains value)
// なので、引数も読み順のまま (リストが先)。キーワードなので builtinNames には入らない
export function contains(list: unknown[], value: unknown): boolean {
  const items = listOf("contains", list)
  if (containsFunction(value) || items.some((item) => containsFunction(item))) {
    throw new Error('"is" cannot compare functions')
  }
  return items.some((item) => eq(value, item))
}
