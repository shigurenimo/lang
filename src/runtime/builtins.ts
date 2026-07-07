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

export function text(value: string, x: number, y: number): DrawCommand {
  if (typeof value !== "string") {
    throw new Error(
      `"text" expects a string, but got ${show(value)} — convert it with "toText"`,
    )
  }
  return {
    kind: "text",
    value,
    x: numberOf("text", x),
    y: numberOf("text", y),
  }
}

export function toText(value: unknown): string {
  if (typeof value === "function") {
    throw new Error('"toText" cannot convert a function')
  }
  return typeof value === "string" ? value : show(value)
}

export function abs(value: number): number {
  return Math.abs(numberOf("abs", value))
}

export function clamp(value: number, low: number, high: number): number {
  const v = numberOf("clamp", value)
  const lo = numberOf("clamp", low)
  const hi = numberOf("clamp", high)
  if (lo > hi) {
    throw new Error(
      `"clamp" needs low <= high, but got ${show(lo)} and ${show(hi)}`,
    )
  }
  return v < lo ? lo : v > hi ? hi : v
}

export function noMatch(name: string, args: unknown[]): never {
  const wildcards = args.map(() => "_").join(" ")
  throw new Error(
    `No pattern of "${name}" matched: ${args.map(show).join(", ")} — add a final clause like "${name} ${wildcards} = ..." to handle the rest`,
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

// Everything a program can call by name. The compiler resolves references
// against this set and reads each function's .length for arity checking.
const languageBuiltins = {
  clear,
  fill,
  stroke,
  lineWidth,
  circle,
  rect,
  text,
  toText,
  abs,
  clamp,
}

export const builtinNames = new Set<string>(Object.keys(languageBuiltins))

export const builtins = { ctor, noMatch, badArity, ...ops, ...languageBuiltins }
