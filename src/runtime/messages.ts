import { ctor } from "./builtins"
import { show } from "./show"

export function tick(dt: number) {
  return ctor("Tick", finiteNumberOf("tick", dt))
}

export function down(x: number, y: number) {
  return ctor("Down", finiteNumberOf("down", x), finiteNumberOf("down", y))
}

export function press(key: string) {
  return ctor("Press", stringOf("press", key))
}

export function release(key: string) {
  return ctor("Release", stringOf("release", key))
}

function finiteNumberOf(name: string, value: unknown): number {
  if (typeof value !== "number") {
    throw new Error(`"${name}" expects a number, but got ${show(value)}`)
  }
  if (!Number.isFinite(value)) {
    throw new Error(`"${name}" expects a finite number, but got ${show(value)}`)
  }
  return value
}

function stringOf(name: string, value: unknown): string {
  if (typeof value !== "string") {
    throw new Error(`"${name}" expects a string, but got ${show(value)}`)
  }
  return value
}
