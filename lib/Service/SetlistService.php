<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Service;

use OCA\Songbook\Db\Catalog;
use OCA\Songbook\Db\SetlistStore;
use OCA\Songbook\Exception\ApiException;
use OCP\Files\Folder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;

final class SetlistService {
	public function __construct(
		private readonly SetlistStore $store,
		private readonly Catalog $catalog,
		private readonly PermissionService $permissions,
		private readonly SongService $songs,
		private readonly SetlistInput $input,
	) {
	}

	private function library(int $id, bool $write = false): Folder {
		$row = $this->catalog->library($id) ?? throw new ApiException('Bibliothek nicht verfügbar.', 404);
		return $this->permissions->setlistFolder((int)$row['folder_id'], $write);
	}

	private function describe(array $row): array {
		return ['id' => (int)$row['id'], 'libraryId' => (int)$row['library_id'], 'name' => $row['name'],
			'revision' => (int)$row['revision'], 'createdAt' => (int)$row['created_at'], 'updatedAt' => (int)$row['updated_at']];
	}

	public function listing(int $libraryId): array {
		$folder = $this->library($libraryId);
		$rows = $this->store->listing($libraryId);
		if (count($rows) > 1000) { throw new ApiException('Die Bibliothek enthält mehr als 1000 Setlisten.', 413); }
		return ['setlists' => array_map($this->describe(...), $rows), 'canEdit' => (bool)$folder->isUpdateable()];
	}

	public function show(int $id): array {
		$snapshot = $this->store->snapshot($id);
		$row = $snapshot['row'];
		$folder = $this->library((int)$row['library_id']);
		$metadata = [];
		$items = [];
		foreach ($snapshot['items'] as $item) {
			$songId = (int)$item['song_id'];
			if (!array_key_exists($songId, $metadata)) {
				try {
					$metadata[$songId] = $this->songInLibrary($songId, (int)$row['library_id']);
				} catch (NotFoundException|NotPermittedException $error) {
					$metadata[$songId] = null;
				} catch (ApiException $error) {
					if (!in_array($error->getCode(), [403, 404, 413, 422], true)) { throw $error; }
					$metadata[$songId] = null;
				}
			}
			$items[] = ['id' => (int)$item['id'], 'songId' => $songId, 'position' => (int)$item['position'], 'notes' => $item['notes'], 'song' => $metadata[$songId]];
		}
		return ['setlist' => $this->describe($row) + ['canEdit' => (bool)$folder->isUpdateable(), 'canShare' => (bool)$folder->isShareable(), 'items' => $items]];
	}

	private function songInLibrary(int $songId, int $libraryId): array {
		$song = $this->catalog->song($songId);
		if ($song === null || (int)$song['library_id'] !== $libraryId) { throw new ApiException('Lied nicht in dieser Bibliothek verfügbar.', 404); }
		return $this->songs->metadata($songId);
	}

	public function create(int $libraryId, mixed $name): array {
		$this->library($libraryId, true);
		$id = $this->store->create($libraryId, $this->input->name($name), $this->permissions->uid());
		return $this->show($id);
	}

	public function update(int $id, int $revision, mixed $name, mixed $items, bool $itemsOnly = false): array {
		$snapshot = $this->store->snapshot($id);
		$libraryId = (int)$snapshot['row']['library_id'];
		$this->library($libraryId, true);
		if ((int)$snapshot['row']['revision'] !== $revision) { throw new ApiException('Die Setliste wurde inzwischen geändert. Bitte neu laden.', 409); }
		$validName = $itemsOnly ? null : $this->input->name($name);
		$validItems = !$itemsOnly && $items === null ? null : $this->input->items($items, $snapshot['items'], fn (int $songId) => $this->songInLibrary($songId, $libraryId));
		$this->store->replace($id, $revision, $validName, $validItems);
		return $this->show($id);
	}

	public function delete(int $id, int $revision): array {
		$snapshot = $this->store->snapshot($id);
		$this->library((int)$snapshot['row']['library_id'], true);
		$this->store->replace($id, $revision, null, null, true);
		return ['deleted' => true];
	}
}
