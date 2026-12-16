import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import ts from "typescript"

const MIN_LENGTH = 4
const MAX_OCCURRENCES = 2
const SOURCE_PATTERNS = ["*.ts", "*.tsx", "*.mts", "*.cts", "*.js", "*.jsx", "*.mjs", "*.cjs"]
const TEST_PATH = /(^|\/)(tests|e2e)\/|\.(test|spec)\.[cm]?[jt]sx?$/
const WORKSPACE_ROOTS = new Set(["apps", "packages"])
const ROOT_PACKAGE = "."
const ENCODING = "utf8"

/** The workspace package (apps/x, packages/x) or top-level folder that owns a file. */
function packageOf(path: string): string {
  const [first, second, ...rest] = path.split("/")
  if (first && second && rest.length > 0 && WORKSPACE_ROOTS.has(first)) return `${first}/${second}`
  return second ? (first ?? ROOT_PACKAGE) : ROOT_PACKAGE
}

function isModuleSpecifier(node: ts.Node): boolean {
  const { parent } = node
  if (ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)) return true
  if (ts.isExternalModuleReference(parent) || ts.isModuleDeclaration(parent)) return true
  if (!ts.isCallExpression(parent)) return false
  const callee = parent.expression
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return true
  return ts.isIdentifier(callee) && callee.text === "require"
}

function isPropertyName(node: ts.Node): boolean {
  const { parent } = node
  if (ts.isElementAccessExpression(parent)) return parent.argumentExpression === node
  if (ts.isComputedPropertyName(parent)) return true
  return "name" in parent && parent.name === node
}

/** `typeof x === "string"` compares against a language-defined set that TypeScript checks. */
function isTypeofOperand(node: ts.Node): boolean {
  const { parent } = node
  if (!ts.isBinaryExpression(parent)) return false
  return ts.isTypeOfExpression(parent.left) || ts.isTypeOfExpression(parent.right)
}

function isExempt(node: ts.Node): boolean {
  if (ts.isLiteralTypeNode(node.parent) || ts.isExpressionStatement(node.parent)) return true
  return isModuleSpecifier(node) || isPropertyName(node) || isTypeofOperand(node)
}

function collect(path: string, record: (value: string, location: string) => void): void {
  const source = ts.createSourceFile(
    path,
    readFileSync(path, ENCODING),
    ts.ScriptTarget.Latest,
    true,
  )
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) && node.text.trim().length >= MIN_LENGTH && !isExempt(node)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
      record(node.text, `${path}:${line + 1}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

function sourceFiles(): string[] {
  const args = ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--"]
  const output = execFileSync("git", [...args, ...SOURCE_PATTERNS], { encoding: ENCODING })
  // A file deleted but not yet staged is still listed.
  return output.split("\0").filter((path) => existsSync(path) && !TEST_PATH.test(path))
}

function findRepeats(): string[] {
  const seen = new Map<string, Map<string, string[]>>()
  for (const path of sourceFiles()) {
    const owner = packageOf(path)
    const values = seen.get(owner) ?? new Map<string, string[]>()
    seen.set(owner, values)
    collect(path, (value, location) => {
      values.set(value, [...(values.get(value) ?? []), location])
    })
  }
  return [...seen].flatMap(([owner, values]) =>
    [...values]
      .filter(([, locations]) => locations.length > MAX_OCCURRENCES)
      .map(([value, locations]) => `${owner}: ${JSON.stringify(value)} ${locations.join(" ")}`),
  )
}

const repeats = findRepeats()
if (repeats.length > 0) {
  console.error(repeats.join("\n"))
  console.error(`\n${repeats.length} repeated string literal(s): give each one a named constant.`)
  process.exitCode = 1
}
