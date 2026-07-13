import { describe, expect, test } from "vitest"

import { circle, clear, ctor, fill } from "./builtins"
import { isCtorValue } from "./show"
import { start } from "./start"

describe("start", () => {
  test("rejects programs without init or view", () => {
    const canvas = { getContext: () => ({}) }
    expect(() => start(canvas, { view: () => [] } as never)).toThrow(
      'The program must define "init"',
    )
    expect(() => start(canvas, { init: 0 } as never)).toThrow('The program must define "view"')
  })

  test("rejects a non-function update at startup", () => {
    const canvas = { getContext: () => ({ fillRect: () => {} }) }
    expect(() => start(canvas, { init: 0, update: 1, view: () => [] } as never)).toThrow(
      'The program "update" must be a function',
    )
    expect(() => start(canvas, { init: 0, update: false, view: () => [] } as never)).toThrow(
      'The program "update" must be a function',
    )
  })

  test("rejects a non-function view at startup", () => {
    const canvas = { getContext: () => ({ fillRect: () => {} }) }
    expect(() => start(canvas, { init: 0, view: 1 } as never)).toThrow(
      'The program "view" must be a function',
    )
  })

  test("rejects a canvas without a 2d context", () => {
    expect(() => start({ getContext: () => null }, { init: 0, view: () => [] })).toThrow(
      "2d context is not available",
    )
  })

  test("renders initially and updates on dispatch", () => {
    const listeners = new Map<string, (event: any) => void>()
    const calls: string[] = []
    const context = {
      canvas: { width: 100, height: 100 },
      fillStyle: "",
      beginPath: () => calls.push("beginPath"),
      arc: (x: number, y: number, radius: number) => calls.push(`arc:${x},${y},${radius}`),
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
        view: (model) => [clear("#000"), fill("#fff"), circle(model.x, model.y, 4)],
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

    expect(() => start(canvas, { init: 0, view: () => [], screen: 100 })).toThrow(
      '"screen" must be 64, 128, or 256, but got 100',
    )
    expect(() => start(canvas, { init: 0, view: () => [], screen: "big" })).toThrow(
      '"screen" must be 64, 128, or 256, but got "big"',
    )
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

  test("does not create a pointer listener that stop cannot remove", () => {
    let added = false
    const runtime = start(
      {
        getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }),
        addEventListener: () => {
          added = true
        },
      },
      { init: 0, view: () => [] },
      { keys: false },
    )

    expect(added).toBe(false)
    expect(() => runtime.stop()).not.toThrow()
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
          if (isCtorValue(message) && (message.$ === "Press" || message.$ === "Release")) {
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
      // Object.prototype の名前も named key と誤認しない
      expect(() => listeners.get("keydown")?.({ key: "__proto__" })).not.toThrow()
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

  test("checks requestAnimationFrame before subscribing to pointer events", () => {
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame
    Object.defineProperty(globalThis, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: undefined,
    })

    try {
      const added: string[] = []
      const canvas = {
        getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }),
        addEventListener: (type: string) => added.push(type),
        removeEventListener: () => {},
      }

      expect(() =>
        start(canvas, { init: 0, view: () => [] }, { animate: true, pointer: true, keys: false }),
      ).toThrow("requestAnimationFrame is not available")
      expect(added).toEqual([])
    } finally {
      Object.defineProperty(globalThis, "requestAnimationFrame", {
        configurable: true,
        writable: true,
        value: originalRequestAnimationFrame,
      })
    }
  })

  test("ignores an animation frame callback that arrives after stop", () => {
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame
    const originalCancelAnimationFrame = globalThis.cancelAnimationFrame
    let callback: ((time: number) => void) | undefined
    Object.defineProperty(globalThis, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: (next: (time: number) => void) => {
        callback = next
        return 1
      },
    })
    Object.defineProperty(globalThis, "cancelAnimationFrame", {
      configurable: true,
      writable: true,
      value: () => {},
    })

    try {
      const runtime = start(
        { getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }) },
        {
          init: 0,
          update: (_message: unknown, model: number) => model + 1,
          view: () => [],
        },
        { animate: true, pointer: false, keys: false },
      )

      runtime.stop()
      expect(() => callback?.(16)).not.toThrow()
      expect(runtime.getModel()).toBe(0)
    } finally {
      Object.defineProperty(globalThis, "requestAnimationFrame", {
        configurable: true,
        writable: true,
        value: originalRequestAnimationFrame,
      })
      Object.defineProperty(globalThis, "cancelAnimationFrame", {
        configurable: true,
        writable: true,
        value: originalCancelAnimationFrame,
      })
    }
  })

  test("uses a nullable first-frame marker when the first timestamp is zero", () => {
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame
    const originalCancelAnimationFrame = globalThis.cancelAnimationFrame
    const callbacks: Array<(time: number) => void> = []
    Object.defineProperty(globalThis, "requestAnimationFrame", {
      configurable: true,
      writable: true,
      value: (next: (time: number) => void) => {
        callbacks.push(next)
        return callbacks.length
      },
    })
    Object.defineProperty(globalThis, "cancelAnimationFrame", {
      configurable: true,
      writable: true,
      value: () => {},
    })

    try {
      const deltas: number[] = []
      const runtime = start(
        { getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }) },
        {
          init: 0,
          update: (message: unknown, model: number) => {
            if (isCtorValue(message) && message.$ === "Tick") {
              deltas.push(message.args[0] as number)
            }
            return model
          },
          view: () => [],
        },
        { animate: true, pointer: false, keys: false },
      )

      callbacks.shift()?.(0)
      callbacks.shift()?.(16)
      expect(deltas).toEqual([0, 16])
      runtime.stop()
    } finally {
      Object.defineProperty(globalThis, "requestAnimationFrame", {
        configurable: true,
        writable: true,
        value: originalRequestAnimationFrame,
      })
      Object.defineProperty(globalThis, "cancelAnimationFrame", {
        configurable: true,
        writable: true,
        value: originalCancelAnimationFrame,
      })
    }
  })

  test("rolls back listeners when setup fails partway through", () => {
    const originalAdd = globalThis.addEventListener
    const originalRemove = globalThis.removeEventListener
    const globalRemoved: string[] = []
    globalThis.addEventListener = ((type: string) => {
      if (type === "keyup") {
        throw new Error("keyup setup failed")
      }
    }) as typeof globalThis.addEventListener
    globalThis.removeEventListener = ((type: string) => {
      globalRemoved.push(type)
    }) as typeof globalThis.removeEventListener

    try {
      const canvasRemoved: string[] = []
      const canvas = {
        getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }),
        addEventListener: () => {},
        removeEventListener: (type: string) => canvasRemoved.push(type),
      }

      expect(() => start(canvas, { init: 0, view: () => [] })).toThrow("keyup setup failed")
      expect(canvasRemoved).toEqual(["pointerdown"])
      expect(globalRemoved).toEqual(["keydown", "keyup"])
    } finally {
      globalThis.addEventListener = originalAdd
      globalThis.removeEventListener = originalRemove
    }
  })

  test("attempts every listener cleanup before rethrowing the first failure", () => {
    const originalAdd = globalThis.addEventListener
    const originalRemove = globalThis.removeEventListener
    const globalRemoved: string[] = []
    globalThis.addEventListener = (() => {}) as typeof globalThis.addEventListener
    globalThis.removeEventListener = ((type: string) => {
      globalRemoved.push(type)
    }) as typeof globalThis.removeEventListener

    try {
      const runtime = start(
        {
          getContext: () => ({ canvas: { width: 0, height: 0 }, fillRect: () => {} }),
          addEventListener: () => {},
          removeEventListener: () => {
            throw new Error("pointer cleanup failed")
          },
        },
        { init: 0, view: () => [] },
      )

      expect(() => runtime.stop()).toThrow("pointer cleanup failed")
      expect(globalRemoved).toEqual(["keydown", "keyup"])
      expect(() => runtime.stop()).not.toThrow()
    } finally {
      globalThis.addEventListener = originalAdd
      globalThis.removeEventListener = originalRemove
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

    expect(() => runtime.dispatch(ctor("Down", 1, 2))).toThrow('No pattern of "update" matched')
    // 赤いオーバーレイ (全面 fillRect) と、ピクセルフォントの 1px 矩形群
    expect(calls.some((call) => call === "fillRect:0,0,256,256")).toBe(true)
    expect(calls.filter((call) => call.endsWith(",1,1")).length).toBeGreaterThan(50)
  })

  test("translates a runaway recursion into a readable error naming the function", () => {
    const context = {
      canvas: { width: 256, height: 256 },
      fillStyle: "",
      fillRect: () => {},
    }
    const canvas = { getContext: () => context }

    // コンパイル済みコードと同じ「_ プレフィックスのマングル名」を持つ暴走関数
    function _spin(n: number): number {
      return _spin(n + 1)
    }

    const runtime = start(canvas, {
      init: 0,
      update: () => _spin(0),
      view: () => [],
    })

    expect(() => runtime.dispatch(ctor("Tick", 16))).toThrow(
      '"spin" recursed too deeply — no clause stopped the recursion. Check that a base clause matches and the arguments move toward it',
    )
  })

  test("wraps runtime error text without splitting Unicode characters", () => {
    const calls: string[] = []
    const context = {
      canvas: { width: 64, height: 64 },
      fillStyle: "",
      fillRect: (x: number, y: number, width: number, height: number) =>
        calls.push(`${x},${y},${width},${height}`),
    }
    const runtime = start(
      { getContext: () => context },
      {
        screen: 64,
        init: 0,
        update: () => {
          throw new Error("          😀")
        },
        view: () => [],
      },
      { pointer: false, keys: false },
    )

    expect(() => runtime.dispatch(ctor("Down", 0, 0))).toThrow("😀")
    expect(calls.filter((call) => call.endsWith(",1,1"))).toHaveLength(14)
  })

  test("stops drawing an error once the overlay is below the screen", () => {
    const calls: number[][] = []
    const context = {
      canvas: { width: 64, height: 64 },
      fillRect: (...args: number[]) => calls.push(args),
    }
    const runtime = start(
      { getContext: () => context },
      {
        screen: 64,
        init: 0,
        update: () => {
          throw new Error("A".repeat(10_000))
        },
        view: () => [],
      },
      { pointer: false, keys: false },
    )

    expect(() => runtime.dispatch(ctor("Down", 0, 0))).toThrow()
    // background + 8 visible rows * 11 "A" glyphs * 12 pixels per glyph
    expect(calls).toHaveLength(1 + 8 * 11 * 12)
  })
})
