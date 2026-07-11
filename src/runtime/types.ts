export type TaggedValue = { $: string; args: unknown[] }

// 論理解像度。プログラムが screen = 64 / 128 / 256 で選ぶ。省略時は 256
export const SCREEN_SIZE = 256
export const SCREEN_SIZES: ReadonlySet<number> = new Set([64, 128, 256])

export type DrawCommand =
  | { kind: "clear"; color: string }
  | { kind: "fill"; color: string }
  | { kind: "circle"; x: number; y: number; radius: number }
  | { kind: "rect"; x: number; y: number; width: number; height: number }
  | { kind: "frame"; x: number; y: number; width: number; height: number }
  | { kind: "sprite"; rows: readonly string[]; x: number; y: number }
  | { kind: "text"; value: string; x: number; y: number }

export type DrawValue = DrawCommand | DrawValue[]

// レコードは "kind" というフィールドを普通に持てるので、形を見るだけでは
// ユーザーのレコードと描画コマンドを区別できない。ビルトインが作った
// コマンドだけをここに登録し、render は登録済みのものしか受け取らない
const drawCommandBrand = new WeakSet<object>()

export function brandDrawCommand(command: DrawCommand): DrawCommand {
  drawCommandBrand.add(command)
  return Object.freeze(command)
}

export function isDrawCommand(value: unknown): value is DrawCommand {
  return typeof value === "object" && value !== null && drawCommandBrand.has(value)
}

export type RuntimeProgram<Model = unknown> = {
  init: Model
  update?: (message: unknown, model: Model) => Model
  view: (model: Model) => DrawValue
  // 省略時は SCREEN_SIZE。値は SCREEN_SIZES のいずれかでなければならない
  screen?: unknown
}

export type CanvasContextLike = {
  canvas?: { width: number; height: number }
  fillStyle?: string
  fillRect?: (x: number, y: number, width: number, height: number) => void
}

export type CanvasLike = {
  width?: number
  height?: number
  clientWidth?: number
  clientHeight?: number
  getContext: (kind: "2d") => CanvasContextLike | null
  addEventListener?: (type: string, listener: (event: any) => void) => void
  removeEventListener?: (type: string, listener: (event: any) => void) => void
}
