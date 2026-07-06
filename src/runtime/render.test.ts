import { describe, expect, test } from "bun:test"

import { circle, clear, fill } from "./builtins"
import { renderCommands } from "./render"

describe("renderCommands", () => {
  test("rejects values that are not draw commands", () => {
    expect(() => renderCommands({}, [clear("#111"), 5 as never])).toThrow(
      '"view" must return draw commands, but got 5',
    )
  })

  test("renders nested command arrays", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 320, height: 240 },
      fillStyle: "",
      beginPath: () => calls.push("beginPath"),
      arc: (x: number, y: number, radius: number) =>
        calls.push(`arc:${x},${y},${radius}`),
      fill: () => calls.push("fill"),
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`fillRect:${x},${y},${width},${height}`),
    }

    renderCommands(context, [clear("#111"), [fill("#6cf"), circle(10, 20, 30)]])

    expect(context.fillStyle).toBe("#6cf")
    expect(calls).toEqual([
      "fillRect:0,0,320,240",
      "beginPath",
      "arc:10,20,30",
      "fill",
    ])
  })
})
