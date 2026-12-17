import Prism from "./prism.js";

const languages = {
  js:"javascript", mjs:"javascript", cjs:"javascript", jsx:"jsx", ts:"typescript",
  mts:"typescript", cts:"typescript", tsx:"tsx", py:"python", rs:"rust", go:"go",
  json:"json", jsonc:"json", html:"markup", htm:"markup", svg:"markup", xml:"markup",
  vue:"markup", css:"css", scss:"scss", sh:"bash", bash:"bash", zsh:"bash",
  md:"markdown", yaml:"yaml", yml:"yaml", toml:"toml", sql:"sql"
};

const colors = {
  comment:"#93a3c6", prolog:"#93a3c6", keyword:"#ff68b2", atrule:"#ff68b2",
  string:"#91f781", "attr-value":"#91f781", inserted:"#91f781", char:"#91f781",
  function:"#55ecff", "function-variable":"#55ecff", tag:"#55ecff", url:"#55ecff",
  "class-name":"#fcee76", builtin:"#fcee76", selector:"#fcee76", title:"#fcee76",
  number:"#ffb454", boolean:"#ffb454", constant:"#ffb454", regex:"#ffb454",
  operator:"#cb93ff", property:"#99baff", "attr-name":"#99baff", variable:"#e5bbff",
  punctuation:"#b2b0d4", deleted:"#ff668a", symbol:"#ff85c5"
};

function paint(lines, grammar) {
  if (!lines.length) return;
  const source = lines.map(row=>row.text).join("\n");
  // 大型压缩文件沿用纯文本预览, 避免在 UI 线程执行耗时的正则匹配.
  if (source.length > 120000 || lines.some(row=>row.text.length>2500)) return;
  let line = 0;
  function visit(token, color) {
    if (Array.isArray(token)) {
      for (const part of token) visit(part,color);
    } else if (typeof token === "string") {
      const parts = token.split("\n");
      for (let i=0; i<parts.length; i++) {
        if (i) line++;
        const text = parts[i];
        if (!text) continue;
        const spans = lines[line].spans ??= [];
        const last = spans[spans.length-1];
        if (last && last.color === color) last.text += text;
        else spans.push({text,color});
      }
    } else {
      visit(token.content, colors[token.type] ?? color);
    }
  }
  visit(Prism.tokenize(source,grammar), "#d7dfff");
}

export function highlightPairs(pairs, path) {
  const ext = path.split(".").pop().toLowerCase();
  if (!Object.hasOwn(languages,ext)) return;
  const grammar = Prism.languages[languages[ext]];
  // 只在同一个 hunk 内保留跨行语法状态, 两个版本分别处理.
  for (const side of ["left","right"]) {
    let lines = [];
    for (const pair of pairs) {
      if (pair.title != null) {
        paint(lines,grammar);
        lines = [];
      } else if (pair[side]) lines.push(pair[side]);
    }
    paint(lines,grammar);
  }
}
