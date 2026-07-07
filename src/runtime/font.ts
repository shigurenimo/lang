import type { CanvasContextLike } from "./types"

// 4x5 ドットのビットマップフォント。text コマンドはこれを 1px の fillRect で
// 描くので、canvas フォントと違ってアンチエイリアスされず、ピクセルグリッドに
// ぴったり乗る。小文字は大文字グリフで描画する (値そのものは変えない)
export const CHAR_W = 5 // 4px グリフ + 1px 送り
export const LINE_H = 7

const GLYPHS: Record<string, string[]> = {
  " ": ["....", "....", "....", "....", "...."],
  A: [".XX.", "X..X", "XXXX", "X..X", "X..X"],
  B: ["XXX.", "X..X", "XXX.", "X..X", "XXX."],
  C: [".XXX", "X...", "X...", "X...", ".XXX"],
  D: ["XXX.", "X..X", "X..X", "X..X", "XXX."],
  E: ["XXXX", "X...", "XXX.", "X...", "XXXX"],
  F: ["XXXX", "X...", "XXX.", "X...", "X..."],
  G: [".XXX", "X...", "X.XX", "X..X", ".XXX"],
  H: ["X..X", "X..X", "XXXX", "X..X", "X..X"],
  I: ["XXX.", ".X..", ".X..", ".X..", "XXX."],
  J: ["..XX", "...X", "...X", "X..X", ".XX."],
  K: ["X..X", "X.X.", "XX..", "X.X.", "X..X"],
  L: ["X...", "X...", "X...", "X...", "XXXX"],
  M: ["X..X", "XXXX", "XXXX", "X..X", "X..X"],
  N: ["X..X", "XX.X", "X.XX", "X..X", "X..X"],
  O: [".XX.", "X..X", "X..X", "X..X", ".XX."],
  P: ["XXX.", "X..X", "XXX.", "X...", "X..."],
  Q: [".XX.", "X..X", "X..X", "X.X.", ".X.X"],
  R: ["XXX.", "X..X", "XXX.", "X.X.", "X..X"],
  S: [".XXX", "X...", ".XX.", "...X", "XXX."],
  T: ["XXX.", ".X..", ".X..", ".X..", ".X.."],
  U: ["X..X", "X..X", "X..X", "X..X", ".XX."],
  V: ["X..X", "X..X", "X..X", "X.X.", ".X.."],
  W: ["X..X", "X..X", "XXXX", "XXXX", "X..X"],
  X: ["X..X", "X..X", ".XX.", "X..X", "X..X"],
  Y: ["X.X.", "X.X.", ".X..", ".X..", ".X.."],
  Z: ["XXXX", "...X", ".XX.", "X...", "XXXX"],
  "0": [".XX.", "X..X", "X.XX", "XX.X", ".XX."],
  "1": [".X..", "XX..", ".X..", ".X..", "XXX."],
  "2": ["XXX.", "...X", ".XX.", "X...", "XXXX"],
  "3": ["XXX.", "...X", ".XX.", "...X", "XXX."],
  "4": ["X..X", "X..X", "XXXX", "...X", "...X"],
  "5": ["XXXX", "X...", "XXX.", "...X", "XXX."],
  "6": [".XXX", "X...", "XXX.", "X..X", ".XX."],
  "7": ["XXXX", "...X", "..X.", ".X..", ".X.."],
  "8": [".XX.", "X..X", ".XX.", "X..X", ".XX."],
  "9": [".XX.", "X..X", ".XXX", "...X", "XXX."],
  ".": ["....", "....", "....", "....", ".X.."],
  ",": ["....", "....", "....", ".X..", "X..."],
  ":": ["....", ".X..", "....", ".X..", "...."],
  ";": ["....", ".X..", "....", ".X..", "X..."],
  "!": [".X..", ".X..", ".X..", "....", ".X.."],
  "?": ["XXX.", "...X", ".XX.", "....", ".X.."],
  "-": ["....", "....", "XXX.", "....", "...."],
  _: ["....", "....", "....", "....", "XXXX"],
  "/": ["...X", "..X.", ".X..", ".X..", "X..."],
  "\\": ["X...", ".X..", ".X..", "..X.", "...X"],
  "(": ["..X.", ".X..", ".X..", ".X..", "..X."],
  ")": [".X..", "..X.", "..X.", "..X.", ".X.."],
  "[": [".XX.", ".X..", ".X..", ".X..", ".XX."],
  "]": [".XX.", "..X.", "..X.", "..X.", ".XX."],
  "{": ["..XX", ".X..", "XX..", ".X..", "..XX"],
  "}": ["XX..", "..X.", "..XX", "..X.", "XX.."],
  "<": ["..X.", ".X..", "X...", ".X..", "..X."],
  ">": [".X..", "..X.", "...X", "..X.", ".X.."],
  "'": [".X..", ".X..", "....", "....", "...."],
  '"': ["X.X.", "X.X.", "....", "....", "...."],
  "+": ["....", ".X..", "XXX.", ".X..", "...."],
  "=": ["....", "XXX.", "....", "XXX.", "...."],
  "*": ["X.X.", ".X..", "X.X.", "....", "...."],
  "#": ["X.X.", "XXXX", "X.X.", "XXXX", "X.X."],
  "@": [".XX.", "X..X", "X.XX", "X...", ".XXX"],
  "%": ["X..X", "...X", "..X.", ".X..", "X..X"],
  $: [".XXX", "XX..", ".XX.", "..XX", "XXX."],
  "&": [".X..", "X.X.", ".X..", "X.X.", ".X.X"],
}

const FALLBACK: string[] = ["XXXX", "X..X", "X..X", "X..X", "XXXX"]

export function drawText(
  context: CanvasContextLike,
  value: string,
  x: number,
  y: number,
): void {
  let originX = Math.round(x)
  const originY = Math.round(y)
  for (const raw of value) {
    const glyph = GLYPHS[raw] ?? GLYPHS[raw.toUpperCase()] ?? FALLBACK
    glyph.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx += 1) {
        if (row[dx] === "X") {
          context.fillRect?.(originX + dx, originY + dy, 1, 1)
        }
      }
    })
    originX += CHAR_W
  }
}

export function textWidth(value: string): number {
  return value.length * CHAR_W
}
