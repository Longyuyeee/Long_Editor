// These errors refer to the source path, not malformed editor input.
// A missing file must still offer a way to keep a copy of the open draft.
const sourceErrors = new Set([
  'external-modified', 'target-unavailable', 'target-not-file', 'path-outside-workspace',
  'external-not-authorized', 'workspace-root-invalid', 'metadata-read-failed', 'read-failed',
])

export function isTextSourceConflict(error: unknown) {
  const code = (error as {code?: unknown} | null)?.code
  return typeof code === 'string' && sourceErrors.has(code)
}
