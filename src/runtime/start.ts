import { down, tick as tickMessage } from "./messages"
import { renderCommands } from "./render"
import type { CanvasContextLike, CanvasLike, RuntimeProgram } from "./types"

function renderError(
  context: CanvasContextLike,
  canvas: CanvasLike,
  message: string,
) {
  const width = canvas.width ?? 0
  const height = canvas.height ?? 0
  context.fillStyle = "#7f1d1d"
  context.fillRect?.(0, 0, width, height)
  context.fillStyle = "#fff"
  context.font = "14px monospace"
  const columns = Math.max(1, Math.floor(width / 8))
  let y = 20
  for (const paragraph of message.split("\n")) {
    for (let start = 0; start < paragraph.length; start += columns) {
      context.fillText?.(paragraph.slice(start, start + columns), 8, y)
      y += 20
    }
  }
}

type StartOptions = {
  animate?: boolean
  pointer?: boolean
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

  const resolvedOptions = {
    animate: options.animate ?? false,
    pointer: options.pointer ?? true,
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
        canvas,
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
    },
  }
}
