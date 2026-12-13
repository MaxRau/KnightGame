/**
 * Lint: no string literals in JSX under src/ui (design D7). All player-visible text must come
 * from the text layer. Flags
 *   - JSX text that isn't whitespace,
 *   - string or template literals rendered as JSX children (also inside ?: and && / ||),
 *   - string literals in text-bearing attributes (title, placeholder, alt, aria-label, ...).
 * Run with `bun run lint`. (typescript-eslint can't run on TypeScript 7, which ships no JS API.)
 */
import { parse } from "@babel/parser";
import { Glob } from "bun";
import { join, relative } from "node:path";

const TEXT_ATTRIBUTES = new Set(["title", "placeholder", "alt", "label", "aria-label", "aria-description", "aria-placeholder", "aria-valuetext"]);

export interface LintIssue {
  file: string;
  line: number;
  column: number;
  message: string;
}

type Node = { type: string; loc?: { start: { line: number; column: number } } } & Record<string, unknown>;

const isNode = (v: unknown): v is Node => typeof v === "object" && v !== null && typeof (v as Node).type === "string";

function literalText(node: Node): string | null {
  if (node.type === "StringLiteral") return node.value as string;
  if (node.type === "TemplateLiteral") return (node.quasis as Node[]).map((q) => (q.value as { cooked: string }).cooked).join("");
  return null;
}

export function lintSource(code: string, file: string): LintIssue[] {
  const ast = parse(code, { sourceType: "module", plugins: ["typescript", "jsx"] });
  const issues: LintIssue[] = [];
  const report = (node: Node, message: string) =>
    issues.push({ file, line: node.loc?.start.line ?? 0, column: (node.loc?.start.column ?? 0) + 1, message });

  /** A value rendered as JSX content: literals there are visible text. */
  const checkRendered = (expr: Node) => {
    const text = literalText(expr);
    if (text !== null) {
      if (text.trim() !== "") report(expr, `string literal ${JSON.stringify(text)} rendered in JSX; use the text layer`);
      return;
    }
    if (expr.type === "ConditionalExpression") {
      checkRendered(expr.consequent as Node);
      checkRendered(expr.alternate as Node);
    } else if (expr.type === "LogicalExpression") {
      checkRendered(expr.right as Node);
    }
  };

  const visit = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!isNode(node)) return;
    if (node.type === "JSXText" && (node.value as string).trim() !== "") {
      report(node, `JSX text ${JSON.stringify((node.value as string).trim())}; use the text layer`);
    } else if (node.type === "JSXExpressionContainer") {
      checkRendered(node.expression as Node);
    } else if (node.type === "JSXAttribute") {
      const name = (node.name as Node).name as string;
      const value = node.value as Node | null;
      if (TEXT_ATTRIBUTES.has(name) && value) {
        const text = value.type === "JSXExpressionContainer" ? literalText(value.expression as Node) : literalText(value);
        if (text !== null && text.trim() !== "") report(value, `string literal in "${name}" attribute; use the text layer`);
      }
      // Other attributes (className, data-*, type, ...) are not player-visible text.
      if (value?.type !== "JSXExpressionContainer") return;
      return visit((value.expression as Node));
    }
    for (const [key, child] of Object.entries(node)) {
      if (key !== "loc" && key !== "start" && key !== "end" && key !== "extra") visit(child);
    }
  };
  visit(ast.program);
  return issues;
}

export async function lintUi(root: string): Promise<LintIssue[]> {
  const issues: LintIssue[] = [];
  for await (const f of new Glob("src/ui/**/*.{ts,tsx}").scan({ cwd: root })) {
    const path = join(root, f);
    issues.push(...lintSource(await Bun.file(path).text(), relative(root, path).replace(/\\/g, "/")));
  }
  return issues;
}

if (import.meta.main) {
  const issues = await lintUi(join(import.meta.dir, ".."));
  for (const i of issues) console.error(`${i.file}:${i.line}:${i.column}  ${i.message}`);
  if (issues.length > 0) {
    console.error(`\n${issues.length} lint issue(s)`);
    process.exit(1);
  }
  console.log("lint: no JSX string literals in src/ui");
}
