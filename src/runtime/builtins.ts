import type { DrawCommand, TaggedValue } from "./types"

export function ctor(name: string, ...args: unknown[]): TaggedValue {
  return [name, ...args]
}

export function clear(color: string): DrawCommand {
  return { kind: "clear", color }
}

export function fill(color: string): DrawCommand {
  return { kind: "fill", color }
}

export function stroke(color: string): DrawCommand {
  return { kind: "stroke", color }
}

export function lineWidth(value: number): DrawCommand {
  return { kind: "lineWidth", value }
}

export function circle(x: number, y: number, radius: number): DrawCommand {
  return { kind: "circle", x, y, radius }
}

export function rect(
  x: number,
  y: number,
  width: number,
  height: number,
): DrawCommand {
  return { kind: "rect", x, y, width, height }
}

export function text(value: string, x: number, y: number): DrawCommand {
  return { kind: "text", value, x, y }
}

export function show(value: unknown): string {
  if (typeof value === "string") {
    return JSON.stringify(value)
  }

  if (Array.isArray(value)) {
    const [name, ...args] = value
    if (typeof name === "string" && /^[A-Z]/.test(name)) {
      return args.length === 0 ? name : `(${name} ${args.map(show).join(" ")})`
    }
    return `[${value.map(show).join(", ")}]`
  }

  if (typeof value === "object" && value !== null) {
    const fields = Object.entries(value)
      .map(([name, field]) => `${name} = ${show(field)}`)
      .join(", ")
    return fields === "" ? "{}" : `{ ${fields} }`
  }

  return String(value)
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

const drawBuiltins = { clear, fill, stroke, lineWidth, circle, rect, text }

export const builtinNames = new Set<string>(Object.keys(drawBuiltins))

export const builtins = { ctor, noMatch, badArity, ...drawBuiltins }
