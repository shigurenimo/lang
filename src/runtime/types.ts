export type TaggedValue = { $: string; args: unknown[] }

// 論理解像度。プログラムが screen = 64 / 128 / 256 で選ぶ。省略時は 256
export const SCREEN_SIZE = 256
export const SCREEN_SIZES: ReadonlySet<number> = new Set([64, 128, 256])

export type DrawCommand =
  | { kind: "clear"; color: string }
  | { kind: "fill"; color: string }
  | { kind: "stroke"; color: string }
  | { kind: "lineWidth"; value: number }
  | { kind: "circle"; x: number; y: number; radius: number }
  | { kind: "rect"; x: number; y: number; width: number; height: number }
  | { kind: "text"; value: string; x: number; y: number }

export type DrawValue = DrawCommand | DrawValue[]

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
  strokeStyle?: string
  lineWidth?: number
  beginPath?: () => void
  arc?: (
    x: number,
    y: number,
    radius: number,
    start: number,
    end: number,
  ) => void
  fill?: () => void
  stroke?: () => void
  fillRect?: (x: number, y: number, width: number, height: number) => void
  strokeRect?: (x: number, y: number, width: number, height: number) => void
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
