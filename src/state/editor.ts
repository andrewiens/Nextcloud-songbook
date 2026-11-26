// SPDX-License-Identifier: AGPL-3.0-or-later
import { ref } from 'vue'

export const unsavedChanges = ref(false)
export const savingSong = ref(false)
export const leaveRequested = ref(false)
let settleLeave: ((value: boolean) => void) | undefined
export async function mayLeaveEditor(): Promise<boolean> {
  if (savingSong.value) return false
  if (!unsavedChanges.value) return true
  if (leaveRequested.value) return false
  leaveRequested.value = true
  return new Promise(resolve => { settleLeave = resolve })
}
export function resolveLeave(discard: boolean): void {
  leaveRequested.value = false
  settleLeave?.(discard)
  settleLeave = undefined
}
export function protectDraft(event: BeforeUnloadEvent): void {
  if (unsavedChanges.value || savingSong.value) { event.preventDefault(); event.returnValue = '' }
}
