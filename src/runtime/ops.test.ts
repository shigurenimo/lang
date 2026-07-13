import { describe, expect, test } from "vitest"

import { ctor } from "./builtins"
import { add, bool, cond, cons, div, eq, field, ge, gt, le, lt, mul, neg, sub, update } from "./ops"

describe("arithmetic guards", () => {
  test("compute on numbers", () => {
    expect(add(1, 2)).toBe(3)
    expect(sub(5, 2)).toBe(3)
    expect(mul(4, 2)).toBe(8)
    expect(div(9, 3)).toBe(3)
    expect(lt(1, 2)).toBe(true)
    expect(gt(1, 2)).toBe(false)
    expect(le(2, 2)).toBe(true)
    expect(le(3, 2)).toBe(false)
    expect(ge(2, 2)).toBe(true)
    expect(ge(1, 2)).toBe(false)
    expect(neg(5)).toBe(-5)
  })

  test("reject non-numbers with the offending value", () => {
    expect(() => sub(1, ctor("Tick", 16))).toThrow('"-" expects numbers, but got (Tick 16)')
    expect(() => lt(true, 1)).toThrow('"<" expects numbers, but got true')
    expect(() => le("a", 1)).toThrow('"<=" expects numbers, but got "a"')
    expect(() => ge(1, "b")).toThrow('">=" expects numbers, but got "b"')
    expect(() => neg("a")).toThrow('"-" expects a number, but got "a"')
  })

  test("+ also concatenates strings, but only same-typed operands", () => {
    expect(add("a", "b")).toBe("ab")
    expect(() => add("a", 1)).toThrow('"+" expects two numbers or two strings, but got "a" and 1')
  })

  test("hints at parentheses when an operator receives a function", () => {
    expect(() => sub(() => 1, 1)).toThrow(
      '"-" expects numbers, but got <function> — if you meant a negative argument, write the call like f (-1)',
    )
    expect(() => neg(() => 1)).toThrow(
      '"-" expects a number, but got <function> — if you meant a negative argument, write the call like f (-1)',
    )
  })

  test("reject division by zero", () => {
    expect(() => div(1, 0)).toThrow("Cannot divide 1 by zero")
    expect(() => div(0, 0)).toThrow("Cannot divide 0 by zero")
  })
})

describe("cons", () => {
  test("prepends to a list and rejects non-lists", () => {
    expect(cons(1, [2, 3])).toEqual([1, 2, 3])
    expect(cons("a", [])).toEqual(["a"])
    expect(() => cons(1, 2)).toThrow('"::" expects a list on the right, but got 2')
  })
})

describe("cond", () => {
  test("passes booleans through and rejects everything else", () => {
    expect(cond(true)).toBe(true)
    expect(cond(false)).toBe(false)
    expect(() => cond(1)).toThrow('"if" expects true or false, but got 1')
    expect(() => cond("yes")).toThrow('"if" expects true or false, but got "yes"')
  })
})

describe("bool", () => {
  test("guards and / or operands with the operator name", () => {
    expect(bool("and", true)).toBe(true)
    expect(bool("or", false)).toBe(false)
    expect(() => bool("and", 1)).toThrow('"and" expects true or false, but got 1')
    expect(() => bool("or", "yes")).toThrow('"or" expects true or false, but got "yes"')
  })
})

describe("eq", () => {
  test("compares records and tagged values structurally", () => {
    expect(eq(1, 1)).toBe(true)
    expect(eq(1, 2)).toBe(false)
    expect(eq("a", "a")).toBe(true)
    expect(eq({ x: 1, y: 2 }, { y: 2, x: 1 })).toBe(true)
    expect(eq({ x: 1 }, { x: 1, y: 2 })).toBe(false)
    expect(eq(ctor("Down", 1, 2), ctor("Down", 1, 2))).toBe(true)
    expect(eq([1, 2], [1, 2])).toBe(true)
    expect(eq(ctor("Down", 1), ctor("Tick", 1))).toBe(false)
    expect(eq(ctor("Down", 1), { $: "Down", args: [1] })).toBe(true)
    expect(eq({ p: { x: 1 } }, { p: { x: 1 } })).toBe(true)
  })

  test("returns false across types and rejects functions", () => {
    expect(eq(1, "1")).toBe(false)
    expect(eq({ x: 1 }, ctor("X", 1))).toBe(false)
    expect(() => eq(() => 1, 1)).toThrow('"is" cannot compare functions')
    expect(() => eq([1, () => 1], [2, () => 1])).toThrow('"is" cannot compare functions')
    expect(() => eq({ x: 1, f: () => 1 }, { x: 2, f: () => 1 })).toThrow(
      '"is" cannot compare functions',
    )
    expect(() =>
      eq(
        ctor("Wrap", 1, () => 1),
        ctor("Wrap", 2, () => 1),
      ),
    ).toThrow('"is" cannot compare functions')
  })

  test("compares cyclic JS values without overflowing the stack", () => {
    const left: { x: number; self?: unknown; f?: unknown } = { x: 1 }
    left.self = left
    const right: { x: number; self?: unknown } = { x: 1 }
    right.self = right
    const different: { x: number; self?: unknown } = { x: 2 }
    different.self = different
    const leftList: unknown[] = []
    leftList.push(leftList)
    const rightList: unknown[] = []
    rightList.push(rightList)

    expect(eq(left, right)).toBe(true)
    expect(eq(left, different)).toBe(false)
    expect(eq(leftList, rightList)).toBe(true)

    left.f = () => 1
    expect(() => eq(left, right)).toThrow('"is" cannot compare functions')
  })
})

describe("field", () => {
  test("reads existing fields and rejects everything else", () => {
    expect(field({ x: 1 }, "x")).toBe(1)
    expect(() => field({ x: 1 }, "y")).toThrow('The record { x = 1 } has no field "y"')
    expect(() => field(5, "x")).toThrow('Cannot read field "x" of 5')
    expect(() => field(ctor("Tick", 1), "x")).toThrow('Cannot read field "x" of (Tick 1)')
  })
})

describe("update", () => {
  test("replaces existing fields and rejects new or invalid ones", () => {
    expect(update({ x: 1, y: 2 }, { x: 9 })).toEqual({ x: 9, y: 2 })
    expect(() => update({ x: 1 }, { q: 1 })).toThrow('The record { x = 1 } has no field "q"')
    expect(() => update(5, { x: 1 })).toThrow("Cannot update fields of 5")
  })
})
