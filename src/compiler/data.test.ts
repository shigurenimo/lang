import { describe, expect, test } from "vitest"

import { ctor } from "../runtime/builtins"
import { evaluate } from "./compile"

// レコード・リスト・コンストラクタ・テキスト変換の end-to-end 仕様

describe("records", () => {
  test("rejects reading or updating missing fields", () => {
    const program = evaluate("getY m = m.y\nsetQ m = { m with q = 1 }")
    const getY = program.getY as (m: unknown) => unknown
    const setQ = program.setQ as (m: unknown) => unknown
    expect(getY({ y: 3 })).toBe(3)
    expect(() => getY({ x: 1 })).toThrow('The record { x = 1 } has no field "y"')
    expect(() => getY(5)).toThrow('Cannot read field "y" of 5')
    expect(() => setQ({ x: 1 })).toThrow('The record { x = 1 } has no field "q"')
  })

  test("updates a record through a field path", () => {
    const flat = evaluate("m = { p = { x = 1 } }\nv = { m.p with x = 2 }")
    expect(flat.v).toEqual({ x: 2 })

    const nested = evaluate("m = { p = { x = 1 } }\nv = { m with p = { m.p with x = 2 } }")
    expect(nested.v).toEqual({ p: { x: 2 } })
  })
})

describe("lists", () => {
  test("builds, matches, and folds lists", () => {
    const program = evaluate(
      "sum [] = 0\nsum (x :: rest) = x + sum rest\ntotal = sum [1, 2, 3]\nchain = 1 :: 2 :: [3]\npair [a, b] = a + b\npairSum = pair [40, 2]",
    )
    expect(program.total).toBe(6)
    expect(program.chain).toEqual([1, 2, 3])
    expect(program.pairSum).toBe(42)
  })

  test("map, filter, length, and range are guarded builtins", () => {
    const program = evaluate(
      "double n = n * 2\ndoubled = map double (range 1 3)\nbig n = n > 1\nbigs = filter big [1, 2, 3]\ncount = length [7, 8]",
    )
    expect(program.doubled).toEqual([2, 4, 6])
    expect(program.bigs).toEqual([2, 3])
    expect(program.count).toBe(2)

    expect(() => evaluate("bad = map 1 [1]")).toThrow('"map" expects a function, but got 1')
    expect(() => evaluate("bad = length 5")).toThrow('"length" expects a list, but got 5')
    expect(() => evaluate("bad = 1 :: 2")).toThrow('"::" expects a list on the right, but got 2')
    expect(() => evaluate("bad = filter toText [1]")).toThrow(
      '"filter" expects the function to return true or false, but got "1"',
    )
  })

  test("constructors and lists stay distinct values", () => {
    const program = evaluate(
      "ready = Ready\ntagged = toText (Tick 16)\nplain = toText [1, 2]\nsame = Tick 16 is Tick 16\ndifferent = [1] is Tick 1",
    )
    expect(program.ready).toEqual(ctor("Ready"))
    expect(program.tagged).toBe("(Tick 16)")
    expect(program.plain).toBe("[1, 2]")
    expect(program.same).toBe(true)
    expect(program.different).toBe(false)
  })

  test("contains rejects functions even when a short-circuit would hide them", () => {
    expect(() => evaluate("bad = [] contains toText")).toThrow('"is" cannot compare functions')
    expect(() => evaluate("bad = [1, toText] contains 1")).toThrow('"is" cannot compare functions')
  })
})

describe("toText", () => {
  test("converts values to text and is arity-checked like any builtin", () => {
    const program = evaluate('color n = "rgb(" + toText n + ", 80, 120)"\nsame = toText { x = 1 }')
    expect((program.color as (n: number) => string)(200)).toBe("rgb(200, 80, 120)")
    expect(program.same).toBe("{ x = 1 }")

    expect(() => evaluate("bad = toText 1 2")).toThrow('"toText" takes 1 argument, but got 2')
    expect(() => evaluate("bad = toText [toText]")).toThrow('"toText" cannot convert a function')
    expect(() => evaluate("bad = toText { f = toText }")).toThrow(
      '"toText" cannot convert a function',
    )
    expect(() => evaluate("toText x = x")).toThrow(
      '"toText" is a built-in function and cannot be redefined',
    )
  })
})

describe("abs and clamp", () => {
  test("clamp and abs work end to end and guard their inputs", () => {
    const program = evaluate("v = clamp (abs (-5)) 0 3")
    expect(program.v).toBe(3)

    expect(() => evaluate('bad = abs "a"')).toThrow('"abs" expects a number, but got "a"')
  })
})
