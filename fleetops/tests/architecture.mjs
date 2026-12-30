import ts from 'typescript'
import { globSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../src/', import.meta.url))
const files = new Set(globSync('**/*.{ts,tsx}', { cwd: root }))
const edges = new Map()
for (const file of files) {
  const deps = []
  const source = ts.createSourceFile(
    file,
    readFileSync(resolve(root, file), 'utf8'),
    ts.ScriptTarget.Latest,
  )
  function link(spec, typeOnly) {
    if (!spec.startsWith('.') || spec.endsWith('.css')) return
    const ref = relative(root, resolve(root, dirname(file), spec))
    const dest = [ref, ref + '.ts', ref + '.tsx', ref + '/index.ts'].find((x) => files.has(x))
    if (!dest) throw Error(file + ' unresolved ' + spec)
    const [layer, feature] = dest.split('/')
    if (layer === 'features' && !file.startsWith('features/' + feature + '/')) {
      if (!/^(app|features)\//.test(file) || dest !== 'features/' + feature + '/index.ts')
        throw Error(file + ' imports private ' + dest)
    }
    if (/^(domain[./]|enterprise\/)/.test(file) && /^(app|components|stores)\//.test(dest))
      throw Error(file + ' depends on presentation ' + dest)
    if (!typeOnly) deps.push(dest)
  }
  function visit(n) {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) {
      if (n.moduleSpecifier) link(n.moduleSpecifier.text, n.importClause?.isTypeOnly || n.isTypeOnly)
    }
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword) {
      if (!ts.isStringLiteral(n.arguments[0])) throw Error('Unresolvable import in ' + file)
      link(n.arguments[0].text, false)
    }
    ts.forEachChild(n, visit)
  }
  visit(source)
  edges.set(file, deps)
}
const done = new Set()
function walk(file, path = []) {
  if (path.includes(file)) throw Error('Circular dependency ' + path.concat(file).join(' → '))
  if (done.has(file)) return
  for (const dep of edges.get(file)) walk(dep, path.concat(file))
  done.add(file)
}
for (const file of files) walk(file)
console.log('Checked boundaries and runtime cycles across ' + done.size + ' source files')
