import { numberOf } from "./guards"
import { show } from "./show"

// 意図的な不純。書き味を優先し update の純粋性を手放している (README 設計節参照)
// トップレベル値の初期化中は random を拒否する。値は一度しか計算されない
// ので、その間の乱数は「新しい出目のつもりが凍結されている」バグにしかならない
let definingValueDepth = 0

export function beginDefiningValues(): void {
  definingValueDepth += 1
}

export function endDefiningValues(): void {
  definingValueDepth = Math.max(0, definingValueDepth - 1)
}

export function random(low: number, high: number): number {
  if (definingValueDepth > 0) {
    throw new Error(
      '"random" cannot run while top-level values are being defined — they are computed once. Give the definition a parameter, or roll inside "update".',
    )
  }
  const lo = numberOf("random", low)
  const hi = numberOf("random", high)
  if (lo > hi) {
    throw new Error(`"random" needs low <= high, but got ${show(lo)} and ${show(hi)}`)
  }
  if (lo === hi) {
    return lo
  }

  const ratio = Math.random()
  const span = hi - lo
  const value = Number.isFinite(span) ? lo + ratio * span : lo * (1 - ratio) + hi * ratio

  // Floating-point rounding can produce hi for a very narrow interval, and
  // hi - lo can overflow even when both endpoints are finite. The contract is
  // strict: always return a finite value in [lo, hi).
  return Number.isFinite(value) && value >= lo && value < hi ? value : lo
}
