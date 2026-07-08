import { defineConfig } from "vite-plus"

export default defineConfig({
  fmt: {
    semi: false,
    // .html サンプルの <script type="text/lang"> はインデント意味論を持つ
    // 独自言語のソース。JS 用フォーマッタに触らせると壊れるので対象外にする。
    // .md は旧 biome.json のスコープ (**/*.ts, **/*.json のみ) を引き継ぎ対象外にする
    ignorePatterns: ["*.html", "*.md"],
  },
})
