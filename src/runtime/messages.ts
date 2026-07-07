import { ctor } from "./builtins"

export function tick(dt: number) {
  return ctor("Tick", dt)
}

export function down(x: number, y: number) {
  return ctor("Down", x, y)
}

export function press(key: string) {
  return ctor("Press", key)
}

export function release(key: string) {
  return ctor("Release", key)
}
