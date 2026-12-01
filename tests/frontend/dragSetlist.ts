// SPDX-License-Identifier: AGPL-3.0-or-later
import { flushPromises } from '@vue/test-utils'

export async function dragSetlist(root: ParentNode, from: number, to: number | null, pointerType = 'mouse', end = 'pointerup'): Promise<void> {
  const handle = root.querySelector<HTMLButtonElement>(`[aria-label="Position ${from} ziehen"]`)!
  const target = to === null ? null : root.querySelectorAll('[data-setlist-key]')[to - 1]!
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
  let captured = false
  Object.assign(handle, {
    setPointerCapture: () => { captured = true },
    hasPointerCapture: () => captured,
    releasePointerCapture: () => { captured = false },
  })
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target })
  try {
    for (const [type, y] of [['pointerdown', 10], ['pointermove', 90], [end, 90]] as const) {
      handle.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, pointerType, isPrimary: true, clientX: 10, clientY: y }))
      await flushPromises()
    }
  } finally {
    if (original) Object.defineProperty(document, 'elementFromPoint', original)
    else Reflect.deleteProperty(document, 'elementFromPoint')
  }
}
