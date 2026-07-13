import { show } from "./show"

// hex (#rgb / #rrggbb) と、数値が読める rgb()/rgba()/hsl()/hsla() だけ受ける。
// named color ("red" など) や壊れた rgb() は canvas が黙って無視しうるので、
// ここで止める
const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/
const FUNCTIONAL_COLOR = /^(rgb|rgba|hsl|hsla)\((.*)\)$/
const DECIMAL = /^-?(?:\d+(?:\.\d+)?|\.\d+)$/

export function colorOf(name: string, value: unknown): string {
  if (typeof value !== "string" || !isColor(value)) {
    throw new Error(
      `"${name}" expects a color like "#0f172a" or "rgb(...)", but got ${show(value)}`,
    )
  }
  return value
}

function isColor(value: string): boolean {
  if (HEX_COLOR.test(value)) {
    return true
  }
  return isFunctionalColor(value)
}

function isFunctionalColor(value: string): boolean {
  const match = FUNCTIONAL_COLOR.exec(value)
  if (match === null) {
    return false
  }
  const kind = match[1]!
  const parts = match[2]!.split(",").map((part) => part.trim())
  if (kind === "rgb" || kind === "rgba") {
    return (
      parts.length === (kind === "rgb" ? 3 : 4) &&
      parts.slice(0, 3).every(isRgbComponent) &&
      (kind === "rgb" || isAlpha(parts[3]!))
    )
  }
  return (
    parts.length === (kind === "hsl" ? 3 : 4) &&
    isFiniteDecimal(parts[0]!) &&
    isPercent(parts[1]!) &&
    isPercent(parts[2]!) &&
    (kind === "hsl" || isAlpha(parts[3]!))
  )
}

function isRgbComponent(value: string): boolean {
  if (value.endsWith("%")) {
    return isPercent(value)
  }
  const n = decimalValue(value)
  return n !== null && n >= 0 && n <= 255
}

function isPercent(value: string): boolean {
  if (!value.endsWith("%")) {
    return false
  }
  const n = decimalValue(value.slice(0, -1))
  return n !== null && n >= 0 && n <= 100
}

function isAlpha(value: string): boolean {
  if (value.endsWith("%")) {
    return isPercent(value)
  }
  const n = decimalValue(value)
  return n !== null && n >= 0 && n <= 1
}

function isFiniteDecimal(value: string): boolean {
  return decimalValue(value) !== null
}

function decimalValue(value: string): number | null {
  if (!DECIMAL.test(value)) {
    return null
  }
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
