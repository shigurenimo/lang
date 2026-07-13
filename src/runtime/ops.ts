import { containsFunction, isCtorValue, show } from "./show"

// Runtime guards behind every operator the language has. Compiled code calls
// these instead of the raw JavaScript operators, so a type mismatch fails
// loudly at the moment it happens instead of silently coercing.

export function add(left: unknown, right: unknown): number | string {
  if (typeof left === "number" && typeof right === "number") {
    return left + right
  }
  if (typeof left === "string" && typeof right === "string") {
    return left + right
  }
  throw new Error(
    `"+" expects two numbers or two strings, but got ${show(left)} and ${show(right)}`,
  )
}

export function sub(left: unknown, right: unknown): number {
  return num("-", left) - num("-", right)
}

export function mul(left: unknown, right: unknown): number {
  return num("*", left) * num("*", right)
}

export function div(left: unknown, right: unknown): number {
  const dividend = num("/", left)
  const divisor = num("/", right)
  if (divisor === 0) {
    throw new Error(`Cannot divide ${show(dividend)} by zero`)
  }
  return dividend / divisor
}

export function lt(left: unknown, right: unknown): boolean {
  return num("<", left) < num("<", right)
}

export function gt(left: unknown, right: unknown): boolean {
  return num(">", left) > num(">", right)
}

export function le(left: unknown, right: unknown): boolean {
  return num("<=", left) <= num("<=", right)
}

export function ge(left: unknown, right: unknown): boolean {
  return num(">=", left) >= num(">=", right)
}

export function neg(value: unknown): number {
  if (typeof value !== "number") {
    const hint =
      typeof value === "function"
        ? " — if you meant a negative argument, write the call like f (-1)"
        : ""
    throw new Error(`"-" expects a number, but got ${show(value)}${hint}`)
  }
  return -value
}

export function cond(value: unknown): boolean {
  return bool("if", value)
}

// "if" と "and" / "or" のオペランドが共有するブールガード。短絡のため
// "and" / "or" は式単位でこれを通す (生成コードは && / || のまま)
export function bool(name: string, value: unknown): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`"${name}" expects true or false, but got ${show(value)}`)
  }
  return value
}

export function eq(left: unknown, right: unknown): boolean {
  if (containsFunction(left) || containsFunction(right)) {
    throw new Error('"is" cannot compare functions')
  }

  return eqComparable(left, right, new WeakMap())
}

export function ne(left: unknown, right: unknown): boolean {
  return !eq(left, right)
}

function eqComparable(
  left: unknown,
  right: unknown,
  seen: WeakMap<object, WeakSet<object>>,
): boolean {
  if (typeof left === "object" && left !== null && typeof right === "object" && right !== null) {
    let matches = seen.get(left)
    if (matches?.has(right)) {
      return true
    }
    if (matches === undefined) {
      matches = new WeakSet()
      seen.set(left, matches)
    }
    matches.add(right)
  }

  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => eqComparable(item, right[index], seen))
    )
  }

  if (isCtorValue(left) && isCtorValue(right)) {
    return left.$ === right.$ && eqComparable(left.args, right.args, seen)
  }

  if (isRecord(left) && isRecord(right)) {
    const names = Object.keys(left)
    return (
      names.length === Object.keys(right).length &&
      names.every(
        (name) => Object.hasOwn(right, name) && eqComparable(left[name], right[name], seen),
      )
    )
  }

  return left === right
}

export function field(target: unknown, name: string): unknown {
  if (!isRecord(target)) {
    throw new Error(`Cannot read field "${name}" of ${show(target)}`)
  }
  if (!Object.hasOwn(target, name)) {
    throw new Error(`The record ${show(target)} has no field "${name}"`)
  }
  return target[name]
}

export function update(base: unknown, fields: Record<string, unknown>): Record<string, unknown> {
  if (!isRecord(base)) {
    throw new Error(`Cannot update fields of ${show(base)}`)
  }
  for (const name of Object.keys(fields)) {
    if (!Object.hasOwn(base, name)) {
      throw new Error(`The record ${show(base)} has no field "${name}"`)
    }
  }
  return { ...base, ...fields }
}

// 呼び出し先が関数だと静的に分からない呼び出し (値・ローカル・フィールド経由)
// をここで検査する。素の JS だと "_v is not a function" とマングル名が漏れる
export function callable(value: unknown, label: string): (...args: unknown[]) => unknown {
  if (typeof value === "function") {
    return value as (...args: unknown[]) => unknown
  }
  throw new Error(`Cannot call ${label} like a function — it is ${show(value)}`)
}

export function cons(head: unknown, tail: unknown): unknown[] {
  if (!Array.isArray(tail)) {
    throw new Error(`"::" expects a list on the right, but got ${show(tail)}`)
  }
  return [head, ...tail]
}

function num(operator: string, value: unknown): number {
  if (typeof value !== "number") {
    const hint =
      typeof value === "function"
        ? " — if you meant a negative argument, write the call like f (-1)"
        : ""
    throw new Error(`"${operator}" expects numbers, but got ${show(value)}${hint}`)
  }
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !isCtorValue(value)
}
