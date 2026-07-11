import { drawText } from "./font"
import { show } from "./show"
import {
  type CanvasContextLike,
  type DrawCommand,
  type DrawValue,
  isDrawCommand,
  SCREEN_SIZE,
} from "./types"

export function renderCommands(context: CanvasContextLike, value: DrawValue) {
  for (const command of flattenCommands(value)) {
    renderCommand(context, command)
  }
}

export function flattenCommands(value: DrawValue, seen = new WeakSet<object>()): DrawCommand[] {
  if (Array.isArray(value)) {
    if (seen.has(value)) {
      throw new Error(`"view" must return draw commands, but got ${show(value)}`)
    }
    seen.add(value)
    try {
      return value.flatMap((item) => flattenCommands(item, seen))
    } finally {
      seen.delete(value)
    }
  }

  // isDrawCommand はビルトインが焼き印したコマンドしか通さない。kind
  // フィールドを持つだけのレコードが colorOf/numberOf の検証を素通りして
  // canvas に届く抜け道をここで塞ぐ
  if (!isDrawCommand(value)) {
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
      const width = context.canvas?.width ?? SCREEN_SIZE
      const height = context.canvas?.height ?? SCREEN_SIZE
      const firstRow = Math.ceil(Math.max(0, y - radius))
      const lastRow = Math.floor(Math.min(height - 1, y + radius))

      for (let row = firstRow; row <= lastRow; row += 1) {
        const dy = row - y
        const half = circleHalfWidth(radius, dy)
        const left = Math.max(0, x - half)
        const right = Math.min(width - 1, x + half)
        if (left <= right) {
          context.fillRect?.(left, row, right - left + 1, 1)
        }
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
      if (width === 0 || height === 0) {
        return
      }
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
        Array.from(row).forEach((cell, dx) => {
          if (cell === "X") {
            context.fillRect?.(originX + dx, originY + dy, 1, 1)
          } else if (cell !== "." && cell !== " ") {
            throw new Error(`"sprite" rows may only contain "X", "." or spaces, but got "${cell}"`)
          }
        })
      })
      return
    }
    case "text":
      drawText(context, command.value, command.x, command.y)
      return
  }
}

const MAX_SQUARABLE = Math.sqrt(Number.MAX_VALUE)

function circleHalfWidth(radius: number, dy: number): number {
  if (radius === 0) {
    return 0
  }
  if (radius <= MAX_SQUARABLE) {
    return Math.floor(Math.sqrt(radius * radius - dy * dy))
  }

  const ratio = dy / radius
  return Math.floor(radius * Math.sqrt(Math.max(0, 1 - ratio * ratio)))
}
