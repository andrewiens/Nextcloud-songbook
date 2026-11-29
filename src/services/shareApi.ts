// SPDX-License-Identifier: AGPL-3.0-or-later
import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'
import { LibraryApiError, requestOcs, songContent, songListing, type SongContent, type SongListing } from './libraryApi'
import { detail, type ItemInput, type Setlist } from './setlistApi'

export interface SetlistShare { id: number; permission: 'read' | 'edit'; createdAt: number; expiresAt: number }
export interface ShareListing { shares: SetlistShare[]; canEdit: boolean; canCreate: boolean; maxDays: number }
function object(value: unknown): value is Record<string, unknown> { return typeof value === 'object' && value !== null }
function share(value: unknown): value is SetlistShare {
  return object(value) && Number.isSafeInteger(value.id) && Number(value.id) > 0 && ['read', 'edit'].includes(String(value.permission))
    && Number.isSafeInteger(value.createdAt) && Number(value.createdAt) > 0 && Number.isSafeInteger(value.expiresAt) && Number(value.expiresAt) >= 0
}
export function listShares(id: number, signal?: AbortSignal): Promise<ShareListing> {
  return requestOcs('get', `setlists/${id}/shares`, (value): value is ShareListing => object(value) && Array.isArray(value.shares)
    && value.shares.every(share) && typeof value.canEdit === 'boolean' && typeof value.canCreate === 'boolean'
    && Number.isSafeInteger(value.maxDays) && Number(value.maxDays) >= 0, { signal })
}
export function createShare(id: number, permission: 'read' | 'edit', days: number): Promise<{ share: SetlistShare; url: string }> {
  return requestOcs('post', `setlists/${id}/shares`, (value): value is { share: SetlistShare; url: string } => object(value) && share(value.share)
    && typeof value.url === 'string' && /^https?:\/\//u.test(value.url), { body: { permission, days } })
}
export async function revokeShare(id: number, shareId: number): Promise<void> {
  await requestOcs('delete', `setlists/${id}/shares/${shareId}`, (value): value is { deleted: true } => object(value) && value.deleted === true)
}
async function publicRequest<T>(token: string, path: string, validate: (value: unknown) => value is T, signal?: AbortSignal, body?: unknown): Promise<T> {
  if (!/^[a-f0-9]{64}$/u.test(token)) throw new LibraryApiError(404)
  try {
    const url = generateUrl(`/apps/songbook/s/${token}/${path}`)
    const config = { signal, timeout: 30000, headers: { Accept: 'application/json' } }
    const response = body === undefined ? await axios.get(url, config) : await axios.put(url, body, config)
    if (!validate(response.data)) throw new LibraryApiError(502)
    return response.data
  } catch (error) {
    if (error instanceof LibraryApiError) throw error
    throw new LibraryApiError(object(error) && object(error.response) && typeof error.response.status === 'number' ? error.response.status : 0)
  }
}
export async function openSharedSetlist(token: string, signal?: AbortSignal): Promise<Setlist> {
  return (await publicRequest(token, 'setlist', detail, signal)).setlist
}
export async function saveSharedSetlist(token: string, revision: number, name: string, items: ItemInput[]): Promise<Setlist> {
  return (await publicRequest(token, 'setlist', detail, undefined, { revision, name, items })).setlist
}
export async function openSharedSong(token: string, id: number, signal?: AbortSignal): Promise<SongContent> {
  return (await publicRequest(token, `songs/${id}`, songContent, signal)).song
}
export function listSharedSongs(token: string, signal?: AbortSignal): Promise<SongListing> {
  return publicRequest(token, 'choices', songListing, signal)
}
