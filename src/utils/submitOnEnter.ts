export const isInputMethodKey = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229

// Use with a Vue key filter. Calling preventDefault before this check would
// also cancel the input method's own navigation, selection or dismissal.
export function handleInputKey(event: KeyboardEvent, action: () => unknown) {
  if (isInputMethodKey(event) || event.defaultPrevented) return
  event.preventDefault()
  return action()
}

// An IME can finish composition before the corresponding Enter keyup.
// Only submit on a fresh keydown and leave candidate selection to the IME.
export function submitOnEnter(event: KeyboardEvent, submit: () => unknown) {
  if (event.key === 'Enter') return handleInputKey(event, () => {
    if (!event.repeat) return submit()
  })
}
