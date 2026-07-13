import { describe, expect, test } from "vitest"

import { evaluate } from "./compile"

// 描画コマンドの end-to-end 仕様。ラスタライズ自体は runtime/render.test.ts

describe("drawing", () => {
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
})
