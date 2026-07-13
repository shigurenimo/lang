import { describe, expect, test } from "vitest"

import { builtins, ctor } from "../runtime/builtins"
import { compile, evaluate, evaluateFactory } from "./compile"

// コンパイルと評価の機構 (codegen・名前のマングル・factory・ロード時ガード)。
// 言語仕様の e2e は expressions / functions / data / drawing の各テストへ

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
    const program = evaluate('__proto__ = { x = 1 }\nview m = clear "#000"')
    expect(Object.hasOwn(program, "__proto__")).toBe(true)
    expect(Object.getPrototypeOf(program)).toBe(Object.prototype)
    expect((program as Record<string, unknown>).__proto__).toEqual({ x: 1 })
  })

  test("keeps = inside strings intact", () => {
    const program = evaluate('eq = "a=b"')
    expect(program.eq).toBe("a=b")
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
