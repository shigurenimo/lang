import { describe, expect, test } from "vitest"

import { circle, clear, fill, frame, rect, sprite, text } from "./builtins"
import { renderCommands } from "./render"

describe("renderCommands", () => {
  test("rejects values that are not draw commands", () => {
    expect(() => renderCommands({}, [clear("#111"), 5 as never])).toThrow(
      '"view" must return draw commands, but got 5',
    )
  })

  test("rejects a record that merely looks like a draw command", () => {
    // "kind" は普通のフィールド名なので、形だけならレコードで偽造できて
    // しまう。ビルトインの焼き印がないものは検証済みとは見なさない
    expect(() => renderCommands({}, [{ kind: "clear", color: "red" } as never])).toThrow(
      '"view" must return draw commands, but got { kind = "clear", color = "red" }',
    )
  })

  test("rejects cyclic draw lists without overflowing the stack", () => {
    const value: unknown[] = []
    value.push(value)

    expect(() => renderCommands({}, value as never)).toThrow(
      '"view" must return draw commands, but got [<cycle>]',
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

  test("clips circle scanlines to the fixed screen", () => {
    const calls: number[][] = []
    const context = {
      canvas: { width: 64, height: 64 },
      fillRect: (...args: number[]) => calls.push(args),
    }

    renderCommands(context, circle(32, 32, 100_000))

    expect(calls).toHaveLength(64)
    expect(calls.every((args) => args.every(Number.isFinite))).toBe(true)
    expect(calls.every(([, , width, height]) => width === 64 && height === 1)).toBe(true)
  })

  test("unknown characters render the fallback box, visibly, without throwing", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }

    // 改行や絵文字などグリフ表にない文字は □ (14px) として見える形で描かれる
    renderCommands(context, [text("\n", 0, 0)])
    expect(calls).toHaveLength(14)
  })

  test("sprite rows may be ragged — each row rasterizes independently", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }

    renderCommands(context, [sprite(["X", "XXX"], 0, 0)])
    expect(calls).toEqual(["0,0,1,1", "0,1,1,1", "1,1,1,1", "2,1,1,1"])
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

  test("rasterizes a frame as four 1px integer rects", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }

    renderCommands(context, [fill("#fff"), frame(2, 3, 10, 5)])

    expect(calls).toEqual([
      "2,3,10,1", // top
      "2,7,10,1", // bottom
      "2,3,1,5", // left
      "11,3,1,5", // right
    ])
  })

  test("does not draw a frame whose rounded width or height is zero", () => {
    const calls: number[][] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillRect: (...args: number[]) => calls.push(args),
    }

    renderCommands(context, [frame(10, 10, 0, 5), frame(10, 10, 5, 0.4)])
    expect(calls).toEqual([])
  })

  test("draws only X cells of a sprite in the current fill color", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }

    renderCommands(context, [fill("#f43f5e"), sprite([".X.", "X.X"], 10, 20)])

    expect(context.fillStyle).toBe("#f43f5e")
    expect(calls).toEqual(["11,20,1,1", "10,21,1,1", "12,21,1,1"])
  })

  test("rejects sprite rows with unexpected characters at draw time", () => {
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: () => {},
    }

    expect(() => renderCommands(context, sprite(["Xo"], 0, 0))).toThrow(
      '"sprite" rows may only contain "X", "." or spaces, but got "o"',
    )
    expect(() => renderCommands(context, sprite(["😀"], 0, 0))).toThrow(
      '"sprite" rows may only contain "X", "." or spaces, but got "😀"',
    )
  })
})
