import { ctor } from "./builtins"

export function tick(dt: number) {
  return ctor("Tick", dt)
}

export function down(x: number, y: number) {
  return ctor("Down", x, y)
}
