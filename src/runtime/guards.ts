import { show } from "./show"

// ランタイム全体で共有する引数ガード。どれも「黙って通さない」ための境界で、
// メッセージには呼び出し元のプリミティブ名がそのまま入る

export function numberOf(name: string, value: unknown): number {
  if (typeof value !== "number") {
    throw new Error(`"${name}" expects a number, but got ${show(value)}`)
  }
  // Infinity/NaN は canvas に渡ると fillRect が黙って無視される。境界で止める
  if (!Number.isFinite(value)) {
    throw new Error(`"${name}" expects a finite number, but got ${show(value)}`)
  }
  return value
}

// 半径や幅は負になれない。canvas に渡ると生の DOM エラーや無描画になるため先に止める
export function sizeOf(name: string, value: unknown): number {
  const size = numberOf(name, value)
  if (size < 0) {
    throw new Error(`"${name}" expects a size of 0 or more, but got ${show(size)}`)
  }
  return size
}

export function listOf(name: string, value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`"${name}" expects a list, but got ${show(value)}`)
  }
  return value
}

export function functionOf(
  name: string,
  value: unknown,
  expectedArity: number,
): (...args: unknown[]) => unknown {
  if (typeof value !== "function") {
    throw new Error(`"${name}" expects a function, but got ${show(value)}`)
  }
  if (value.length !== expectedArity) {
    throw new Error(
      `"${name}" expects its function to take ${expectedArity} argument${expectedArity === 1 ? "" : "s"}, but got one taking ${value.length} argument${value.length === 1 ? "" : "s"}`,
    )
  }
  return value as (...args: unknown[]) => unknown
}
