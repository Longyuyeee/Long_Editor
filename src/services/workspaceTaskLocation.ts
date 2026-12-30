// Keep note contents out of URLs and persisted navigation history.
let lastTask: { token: string; path: string; text: string } | undefined
export function rememberTask(task: { path: string; text: string }) {
  const token = crypto.randomUUID()
  lastTask = { token, path: task.path, text: task.text }
  return token
}

export function taskText(token: unknown, path: string) {
  return lastTask && lastTask.token === token && lastTask.path === path ? lastTask.text : undefined
}
