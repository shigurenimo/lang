import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"

import { evaluate } from "./compiler/compile"
import { down, press, tick } from "./runtime/messages"
import { flattenCommands } from "./runtime/render"
import { start } from "./runtime/start"
import type { CanvasLike, DrawCommand, DrawValue } from "./runtime/types"

const dirname = fileURLToPath(new URL(".", import.meta.url))

// HTML の <script type="text/lang"> か <textarea> から言語ソースだけ取り出す
async function sampleSource(file: string): Promise<string> {
  const html = await readFile(`${dirname}/../${file}`, "utf8")
  const script = html.match(/<script type="text\/lang"[^>]*>([\s\S]*?)<\/script>/)
  const textarea = html.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/)
  const source = script?.[1] ?? textarea?.[1]
  if (source === undefined) {
    throw new Error(`no lang source in ${file}`)
  }
  return source
}

// render が触るのは fillStyle と fillRect と canvas サイズだけ
function stubCanvas(): CanvasLike {
  const context = {
    canvas: { width: 256, height: 256 },
    fillStyle: "",
    fillRect: () => {},
  }
  return {
    width: 256,
    height: 256,
    getContext: () => context,
  } as unknown as CanvasLike
}

const games = [
  "demo.html",
  "paddle.html",
  "catch.html",
  "wave.html",
  "snake.html",
  "bricks.html",
  "playground.html",
]

describe("samples", () => {
  for (const file of games) {
    test(`${file} runs through ticks, a keypress, and a click without throwing`, async () => {
      const program = evaluate(await sampleSource(file)) as never
      const running = start(stubCanvas(), program, {
        animate: false,
        pointer: false,
        keys: false,
      })

      for (let n = 0; n < 300; n += 1) {
        running.dispatch(tick(16))
      }
      // Press 節を持たないプログラムでも赤画面にならず素通りすること
      expect(() => running.dispatch(press("a"))).not.toThrow()
      expect(() => running.dispatch(press("d"))).not.toThrow()
      expect(() => running.dispatch(down(40, 40))).not.toThrow()

      running.stop()
    })
  }

  test("a program without a Press clause ignores keypresses instead of dying", async () => {
    const program = evaluate(await sampleSource("demo.html")) as never
    const running = start(stubCanvas(), program, {
      animate: false,
      pointer: false,
      keys: false,
    })

    const before = running.getModel()
    const after = running.dispatch(press("a"))
    expect(after).toEqual(before)
    running.stop()
  })
})

// ゲームオーバー画面のセンタリングが textWidth で計算されていること
describe("game-over centering", () => {
  const cases: { file: string; view: string; screen: number }[] = [
    { file: "paddle.html", view: "gameOverView", screen: 256 },
    { file: "catch.html", view: "endView", screen: 256 },
    { file: "snake.html", view: "endView", screen: 128 },
    { file: "bricks.html", view: "endView", screen: 256 },
  ]

  for (const { file, view, screen } of cases) {
    test(`${file} centers "game over" on a ${screen}px screen`, async () => {
      const program = evaluate(await sampleSource(file)) as Record<
        string,
        (model: unknown) => DrawValue
      >
      const render = program[view]
      if (render === undefined) {
        throw new Error(`${file} has no "${view}"`)
      }
      const commands: DrawCommand[] = flattenCommands(render({ score: 0 }))
      const label = commands.find(
        (command) => command.kind === "text" && command.value === "game over",
      )
      expect(label?.kind).toBe("text")
      // (screen - 文字幅) / 2。"game over" は 9 文字 * CHAR_W(5) = 45px
      expect(label?.kind === "text" ? label.x : -1).toBe((screen - 45) / 2)
    })
  }
})
