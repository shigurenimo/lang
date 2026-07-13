import { describe, expect, test } from "vitest"

import * as api from "./index"
import {
  abs,
  clamp,
  contains,
  filter,
  fold,
  length,
  map,
  max,
  min,
  not,
  range,
  round,
  textWidth,
} from "./index"
import * as runtimeBuiltins from "./runtime/builtins"

describe("index exports", () => {
  test("exports language builtins individually", () => {
    expect(abs(-3)).toBe(3)
    expect(clamp(5, 0, 3)).toBe(3)
    expect(contains([1, 2, 3], 2)).toBe(true)
    expect(filter((n) => (n as number) > 1, [1, 2])).toEqual([2])
    expect(fold((a, b) => (a as number) + (b as number), 0, [1, 2])).toBe(3)
    expect(length([1, 2, 3])).toBe(3)
    expect(map((n) => (n as number) * 2, [1, 2])).toEqual([2, 4])
    expect(max(1, 2)).toBe(2)
    expect(min(1, 2)).toBe(1)
    expect(not(true)).toBe(false)
    expect(range(1, 3)).toEqual([1, 2, 3])
    expect(round(1.6)).toBe(2)
    expect(textWidth("ab")).toBe(10)
  })

  test("keeps every compiler-visible builtin in the root API", () => {
    for (const name of runtimeBuiltins.builtinNames) {
      const publicValue = (api as Record<string, unknown>)[name]
      const runtimeValue = (runtimeBuiltins as Record<string, unknown>)[name]
      expect(typeof publicValue, name).toBe("function")
      expect((publicValue as Function).length, name).toBe((runtimeValue as Function).length)
    }
  })
})
