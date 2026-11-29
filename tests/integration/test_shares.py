#!/usr/bin/env python3
"""Anonymous setlist link tests. Only disposable localhost accounts and synthetic songs."""
# SPDX-License-Identifier: AGPL-3.0-or-later
import argparse
import concurrent.futures
import http.cookiejar
import json
import os
from pathlib import Path
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from test_http import CONFIG, request, csrf_token
from test_library import LibraryFixture, api, success, SHARES, raw_request, dav_path
import test_setlists as helpers


class SetlistShareHttpTest(LibraryFixture):
    create = helpers.SetlistHttpTest.create
    remove_list = helpers.SetlistHttpTest.remove_list
    read = helpers.SetlistHttpTest.read
    update = helpers.SetlistHttpTest.update
    inputs = staticmethod(helpers.SetlistHttpTest.inputs)

    def fixture(self, suffix):
        song = self.import_song('link-' + suffix + '.cho')
        current = self.update(self.create(), [{'songId': song['id'], 'notes': 'Intro'}, {'songId': song['id'], 'notes': 'Zugabe'}])
        return current, song

    def link(self, current, permission='read', credentials=None):
        result = success(api('/setlists/' + str(current['id']) + '/shares', credentials or self.owner,
                             method='POST', data={'permission': permission, 'days': 30}))
        self.assertNotIn('token', result['share'])
        self.assertNotIn('token_hash', result['share'])
        path = urllib.parse.urlparse(result['url']).path
        self.assertRegex(path, r'/apps/songbook/s/[a-f0-9]{64}$')
        return path, result['share']['id']

    def guest(self, path):
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        status, body, headers = request(path, opener=opener, headers={'Accept': 'text/html'})
        self.assertEqual(status, 200)
        self.assertIn(b'data-share-token=', body)
        self.assertEqual(headers.get('Referrer-Policy'), 'no-referrer')
        return opener, csrf_token(body)

    def public(self, path, suffix='/setlist', data=None, guest=None, method=None):
        headers = {'Accept': 'application/json', 'Content-Type': 'application/json'}
        if guest:
            headers['requesttoken'] = guest[1]
        req = urllib.request.Request(CONFIG['base_url'] + path + suffix,
                                     data=json.dumps(data).encode() if data is not None else None,
                                     method=method or ('PUT' if data is not None else 'GET'), headers=headers)
        try:
            response = (guest[0] if guest else urllib.request.build_opener()).open(req, timeout=45)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read()
            return response.status, json.loads(body) if 'application/json' in response.headers.get('Content-Type', '') else {}, response.headers

    def test_anonymous_read_and_song_scope(self):
        current, song = self.fixture('read')
        private = self.import_song('not-in-shared-list.cho')
        path, _ = self.link(current)
        self.guest(path)
        status, body, headers = self.public(path)
        self.assertEqual(status, 200)
        self.assertIn('no-store', headers.get('Cache-Control', ''))
        self.assertEqual(headers.get('Referrer-Policy'), 'no-referrer')
        self.assertFalse(body['setlist']['canEdit'])
        self.assertFalse(body['setlist']['canShare'])
        status, body, _ = self.public(path, '/songs/' + str(song['id']))
        self.assertEqual(status, 200)
        self.assertEqual(body['song']['content'], song['content'])
        self.assertFalse(body['song']['canEdit'])
        self.assertEqual(self.public(path, '/songs/' + str(private['id']))[0], 404)
        self.assertEqual(self.public(path, '/songs/999999999')[0], 404)
        self.assertEqual(self.public(path, '/choices')[0], 403)
        for suffix in ('/songs', '/libraries', '/shares'):
            self.assertIn(self.public(path, suffix)[0], (404, 405))

    def test_read_link_denies_writes_and_guest_cannot_manage_shares(self):
        current, _ = self.fixture('readonly')
        path, _ = self.link(current)
        guest = self.guest(path)
        self.assertEqual(self.public(path, data={'revision': current['revision'], 'name': 'No', 'items': []}, guest=guest)[0], 403)
        for method, suffix in (('POST', '/shares'), ('GET', '/shares'), ('DELETE', '/shares/1')):
            status, _, _ = request('/ocs/v2.php/apps/songbook/api/v1/setlists/' + str(current['id']) + suffix,
                                    method=method, headers={'OCS-APIRequest': 'true'})
            self.assertIn(status, (401, 403))
        self.assertEqual(self.read(current['id']), current)

    def test_guest_edit_is_csrf_protected_and_preserves_song_files(self):
        current, song = self.fixture('edit')
        path, _ = self.link(current, 'edit')
        guest = self.guest(path)
        items = list(reversed(self.inputs(current['items']))) + [{'songId': song['id'], 'notes': 'Encore'}]
        data = {'revision': current['revision'], 'name': 'Gast bearbeitet', 'items': items}
        self.assertIn(self.public(path, data=data)[0], (403, 412))
        status, body, _ = self.public(path, data=data, guest=guest)
        self.assertEqual(status, 200)
        self.assertEqual(body['setlist']['name'], data['name'])
        self.assertEqual([item['notes'] for item in body['setlist']['items']], ['Zugabe', 'Intro', 'Encore'])
        self.assertEqual(self.read(current['id'])['items'], body['setlist']['items'])
        self.assertEqual(success(api('/songs/' + str(song['id']), self.owner))['song']['content'], song['content'])
        self.assertIn(self.public(path, guest=guest, method='DELETE')[0], (404, 405))
        self.assertIn(self.public(path, '/songs/' + str(song['id']), data={}, guest=guest)[0], (404, 405))

    def test_invalid_edits_are_atomic_and_removed_songs_lose_access(self):
        current, song = self.fixture('validation')
        foreign = self.update(self.create('Other'), [{'songId': song['id']}])
        path, _ = self.link(current, 'edit')
        guest = self.guest(path)
        for items in ([{'songId': 999999999}], self.inputs(foreign['items']), self.inputs(current['items']) * 2):
            self.assertIn(self.public(path, data={'revision': current['revision'], 'name': 'No', 'items': items}, guest=guest)[0], (400, 403, 404))
            self.assertEqual(self.read(current['id']), current)
        self.assertEqual(self.public(path, data={'revision': current['revision'], 'name': current['name'], 'items': []}, guest=guest)[0], 200)
        self.assertEqual(self.public(path, '/songs/' + str(song['id']))[0], 404)

    def test_edit_link_lists_library_and_adds_new_songs_to_an_empty_setlist(self):
        current = self.create('Empty guest setlist')
        path, share_id = self.link(current, 'edit')
        guest = self.guest(path)
        # A file created after the link, without a prior Songbook index entry.
        filename = 'fresh-guest-choice.cho'
        source = self.source('Fresh guest choice')
        status, _, _ = raw_request(dav_path(self.owner, self.folder_name + '/' + filename), credentials=self.owner,
                                    method='PUT', body=source.encode())
        self.assertIn(status, (201, 204))
        status, body, headers = self.public(path, '/choices')
        self.assertEqual(status, 200)
        self.assertIn('no-store', headers.get('Cache-Control', ''))
        fresh = next(song for song in body['songs'] if song['filename'] == filename)
        self.assertNotIn('content', fresh)
        self.assertEqual(self.public(path, '/songs/' + str(fresh['id']))[0], 404)
        data = {'revision': current['revision'], 'name': current['name'], 'items': [{'songId': fresh['id'], 'notes': 'Added by guest'}]}
        self.assertIn(self.public(path, data=data)[0], (403, 412))
        status, body, _ = self.public(path, data=data, guest=guest)
        self.assertEqual(status, 200)
        self.assertEqual(body['setlist']['items'][0]['song']['title'], 'Fresh guest choice')
        self.assertEqual(self.public(path, '/songs/' + str(fresh['id']))[1]['song']['content'], source)
        read_path, _ = self.link(current)
        self.assertEqual(self.public(read_path, '/choices')[0], 403)
        self.assertEqual(self.public(read_path, '/songs/' + str(fresh['id']))[0], 200)
        success(api('/setlists/' + str(current['id']) + '/shares/' + str(share_id), self.owner, method='DELETE'))
        self.assertEqual(self.public(path, '/choices')[0], 404)

    def test_edit_link_cannot_choose_or_add_songs_from_another_library(self):
        current, _ = self.fixture('scope')
        other_folder = self.folder_name + '-private'
        self.assertEqual(raw_request(dav_path(self.owner, other_folder), credentials=self.owner, method='MKCOL')[0], 201)
        folder = next(f for f in success(api('/folders', self.owner))['folders'] if f['name'] == other_folder)
        other = success(api('/libraries', self.owner, method='POST', data={'folderId': folder['id'], 'name': 'Other private library'}))['library']
        self.library_ids.append(other['id'])
        secret = success(api('/songs', self.owner, method='POST', data={'libraryId': other['id'], 'filename': 'other.cho', 'content': self.source('Other private song')}))['song']
        path, _ = self.link(current, 'edit')
        guest = self.guest(path)
        status, body, _ = self.public(path, '/choices?libraryId=' + str(other['id']))
        self.assertEqual(status, 200)
        self.assertNotIn(secret['id'], [song['id'] for song in body['songs']])
        data = {'revision': current['revision'], 'name': 'Attempt', 'items': self.inputs(current['items']) + [{'songId': secret['id']}]}
        self.assertEqual(self.public(path, data=data, guest=guest)[0], 404)
        self.assertEqual(self.read(current['id']), current)
        self.assertEqual(self.public(path, '/songs/' + str(secret['id']))[0], 404)

    def test_concurrent_guest_edits_detect_conflicts(self):
        current, _ = self.fixture('race')
        path, _ = self.link(current, 'edit')
        guests = [self.guest(path), self.guest(path)]
        barrier = threading.Barrier(2)
        def write(index):
            barrier.wait(timeout=10)
            return self.public(path, data={'revision': current['revision'], 'name': 'Guest ' + str(index), 'items': self.inputs(current['items'])}, guest=guests[index])[0]
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(write, (0, 1))), [200, 409])

    def test_revocation_is_scoped_to_creator_and_invalidates_link(self):
        current, _ = self.fixture('revoke')
        path, share_id = self.link(current)
        route = '/setlists/' + str(current['id']) + '/shares'
        own = success(api(route, self.owner))['shares']
        self.assertEqual([item['id'] for item in own], [share_id])
        self.assertNotIn('url', own[0])
        self.assertEqual(success(api(route, self.editor))['shares'], [])
        success(api(route + '/' + str(share_id), self.editor, method='DELETE'))
        self.assertEqual(self.public(path)[0], 200)
        success(api(route + '/' + str(share_id), self.owner, method='DELETE'))
        self.assertEqual(self.public(path)[0], 404)

    def test_share_permission_and_current_mount_are_required(self):
        current, _ = self.fixture('permissions')
        route = '/setlists/' + str(current['id']) + '/shares'
        self.assertEqual(api(route, self.reader, method='POST', data={'permission': 'read', 'days': 1})[0], 403)
        share = success(request(SHARES, credentials=self.owner, method='POST', data={
            'path': '/' + self.folder_name, 'shareType': 0, 'shareWith': self.outsider[0], 'permissions': 17,
        }))
        try:
            path, _ = self.link(current, credentials=self.outsider)
            self.assertEqual(self.public(path)[0], 200)
            self.assertEqual(api(route, self.outsider, method='POST', data={'permission': 'edit', 'days': 1})[0], 403)
        finally:
            success(request(SHARES + '/' + str(share['id']), credentials=self.owner, method='DELETE'))
        self.assertEqual(self.public(path)[0], 404)

    def test_deleting_setlist_invalidates_its_links(self):
        current, _ = self.fixture('delete')
        path, _ = self.link(current)
        self.remove_list(current['id'])
        self.assertEqual(self.public(path)[0], 404)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--env-file', type=Path, default=Path('.env'))
    args = parser.parse_args()
    if args.env_file.is_file():
        for line in args.env_file.read_text().splitlines():
            if line and not line.startswith('#') and '=' in line:
                key, value = line.split('=', 1)
                CONFIG[key] = value.strip().strip('\"\'')
    CONFIG.update(os.environ)
    CONFIG['base_url'] = CONFIG.get('SONGBOOK_TEST_URL', 'http://127.0.0.1:' + CONFIG.get('SONGBOOK_PORT', '8081')).rstrip('/')
    target = urllib.parse.urlparse(CONFIG['base_url'])
    if target.hostname not in ('127.0.0.1', 'localhost', '::1') or target.scheme not in ('http', 'https'):
        parser.error('Refusing non-local test target')
    if not CONFIG.get('NEXTCLOUD_ADMIN_USER') or not CONFIG.get('NEXTCLOUD_ADMIN_PASSWORD'):
        parser.error('Provide local credentials through --env-file')
    unittest.main(argv=[__file__], verbosity=2)
