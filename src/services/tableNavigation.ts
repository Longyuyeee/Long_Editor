// Closing an active dirty table must go through the router guard before
// removing its tab. A batch decision applies only to the confirmed revision.
let closing = ''
let discarded: string | undefined
export const confirmedBatchDiscard = (path: string) => !!path && discarded === path
export const closingTable = (path: string) => !!path && closing === path
export async function withTableClose(path: string, navigate: () => Promise<unknown>, discard = false) {
  if (closing) return false
  closing = path
  discarded = discard ? path : undefined
  try { return await navigate() }
  finally { closing = ''; discarded = undefined }
}
