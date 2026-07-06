import type { CanvasContextLike, DrawCommand, DrawValue } from "./types"

export function renderCommands(context: CanvasContextLike, value: DrawValue) {
  for (const command of flattenCommands(value)) {
    renderCommand(context, command)
  }
}

export function flattenCommands(value: DrawValue): DrawCommand[] {
  if (Array.isArray(value)) {
    return value.flatMap(flattenCommands)
  }

  return [value]
}

function renderCommand(context: CanvasContextLike, command: DrawCommand) {
  switch (command.kind) {
    case "clear": {
      const width = context.canvas?.width ?? 0
      const height = context.canvas?.height ?? 0
      context.fillStyle = command.color
      context.fillRect?.(0, 0, width, height)
      return
    }
    case "fill":
      context.fillStyle = command.color
      return
    case "stroke":
      context.strokeStyle = command.color
      return
    case "lineWidth":
      context.lineWidth = command.value
      return
    case "circle":
      context.beginPath?.()
      context.arc?.(command.x, command.y, command.radius, 0, Math.PI * 2)
      context.fill?.()
      return
    case "rect":
      context.fillRect?.(command.x, command.y, command.width, command.height)
      return
    case "text":
      context.fillText?.(command.value, command.x, command.y)
      return
  }
}
