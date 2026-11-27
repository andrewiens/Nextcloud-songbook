#!/usr/bin/env python3
"""Phase 4 integration tests with real Nextcloud sharing, migrations and concurrent requests.
Only disposable accounts/files are used; no private band data is accessed.
"""
# SPDX-License-Identifier: AGPL-3.0-or-later
import argparse
import concurrent.futures
import os
from pathlib import Path
import threading
import unittest
import urllib.parse
from test_http import CONFIG, request
from test_library import LibraryFixture, api, success, raw_request, dav_path, SHARES


class SetlistHttpTest(LibraryFixture):
    def create(self, name="Freitagsprobe", credentials=None, library_id=None):
        result = success(api("/setlists", credentials or self.owner, method="POST", data={
            "libraryId": library_id or self.library["id"], "name": name,
        }))["setlist"]
        self.addCleanup(self.remove_list, result["id"])
        return result

    def remove_list(self, id):
        response = api("/setlists/" + str(id), self.owner)
        if response[0] == 404:
            return
        current = success(response)["setlist"]
        success(api("/setlists/" + str(id), self.owner, method="DELETE", data={"revision": current["revision"]}))

    def read(self, id, credentials=None):
        return success(api("/setlists/" + str(id), credentials or self.owner))["setlist"]

    def update(self, current, items, name=None, credentials=None):
        return success(api("/setlists/" + str(current["id"]), credentials or self.owner, method="PUT", data={
            "revision": current["revision"], "name": name or current["name"], "items": items,
        }))["setlist"]

    @staticmethod
    def inputs(items):
        return [{key: item[key] for key in ("id", "songId", "notes")} for item in items]

    def test_crud_duplicate_references_notes_and_stable_order(self):
        song = self.import_song("setlist-crud.cho")
        current = self.create("  Probe  ")
        self.assertEqual(current["name"], "Probe")
        self.assertTrue(current["canEdit"])
        self.assertEqual(current["items"], [])
        current = self.update(current, [{"songId": song["id"], "notes": "Intro"}, {"songId": song["id"], "notes": "Zugabe"}], "Auftritt", self.editor)
        ids = [item["id"] for item in current["items"]]
        self.assertNotEqual(*ids)
        self.assertEqual([item["position"] for item in current["items"]], [0, 1])
        current = self.update(current, list(reversed(self.inputs(current["items"]))))
        self.assertEqual([item["id"] for item in current["items"]], list(reversed(ids)))
        self.assertEqual([item["notes"] for item in current["items"]], ["Zugabe", "Intro"])
        current = self.update(current, self.inputs(current["items"][:1]))
        self.assertEqual(current["items"][0]["id"], ids[1])
        visible = self.read(current["id"], self.reader)
        self.assertFalse(visible["canEdit"])
        self.assertEqual(visible["items"], current["items"])
        self.assertEqual(success(api("/setlists/" + str(current["id"]), self.editor, method="DELETE", data={"revision": current["revision"]})), {"deleted": True})
        self.assertEqual(api("/setlists/" + str(current["id"]), self.reader)[0], 404)
        self.assertEqual(success(api("/songs/" + str(song["id"]), self.owner))["song"]["content"], song["content"])

    def test_items_route_and_name_only_update(self):
        current = self.create()
        song = self.import_song("setlist-items.cho")
        current = success(api("/setlists/" + str(current["id"]) + "/items", self.editor, method="PUT", data={
            "revision": current["revision"], "items": [{"songId": song["id"]}],
        }))["setlist"]
        changed = success(api("/setlists/" + str(current["id"]), self.editor, method="PUT", data={"revision": current["revision"], "name": "Neuer Name"}))["setlist"]
        self.assertEqual(changed["items"], current["items"])
        self.assertEqual(changed["name"], "Neuer Name")

    def test_reader_and_outsider_cannot_mutate_or_enumerate_foreign_ids(self):
        current = self.create()
        for credentials in (self.reader, self.outsider):
            self.assertIn(api("/setlists", credentials, method="POST", data={"libraryId": self.library["id"], "name": "No"})[0], (403, 404))
            for method, suffix, data in (("PUT", "", {"name": "No"}), ("PUT", "/items", {"items": []}), ("DELETE", "", {})):
                self.assertIn(api("/setlists/" + str(current["id"]) + suffix, credentials, method=method, data={"revision": 1, **data})[0], (403, 404))
        self.assertIn(api("/setlists?libraryId=" + str(self.library["id"]), self.outsider)[0], (403, 404))
        self.assertIn(api("/setlists/" + str(current["id"]), self.outsider)[0], (403, 404))
        listed = success(api("/setlists?libraryId=" + str(self.library["id"]), self.reader))
        self.assertFalse(listed["canEdit"])
        self.assertIn(current["id"], [item["id"] for item in listed["setlists"]])

    def test_concurrent_updates_have_one_winner_and_no_mixed_items(self):
        current = self.create()
        song = self.import_song("setlist-race.cho")
        barrier = threading.Barrier(2)
        def write(index):
            barrier.wait(timeout=10)
            return api("/setlists/" + str(current["id"]), (self.owner, self.editor)[index], method="PUT", data={
                "revision": current["revision"], "name": "Version " + str(index),
                "items": [{"songId": song["id"], "notes": "Version " + str(index)}] * (index + 1),
            })
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(write, (0, 1)))
        self.assertEqual(sorted(response[0] for response in responses), [200, 409])
        winner = next(index for index, response in enumerate(responses) if response[0] == 200)
        actual = self.read(current["id"])
        self.assertEqual(actual["revision"], 2)
        self.assertEqual(actual["name"], "Version " + str(winner))
        self.assertEqual(len(actual["items"]), winner + 1)
        self.assertTrue(all(item["notes"] == actual["name"] for item in actual["items"]))
        self.assertEqual(api("/setlists/" + str(current["id"]), self.editor, method="DELETE", data={"revision": 1})[0], 409)

    def test_validation_is_atomic_and_occurrences_cannot_be_stolen(self):
        song = self.import_song("setlist-validation.cho")
        current = self.update(self.create(), [{"songId": song["id"], "notes": "Keep"}])
        foreign = self.update(self.create("Other"), [{"songId": song["id"]}])
        invalid = [self.inputs(current["items"]) * 2, self.inputs(foreign["items"]), [{"songId": 999999999}], [{"songId": song["id"], "notes": "x" * 1001}]]
        for items in invalid:
            self.assertIn(api("/setlists/" + str(current["id"]), self.owner, method="PUT", data={"revision": current["revision"], "name": "Must not save", "items": items})[0], (400, 404))
            self.assertEqual(self.read(current["id"]), current)
        self.assertEqual(api("/setlists/" + str(current["id"]) + "/items", self.owner, method="PUT", data={"revision": current["revision"], "items": [{"songId": song["id"]}] * 201})[0], 413)
        for revision in (None, [], 0, 9223372036854775807):
            self.assertEqual(api("/setlists/" + str(current["id"]), self.owner, method="DELETE", data={"revision": revision})[0], 400)

    def test_file_updates_and_missing_files_keep_positions_without_cached_metadata(self):
        song = self.import_song("setlist-file.cho")
        current = self.update(self.create(), [{"songId": song["id"], "notes": "Keep position"}])
        other = self.update(self.create("Second"), [{"songId": song["id"]}])
        success(api("/songs/" + str(song["id"]), self.editor, method="PUT", data={"revision": song["revision"], "content": self.source("Changed live")}))
        for setlist in (current, other):
            self.assertEqual(self.read(setlist["id"], self.reader)["items"][0]["song"]["title"], "Changed live")
        status, _, _ = raw_request(dav_path(self.owner, self.folder_name + "/" + song["filename"]), credentials=self.owner, method="DELETE")
        self.assertEqual(status, 204)
        missing = self.read(current["id"], self.reader)
        self.assertIsNone(missing["items"][0]["song"])
        self.assertEqual(missing["items"][0]["notes"], "Keep position")
        retained = self.update(current, self.inputs(current["items"]), "File removed")
        self.assertIsNone(retained["items"][0]["song"])
        self.assertEqual(retained["items"][0]["id"], current["items"][0]["id"])

    def test_update_permission_and_revocation_are_checked_on_every_request(self):
        share = success(request(SHARES, credentials=self.owner, method="POST", data={
            "path": "/" + self.folder_name, "shareType": 0, "shareWith": self.outsider[0], "permissions": 3,
        }))
        try:
            current = self.create("Update only", self.outsider)
            current = self.update(current, [], "Edited", self.outsider)
        finally:
            success(request(SHARES + "/" + str(share["id"]), credentials=self.owner, method="DELETE"))
        self.assertIn(api("/setlists/" + str(current["id"]), self.outsider)[0], (403, 404))
        self.assertIn(api("/setlists/" + str(current["id"]), self.outsider, method="DELETE", data={"revision": current["revision"]})[0], (403, 404))

    def test_cross_library_song_reference_is_rejected(self):
        folder_name = self.folder_name + "-other"
        self.assertEqual(raw_request(dav_path(self.owner, folder_name), credentials=self.owner, method="MKCOL")[0], 201)
        folder = next(item for item in success(api("/folders", self.owner))["folders"] if item["name"] == folder_name)
        library = success(api("/libraries", self.owner, method="POST", data={"folderId": folder["id"], "name": "Other"}))["library"]
        self.library_ids.append(library["id"])
        song = success(api("/songs", self.owner, method="POST", data={"libraryId": library["id"], "filename": "other.cho", "content": self.source("Private song")}))["song"]
        current = self.create()
        self.assertEqual(api("/setlists/" + str(current["id"]) + "/items", self.owner, method="PUT", data={"revision": 1, "items": [{"songId": song["id"]}]})[0], 404)
        self.assertEqual(self.read(current["id"])["items"], [])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--env-file", type=Path, default=Path(".env"))
    args = parser.parse_args()
    if args.env_file.is_file():
        for line in args.env_file.read_text().splitlines():
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                CONFIG[key] = value.strip().strip("\"'")
    CONFIG.update(os.environ)
    CONFIG["base_url"] = CONFIG.get("SONGBOOK_TEST_URL", "http://127.0.0.1:" + CONFIG.get("SONGBOOK_PORT", "8081")).rstrip("/")
    target = urllib.parse.urlparse(CONFIG["base_url"])
    if target.hostname not in ("127.0.0.1", "localhost", "::1") or target.scheme not in ("http", "https"):
        parser.error("Refusing non-local test target")
    if not CONFIG.get("NEXTCLOUD_ADMIN_USER") or not CONFIG.get("NEXTCLOUD_ADMIN_PASSWORD"):
        parser.error("Provide local test credentials in --env-file")
    unittest.main(argv=[__file__], verbosity=2)
