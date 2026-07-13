import { CHAR_W, drawText, LINE_H } from "./font"
import { down, press, release, tick as tickMessage } from "./messages"
import { translateOverflow } from "./overflow"
import { renderCommands } from "./render"
import { show } from "./show"
import {
  type CanvasContextLike,
  type CanvasLike,
  type RuntimeProgram,
  SCREEN_SIZE,
  SCREEN_SIZES,
} from "./types"

function renderError(context: CanvasContextLike, screen: number, message: string) {
  context.fillStyle = "#7f1d1d"
  context.fillRect?.(0, 0, screen, screen)
  context.fillStyle = "#ffffff"
  const columns = Math.max(1, Math.floor((screen - 8) / CHAR_W))
  let y = 6
  for (const paragraph of message.split("\n")) {
    const chars = Array.from(paragraph)
    for (let start = 0; start < Math.max(1, chars.length); start += columns) {
      if (y >= screen) {
        return
      }
      drawText(context, chars.slice(start, start + columns).join(""), 4, y)
      y += LINE_H + 1
    }
  }
}

type StartOptions = {
  animate?: boolean
  pointer?: boolean
  keys?: boolean
}

// ブラウザのキー名を言語が扱う短い名前へ。配送しないキーは null
const NAMED_KEYS: Record<string, string> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  " ": "space",
  Enter: "enter",
  Escape: "escape",
}

function normalizeKey(key: string): string | null {
  const named = Object.hasOwn(NAMED_KEYS, key) ? NAMED_KEYS[key] : undefined
  if (named !== undefined) {
    return named
  }
  if (key.length === 1) {
    return key.toLowerCase()
  }
  return null
}

export function start<Model>(
  canvas: CanvasLike,
  program: RuntimeProgram<Model>,
  options: StartOptions = {},
) {
  if (typeof program !== "object" || program === null || !("init" in program)) {
    throw new Error('The program must define "init"')
  }
  if (!("view" in program)) {
    throw new Error('The program must define "view"')
  }
  if (typeof program.view !== "function") {
    throw new Error('The program "view" must be a function')
  }
  if (program.update !== undefined && typeof program.update !== "function") {
    throw new Error('The program "update" must be a function')
  }

  const resolvedOptions = {
    animate: options.animate ?? false,
    pointer: options.pointer ?? true,
    keys: options.keys ?? true,
  }
  if (resolvedOptions.animate && typeof globalThis.requestAnimationFrame !== "function") {
    throw new Error("requestAnimationFrame is not available")
  }

  const context = canvas.getContext("2d")
  if (context === null) {
    throw new Error("2d context is not available")
  }

  // 論理解像度はプログラムの screen 宣言で決まる。表示サイズは CSS に任せる
  const screen = program.screen ?? SCREEN_SIZE
  if (typeof screen !== "number" || !SCREEN_SIZES.has(screen)) {
    throw new Error(`"screen" must be 64, 128, or 256, but got ${show(screen)}`)
  }
  canvas.width = screen
  canvas.height = screen

  let model = program.init
  let frame = -1
  let previousTime: number | null = null
  let stopped = false
  let pointerActive = false
  let keydownActive = false
  let keyupActive = false

  const guarded = <Result>(run: () => Result): Result => {
    try {
      return run()
    } catch (error) {
      const failure = translateOverflow(error) ?? error
      renderError(context, screen, failure instanceof Error ? failure.message : String(failure))
      throw failure
    }
  }

  const render = () => {
    guarded(() => renderCommands(context, program.view(model)))
    return model
  }

  const dispatch = (message: unknown) => {
    if (stopped) {
      throw new Error('Cannot dispatch after "stop" was called')
    }
    model = guarded(() => {
      const next = program.update === undefined ? model : program.update(message, model)
      renderCommands(context, program.view(next))
      return next
    })
    return model
  }

  const handlePointerDown = (event: { offsetX?: number; offsetY?: number }) => {
    const rawX = event.offsetX ?? 0
    const rawY = event.offsetY ?? 0
    const { width, height, clientWidth, clientHeight } = canvas
    const x =
      width && clientWidth && width > 0 && clientWidth > 0 ? rawX * (width / clientWidth) : rawX
    const y =
      height && clientHeight && height > 0 && clientHeight > 0
        ? rawY * (height / clientHeight)
        : rawY
    dispatch(down(x, y))
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.repeat) {
      return
    }
    const key = normalizeKey(event.key)
    if (key !== null) {
      dispatch(press(key))
    }
  }

  const handleKeyUp = (event: KeyboardEvent) => {
    const key = normalizeKey(event.key)
    if (key !== null) {
      dispatch(release(key))
    }
  }

  const handleAnimationFrame = (time: number) => {
    if (stopped) {
      return
    }
    frame = -1
    const dt = previousTime === null ? 0 : time - previousTime
    previousTime = time
    dispatch(tickMessage(dt))
    if (!stopped && typeof globalThis.requestAnimationFrame === "function") {
      frame = globalThis.requestAnimationFrame(handleAnimationFrame)
    }
  }

  render()

  // globalThis に addEventListener が無い環境 (テスト等) では黙って購読を諦める
  const keysSupported =
    resolvedOptions.keys &&
    typeof globalThis.addEventListener === "function" &&
    typeof globalThis.removeEventListener === "function"
  const pointerSupported =
    resolvedOptions.pointer &&
    typeof canvas.addEventListener === "function" &&
    typeof canvas.removeEventListener === "function"

  const cleanup = () => {
    const errors: unknown[] = []
    const attempt = (run: () => void) => {
      try {
        run()
      } catch (error) {
        errors.push(error)
      }
    }

    if (frame !== -1 && typeof globalThis.cancelAnimationFrame === "function") {
      const pending = frame
      frame = -1
      attempt(() => globalThis.cancelAnimationFrame(pending))
    }
    if (pointerActive) {
      pointerActive = false
      attempt(() => canvas.removeEventListener?.("pointerdown", handlePointerDown))
    }
    if (keydownActive) {
      keydownActive = false
      attempt(() => globalThis.removeEventListener("keydown", handleKeyDown))
    }
    if (keyupActive) {
      keyupActive = false
      attempt(() => globalThis.removeEventListener("keyup", handleKeyUp))
    }

    if (errors.length > 0) {
      throw errors[0]
    }
  }

  try {
    if (pointerSupported) {
      pointerActive = true
      canvas.addEventListener!("pointerdown", handlePointerDown)
    }
    if (keysSupported) {
      keydownActive = true
      globalThis.addEventListener("keydown", handleKeyDown)
      keyupActive = true
      globalThis.addEventListener("keyup", handleKeyUp)
    }
    if (resolvedOptions.animate) {
      frame = globalThis.requestAnimationFrame(handleAnimationFrame)
    }
  } catch (error) {
    stopped = true
    try {
      cleanup()
    } catch {
      // Preserve the setup error; cleanup is best-effort when start cannot return a handle.
    }
    throw error
  }

  return {
    dispatch,
    render,
    getModel: () => model,
    stop: () => {
      if (stopped) {
        return
      }
      stopped = true
      cleanup()
    },
  }
}
