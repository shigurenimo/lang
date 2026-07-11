import { CHAR_W } from "./font"
import * as ops from "./ops"
import { containsFunction, show } from "./show"
import { brandDrawCommand, type DrawCommand, type TaggedValue } from "./types"

export { show } from "./show"

export function ctor(name: string, ...args: unknown[]): TaggedValue {
  return { $: name, args }
}

// パターン照合が使う判定。生成コードから1式で呼べるようにランタイムに置く
export function isCtor(value: unknown, name: string, arity: number): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.hasOwn(value, "$") &&
    Object.hasOwn(value, "args") &&
    (value as TaggedValue).$ === name &&
    Array.isArray((value as TaggedValue).args) &&
    (value as TaggedValue).args.length === arity
  )
}

export function clear(color: string): DrawCommand {
  return brandDrawCommand({ kind: "clear", color: colorOf("clear", color) })
}

export function fill(color: string): DrawCommand {
  return brandDrawCommand({ kind: "fill", color: colorOf("fill", color) })
}

export function circle(x: number, y: number, radius: number): DrawCommand {
  return brandDrawCommand({
    kind: "circle",
    x: numberOf("circle", x),
    y: numberOf("circle", y),
    radius: sizeOf("circle", radius),
  })
}

export function rect(x: number, y: number, width: number, height: number): DrawCommand {
  return brandDrawCommand({
    kind: "rect",
    x: numberOf("rect", x),
    y: numberOf("rect", y),
    width: sizeOf("rect", width),
    height: sizeOf("rect", height),
  })
}

export function frame(x: number, y: number, width: number, height: number): DrawCommand {
  return brandDrawCommand({
    kind: "frame",
    x: numberOf("frame", x),
    y: numberOf("frame", y),
    width: sizeOf("frame", width),
    height: sizeOf("frame", height),
  })
}

export function sprite(rows: unknown, x: number, y: number): DrawCommand {
  if (!Array.isArray(rows)) {
    throw new Error(`"sprite" expects a list of strings, but got ${show(rows)}`)
  }
  for (const row of rows) {
    if (typeof row !== "string") {
      throw new Error(`"sprite" expects a list of strings, but got ${show(row)}`)
    }
  }
  const spriteRows = Object.freeze([...(rows as string[])])
  return brandDrawCommand({
    kind: "sprite",
    rows: spriteRows,
    x: numberOf("sprite", x),
    y: numberOf("sprite", y),
  })
}

export function text(value: string, x: number, y: number): DrawCommand {
  if (typeof value !== "string") {
    throw new Error(`"text" expects a string, but got ${show(value)} — convert it with "toText"`)
  }
  return brandDrawCommand({
    kind: "text",
    value,
    x: numberOf("text", x),
    y: numberOf("text", y),
  })
}

export function toText(value: unknown): string {
  if (containsFunction(value)) {
    throw new Error('"toText" cannot convert a function')
  }
  return typeof value === "string" ? value : show(value)
}

// text と同じ 4x5 フォントの送り幅。文字列を中央寄せするときの手計算を消す
export function textWidth(value: unknown): number {
  if (typeof value !== "string") {
    throw new Error(`"textWidth" expects a string, but got ${show(value)}`)
  }
  return Array.from(value).length * CHAR_W
}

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

// ユークリッド剰余。結果は常に 0 以上なので負値でも安全にラップできる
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

// 度数法。sin 90 == 1 と読める方が図形を置くときに直感的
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
  const value = Number.isFinite(span)
    ? lo + ratio * span
    : lo * (1 - ratio) + hi * ratio

  // Floating-point rounding can produce hi for a very narrow interval, and
  // hi - lo can overflow even when both endpoints are finite. The contract is
  // strict: always return a finite value in [lo, hi).
  return Number.isFinite(value) && value >= lo && value < hi ? value : lo
}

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

function listOf(name: string, value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    throw new Error(`"${name}" expects a list, but got ${show(value)}`)
  }
  return value
}

function functionOf(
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

export function min(a: number, b: number): number {
  return Math.min(numberOf("min", a), numberOf("min", b))
}

export function max(a: number, b: number): number {
  return Math.max(numberOf("max", a), numberOf("max", b))
}

export function round(n: number): number {
  return Math.round(numberOf("round", n))
}

// fold f start list — f は (これまでの値, 要素) の2引数。JS の reduce と同じ向き
export function fold(
  f: (accumulated: unknown, item: unknown) => unknown,
  start: unknown,
  list: unknown[],
): unknown {
  const fn = functionOf("fold", f, 2)
  return listOf("fold", list).reduce((accumulated, item) => fn(accumulated, item), start)
}

// 構造比較 (==) でリストに値が含まれるか
export function contains(value: unknown, list: unknown[]): boolean {
  const items = listOf("contains", list)
  if (containsFunction(value) || items.some((item) => containsFunction(item))) {
    throw new Error('"==" cannot compare functions')
  }
  return items.some((item) => ops.eq(value, item))
}

export function noMatch(name: string, args: unknown[]): never {
  const wildcards = args.map(() => "_").join(" ")
  throw new Error(
    `No pattern of "${name}" matched: ${args.map((arg) => show(arg)).join(", ")} — add a final clause like "${name} ${wildcards} = ..." to handle the rest`,
  )
}

export function badArity(name: string, expected: number, got: number): never {
  throw new Error(
    `"${name}" takes ${expected} argument${expected === 1 ? "" : "s"}, but got ${got}`,
  )
}

export function withArity(
  name: string,
  expected: number,
  fn: unknown,
): (...args: unknown[]) => unknown {
  if (typeof fn !== "function") {
    throw new Error(`Cannot call "${name}" like a function — it is ${show(fn)}`)
  }
  const guarded = (...args: unknown[]) => {
    if (args.length !== expected) {
      badArity(name, expected, args.length)
    }
    return fn(...args)
  }
  Object.defineProperty(guarded, "length", { value: expected })
  return guarded
}

// hex (#rgb / #rrggbb) と、数値が読める rgb()/rgba()/hsl()/hsla() だけ受ける。
// named color ("red" など) や壊れた rgb() は canvas が黙って無視しうるので、
// ここで止める
const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const FUNCTIONAL_COLOR = /^(rgb|rgba|hsl|hsla)\((.*)\)$/
const DECIMAL = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/

function isColor(value: string): boolean {
  if (HEX_COLOR.test(value)) {
    return true
  }
  return isFunctionalColor(value)
}

function isFunctionalColor(value: string): boolean {
  const match = FUNCTIONAL_COLOR.exec(value)
  if (match === null) {
    return false
  }
  const kind = match[1]!
  const parts = match[2]!.split(",").map((part) => part.trim())
  if (kind === "rgb" || kind === "rgba") {
    return (
      parts.length === (kind === "rgb" ? 3 : 4) &&
      parts.slice(0, 3).every(isRgbComponent) &&
      (kind === "rgb" || isAlpha(parts[3]!))
    )
  }
  return (
    parts.length === (kind === "hsl" ? 3 : 4) &&
    isFiniteDecimal(parts[0]!) &&
    isPercent(parts[1]!) &&
    isPercent(parts[2]!) &&
    (kind === "hsl" || isAlpha(parts[3]!))
  )
}

function isRgbComponent(value: string): boolean {
  if (value.endsWith("%")) {
    return isPercent(value)
  }
  const n = decimalValue(value)
  return n !== null && n >= 0 && n <= 255
}

function isPercent(value: string): boolean {
  if (!value.endsWith("%")) {
    return false
  }
  const n = decimalValue(value.slice(0, -1))
  return n !== null && n >= 0 && n <= 100
}

function isAlpha(value: string): boolean {
  if (value.endsWith("%")) {
    return isPercent(value)
  }
  const n = decimalValue(value)
  return n !== null && n >= 0 && n <= 1
}

function isFiniteDecimal(value: string): boolean {
  return decimalValue(value) !== null
}

function decimalValue(value: string): number | null {
  if (!DECIMAL.test(value)) {
    return null
  }
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function colorOf(name: string, value: unknown): string {
  if (typeof value !== "string" || !isColor(value)) {
    throw new Error(
      `"${name}" expects a color like "#0f172a" or "rgb(...)", but got ${show(value)}`,
    )
  }
  return value
}

function numberOf(name: string, value: unknown): number {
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
function sizeOf(name: string, value: unknown): number {
  const size = numberOf(name, value)
  if (size < 0) {
    throw new Error(`"${name}" expects a size of 0 or more, but got ${show(size)}`)
  }
  return size
}

// Everything a program can call by name. The compiler resolves references
// against this set and reads each function's .length for arity checking.
const languageBuiltins = {
  clear,
  fill,
  circle,
  rect,
  frame,
  sprite,
  text,
  toText,
  textWidth,
  abs,
  clamp,
  floor,
  mod,
  sin,
  cos,
  sqrt,
  random,
  map,
  filter,
  length,
  range,
  min,
  max,
  round,
  fold,
  contains,
}

export const builtinNames = new Set<string>(Object.keys(languageBuiltins))

export const builtins = {
  ctor,
  isCtor,
  noMatch,
  badArity,
  withArity,
  ...ops,
  ...languageBuiltins,
}
