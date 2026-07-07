import { drawText } from "./font"
import { show } from "./show"
import {
  type CanvasContextLike,
  type DrawCommand,
  type DrawValue,
  SCREEN_SIZE,
} from "./types"

export function renderCommands(context: CanvasContextLike, value: DrawValue) {
  for (const command of flattenCommands(value)) {
    renderCommand(context, command)
  }
}

const commandKinds = new Set<DrawCommand["kind"]>([
  "clear",
  "fill",
  "circle",
  "rect",
  "frame",
  "sprite",
  "text",
])

export function flattenCommands(value: DrawValue): DrawCommand[] {
  if (Array.isArray(value)) {
    return value.flatMap(flattenCommands)
  }

  if (
    typeof value !== "object" ||
    value === null ||
    !commandKinds.has(value.kind)
  ) {
    throw new Error(`"view" must return draw commands, but got ${show(value)}`)
  }

  return [value]
}

// すべての描画を整数ピクセルに落とす。円もスキャンラインの矩形列として
// ラスタライズするので、アンチエイリアスによる滲みがどこにも生まれない
function renderCommand(context: CanvasContextLike, command: DrawCommand) {
  switch (command.kind) {
    case "clear": {
      const width = context.canvas?.width ?? SCREEN_SIZE
      const height = context.canvas?.height ?? SCREEN_SIZE
      context.fillStyle = command.color
      context.fillRect?.(0, 0, width, height)
      return
    }
    case "fill":
      context.fillStyle = command.color
      return
    case "circle": {
      const x = Math.round(command.x)
      const y = Math.round(command.y)
      const radius = Math.round(command.radius)
      for (let dy = -radius; dy <= radius; dy += 1) {
        const half = Math.floor(Math.sqrt(radius * radius - dy * dy))
        context.fillRect?.(x - half, y + dy, half * 2 + 1, 1)
      }
      return
    }
    case "rect":
      context.fillRect?.(
        Math.round(command.x),
        Math.round(command.y),
        Math.round(command.width),
        Math.round(command.height),
      )
      return
    case "frame": {
      const x = Math.round(command.x)
      const y = Math.round(command.y)
      const width = Math.round(command.width)
      const height = Math.round(command.height)
      context.fillRect?.(x, y, width, 1)
      context.fillRect?.(x, y + height - 1, width, 1)
      context.fillRect?.(x, y, 1, height)
      context.fillRect?.(x + width - 1, y, 1, height)
      return
    }
    case "sprite": {
      const originX = Math.round(command.x)
      const originY = Math.round(command.y)
      command.rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx += 1) {
          const cell = row[dx]
          if (cell === "X") {
            context.fillRect?.(originX + dx, originY + dy, 1, 1)
          } else if (cell !== "." && cell !== " ") {
            throw new Error(
              `"sprite" rows may only contain "X", "." or spaces, but got "${cell}"`,
            )
          }
        }
      })
      return
    }
    case "text":
      drawText(context, command.value, command.x, command.y)
      return
  }
}
