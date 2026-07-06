import { describe, expect, test } from "bun:test"

import { circle, clear, fill } from "./builtins"
import { start } from "./start"

describe("start", () => {
  test("rejects programs without init or view", () => {
    const canvas = { getContext: () => ({}) }
    expect(() => start(canvas, { view: () => [] } as never)).toThrow(
      'The program must define "init"',
    )
    expect(() => start(canvas, { init: 0 } as never)).toThrow(
      'The program must define "view"',
    )
  })

  test("renders initially and updates on dispatch", () => {
    const listeners = new Map<string, (event: any) => void>()
    const calls: string[] = []
    const context = {
      canvas: { width: 100, height: 100 },
      fillStyle: "",
      beginPath: () => calls.push("beginPath"),
      arc: (x: number, y: number, radius: number) =>
        calls.push(`arc:${x},${y},${radius}`),
      fill: () => calls.push("fill"),
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`fillRect:${x},${y},${width},${height}`),
    }
    const canvas = {
      width: 100,
      height: 100,
      getContext: () => context,
      addEventListener: (type: string, listener: (event: any) => void) =>
        listeners.set(type, listener),
      removeEventListener: (type: string) => listeners.delete(type),
    }

    const runtime = start(
      canvas,
      {
        init: { x: 5, y: 5 },
        update: (message, model) => {
          if (Array.isArray(message) && message[0] === "Down") {
            return { x: message[1] as number, y: message[2] as number }
          }
          return model
        },
        view: (model) => [
          clear("#000"),
          fill("#fff"),
          circle(model.x, model.y, 4),
        ],
      },
      { animate: false, pointer: true },
    )

    expect(runtime.getModel()).toEqual({ x: 5, y: 5 })
    expect(listeners.has("pointerdown")).toBe(true)

    listeners.get("pointerdown")?.({ offsetX: 20, offsetY: 30 })
    expect(runtime.getModel()).toEqual({ x: 20, y: 30 })

    runtime.dispatch(["Down", 40, 50])
    expect(runtime.getModel()).toEqual({ x: 40, y: 50 })

    runtime.stop()
    expect(listeners.has("pointerdown")).toBe(false)
    expect(calls).not.toHaveLength(0)
  })
})
