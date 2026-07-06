export type Position = { line: number; column: number }

export class CompileError extends Error {
  line?: number
  column?: number
  explained = false

  constructor(message: string, position?: Position) {
    super(
      position === undefined ? message : `Line ${position.line}: ${message}`,
    )
    this.name = "CompileError"
    this.line = position?.line
    this.column = position?.column
  }
}

export function explain(error: unknown, source: string): unknown {
  if (
    !(error instanceof CompileError) ||
    error.line === undefined ||
    error.explained
  ) {
    return error
  }

  error.explained = true
  const text = source.replace(/\r\n/g, "\n").split("\n")[error.line - 1]
  if (text === undefined) {
    return error
  }

  const label = `  ${error.line} | `
  const caret =
    error.column === undefined
      ? ""
      : `\n${" ".repeat(label.length + error.column - 1)}^`
  error.message += `\n\n${label}${text}${caret}`
  return error
}
