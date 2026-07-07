import { describe, expect, test } from "bun:test"

import { circle, clear, ctor, fill } from "./builtins"
import { isCtorValue } from "./show"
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
          if (isCtorValue(message) && message.$ === "Down") {
            return {
              x: message.args[0] as number,
              y: message.args[1] as number,
            }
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

    runtime.dispatch(ctor("Down", 40, 50))
    expect(runtime.getModel()).toEqual({ x: 40, y: 50 })

    runtime.stop()
    expect(listeners.has("pointerdown")).toBe(false)
    expect(calls).not.toHaveLength(0)
  })

  test("rejects dispatch after stop, but stop is idempotent", () => {
    const context = {
      canvas: { width: 100, height: 100 },
      fillStyle: "",
      fillRect: () => {},
      fillText: () => {},
    }
    const canvas = {
      width: 100,
      height: 100,
      getContext: () => context,
      addEventListener: () => {},
      removeEventListener: () => {},
    }

    const runtime = start(
      canvas,
      { init: 0, update: (_message, model) => model, view: () => [] },
      { animate: false, pointer: true },
    )

    runtime.stop()
    expect(() => runtime.stop()).not.toThrow()
    expect(() => runtime.dispatch(ctor("Down", 1, 2))).toThrow(
      'Cannot dispatch after "stop" was called',
    )
    // reading is still allowed
    expect(runtime.getModel()).toBe(0)
    expect(() => runtime.render()).not.toThrow()
  })

  test("honors the program's screen declaration", () => {
    const context = { canvas: { width: 0, height: 0 }, fillRect: () => {} }
    const canvas = {
      width: 0,
      height: 0,
      getContext: () => context,
      addEventListener: () => {},
      removeEventListener: () => {},
    }

    start(canvas, { init: 0, view: () => [], screen: 128 })
    expect(canvas.width).toBe(128)
    expect(canvas.height).toBe(128)

    start(canvas, { init: 0, view: () => [] })
    expect(canvas.width).toBe(256)

    expect(() =>
      start(canvas, { init: 0, view: () => [], screen: 100 }),
    ).toThrow('"screen" must be 64, 128, or 256, but got 100')
    expect(() =>
      start(canvas, { init: 0, view: () => [], screen: "big" }),
    ).toThrow('"screen" must be 64, 128, or 256, but got "big"')
  })

  test("scales pointer coordinates by the CSS display size", () => {
    const downs: Array<[number, number]> = []
    const handler: { current?: (event: any) => void } = {}
    // 論理解像度は start() が 256 に固定する。表示は 512px (2倍)
    const canvas = {
      width: 0,
      height: 0,
      clientWidth: 512,
      clientHeight: 512,
      getContext: () => ({
        canvas: { width: 400, height: 400 },
        fillRect: () => {},
        fillText: () => {},
      }),
      addEventListener: (_type: string, listener: (event: any) => void) => {
        handler.current = listener
      },
      removeEventListener: () => {},
    }

    start(canvas, {
      init: 0,
      update: (message: unknown, model: number) => {
        if (isCtorValue(message) && message.$ === "Down") {
          downs.push([message.args[0] as number, message.args[1] as number])
        }
        return model
      },
      view: () => [],
    })

    handler.current?.({ offsetX: 100, offsetY: 200 })
    expect(downs).toEqual([[50, 100]])
    expect(canvas.width).toBe(256)
  })

  test("uses raw pointer coordinates without clientWidth", () => {
    const downs: Array<[number, number]> = []
    const handler: { current?: (event: any) => void } = {}
    const canvas = {
      width: 400,
      height: 400,
      getContext: () => ({
        canvas: { width: 400, height: 400 },
        fillRect: () => {},
        fillText: () => {},
      }),
      addEventListener: (_type: string, listener: (event: any) => void) => {
        handler.current = listener
      },
      removeEventListener: () => {},
    }

    start(canvas, {
      init: 0,
      update: (message: unknown, model: number) => {
        if (isCtorValue(message) && message.$ === "Down") {
          downs.push([message.args[0] as number, message.args[1] as number])
        }
        return model
      },
      view: () => [],
    })

    handler.current?.({ offsetX: 100, offsetY: 200 })
    expect(downs).toEqual([[100, 200]])
  })

  test("subscribes to keyboard events and normalizes key names", () => {
    const originalAdd = globalThis.addEventListener
    const originalRemove = globalThis.removeEventListener
    const listeners = new Map<string, (event: any) => void>()
    globalThis.addEventListener = ((type: string, listener: any) => {
      listeners.set(type, listener)
    }) as typeof globalThis.addEventListener
    globalThis.removeEventListener = ((type: string) => {
      listeners.delete(type)
    }) as typeof globalThis.removeEventListener

    try {
      const messages: Array<[string, string]> = []
      const canvas = {
        width: 256,
        height: 256,
        getContext: () => context,
        addEventListener: () => {},
        removeEventListener: () => {},
      }
      const context = {
        canvas: { width: 256, height: 256 },
        fillStyle: "",
        fillRect: () => {},
      }

      const runtime = start(canvas, {
        init: 0,
        update: (message: unknown, model: number) => {
          if (
            isCtorValue(message) &&
            (message.$ === "Press" || message.$ === "Release")
          ) {
            messages.push([message.$, message.args[0] as string])
          }
          return model
        },
        view: () => [],
      })

      expect(listeners.has("keydown")).toBe(true)
      expect(listeners.has("keyup")).toBe(true)

      listeners.get("keydown")?.({ key: "ArrowLeft" })
      listeners.get("keydown")?.({ key: " " })
      listeners.get("keydown")?.({ key: "A" })
      // OS リピートは配送しない
      listeners.get("keydown")?.({ key: "b", repeat: true })
      // 修飾キー単体は配送しない
      listeners.get("keydown")?.({ key: "Shift" })
      listeners.get("keyup")?.({ key: "ArrowLeft" })

      expect(messages).toEqual([
        ["Press", "left"],
        ["Press", "space"],
        ["Press", "a"],
        ["Release", "left"],
      ])

      runtime.stop()
      expect(listeners.has("keydown")).toBe(false)
      expect(listeners.has("keyup")).toBe(false)
    } finally {
      globalThis.addEventListener = originalAdd
      globalThis.removeEventListener = originalRemove
    }
  })

  test("does not subscribe to keyboard events when keys is false", () => {
    const originalAdd = globalThis.addEventListener
    const listeners = new Set<string>()
    globalThis.addEventListener = ((type: string) => {
      listeners.add(type)
    }) as typeof globalThis.addEventListener

    try {
      const context = {
        canvas: { width: 256, height: 256 },
        fillStyle: "",
        fillRect: () => {},
      }
      const canvas = {
        width: 256,
        height: 256,
        getContext: () => context,
        addEventListener: () => {},
        removeEventListener: () => {},
      }

      start(canvas, { init: 0, view: () => [] }, { keys: false })

      expect(listeners.has("keydown")).toBe(false)
      expect(listeners.has("keyup")).toBe(false)
    } finally {
      globalThis.addEventListener = originalAdd
    }
  })

  test("draws runtime errors to the canvas and rethrows", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 400, height: 400 },
      fillStyle: "",
      font: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`fillRect:${x},${y},${width},${height}`),
      fillText: (value: string) => calls.push(`fillText:${value}`),
    }
    const canvas = {
      width: 400,
      height: 400,
      getContext: () => context,
      addEventListener: () => {},
      removeEventListener: () => {},
    }

    const runtime = start(canvas, {
      init: 0,
      update: () => {
        throw new Error('No pattern of "update" matched (Down 1 2)')
      },
      view: () => [],
    })

    expect(() => runtime.dispatch(ctor("Down", 1, 2))).toThrow(
      'No pattern of "update" matched',
    )
    // 赤いオーバーレイ (全面 fillRect) と、ピクセルフォントの 1px 矩形群
    expect(calls.some((call) => call === "fillRect:0,0,256,256")).toBe(true)
    expect(
      calls.filter((call) => call.endsWith(",1,1")).length,
    ).toBeGreaterThan(50)
  })
})
