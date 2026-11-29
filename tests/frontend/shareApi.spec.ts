// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, expect, it, vi } from 'vitest'
import axios from '@nextcloud/axios'
import { createShare, listSharedSongs, openSharedSetlist, openSharedSong, saveSharedSetlist } from '../../src/services/shareApi'
vi.mock('@nextcloud/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }))
vi.mock('@nextcloud/router', () => ({ generateUrl: (path: string) => `/nextcloud${path}`, generateOcsUrl: (path: string) => `/nextcloud/ocs/v2.php${path}` }))
const token = 'a'.repeat(64)
const setlist = { id: 1, libraryId: 2, name: 'Probe', revision: 3, createdAt: 1, updatedAt: 2, canEdit: true, canShare: false, items: [] }
beforeEach(() => { vi.clearAllMocks() })
it('uses token-scoped guest endpoints, subdirectory URLs and revisions', async () => {
  vi.mocked(axios.put).mockResolvedValue({ data: { setlist } })
  await saveSharedSetlist(token, 2, 'Probe', [{ songId: 3, notes: 'Capo 2' }])
  expect(axios.put).toHaveBeenCalledWith(`/nextcloud/apps/songbook/s/${token}/setlist`, { revision: 2, name: 'Probe', items: [{ songId: 3, notes: 'Capo 2' }] }, expect.any(Object))
})
it('rejects malformed tokens, HTML and unsafe content payloads', async () => {
  await expect(openSharedSetlist('../private')).rejects.toMatchObject({ status: 404 })
  expect(axios.get).not.toHaveBeenCalled()
  vi.mocked(axios.get).mockResolvedValue({ data: '<html>Revoked</html>' })
  await expect(openSharedSetlist(token)).rejects.toMatchObject({ status: 502 })
  vi.mocked(axios.get).mockResolvedValue({ data: { song: { id: 1, content: null } } })
  await expect(openSharedSong(token, 1)).rejects.toMatchObject({ status: 502 })
})
it('preserves permission and conflict status codes', async () => {
  for (const status of [403, 404, 409]) {
    vi.mocked(axios.get).mockRejectedValue({ response: { status } })
    await expect(openSharedSetlist(token)).rejects.toMatchObject({ status })
  }
})
it('rejects unexpected link permissions and non-http generated URLs', async () => {
  for (const result of [
    { share: { id: 1, permission: 'admin', createdAt: 1, expiresAt: 0 }, url: 'https://cloud.example' },
    { share: { id: 1, permission: 'read', createdAt: 1, expiresAt: 0 }, url: 'javascript:alert(1)' },
  ]) {
    vi.mocked(axios.post).mockResolvedValue({ data: { ocs: { meta: { status: 'ok' }, data: result } } })
    await expect(createShare(1, 'read', 30)).rejects.toMatchObject({ status: 502 })
  }
})

it('loads and validates the edit-link library choices through the scoped endpoint', async () => {
  vi.mocked(axios.get).mockResolvedValue({ data: { songs: [], warnings: [] } })
  await expect(listSharedSongs(token)).resolves.toEqual({ songs: [], warnings: [] })
  expect(axios.get).toHaveBeenCalledWith(`/nextcloud/apps/songbook/s/${token}/choices`, expect.any(Object))
  vi.mocked(axios.get).mockResolvedValue({ data: { songs: [{ id: 1 }], warnings: [] } })
  await expect(listSharedSongs(token)).rejects.toMatchObject({ status: 502 })
})
