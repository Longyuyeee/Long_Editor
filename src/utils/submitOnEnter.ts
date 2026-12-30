// An IME can finish composition before the corresponding Enter keyup.
// Only submit on a fresh keydown and leave candidate selection to the IME.
export function submitOnEnter(event: KeyboardEvent, submit: () => unknown) {
  if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || event.defaultPrevented) return
  event.preventDefault()
  if (!event.repeat) return submit()
}
