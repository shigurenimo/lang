import { describe, expect, test } from "bun:test"

import {
  abs,
  circle,
  clamp,
  clear,
  ctor,
  fill,
  lineWidth,
  noMatch,
  rect,
  show,
  stroke,
  text,
  toText,
} from "./builtins"

describe("show", () => {
  test("formats values the way the language writes them", () => {
    expect(show(1.5)).toBe("1.5")
    expect(show("hi")).toBe('"hi"')
    expect(show(true)).toBe("true")
    expect(show(ctor("Tick", 16))).toBe("(Tick 16)")
    expect(show(ctor("Down", 10, 20))).toBe("(Down 10 20)")
    expect(show(ctor("Ready"))).toBe("Ready")
    expect(show({ x: 1, y: "a" })).toBe('{ x = 1, y = "a" }')
    expect(show({})).toBe("{}")
    expect(show([1, 2])).toBe("[1, 2]")
  })
})

describe("noMatch", () => {
  test("throws a readable error with a catch-all hint", () => {
    expect(() => noMatch("update", [ctor("Down", 1, 2), { x: 0 }])).toThrow(
      'No pattern of "update" matched: (Down 1 2), { x = 0 }',
    )
  })

  test("suggests a final clause with one wildcard per argument", () => {
    expect(() => noMatch("update", [ctor("Down", 1, 2), { x: 0 }])).toThrow(
      'No pattern of "update" matched: (Down 1 2), { x = 0 } — add a final clause like "update _ _ = ..." to handle the rest',
    )
    expect(() => noMatch("half", [ctor("Odd", 3)])).toThrow(
      'No pattern of "half" matched: (Odd 3) — add a final clause like "half _ = ..." to handle the rest',
    )
  })
})

describe("ctor", () => {
  test("creates tagged value array", () => {
    expect(ctor("Tick", 16)).toEqual({ $: "Tick", args: [16] })
    expect(ctor("Down", 10, 20)).toEqual({ $: "Down", args: [10, 20] })
  })
})

describe("draw command validation", () => {
  test("rejects wrong argument types with the offending value", () => {
    expect(() => circle("a" as never, 10, 5)).toThrow(
      '"circle" expects a number, but got "a"',
    )
    expect(() => clear(5 as never)).toThrow(
      '"clear" expects a color string, but got 5',
    )
    expect(() => text(42 as never, 1, 2)).toThrow(
      '"text" expects a string, but got 42 — convert it with "toText"',
    )
  })

  test("rejects negative sizes before they reach the canvas", () => {
    expect(() => circle(10, 10, -3)).toThrow(
      '"circle" expects a size of 0 or more, but got -3',
    )
    expect(() => rect(0, 0, -1, 5)).toThrow(
      '"rect" expects a size of 0 or more, but got -1',
    )
    expect(() => rect(0, 0, 5, -2)).toThrow(
      '"rect" expects a size of 0 or more, but got -2',
    )
  })
})

describe("toText", () => {
  test("converts any value to the text the language would write", () => {
    expect(toText(42)).toBe("42")
    expect(toText("hi")).toBe("hi")
    expect(toText(true)).toBe("true")
    expect(toText(ctor("Down", 1, 2))).toBe("(Down 1 2)")
    expect(toText({ x: 1 })).toBe("{ x = 1 }")
    expect(() => toText(() => 1)).toThrow('"toText" cannot convert a function')
  })
})

describe("abs", () => {
  test("returns the magnitude of a number", () => {
    expect(abs(5)).toBe(5)
    expect(abs(-3)).toBe(3)
    expect(abs(0)).toBe(0)
  })

  test("rejects a non-number with the offending value", () => {
    expect(() => abs("a" as never)).toThrow(
      '"abs" expects a number, but got "a"',
    )
  })
})

describe("clamp", () => {
  test("keeps a value within low and high", () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(clamp(-1, 0, 3)).toBe(0)
    expect(clamp(2, 0, 3)).toBe(2)
  })

  test("rejects a non-number argument with the offending value", () => {
    expect(() => clamp("a" as never, 0, 3)).toThrow(
      '"clamp" expects a number, but got "a"',
    )
    expect(() => clamp(1, "b" as never, 3)).toThrow(
      '"clamp" expects a number, but got "b"',
    )
    expect(() => clamp(1, 0, "c" as never)).toThrow(
      '"clamp" expects a number, but got "c"',
    )
  })

  test("rejects low greater than high", () => {
    expect(() => clamp(2, 5, 1)).toThrow(
      '"clamp" needs low <= high, but got 5 and 1',
    )
  })
})

describe("draw commands", () => {
  test("clear", () => {
    expect(clear("#000")).toEqual({ kind: "clear", color: "#000" })
  })

  test("fill", () => {
    expect(fill("#fff")).toEqual({ kind: "fill", color: "#fff" })
  })

  test("stroke", () => {
    expect(stroke("#f00")).toEqual({ kind: "stroke", color: "#f00" })
  })

  test("lineWidth", () => {
    expect(lineWidth(3)).toEqual({ kind: "lineWidth", value: 3 })
  })

  test("circle", () => {
    expect(circle(10, 20, 5)).toEqual({
      kind: "circle",
      x: 10,
      y: 20,
      radius: 5,
    })
  })

  test("rect", () => {
    expect(rect(0, 0, 100, 50)).toEqual({
      kind: "rect",
      x: 0,
      y: 0,
      width: 100,
      height: 50,
    })
  })

  test("text", () => {
    expect(text("hello", 10, 20)).toEqual({
      kind: "text",
      value: "hello",
      x: 10,
      y: 20,
    })
  })
})
