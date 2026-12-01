// SPDX-License-Identifier: AGPL-3.0-or-later
import { onBeforeUnmount, ref, watch } from 'vue'

export function useSetlistDrag(list: () => HTMLElement | undefined, enabled: () => boolean, move: (from: number, to: number) => void) {
  const drag = ref<{ key: number; pointerId: number; startX: number; startY: number; x: number; y: number; moved: boolean; target?: number }>()
  let handle: HTMLButtonElement | undefined
  let scroller: HTMLElement | undefined
  let frame: number | undefined

  function cancelDrag(): void {
    const pointerId = drag.value?.pointerId
    drag.value = undefined
    if (frame !== undefined) cancelAnimationFrame(frame)
    frame = undefined
    if (pointerId !== undefined && handle?.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId)
    handle = undefined; scroller = undefined
  }
  function updateTarget(): void {
    const current = drag.value
    if (!current) return
    const target = document.elementFromPoint(current.x, current.y)?.closest<HTMLElement>('[data-setlist-key]')
    current.target = target && list()?.contains(target) ? Number(target.dataset.setlistKey) : undefined
  }
  function autoScroll(): void {
    frame = undefined
    const current = drag.value
    if (!current?.moved || !scroller) return
    const bounds = scroller === document.scrollingElement
      ? { top: 0, bottom: window.innerHeight, left: 0, right: window.innerWidth }
      : scroller.getBoundingClientRect()
    if (current.x >= bounds.left && current.x <= bounds.right && current.y >= bounds.top && current.y <= bounds.bottom) {
      const edge = Math.min(40, (bounds.bottom - bounds.top) / 3)
      const delta = current.y < bounds.top + edge ? -10 : current.y > bounds.bottom - edge ? 10 : 0
      if (delta) { scroller.scrollTop += delta; updateTarget() }
    }
    frame = requestAnimationFrame(autoScroll)
  }
  function startDrag(event: PointerEvent, key: number): void {
    if (!enabled() || event.button !== 0 || event.isPrimary === false) return
    cancelDrag()
    handle = event.currentTarget as HTMLButtonElement
    handle.focus()
    handle.setPointerCapture(event.pointerId)
    drag.value = { key, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false }
    let parent = list()?.parentElement
    while (parent) {
      if (/(auto|scroll)/.test(getComputedStyle(parent).overflowY) && parent.scrollHeight > parent.clientHeight) { scroller = parent; break }
      parent = parent.parentElement
    }
    scroller ??= (document.scrollingElement ?? document.documentElement) as HTMLElement
  }
  function dragOver(event: PointerEvent): void {
    const current = drag.value
    if (!current || current.pointerId !== event.pointerId) return
    if (!enabled()) { cancelDrag(); return }
    current.x = event.clientX; current.y = event.clientY
    if (!current.moved && Math.hypot(current.x - current.startX, current.y - current.startY) < 6) return
    current.moved = true
    updateTarget()
    if (frame === undefined) frame = requestAnimationFrame(autoScroll)
  }
  function finishDrag(event: PointerEvent): void {
    if (drag.value?.pointerId !== event.pointerId) return
    dragOver(event)
    const current = drag.value
    cancelDrag()
    if (enabled() && current?.moved && current.target !== undefined && current.key !== current.target) move(current.key, current.target)
  }
  watch(enabled, allowed => { if (!allowed) cancelDrag() }, { flush: 'sync' })
  onBeforeUnmount(cancelDrag)
  return { drag, startDrag, dragOver, finishDrag, cancelDrag }
}
