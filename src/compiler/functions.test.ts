import { describe, expect, test } from "vitest"

import { ctor } from "../runtime/builtins"
import { evaluate } from "./compile"

// 関数・パターン照合・呼び出し契約の end-to-end 仕様

describe("pattern matching", () => {
  test("pattern-matches Press and Release keyboard messages", () => {
    const program = evaluate(
      ["update (Press key) m = key", 'update (Release _) m = "up"', "update _ m = m"].join("\n"),
    ) as { update: (message: unknown, model: unknown) => unknown }

    expect(program.update(ctor("Press", "left"), "none")).toBe("left")
    expect(program.update(ctor("Release", "left"), "none")).toBe("up")
    expect(program.update(ctor("Tick", 16), "none")).toBe("none")
  })

  test("matches boolean and negative number patterns", () => {
    const program = evaluate(
      'pick true = "yes"\npick false = "no"\nsign -1 = "neg"\nsign _ = "other"',
    )
    expect((program.pick as (x: boolean) => string)(true)).toBe("yes")
    expect((program.pick as (x: boolean) => string)(false)).toBe("no")
    expect((program.sign as (x: number) => string)(-1)).toBe("neg")
    expect((program.sign as (x: number) => string)(7)).toBe("other")
  })

  test("does not match inherited constructor tags", () => {
    const program = evaluate("read (Tick dt) = dt\nread _ = 0")
    const forged = Object.create({ $: "Tick", args: [16] })
    expect((program.read as (x: unknown) => number)(ctor("Tick", 16))).toBe(16)
    expect((program.read as (x: unknown) => number)(forged)).toBe(0)
  })

  test("explains when no pattern matches, showing the arguments", () => {
    const program = evaluate("half (Even n) = n / 2")
    const half = program.half as (value: unknown) => number
    expect(half(ctor("Even", 4))).toBe(2)
    expect(() => half(ctor("Odd", 3))).toThrow(
      'No pattern of "half" matched: (Odd 3) — add a final clause like "half _ = ..." to handle the rest',
    )
  })
})

describe("recursion and local bindings", () => {
  test("supports recursion", () => {
    const program = evaluate("fact 0 = 1\nfact n = n * fact (n - 1)")
    expect((program.fact as (n: number) => number)(5)).toBe(120)
  })

  test("evaluates local bindings once, in order", () => {
    const program = evaluate("f x =\n  a = x + 1\n  b = a * 2\n  a + b")
    expect((program.f as (x: number) => number)(3)).toBe(12)

    const value = evaluate("v =\n  a = 2\n  a * 21")
    expect(value.v).toBe(42)

    const clauses = evaluate("g 0 =\n  a = 1\n  a\ng n =\n  a = 2\n  a + n")
    const g = clauses.g as (n: number) => number
    expect(g(0)).toBe(1)
    expect(g(5)).toBe(7)
  })

  test("local bindings feed a draw-list result", () => {
    const program = evaluate(
      'view m =\n  shade = "rgb(0, " + toText m + ", 0)"\n  clear "#111"\n  fill shade',
    )
    expect((program.view as (m: number) => unknown)(5)).toEqual([
      { kind: "clear", color: "#111" },
      { kind: "fill", color: "rgb(0, 5, 0)" },
    ])
  })
})

describe("call contracts", () => {
  test("passes functions as values and checks their arity at runtime", () => {
    const program = evaluate("f x y = x\napply g = g 1 2")
    expect((program.apply as (g: unknown) => number)(program.f)).toBe(1)

    expect(() => evaluate("f x y = x\napply g = g 1\nmain = apply f")).toThrow(
      '"f" takes 2 arguments, but got 1',
    )
  })

  test("passes builtins as values and checks their arity at runtime", () => {
    const program = evaluate("f = length\nsizes = map length [[1], [1, 2]]")
    const f = program.f as (...args: unknown[]) => unknown

    expect(f([1, 2, 3])).toBe(3)
    expect(program.sizes).toEqual([1, 2])
    expect(() => f([], 999)).toThrow('"length" takes 1 argument, but got 2')
    expect(() => evaluate("f = length\nbad = f [] 999")).toThrow(
      '"length" takes 1 argument, but got 2',
    )
  })

  test("an update with the wrong arity dies loudly at the first dispatch", () => {
    const program = evaluate('init = 0\nupdate m = m\nview m = clear "#000"')
    const update = program.update as (message: unknown, model: unknown) => unknown
    expect(() => update(ctor("Tick", 16), 0)).toThrow('"update" takes 1 argument, but got 2')
  })

  test("rejects the wrong callback arity before looking at list items", () => {
    expect(() => evaluate("add x y = x + y\nout = map add []")).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
    expect(() => evaluate("out = map min []")).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
  })
})

describe("calling a non-function", () => {
  test("fails with a readable error instead of a raw TypeError", () => {
    const throughValue = evaluate("v = 5\ng x = v x") as {
      g: (x: number) => unknown
    }
    expect(() => throughValue.g(1)).toThrow('Cannot call "v" like a function — it is 5')

    const throughField = evaluate("r = { f = 1 }\ng x = r.f x") as {
      g: (x: number) => unknown
    }
    expect(() => throughField.g(1)).toThrow('Cannot call "f" like a function — it is 1')
  })

  test("higher-order calls through the guard still work", () => {
    const program = evaluate("double n = n * 2\napply f x = f x\nout = apply double 4")
    expect(program.out).toBe(8)
  })
})

describe("blank arguments", () => {
  test("a call with a blank is the function of the blank", () => {
    const program = evaluate(
      [
        "onPad pad d = pad <= d and d <= pad + 32",
        "near = filter (onPad 100 _) [90, 110, 200]",
        "clamped = map (clamp _ 0 8) [-3, 5, 99]",
        "tagged = map (Tick _) [1, 2]",
      ].join("\n"),
    )
    expect(program.near).toEqual([110])
    expect(program.clamped).toEqual([0, 5, 8])
    expect(program.tagged).toEqual([ctor("Tick", 1), ctor("Tick", 2)])
  })

  test("fixed arguments are computed once, when the blank function is made", () => {
    const program = evaluate(
      ["count x y = x + y", "make base = count (base * 10) _", "use = (make 2) 3"].join("\n"),
    )
    expect(program.use).toBe(23)
  })

  test("a blank function still checks its arity loudly", () => {
    const program = evaluate("onPad pad d = pad <= d and d <= pad + 32\nnear = onPad 100 _")
    const near = program.near as (...args: unknown[]) => unknown
    expect(near(110)).toBe(true)
    expect(() => near(1, 2)).toThrow('"onPad … _" takes 1 argument, but got 2')
    expect(() => (near as () => unknown)()).toThrow('"onPad … _" takes 1 argument, but got 0')
  })

  test("forgetting an argument without a blank is still an error", () => {
    expect(() => evaluate("add x y = x + y\ng = add 1")).toThrow(
      '"add" takes 2 arguments, but got 1',
    )
  })

  test("map checks the blank function's arity like any named function", () => {
    expect(() => evaluate("pick a b c = a\nbad = map (pick _ 2 _) [1]")).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
  })
})

describe("runaway recursion", () => {
  test("a load-time overflow names the runaway function", () => {
    expect(() => evaluate("chase x = chase (x + 1)\nv = chase 0")).toThrow(
      '"chase" recursed too deeply — no clause stopped the recursion. Check that a base clause matches and the arguments move toward it',
    )
  })
})
