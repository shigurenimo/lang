import { circle, clear, fill, frame, rect, sprite, text, textWidth, toText } from "./draw"
import { contains, filter, fold, length, map, range } from "./lists"
import { abs, clamp, cos, floor, max, min, mod, round, sin, sqrt } from "./numbers"
import * as ops from "./ops"
import { random } from "./random"
import { show } from "./show"
import type { TaggedValue } from "./types"

// ランタイムの組み立て場。個々のプリミティブは draw / numbers / lists /
// random / color / guards に住み、ここではコンパイル済みコードが受け取る
// runtime オブジェクトと、名前で参照できる集合 (builtinNames) を組む。
// ctor / noMatch / withArity など「生成コードとの契約」だけがここに直接住む

export { colorOf } from "./color"
export { circle, clear, fill, frame, rect, sprite, text, textWidth, toText } from "./draw"
export { functionOf, listOf, numberOf, sizeOf } from "./guards"
export { contains, filter, fold, length, map, range } from "./lists"
export { abs, clamp, cos, floor, max, min, mod, round, sin, sqrt } from "./numbers"
export { beginDefiningValues, endDefiningValues, random } from "./random"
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

// "!=" は意図的にない。否定は not (a is b) と書く
export function not(value: boolean): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`"not" expects true or false, but got ${show(value)}`)
  }
  return !value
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

// Everything a program can call by name. The compiler resolves references
// against this set and reads each function's .length for arity checking.
// "contains" and "mod" are NOT here — they are infix words in the grammar
// (keywords), and their functions ride on the runtime object below instead.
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
  sin,
  cos,
  sqrt,
  random,
  map,
  filter,
  length,
  range,
  not,
  min,
  max,
  round,
  fold,
}

export const builtinNames = new Set<string>(Object.keys(languageBuiltins))

export const builtins = {
  ctor,
  isCtor,
  noMatch,
  badArity,
  withArity,
  contains,
  mod,
  ...ops,
  ...languageBuiltins,
}
