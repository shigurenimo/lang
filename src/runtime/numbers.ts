import { numberOf } from "./guards"
import { show } from "./show"

// 数値ヘルパー。全引数が numberOf を通るので、NaN / Infinity / 型違いは
// ここで名前入りのエラーになる

export function abs(value: number): number {
  return Math.abs(numberOf("abs", value))
}

export function clamp(value: number, low: number, high: number): number {
  const v = numberOf("clamp", value)
  const lo = numberOf("clamp", low)
  const hi = numberOf("clamp", high)
  if (lo > hi) {
    throw new Error(`"clamp" needs low <= high, but got ${show(lo)} and ${show(hi)}`)
  }
  return v < lo ? lo : v > hi ? hi : v
}

export function floor(value: number): number {
  return Math.floor(numberOf("floor", value))
}

// ユークリッド剰余。結果は常に 0 以上なので負値でも安全にラップできる。
// 言語では中置 (a mod b) — キーワードなので builtinNames には入らない
export function mod(a: number, b: number): number {
  const x = numberOf("mod", a)
  const y = numberOf("mod", b)
  if (y === 0) {
    throw new Error(`"mod" expects a non-zero divisor, but got ${show(y)}`)
  }
  const modulus = Math.abs(y)
  const remainder = x % modulus
  if (remainder === 0) {
    return 0
  }
  return remainder < 0 ? remainder + modulus : remainder
}

// 度数法。sin 90 is 1 と読める方が図形を置くときに直感的
export function sin(degrees: number): number {
  return Math.sin((numberOf("sin", degrees) / 180) * Math.PI)
}

export function cos(degrees: number): number {
  return Math.cos((numberOf("cos", degrees) / 180) * Math.PI)
}

export function sqrt(value: number): number {
  const n = numberOf("sqrt", value)
  if (n < 0) {
    throw new Error(`"sqrt" expects 0 or more, but got ${show(n)}`)
  }
  return Math.sqrt(n)
}

export function min(a: number, b: number): number {
  return Math.min(numberOf("min", a), numberOf("min", b))
}

export function max(a: number, b: number): number {
  return Math.max(numberOf("max", a), numberOf("max", b))
}

export function round(n: number): number {
  return Math.round(numberOf("round", n))
}
