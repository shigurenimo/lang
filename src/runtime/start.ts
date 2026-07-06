import { down, tick as tickMessage } from "./messages"
import { renderCommands } from "./render"
import type { CanvasLike, RuntimeProgram } from "./types"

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

  const render = () => {
    renderCommands(context, program.view(model))
    return model
  }

  const dispatch = (message: unknown) => {
    model = program.update ? program.update(message, model) : model
    render()
    return model
  }

  const handlePointerDown = (event: { offsetX?: number; offsetY?: number }) => {
    dispatch(down(event.offsetX ?? 0, event.offsetY ?? 0))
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
