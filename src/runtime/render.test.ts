import { describe, expect, test } from "bun:test"

import { circle, clear, fill, rect, text } from "./builtins"
import { renderCommands } from "./render"

describe("renderCommands", () => {
  test("rejects values that are not draw commands", () => {
    expect(() => renderCommands({}, [clear("#111"), 5 as never])).toThrow(
      '"view" must return draw commands, but got 5',
    )
  })

  test("renders nested command arrays with scanline circles", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`fillRect:${x},${y},${width},${height}`),
    }

    renderCommands(context, [clear("#111"), [fill("#6cf"), circle(10, 20, 2)]])

    expect(context.fillStyle).toBe("#6cf")
    // clear + 半径2の円のスキャンライン5本 (すべて整数矩形)
    expect(calls).toEqual([
      "fillRect:0,0,256,256",
      "fillRect:10,18,1,1",
      "fillRect:9,19,3,1",
      "fillRect:8,20,5,1",
      "fillRect:9,21,3,1",
      "fillRect:10,22,1,1",
    ])
  })

  test("rounds fractional coordinates and rasterizes text as pixels", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }

    renderCommands(context, [rect(1.4, 2.6, 3.2, 4.5), text("I", 0, 0)])

    expect(calls[0]).toBe("1,3,3,5")
    // "I" のグリフは 1px 矩形の集まりとして描かれる
    expect(calls.length).toBeGreaterThan(5)
    expect(calls.slice(1).every((c) => c.endsWith(",1,1"))).toBe(true)
  })
})
