import { describe, expect, test } from "vitest"

import { translateOverflow } from "./overflow"

function overflowWithStack(stack: string): RangeError {
  const error = new RangeError("Maximum call stack size exceeded")
  error.stack = stack
  return error
}

describe("translateOverflow", () => {
  test("names the dominant mangled function from a V8-style stack", () => {
    const lines = ["RangeError: Maximum call stack size exceeded"]
    for (let n = 0; n < 8; n += 1) {
      lines.push("    at _fall (eval at evaluateFactory (compile.ts:1:1), <anonymous>:5:12)")
    }
    const translated = translateOverflow(overflowWithStack(lines.join("\n")))
    expect(translated?.message).toBe(
      '"fall" recursed too deeply — no clause stopped the recursion. Check that a base clause matches and the arguments move toward it',
    )
  })

  test("names the dominant mangled function from a JSC-style stack", () => {
    const lines = []
    for (let n = 0; n < 8; n += 1) {
      lines.push("_loop@")
    }
    lines.push("_start@main.ts:10:5")
    const translated = translateOverflow(overflowWithStack(lines.join("\n")))
    expect(translated?.message).toContain('"loop" recursed too deeply')
  })

  test("falls back to a generic message when no user frame dominates", () => {
    const translated = translateOverflow(
      overflowWithStack("RangeError: Maximum call stack size exceeded"),
    )
    expect(translated?.message).toBe(
      "The program recursed too deeply — a function keeps calling itself without reaching a clause that stops",
    )
  })

  test("recognizes the other engines' wording", () => {
    const firefox = new Error("too much recursion")
    expect(translateOverflow(firefox)?.message).toContain("recursed too deeply")
  })

  test("leaves every other error alone", () => {
    expect(translateOverflow(new Error('"if" expects true or false, but got 1'))).toBeNull()
    expect(translateOverflow(new RangeError("Invalid array length"))).toBeNull()
    expect(translateOverflow("not an error")).toBeNull()
  })
})
