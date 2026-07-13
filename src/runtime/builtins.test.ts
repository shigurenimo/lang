import { describe, expect, test } from "vitest"

import {
  abs,
  circle,
  clamp,
  clear,
  contains,
  cos,
  ctor,
  fill,
  filter,
  floor,
  fold,
  frame,
  isCtor,
  map,
  max,
  min,
  mod,
  noMatch,
  random,
  range,
  rect,
  round,
  show,
  sin,
  sprite,
  sqrt,
  text,
  textWidth,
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

    const forged = Object.create({ $: "Tick", args: [16] })
    expect(show(forged)).toBe("{}")
  })

  test("formats cyclic JS values without overflowing the stack", () => {
    const record: { x: number; self?: unknown } = { x: 1 }
    record.self = record
    const list: unknown[] = []
    list.push(list)

    expect(show(record)).toBe("{ x = 1, self = <cycle> }")
    expect(show(list)).toBe("[<cycle>]")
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

  test("recognizes only own constructor tags", () => {
    const forged = Object.create({ $: "Tick", args: [16] })
    expect(isCtor(ctor("Tick", 16), "Tick", 1)).toBe(true)
    expect(isCtor(forged, "Tick", 1)).toBe(false)
  })
})

describe("draw command validation", () => {
  test("rejects wrong argument types with the offending value", () => {
    expect(() => circle("a" as never, 10, 5)).toThrow('"circle" expects a number, but got "a"')
    expect(() => clear(5 as never)).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got 5',
    )
  })

  test("rejects negative sizes before they reach the canvas", () => {
    expect(() => circle(10, 10, -3)).toThrow('"circle" expects a size of 0 or more, but got -3')
    expect(() => rect(0, 0, -1, 5)).toThrow('"rect" expects a size of 0 or more, but got -1')
    expect(() => rect(0, 0, 5, -2)).toThrow('"rect" expects a size of 0 or more, but got -2')
  })

  test("rejects non-finite coordinates and sizes at the builtin boundary", () => {
    expect(() => circle(Infinity, 10, 5)).toThrow(
      '"circle" expects a finite number, but got Infinity',
    )
    expect(() => circle(10, 10, Infinity)).toThrow(
      '"circle" expects a finite number, but got Infinity',
    )
    expect(() => rect(NaN, 0, 5, 5)).toThrow('"rect" expects a finite number, but got NaN')
  })
})

describe("color validation", () => {
  test("accepts hex and functional color strings", () => {
    expect(clear("#fff")).toMatchObject({ color: "#fff" })
    expect(clear("#0f172a")).toMatchObject({ color: "#0f172a" })
    expect(fill("rgb(0, 5, 0)")).toMatchObject({ color: "rgb(0, 5, 0)" })
    expect(fill("rgb(100%, 0%, 50%)")).toMatchObject({ color: "rgb(100%, 0%, 50%)" })
    expect(fill("rgba(0, 0, 0, 0.5)")).toMatchObject({
      color: "rgba(0, 0, 0, 0.5)",
    })
    expect(fill("hsl(200, 50%, 50%)")).toMatchObject({
      color: "hsl(200, 50%, 50%)",
    })
    expect(fill("hsla(200, 50%, 50%, 75%)")).toMatchObject({
      color: "hsla(200, 50%, 50%, 75%)",
    })
  })

  test("rejects malformed hex, named colors, bad lengths, and invalid functions", () => {
    expect(() => clear("#zzz")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "#zzz"',
    )
    expect(() => clear("red")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "red"',
    )
    expect(() => clear("#12345")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "#12345"',
    )
    expect(() => clear("rgb()")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "rgb()"',
    )
    expect(() => clear("rgb(nope)")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "rgb(nope)"',
    )
    expect(() => clear("rgb(300, 0, 0)")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "rgb(300, 0, 0)"',
    )
    expect(() => clear("rgba(0, 0, 0, wat)")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "rgba(0, 0, 0, wat)"',
    )
    expect(() => clear("hsl(200, 50, 50%)")).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "hsl(200, 50, 50%)"',
    )
  })
})

describe("textWidth", () => {
  test("returns the bitmap-font advance width of a string", () => {
    expect(textWidth("")).toBe(0)
    expect(textWidth("game over")).toBe(45)
    expect(textWidth("ab")).toBe(10)
    expect(textWidth("😀A")).toBe(10)
  })

  test("rejects a non-string with the offending value", () => {
    expect(() => textWidth(5 as never)).toThrow('"textWidth" expects a string, but got 5')
  })
})

describe("text", () => {
  test("rejects non-strings before creating a draw command", () => {
    expect(() => text(42 as never, 0, 0)).toThrow(
      '"text" expects a string, but got 42 — convert it with "toText"',
    )
  })
})

describe("min / max / round", () => {
  test("compute on finite numbers and reject everything else", () => {
    expect(min(3, 7)).toBe(3)
    expect(max(3, 7)).toBe(7)
    expect(round(2.5)).toBe(3)
    expect(round(-2.5)).toBe(-2)
    expect(() => min("a" as never, 1)).toThrow('"min" expects a number, but got "a"')
    expect(() => round(Number.POSITIVE_INFINITY)).toThrow(
      '"round" expects a finite number, but got Infinity',
    )
  })
})

describe("fold", () => {
  test("reduces left with (accumulated, item) and guards its arguments", () => {
    const add = (a: unknown, b: unknown) => (a as number) + (b as number)
    expect(fold(add, 0, [1, 2, 3, 4])).toBe(10)
    expect(fold(add, 100, [])).toBe(100)
    expect(() => fold(5 as never, 0, [])).toThrow('"fold" expects a function, but got 5')
    expect(() => fold((item) => item, 0, [])).toThrow(
      '"fold" expects its function to take 2 arguments, but got one taking 1 argument',
    )
    expect(() => fold(add, 0, 5 as never)).toThrow('"fold" expects a list, but got 5')
  })
})

describe("map / filter", () => {
  test("reject an invalid function even when the list is empty", () => {
    // ガードが要素ごとの評価に紛れていると、空リストで黙って素通りする
    expect(() => map(5 as never, [])).toThrow('"map" expects a function, but got 5')
    expect(() => filter(5 as never, [])).toThrow('"filter" expects a function, but got 5')
    expect(() => map(((a: unknown, _b: unknown) => a) as never, [])).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
    expect(() => filter(((a: unknown, _b: unknown) => a) as never, [])).toThrow(
      '"filter" expects its function to take 1 argument, but got one taking 2 arguments',
    )
    expect(map((x) => (x as number) * 2, [1, 2])).toEqual([2, 4])
    expect(filter((x) => (x as number) > 1, [1, 2])).toEqual([2])
  })
})

describe("contains", () => {
  test("finds values by structural equality", () => {
    expect(contains([3, 1, 2], 1)).toBe(true)
    expect(contains([{ x: 2 }, { x: 1 }], { x: 1 })).toBe(true)
    expect(contains([ctor("Just", 1)], ctor("Just", 1))).toBe(true)
    expect(contains([], 5)).toBe(false)
    expect(() => contains(2 as never, 1)).toThrow('"contains" expects a list, but got 2')
    expect(() => contains([], () => 1)).toThrow('"is" cannot compare functions')
    expect(() => contains([1, () => 1], 1)).toThrow('"is" cannot compare functions')
  })
})

describe("range", () => {
  test("steps by one from fractional starts — floats are legal bounds", () => {
    expect(range(1.5, 4)).toEqual([1.5, 2.5, 3.5])
    expect(range(3, 1)).toEqual([])
    expect(range(Number.MAX_VALUE, Number.MAX_VALUE)).toEqual([Number.MAX_VALUE])
  })

  test("rejects ranges that cannot be built safely", () => {
    expect(() => range(0, 1_000_000)).toThrow(
      '"range" cannot create more than 1000000 items, but got 0 to 1000000',
    )
    expect(() => range(9_007_199_254_740_992, 9_007_199_254_740_994)).toThrow(
      '"range" cannot step by 1 from 9007199254740992',
    )
  })
})

describe("mod", () => {
  test("euclidean remainder works on fractional numbers", () => {
    expect(mod(5.5, 2)).toBe(1.5)
    expect(mod(-1.5, 4)).toBe(2.5)
  })
})

describe("toText", () => {
  test("converts printable values to the text the language would write", () => {
    const cyclic: { self?: unknown } = {}
    cyclic.self = cyclic

    expect(toText(42)).toBe("42")
    expect(toText("hi")).toBe("hi")
    expect(toText(true)).toBe("true")
    expect(toText(ctor("Down", 1, 2))).toBe("(Down 1 2)")
    expect(toText({ x: 1 })).toBe("{ x = 1 }")
    expect(toText(cyclic)).toBe("{ self = <cycle> }")
    expect(() => toText(() => 1)).toThrow('"toText" cannot convert a function')
    expect(() => toText([() => 1])).toThrow('"toText" cannot convert a function')
    expect(() => toText({ f: () => 1 })).toThrow('"toText" cannot convert a function')
    expect(() => toText(ctor("Wrap", () => 1))).toThrow('"toText" cannot convert a function')
  })
})

describe("abs", () => {
  test("returns the magnitude of a number", () => {
    expect(abs(5)).toBe(5)
    expect(abs(-3)).toBe(3)
    expect(abs(0)).toBe(0)
  })

  test("rejects a non-number with the offending value", () => {
    expect(() => abs("a" as never)).toThrow('"abs" expects a number, but got "a"')
  })
})

describe("clamp", () => {
  test("keeps a value within low and high", () => {
    expect(clamp(5, 0, 3)).toBe(3)
    expect(clamp(-1, 0, 3)).toBe(0)
    expect(clamp(2, 0, 3)).toBe(2)
  })

  test("rejects a non-number argument with the offending value", () => {
    expect(() => clamp("a" as never, 0, 3)).toThrow('"clamp" expects a number, but got "a"')
    expect(() => clamp(1, "b" as never, 3)).toThrow('"clamp" expects a number, but got "b"')
    expect(() => clamp(1, 0, "c" as never)).toThrow('"clamp" expects a number, but got "c"')
  })

  test("rejects low greater than high", () => {
    expect(() => clamp(2, 5, 1)).toThrow('"clamp" needs low <= high, but got 5 and 1')
  })
})

describe("floor", () => {
  test("rounds toward negative infinity", () => {
    expect(floor(2.9)).toBe(2)
    expect(floor(-1.1)).toBe(-2)
  })

  test("rejects a non-number", () => {
    expect(() => floor("a" as never)).toThrow('"floor" expects a number, but got "a"')
  })
})

describe("mod", () => {
  test("returns a non-negative euclidean remainder", () => {
    expect(mod(7, 3)).toBe(1)
    expect(mod(-1, 4)).toBe(3)
    expect(mod(-5, 4)).toBe(3)
    expect(mod(1, -4)).toBe(1)
    expect(mod(-1, -4)).toBe(3)
    expect(mod(1, Number.MAX_VALUE)).toBe(1)
    expect(Object.is(mod(-4, 2), -0)).toBe(false)
  })

  test("rejects a zero divisor", () => {
    expect(() => mod(5, 0)).toThrow('"mod" expects a non-zero divisor, but got 0')
  })

  test("rejects a non-number", () => {
    expect(() => mod("a" as never, 3)).toThrow('"mod" expects a number, but got "a"')
  })
})

describe("sin and cos", () => {
  test("work in degrees", () => {
    expect(sin(90)).toBeCloseTo(1)
    expect(sin(0)).toBeCloseTo(0)
    expect(cos(0)).toBeCloseTo(1)
    expect(cos(180)).toBeCloseTo(-1)
    expect(Number.isFinite(sin(Number.MAX_VALUE))).toBe(true)
    expect(Number.isFinite(cos(Number.MAX_VALUE))).toBe(true)
  })

  test("reject non-numbers", () => {
    expect(() => sin("a" as never)).toThrow('"sin" expects a number, but got "a"')
    expect(() => cos("a" as never)).toThrow('"cos" expects a number, but got "a"')
  })
})

describe("sqrt", () => {
  test("returns the square root", () => {
    expect(sqrt(9)).toBe(3)
    expect(sqrt(0)).toBe(0)
  })

  test("rejects a negative input", () => {
    expect(() => sqrt(-1)).toThrow('"sqrt" expects 0 or more, but got -1')
  })

  test("rejects a non-number", () => {
    expect(() => sqrt("a" as never)).toThrow('"sqrt" expects a number, but got "a"')
  })
})

describe("random", () => {
  test("stays within [lo, hi)", () => {
    for (let i = 0; i < 1000; i += 1) {
      const value = random(2, 5)
      expect(value).toBeGreaterThanOrEqual(2)
      expect(value).toBeLessThan(5)
    }
  })

  test("returns lo when lo equals hi", () => {
    expect(random(4, 4)).toBe(4)
  })

  test("stays finite for huge ranges and never rounds up to hi", () => {
    const original = Math.random
    Math.random = () => 0.75
    try {
      const max = Number.MAX_VALUE
      const huge = random(-max, max)
      expect(Number.isFinite(huge)).toBe(true)
      expect(huge).toBeGreaterThanOrEqual(-max)
      expect(huge).toBeLessThan(max)

      const low = 1
      const high = low + Number.EPSILON
      const narrow = random(low, high)
      expect(narrow).toBe(low)
      expect(narrow).toBeLessThan(high)
    } finally {
      Math.random = original
    }
  })

  test("rejects low greater than high", () => {
    expect(() => random(5, 1)).toThrow('"random" needs low <= high, but got 5 and 1')
  })

  test("rejects a non-number", () => {
    expect(() => random("a" as never, 5)).toThrow('"random" expects a number, but got "a"')
  })
})

describe("sprite", () => {
  test("builds a sprite command from a list of strings", () => {
    expect(sprite(["X.", ".X"], 3, 4)).toEqual({
      kind: "sprite",
      rows: ["X.", ".X"],
      x: 3,
      y: 4,
    })
  })

  test("copies and freezes rows after validation", () => {
    const rows = ["X."]
    const command = sprite(rows, 3, 4)

    rows[0] = "o"
    rows.push("XX")

    expect(command.kind).toBe("sprite")
    if (command.kind !== "sprite") {
      throw new Error("expected a sprite command")
    }
    expect(command.rows).toEqual(["X."])
    expect(Object.isFrozen(command.rows)).toBe(true)
  })

  test("rejects rows that are not a list", () => {
    expect(() => sprite(5 as never, 0, 0)).toThrow('"sprite" expects a list of strings, but got 5')
  })

  test("rejects a non-string row with the offending value", () => {
    expect(() => sprite(["X", 5] as never, 0, 0)).toThrow(
      '"sprite" expects a list of strings, but got 5',
    )
  })

  test("rejects a non-number coordinate", () => {
    expect(() => sprite(["X"], "a" as never, 0)).toThrow('"sprite" expects a number, but got "a"')
  })
})

describe("draw commands", () => {
  test("are immutable once validated", () => {
    const command = clear("#000")
    expect(Object.isFrozen(command)).toBe(true)
    expect(Reflect.set(command, "color", "red")).toBe(false)
    expect(command).toEqual({ kind: "clear", color: "#000" })
  })

  test("clear", () => {
    expect(clear("#000")).toEqual({ kind: "clear", color: "#000" })
  })

  test("fill", () => {
    expect(fill("#fff")).toEqual({ kind: "fill", color: "#fff" })
  })

  test("frame", () => {
    expect(frame(1, 2, 10, 5)).toEqual({
      kind: "frame",
      x: 1,
      y: 2,
      width: 10,
      height: 5,
    })
  })

  test("frame rejects a negative size", () => {
    expect(() => frame(0, 0, -1, 5)).toThrow('"frame" expects a size of 0 or more, but got -1')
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
})
