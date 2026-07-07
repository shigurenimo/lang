import { CHAR_W, drawText, LINE_H } from "./font"
import { down, press, release, tick as tickMessage } from "./messages"
import { renderCommands } from "./render"
import { show } from "./show"
import {
  type CanvasContextLike,
  type CanvasLike,
  type RuntimeProgram,
  SCREEN_SIZE,
  SCREEN_SIZES,
} from "./types"

function renderError(
  context: CanvasContextLike,
  screen: number,
  message: string,
) {
  context.fillStyle = "#7f1d1d"
  context.fillRect?.(0, 0, screen, screen)
  context.fillStyle = "#ffffff"
  const columns = Math.max(1, Math.floor((screen - 8) / CHAR_W))
  let y = 6
  for (const paragraph of message.split("\n")) {
    for (
      let start = 0;
      start < Math.max(1, paragraph.length);
      start += columns
    ) {
      drawText(context, paragraph.slice(start, start + columns), 4, y)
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
  const named = NAMED_KEYS[key]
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
  if (typeof program.view !== "function") {
    throw new Error('The program must define "view"')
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

  const resolvedOptions = {
    animate: options.animate ?? false,
    pointer: options.pointer ?? true,
    keys: options.keys ?? true,
  }
  let model = program.init
  let frame = -1
  let previousTime = 0
  let stopped = false

  const guarded = <Result>(run: () => Result): Result => {
    try {
      return run()
    } catch (error) {
      renderError(
        context,
        screen,
        error instanceof Error ? error.message : String(error),
      )
      throw error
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
      const next = program.update ? program.update(message, model) : model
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
      width && clientWidth && width > 0 && clientWidth > 0
        ? rawX * (width / clientWidth)
        : rawX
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
    const dt = previousTime === 0 ? 0 : time - previousTime
    previousTime = time
    dispatch(tickMessage(dt))
    if (typeof globalThis.requestAnimationFrame === "function") {
      frame = globalThis.requestAnimationFrame(handleAnimationFrame)
    }
  }

  render()

  if (resolvedOptions.pointer) {
    canvas.addEventListener?.("pointerdown", handlePointerDown)
  }

  // globalThis に addEventListener が無い環境 (テスト等) では黙って購読を諦める
  const keysActive =
    resolvedOptions.keys &&
    typeof globalThis.addEventListener === "function" &&
    typeof globalThis.removeEventListener === "function"
  if (keysActive) {
    globalThis.addEventListener("keydown", handleKeyDown)
    globalThis.addEventListener("keyup", handleKeyUp)
  }

  if (resolvedOptions.animate) {
    if (typeof globalThis.requestAnimationFrame !== "function") {
      throw new Error("requestAnimationFrame is not available")
    }
    frame = globalThis.requestAnimationFrame(handleAnimationFrame)
  }

  return {
    dispatch,
    render,
    getModel: () => model,
    stop: () => {
      stopped = true
      if (
        frame !== -1 &&
        typeof globalThis.cancelAnimationFrame === "function"
      ) {
        globalThis.cancelAnimationFrame(frame)
      }
      if (resolvedOptions.pointer) {
        canvas.removeEventListener?.("pointerdown", handlePointerDown)
      }
      if (keysActive) {
        globalThis.removeEventListener("keydown", handleKeyDown)
        globalThis.removeEventListener("keyup", handleKeyUp)
      }
    },
  }
}
