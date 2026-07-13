import { colorOf } from "./color"
import { CHAR_W } from "./font"
import { numberOf, sizeOf } from "./guards"
import { containsFunction, show } from "./show"
import { brandDrawCommand, type DrawCommand } from "./types"

// 描画プリミティブ。それぞれが検証済みの DrawCommand を返し、実際の
// ラスタライズは render.ts が行う

export function clear(color: string): DrawCommand {
  return brandDrawCommand({ kind: "clear", color: colorOf("clear", color) })
}

export function fill(color: string): DrawCommand {
  return brandDrawCommand({ kind: "fill", color: colorOf("fill", color) })
}

export function circle(x: number, y: number, radius: number): DrawCommand {
  return brandDrawCommand({
    kind: "circle",
    x: numberOf("circle", x),
    y: numberOf("circle", y),
    radius: sizeOf("circle", radius),
  })
}

export function rect(x: number, y: number, width: number, height: number): DrawCommand {
  return brandDrawCommand({
    kind: "rect",
    x: numberOf("rect", x),
    y: numberOf("rect", y),
    width: sizeOf("rect", width),
    height: sizeOf("rect", height),
  })
}

export function frame(x: number, y: number, width: number, height: number): DrawCommand {
  return brandDrawCommand({
    kind: "frame",
    x: numberOf("frame", x),
    y: numberOf("frame", y),
    width: sizeOf("frame", width),
    height: sizeOf("frame", height),
  })
}

export function sprite(rows: unknown, x: number, y: number): DrawCommand {
  if (!Array.isArray(rows)) {
    throw new Error(`"sprite" expects a list of strings, but got ${show(rows)}`)
  }
  for (const row of rows) {
    if (typeof row !== "string") {
      throw new Error(`"sprite" expects a list of strings, but got ${show(row)}`)
    }
  }
  const spriteRows = Object.freeze([...(rows as string[])])
  return brandDrawCommand({
    kind: "sprite",
    rows: spriteRows,
    x: numberOf("sprite", x),
    y: numberOf("sprite", y),
  })
}

export function text(value: string, x: number, y: number): DrawCommand {
  if (typeof value !== "string") {
    throw new Error(`"text" expects a string, but got ${show(value)} — convert it with "toText"`)
  }
  return brandDrawCommand({
    kind: "text",
    value,
    x: numberOf("text", x),
    y: numberOf("text", y),
  })
}

export function toText(value: unknown): string {
  if (containsFunction(value)) {
    throw new Error('"toText" cannot convert a function')
  }
  return typeof value === "string" ? value : show(value)
}

// text と同じ 4x5 フォントの送り幅。文字列を中央寄せするときの手計算を消す
export function textWidth(value: unknown): number {
  if (typeof value !== "string") {
    throw new Error(`"textWidth" expects a string, but got ${show(value)}`)
  }
  return Array.from(value).length * CHAR_W
}
