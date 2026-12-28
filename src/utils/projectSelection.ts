// The preview records explicitly picked paths before traversing links. An
// unselected intermediate file breaks that route. Cycles cannot seed a route.
export function detachedProjectFiles(
  files: readonly {path:string; picked:boolean; links:readonly string[]}[],
  relations: readonly {sourcePath:string; targetPath:string}[],
  selected: ReadonlySet<string>,
): Set<string> {
  const pending = files.filter(f => f.picked && selected.has(f.path)).map(f => f.path)
  const unvisited = new Set(selected)
  const children = new Map(files.map(f => [f.path, f.links]))
  const related = new Map<string,string[]>()
  function add(path:string, target:string) {
    if (!related.has(path)) related.set(path, [])
    related.get(path)!.push(target)
  }
  for (const r of relations) {
    add(r.sourcePath,r.targetPath)
    add(r.targetPath,r.sourcePath)
  }
  for (const path of pending) unvisited.delete(path)
  const visit = (path:string) => { if (unvisited.delete(path)) pending.push(path) }
  for (let i = 0; i < pending.length; i++) {
    children.get(pending[i])?.forEach(visit)
    related.get(pending[i])?.forEach(visit)
  }
  return unvisited
}
