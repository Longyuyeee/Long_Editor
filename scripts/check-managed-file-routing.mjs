import fs from 'node:fs'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import ts from 'typescript'

const read = path => fs.readFileSync(path, 'utf8')
const failures = []
const fail = message => failures.push(message)

const navigation = read('src/services/fileNavigation.ts')
for (const token of ['managedFileLocation', 'openManagedFile', "name: 'LibraryMode'", 'query: { ...query, path }']) {
  if (!navigation.includes(token)) fail(`managed file navigation contract is missing: ${token}`)
}

const managedIngressSources = [
  'src/App.vue',
  'src/components/FileRelationContext.vue',
  'src/components/GraphView.vue',
  'src/components/WorkspaceTabs.vue',
  'src/views/CanvasView.vue',
  'src/views/LibraryMode.vue',
  'src/views/MindMapView.vue',
  'src/views/PdfView.vue',
  'src/views/TableView.vue',
  'src/views/WorkbookView.vue',
  'src/views/WorkspaceHome.vue',
]

const embeddedRoutePattern = /name:\s*['"](?:TextEditor|JsonEditor|YamlEditor|XmlEditor|DrawioEditor|TomlEditor|LogViewer|DocxEditor|OdtReader|OdfReader|PptxReader|Canvas|Pdf|Table|Workbook|Diagram|MindMap)['"]/g
const embeddedPathPattern = /path:\s*['"]\/(?:text|json|yaml|xml|drawio|toml|log|docx|odt|odf-content|pptx|canvas|pdf|table|workbook|diagram|mindmap)['"]/g

for (const path of managedIngressSources) {
  const source = read(path)
  if (!source.includes('openManagedFile') && !source.includes('openManagedObject')) {
    fail(`managed ingress does not use the shared navigator: ${path}`)
  }
  const directRoutes = (source.match(embeddedRoutePattern) || []).filter(route => !(
    path === 'src/App.vue'
    && route === "name: 'TextEditor'"
    && source.includes("query: { path: cleanPath, external: '1'")
  ))
  if (directRoutes.length) fail(`managed ingress bypasses the library shell in ${path}: ${directRoutes.join(', ')}`)
  const directPaths = source.match(embeddedPathPattern) || []
  if (directPaths.length) fail(`managed ingress uses an embedded top-level path in ${path}: ${directPaths.join(', ')}`)
}

if (failures.length) {
  console.error(failures.map(message => `- ${message}`).join('\n'))
  process.exit(1)
}

const context = { exports: {} }
vm.runInNewContext(ts.transpile(navigation, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }), context)
const router = { push: location => JSON.parse(JSON.stringify(location)) }
const path = 'C:/资料/记录 草稿.csv'
assert.deepEqual(await context.exports.openTableDraftCopy(router, path, false), { name: 'LibraryMode', query: { path } })
assert.deepEqual(await context.exports.openTableDraftCopy(router, path, true), { name: 'Table', query: { path, external: '1' } })

console.log(`Managed file routing contract passed: ${managedIngressSources.length} ingress surfaces preserve the library shell.`)
