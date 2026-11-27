// SPDX-License-Identifier: AGPL-3.0-or-later
import { beforeEach, expect, it, vi } from 'vitest'
import axios from '@nextcloud/axios'
import { deleteSetlist, openSetlist, saveSetlist } from '../../src/services/setlistApi'
vi.mock('@nextcloud/axios', () => ({ default: { get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))
vi.mock('@nextcloud/router', () => ({ generateOcsUrl: (path: string) => `/nextcloud/ocs/v2.php${path}` }))
const envelope = (data: unknown) => ({ data: { ocs: { meta: { status: 'ok' }, data } } })
const setlist = { id: 1, libraryId: 2, name: 'Probe', revision: 3, createdAt: 1, updatedAt: 2, canEdit: true, items: [] }
beforeEach(() => { vi.clearAllMocks() })
it('sends one atomic update and the loaded revision', async () => {
  vi.mocked(axios.put).mockResolvedValue(envelope({ setlist }))
  await saveSetlist(1, 2, 'Probe', [{ songId: 3, notes: 'Capo 2' }])
  expect(axios.put).toHaveBeenCalledWith('/nextcloud/ocs/v2.php/apps/songbook/api/v1/setlists/1', { revision: 2, name: 'Probe', items: [{ songId: 3, notes: 'Capo 2' }] }, expect.any(Object))
})
it('sends delete revision in the Axios config body', async () => {
  vi.mocked(axios.delete).mockResolvedValue(envelope({ deleted: true }))
  await deleteSetlist(1, 3)
  expect(axios.delete).toHaveBeenCalledWith('/nextcloud/ocs/v2.php/apps/songbook/api/v1/setlists/1', expect.objectContaining({ data: { revision: 3 } }))
})
it('rejects duplicate occurrence IDs and malformed positions', async () => {
  const item = { id: 10, songId: 3, notes: '', position: 0, song: null }
  for (const items of [[item, { ...item, position: 1 }], [{ ...item, position: 1 }]]) {
    vi.mocked(axios.get).mockResolvedValue(envelope({ setlist: { ...setlist, items } }))
    await expect(openSetlist(1)).rejects.toMatchObject({ status: 502 })
  }
})
