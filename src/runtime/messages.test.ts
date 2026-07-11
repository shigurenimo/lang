import { describe, expect, test } from "vitest"

import { down, press, release, tick } from "./messages"

describe("tick", () => {
  test("creates Tick tagged value", () => {
    expect(tick(16)).toEqual({ $: "Tick", args: [16] })
  })

  test("rejects a non-finite or non-number dt", () => {
    expect(() => tick("x" as never)).toThrow('"tick" expects a number, but got "x"')
    expect(() => tick(Infinity)).toThrow('"tick" expects a finite number, but got Infinity')
  })
})

describe("down", () => {
  test("creates Down tagged value", () => {
    expect(down(10, 20)).toEqual({ $: "Down", args: [10, 20] })
  })

  test("rejects non-number coordinates", () => {
    expect(() => down("x" as never, 20)).toThrow('"down" expects a number, but got "x"')
    expect(() => down(10, NaN)).toThrow('"down" expects a finite number, but got NaN')
  })
})

describe("press", () => {
  test("creates Press tagged value with one key argument", () => {
    expect(press("left")).toEqual({ $: "Press", args: ["left"] })
  })

  test("rejects non-string keys", () => {
    expect(() => press(5 as never)).toThrow('"press" expects a string, but got 5')
  })
})

describe("release", () => {
  test("creates Release tagged value with one key argument", () => {
    expect(release("space")).toEqual({ $: "Release", args: ["space"] })
  })

  test("rejects non-string keys", () => {
    expect(() => release(5 as never)).toThrow('"release" expects a string, but got 5')
  })
})
