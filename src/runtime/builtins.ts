import * as ops from "./ops"
import { show } from "./show"
import type { DrawCommand, TaggedValue } from "./types"

export { show } from "./show"

export function ctor(name: string, ...args: unknown[]): TaggedValue {
  return [name, ...args]
}

export function clear(color: string): DrawCommand {
  return { kind: "clear", color: colorOf("clear", color) }
}

export function fill(color: string): DrawCommand {
  return { kind: "fill", color: colorOf("fill", color) }
}

export function stroke(color: string): DrawCommand {
  return { kind: "stroke", color: colorOf("stroke", color) }
}

export function lineWidth(value: number): DrawCommand {
  return { kind: "lineWidth", value: numberOf("lineWidth", value) }
}

export function circle(x: number, y: number, radius: number): DrawCommand {
  return {
    kind: "circle",
    x: numberOf("circle", x),
    y: numberOf("circle", y),
    radius: numberOf("circle", radius),
  }
}

export function rect(
  x: number,
  y: number,
  width: number,
  height: number,
): DrawCommand {
  return {
    kind: "rect",
    x: numberOf("rect", x),
    y: numberOf("rect", y),
    width: numberOf("rect", width),
    height: numberOf("rect", height),
  }
}

export function text(
  value: string | number,
  x: number,
  y: number,
): DrawCommand {
  if (typeof value !== "string" && typeof value !== "number") {
    throw new Error(
      `"text" expects a string or a number, but got ${show(value)}`,
    )
  }
  return {
    kind: "text",
    value: String(value),
    x: numberOf("text", x),
    y: numberOf("text", y),
  }
}

export function noMatch(name: string, args: unknown[]): never {
  throw new Error(
    `No pattern of "${name}" matched: ${args.map(show).join(", ")}`,
  )
}

export function badArity(name: string, expected: number, got: number): never {
  throw new Error(
    `"${name}" takes ${expected} argument${expected === 1 ? "" : "s"}, but got ${got}`,
  )
}

function colorOf(name: string, value: unknown): string {
  if (typeof value !== "string") {
    throw new Error(`"${name}" expects a color string, but got ${show(value)}`)
  }
  return value
}

function numberOf(name: string, value: unknown): number {
  if (typeof value !== "number") {
    throw new Error(`"${name}" expects a number, but got ${show(value)}`)
  }
  return value
}

const drawBuiltins = { clear, fill, stroke, lineWidth, circle, rect, text }

export const builtinNames = new Set<string>(Object.keys(drawBuiltins))

export const builtins = { ctor, noMatch, badArity, ...ops, ...drawBuiltins }
