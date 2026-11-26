// SPDX-License-Identifier: AGPL-3.0-or-later
export function editorText(source: string): string { return source.replace(/^\uFEFF/u, '').replace(/\r\n|\r/gu, '\n') }
export function sourceText(original: string, draft: string): string {
  if (editorText(original) === draft) return original
  const newline = original.match(/\r\n|\r|\n/u)?.[0] ?? '\n'
  return (original.startsWith('\uFEFF') ? '\uFEFF' : '') + draft.replace(/\n/gu, newline)
}
export function downloadSource(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = filename
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
