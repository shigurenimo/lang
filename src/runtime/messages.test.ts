import { describe, expect, test } from "bun:test"

import { down, press, release, tick } from "./messages"

describe("tick", () => {
  test("creates Tick tagged value", () => {
    expect(tick(16)).toEqual({ $: "Tick", args: [16] })
  })
})

describe("down", () => {
  test("creates Down tagged value", () => {
    expect(down(10, 20)).toEqual({ $: "Down", args: [10, 20] })
  })
})

describe("press", () => {
  test("creates Press tagged value with one key argument", () => {
    expect(press("left")).toEqual({ $: "Press", args: ["left"] })
  })
})

describe("release", () => {
  test("creates Release tagged value with one key argument", () => {
    expect(release("space")).toEqual({ $: "Release", args: ["space"] })
  })
})
