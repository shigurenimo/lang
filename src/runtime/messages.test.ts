import { describe, expect, test } from "bun:test"

import { down, tick } from "./messages"

describe("tick", () => {
  test("creates Tick tagged value", () => {
    expect(tick(16)).toEqual(["Tick", 16])
  })
})

describe("down", () => {
  test("creates Down tagged value", () => {
    expect(down(10, 20)).toEqual(["Down", 10, 20])
  })
})
