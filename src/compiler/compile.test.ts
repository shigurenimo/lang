import { describe, expect, test } from "vitest"

import { builtins, ctor } from "../runtime/builtins"
import { compile, evaluate, evaluateFactory } from "./compile"

const source = `
init =
  { x = 80, y = 80 }

update (Tick dt) m =
  { m with x = m.x + dt }

update (Down x y) m =
  { m with x = x, y = y }

view m =
  clear "#111"
  fill "#6cf"
  circle m.x m.y 20
`.trim()

describe("compile", () => {
  test("emits executable JavaScript with mangled names", () => {
    const output = compile(source)
    expect(output).toContain("function _update")
    expect(output).toContain("runtime.circle")
    expect(output).toContain("update: _update")
  })
})

describe("evaluate", () => {
  test("creates a runnable program", () => {
    const program = evaluate(source) as {
      init: { x: number; y: number }
      update: (message: unknown, model: { x: number; y: number }) => { x: number; y: number }
      view: (model: { x: number; y: number }) => unknown[]
    }

    expect(program.update(ctor("Tick", 5), program.init)).toEqual({
      x: 85,
      y: 80,
    })
    expect(program.update(ctor("Down", 10, 20), program.init)).toEqual({
      x: 10,
      y: 20,
    })

    expect(program.view(program.init)).toEqual([
      { kind: "clear", color: "#111" },
      { kind: "fill", color: "#6cf" },
      { kind: "circle", x: 80, y: 80, radius: 20 },
    ])
  })

  test("draws a sprite from a list of strings", () => {
    const program = evaluate(
      [
        'heart = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."]',
        "view m =",
        '  clear "#000"',
        '  fill "#f43f5e"',
        "  sprite heart 10 10",
      ].join("\n"),
    ) as { view: (model: unknown) => unknown[] }

    expect(program.view(0)).toEqual([
      { kind: "clear", color: "#000" },
      { kind: "fill", color: "#f43f5e" },
      {
        kind: "sprite",
        rows: [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."],
        x: 10,
        y: 10,
      },
    ])
  })

  test("pattern-matches Press and Release keyboard messages", () => {
    const program = evaluate(
      ["update (Press key) m = key", 'update (Release _) m = "up"', "update _ m = m"].join("\n"),
    ) as { update: (message: unknown, model: unknown) => unknown }

    expect(program.update(ctor("Press", "left"), "none")).toBe("left")
    expect(program.update(ctor("Release", "left"), "none")).toBe("up")
    expect(program.update(ctor("Tick", 16), "none")).toBe("none")
  })

  test("supports names that are reserved words in JavaScript", () => {
    const program = evaluate("new = 1\nclass = new + 1\nreturn x = x + class")
    expect(program.new).toBe(1)
    expect(program.class).toBe(2)
    expect((program.return as (x: number) => number)(3)).toBe(5)
  })

  test("supports a user definition named runtime", () => {
    const program = evaluate("runtime = 5\nshift x = x + runtime")
    expect((program.shift as (x: number) => number)(1)).toBe(6)
  })

  test("exports a user definition named __proto__ as an own property", () => {
    const program = evaluate("__proto__ = { x = 1 }\nview m = clear \"#000\"")
    expect(Object.hasOwn(program, "__proto__")).toBe(true)
    expect(Object.getPrototypeOf(program)).toBe(Object.prototype)
    expect((program as Record<string, unknown>).__proto__).toEqual({ x: 1 })
  })

  test("supports recursion", () => {
    const program = evaluate("fact 0 = 1\nfact n = n * fact (n - 1)")
    expect((program.fact as (n: number) => number)(5)).toBe(120)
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

  test("keeps = inside strings intact", () => {
    const program = evaluate('eq = "a=b"')
    expect(program.eq).toBe("a=b")
  })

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

  test("explains when no pattern matches, showing the arguments", () => {
    const program = evaluate("half (Even n) = n / 2")
    const half = program.half as (value: unknown) => number
    expect(half(ctor("Even", 4))).toBe(2)
    expect(() => half(ctor("Odd", 3))).toThrow(
      'No pattern of "half" matched: (Odd 3) — add a final clause like "half _ = ..." to handle the rest',
    )
  })
})

describe("runtime guards", () => {
  test("rejects operators on wrong types at the moment they run", () => {
    expect(() => evaluate('bad = "a" + 1')).toThrow(
      '"+" expects two numbers or two strings, but got "a" and 1',
    )
    expect(() => evaluate('bad = -"a"')).toThrow('"-" expects a number, but got "a"')
    expect(() => evaluate("bad = 1 / 0")).toThrow("Cannot divide 1 by zero")
  })

  test("stops an in-language overflow at the drawing builtin boundary", () => {
    // 巨大数の連続二乗で Infinity に達し、circle の座標へ渡る e2e
    // (10^10)^(2^5) = 10^320 は double の最大値を超えて Infinity になる
    const program = evaluate(
      "sq x = x * x\nblow = sq (sq (sq (sq (sq 10000000000))))\nview m = circle blow 10 5",
    )
    const view = program.view as (m: unknown) => unknown
    expect(() => view({})).toThrow('"circle" expects a finite number, but got Infinity')
  })

  test("rejects colors the canvas would silently ignore", () => {
    const program = evaluate('view m = clear "#zzz"')
    const view = program.view as (m: unknown) => unknown
    expect(() => view({})).toThrow(
      '"clear" expects a color like "#0f172a" or "rgb(...)", but got "#zzz"',
    )
  })

  test("hints at parentheses when a call is parsed as subtraction of a function", () => {
    expect(() => evaluate("f x = x\nv = f -1")).toThrow(
      '"-" expects numbers, but got <function> — if you meant a negative argument, write the call like f (-1)',
    )
  })

  test("rejects non-boolean if conditions", () => {
    const program = evaluate("pick x = if x then 1 else 2")
    const pick = program.pick as (x: unknown) => number
    expect(pick(true)).toBe(1)
    expect(() => pick(1)).toThrow('"if" expects true or false, but got 1')
  })

  test("compares records structurally with ==", () => {
    const program = evaluate("same = { x = 1, y = 2 } == { y = 2, x = 1 }")
    expect(program.same).toBe(true)
    expect(() => evaluate("bad = [1, toText] == [2, toText]")).toThrow(
      '"==" cannot compare functions',
    )
    expect(() =>
      evaluate("bad = { x = 1, f = toText } == { x = 2, f = toText }"),
    ).toThrow('"==" cannot compare functions')
  })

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

  test("concatenates strings with +", () => {
    const program = evaluate('v = "score: " + toText 42')
    expect(program.v).toBe("score: 42")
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

  test("a mapped view renders a dynamic number of draw commands", () => {
    const program = evaluate(
      'dot n = circle (n * 30) 50 10\nview m =\n  clear "#111"\n  map dot (range 1 m)',
    )
    const view = program.view as (m: number) => unknown[]
    const drawn = view(3)
    expect(drawn).toHaveLength(2)
    expect(drawn[1]).toEqual([
      { kind: "circle", x: 30, y: 50, radius: 10 },
      { kind: "circle", x: 60, y: 50, radius: 10 },
      { kind: "circle", x: 90, y: 50, radius: 10 },
    ])
  })

  test("constructors and lists stay distinct values", () => {
    const program = evaluate(
      "ready = Ready\ntagged = toText (Tick 16)\nplain = toText [1, 2]\nsame = Tick 16 == Tick 16\ndifferent = [1] == Tick 1",
    )
    expect(program.ready).toEqual(ctor("Ready"))
    expect(program.tagged).toBe("(Tick 16)")
    expect(program.plain).toBe("[1, 2]")
    expect(program.same).toBe(true)
    expect(program.different).toBe(false)
  })

  test("contains rejects functions even when a short-circuit would hide them", () => {
    expect(() => evaluate("bad = contains toText []")).toThrow('"==" cannot compare functions')
    expect(() => evaluate("bad = contains 1 [1, toText]")).toThrow(
      '"==" cannot compare functions',
    )
  })
})

describe("toText", () => {
  test("converts values to text and is arity-checked like any builtin", () => {
    const program = evaluate('color n = "rgb(" + toText n + ", 80, 120)"\nsame = toText { x = 1 }')
    expect((program.color as (n: number) => string)(200)).toBe("rgb(200, 80, 120)")
    expect(program.same).toBe("{ x = 1 }")

    expect(() => evaluate("bad = toText 1 2")).toThrow('"toText" takes 1 argument, but got 2')
    expect(() => evaluate("bad = toText [toText]")).toThrow(
      '"toText" cannot convert a function',
    )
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

describe("program shape at runtime", () => {
  test("an update with the wrong arity dies loudly at the first dispatch", () => {
    const program = evaluate('init = 0\nupdate m = m\nview m = clear "#000"')
    const update = program.update as (message: unknown, model: unknown) => unknown
    expect(() => update(ctor("Tick", 16), 0)).toThrow('"update" takes 1 argument, but got 2')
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

describe("frozen-random guard", () => {
  test("indirect random calls during value definition fail at evaluate time", () => {
    expect(() => evaluate("helper x = random 0 x\nv = helper 5")).toThrow(
      '"random" cannot run while top-level values are being defined — they are computed once. Give the definition a parameter, or roll inside "update".',
    )
    expect(() => evaluate("roll _ = random 0 9\nv = map roll [1, 2]")).toThrow(
      '"random" cannot run while top-level values are being defined',
    )
  })

  test("random works normally after evaluation finishes", () => {
    const program = evaluate("roll _ = random 0 1000000")
    const roll = program.roll as (x: number) => number
    expect(roll(0)).not.toBe(roll(0))
  })

  test("remains active across a nested evaluation", () => {
    const factory = compile("roll _ = random 0 1\nv =\n  x = abs 1\n  roll x")
    const runtime = {
      ...builtins,
      abs: (value: number) => {
        evaluate("nested = 1")
        return Math.abs(value)
      },
    }

    expect(() => evaluateFactory(factory, runtime)).toThrow(
      '"random" cannot run while top-level values are being defined',
    )
  })
})

describe("higher-order function contracts", () => {
  test("rejects the wrong callback arity before looking at list items", () => {
    expect(() => evaluate("add x y = x + y\nout = map add []")).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
    expect(() => evaluate("out = map min []")).toThrow(
      '"map" expects its function to take 1 argument, but got one taking 2 arguments',
    )
  })
})

describe("evaluateFactory", () => {
  test("accepts a custom runtime", () => {
    const seen: number[][] = []
    const program = evaluateFactory(compile("dot = circle 1 2 3"), {
      ...builtins,
      circle: (x: number, y: number, radius: number) => {
        seen.push([x, y, radius])
        return { kind: "circle", x, y, radius }
      },
    })

    expect(program.dot).toEqual({ kind: "circle", x: 1, y: 2, radius: 3 })
    expect(seen).toEqual([[1, 2, 3]])
  })
})
