import { describe, expect, test } from "vitest"

import { evaluate } from "./compile"

// 式と演算子の end-to-end 仕様。README の Expressions 章に対応する

describe("arithmetic and comparison", () => {
  test("rejects operators on wrong types at the moment they run", () => {
    expect(() => evaluate('bad = "a" + 1')).toThrow(
      '"+" expects two numbers or two strings, but got "a" and 1',
    )
    expect(() => evaluate('bad = -"a"')).toThrow('"-" expects a number, but got "a"')
    expect(() => evaluate("bad = 1 / 0")).toThrow("Cannot divide 1 by zero")
  })

  test("concatenates strings with +", () => {
    const program = evaluate('v = "score: " + toText 42')
    expect(program.v).toBe("score: 42")
  })

  test("compiles unary minus", () => {
    const program = evaluate("flip x = -x + 1")
    expect((program.flip as (x: number) => number)(5)).toBe(-4)
  })

  test("unary minus negates the whole call, not just the callee", () => {
    const program = evaluate("absOf n = if n < 0 then -n else n\nflip b = -absOf b")
    const flip = program.flip as (b: number) => number
    expect(flip(5)).toBe(-5)
    expect(flip(-3)).toBe(-3)
  })

  test("hints at parentheses when a call is parsed as subtraction of a function", () => {
    expect(() => evaluate("f x = x\nv = f -1")).toThrow(
      '"-" expects numbers, but got <function> — if you meant a negative argument, write the call like f (-1)',
    )
  })
})

describe("booleans", () => {
  test("rejects non-boolean if conditions", () => {
    const program = evaluate("pick x = if x then 1 else 2")
    const pick = program.pick as (x: unknown) => number
    expect(pick(true)).toBe(1)
    expect(() => pick(1)).toThrow('"if" expects true or false, but got 1')
  })

  test("and / or short-circuit and reject non-boolean operands", () => {
    const program = evaluate(
      [
        "inside x = 0 <= x and x <= 9",
        "edge x = x is 0 or x is 9",
        "safeHalf n = if n is not 0 and 10 / n > 1 then 1 else 0",
      ].join("\n"),
    )
    const inside = program.inside as (x: number) => boolean
    const edge = program.edge as (x: number) => boolean
    const safeHalf = program.safeHalf as (n: number) => number

    expect(inside(5)).toBe(true)
    expect(inside(10)).toBe(false)
    expect(edge(0)).toBe(true)
    expect(edge(5)).toBe(false)
    // 左が false なら右の 10 / 0 は評価されない (短絡)
    expect(safeHalf(0)).toBe(0)
    expect(safeHalf(4)).toBe(1)

    expect(() => evaluate("bad = 1 and true")).toThrow('"and" expects true or false, but got 1')
    expect(() => evaluate("bad = false or 2")).toThrow('"or" expects true or false, but got 2')
  })

  test("not negates booleans and rejects everything else", () => {
    const program = evaluate("flip b = not b")
    const flip = program.flip as (b: unknown) => boolean
    expect(flip(true)).toBe(false)
    expect(flip(false)).toBe(true)
    expect(() => flip(5)).toThrow('"not" expects true or false, but got 5')
  })
})

describe("is and is not", () => {
  test("compares records structurally with is", () => {
    const program = evaluate("same = { x = 1, y = 2 } is { y = 2, x = 1 }")
    expect(program.same).toBe(true)
    expect(() => evaluate("bad = [1, toText] is [2, toText]")).toThrow(
      '"is" cannot compare functions',
    )
    expect(() => evaluate("bad = { x = 1, f = toText } is { x = 2, f = toText }")).toThrow(
      '"is" cannot compare functions',
    )
  })

  test("is not is structural inequality, and not still negates a parenthesized value", () => {
    const program = evaluate(
      ["different = 1 is not 2\nsame = { x = 1 } is not { x = 1 }", "flip b = b is (not b)"].join(
        "\n",
      ),
    )
    expect(program.different).toBe(true)
    expect(program.same).toBe(false)
    expect((program.flip as (b: boolean) => boolean)(true)).toBe(false)
    expect(() => evaluate("bad = toText is not toText")).toThrow('"is" cannot compare functions')
  })

  test("guides == and != writers to is", () => {
    expect(() => evaluate("bad = 1 == 1")).toThrow('Write "is" instead of "==" to compare values')
    expect(() => evaluate("bad = 1 != 1")).toThrow(
      'Write "is not" instead of "!=" to compare values',
    )
    expect(() => evaluate("pick x = if x = 1 then 2 else 3")).toThrow(
      'To compare values write "is" — "=" only defines a name',
    )
  })
})

describe("infix words", () => {
  test("contains and mod work infix and guide the old prefix spelling", () => {
    const program = evaluate(
      ["hit = [1, 2, 3] contains 2", "miss = [1] contains 9", "wrapped = (-1) mod 16"].join("\n"),
    )
    expect(program.hit).toBe(true)
    expect(program.miss).toBe(false)
    expect(program.wrapped).toBe(15)

    expect(() => evaluate("bad = contains 1 [1]")).toThrow(
      'Write "list contains value" — "contains" goes between its operands',
    )
    expect(() => evaluate("bad = mod 5 2")).toThrow(
      'Write "a mod b" — "mod" goes between its operands',
    )
    expect(() => evaluate("bad = 1 contains 1")).toThrow('"contains" expects a list, but got 1')
    expect(() => evaluate('bad = 5 mod "a"')).toThrow('"mod" expects a number, but got "a"')
  })
})
