// この言語にループ構文はないので、止まらないプログラムは必ずスタック
// オーバーフローに行き着く。生の RangeError ("Maximum call stack size
// exceeded") を、どの関数が暴走したかまで含めた読めるエラーに翻訳する。
// スタック文字列にはマングルされたユーザー名 (_name) が並ぶので、最頻出の
// ものが犯人。エンジンごとの形式差 (V8 / JSC / SpiderMonkey) は正規表現で吸収する

const OVERFLOW_MESSAGE = /maximum call stack|call stack size|too much recursion|stack overflow/i

const MANGLED_FRAME = /(?:^|[\s@(])(_[A-Za-z0-9_]+)(?=[\s@(:]|$)/gm

export function translateOverflow(error: unknown): Error | null {
  if (!(error instanceof Error) || !OVERFLOW_MESSAGE.test(error.message)) {
    return null
  }

  const name = deepestUserFunction(error.stack)
  if (name === null) {
    return new Error(
      "The program recursed too deeply — a function keeps calling itself without reaching a clause that stops",
    )
  }
  return new Error(
    `"${name}" recursed too deeply — no clause stopped the recursion. Check that a base clause matches and the arguments move toward it`,
  )
}

// スタックに最も多く現れるマングル名を demangle して返す。1回しか出ない
// 名前は境界の呼び出し元かもしれないので、多数決 (2回以上) だけ信じる
function deepestUserFunction(stack: string | undefined): string | null {
  if (stack === undefined) {
    return null
  }

  const counts = new Map<string, number>()
  for (const match of stack.matchAll(MANGLED_FRAME)) {
    const mangled = match[1]!
    counts.set(mangled, (counts.get(mangled) ?? 0) + 1)
  }

  let best: string | null = null
  let bestCount = 1
  for (const [mangled, count] of counts) {
    if (count > bestCount) {
      bestCount = count
      best = mangled
    }
  }

  return best === null ? null : best.slice(1)
}
