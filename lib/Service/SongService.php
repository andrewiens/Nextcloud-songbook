<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Service;

use OCA\Songbook\Db\Catalog;
use OCA\Songbook\Exception\ApiException;
use OCP\Files\File;
use OCP\Files\Folder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\Lock\ILockingProvider;

final class SongService {
	public const MAX_ENTRIES = 1000;

	public function __construct(
		private readonly Catalog $catalog,
		private readonly LibraryService $libraries,
		private readonly ChordProService $chordpro,
		private readonly ImportWriter $writer,
		private readonly SongWriter $songWriter,
	) {
	}

	private function describe(array $row): array {
		return [
			'id' => (int)$row['id'], 'fileId' => (int)$row['file_id'], 'filename' => $row['filename'],
			'title' => $row['title'], 'artist' => $row['artist'], 'key' => $row['musical_key'], 'version' => $row['version'],
		];
	}

	private function readContent(File $file): string {
		if (!$file->isReadable()) {
			throw new ApiException('Lied nicht verfügbar.', 404);
		}
		if ($file->getSize() > ChordProService::MAX_BYTES) {
			throw new ApiException('Die Lieddatei überschreitet 256 KiB.', 413);
		}
		$stream = $file->fopen('r');
		if (!is_resource($stream)) {
			throw new ApiException('Die Lieddatei kann nicht gelesen werden.', 503);
		}
		try {
			$content = stream_get_contents($stream, ChordProService::MAX_BYTES + 1);
		} finally {
			fclose($stream);
		}
		if ($content === false) {
			throw new ApiException('Die Lieddatei kann nicht gelesen werden.', 503);
		}
		$this->chordpro->validateContent($content);
		return $content;
	}

	/** The shared lock keeps metadata and source from different versions apart. */
	private function indexFile(int $libraryId, File $file, bool $includeContent = false): array {
		$file->lock(ILockingProvider::LOCK_SHARED);
		try {
			$version = (string)$file->getEtag();
			$filename = $file->getName();
			$row = $this->catalog->indexedSong($libraryId, (int)$file->getId());
			$content = null;
			if ($includeContent || $row === null || $row['version'] !== $version || $row['filename'] !== $filename) {
				$content = $this->readContent($file);
				$row = $this->catalog->saveSong($libraryId, (int)$file->getId(),
					$this->chordpro->metadata($content, $filename) + ['filename' => $filename, 'version' => $version]);
			}
			$song = $this->describe($row);
			if ($includeContent) {
				$song['content'] = $content;
				$song['revision'] = hash('sha256', $content);
				$song['canEdit'] = $file->isUpdateable();
			}
			return $song;
		} finally {
			$file->unlock(ILockingProvider::LOCK_SHARED);
		}
	}

	public function listing(int $libraryId, string $search = '', string $sort = 'title'): array {
		if (!mb_check_encoding($search, 'UTF-8') || mb_strlen($search, 'UTF-8') > 200 || !in_array($sort, ['title', 'artist', 'key'], true)) {
			throw new ApiException('Ungültige Suche oder Sortierung.', 400);
		}
		return $this->listFolder($libraryId, $this->libraries->resolve($libraryId), $search, $sort);
	}

	/** Called only with the current mount resolved by an editable public setlist grant. */
	public function sharedListing(int $libraryId, Folder $folder): array {
		return $this->listFolder($libraryId, $folder, '', 'title', true);
	}

	private function listFolder(int $libraryId, Folder $folder, string $search, string $sort, bool $shared = false): array {
		$nodes = $folder->getDirectoryListing();
		if (count($nodes) > self::MAX_ENTRIES) {
			throw new ApiException('Die Bibliothek enthält mehr als 1000 Einträge. Wähle einen kleineren Ordner.', 413);
		}
		$songs = [];
		$warnings = [];
		foreach ($nodes as $node) {
			if (!$node instanceof File || !$node->isReadable() || !$this->chordpro->supported($node->getName())) {
				continue;
			}
			if ($shared && (!$node->isShareable() || (int)$node->getParent()->getId() !== (int)$folder->getId())) { continue; }
			try {
				$song = $this->indexFile($libraryId, $node);
				if ($search === '' || mb_stripos($song['title'] . "\n" . $song['artist'] . "\n" . $song['key'] . "\n" . $song['filename'], $search, 0, 'UTF-8') !== false) {
					$songs[] = $song;
				}
			} catch (ApiException|NotFoundException|NotPermittedException $error) {
				// Filename belongs to the current user's readable directory listing.
				$warnings[] = $node->getName() . ': Datei konnte nicht eingelesen werden (UTF-8 und maximal 256 KiB erforderlich).';
			}
		}
		usort($songs, static fn (array $a, array $b): int => strnatcasecmp($a[$sort], $b[$sort]) ?: ($a['id'] <=> $b['id']));
		return ['songs' => $songs, 'warnings' => $warnings];
	}

	/** Resolve through the current user's visible library on every request. */
	private function resolve(int $id): array {
		$row = $this->catalog->song($id);
		if ($row === null) {
			throw new ApiException('Lied nicht verfügbar.', 404);
		}
		$folder = $this->libraries->resolve((int)$row['library_id']);
		foreach ($folder->getById((int)$row['file_id']) as $node) {
			if ($node instanceof File && $node->isReadable()
				&& (int)$node->getParent()->getId() === (int)$folder->getId()
				&& $this->chordpro->supported($node->getName())) {
				return [$row, $node];
			}
		}
		throw new ApiException('Lied nicht verfügbar.', 404);
	}

	public function read(int $id): array {
		[$row, $file] = $this->resolve($id);
		return ['song' => $this->indexFile((int)$row['library_id'], $file, true)];
	}

	public function metadata(int $id): array {
		[$row, $file] = $this->resolve($id);
		return $this->indexFile((int)$row['library_id'], $file);
	}

	/** Only called after a public setlist grant resolved this sharer's current mount. */
	public function shared(int $id, int $libraryId, Folder $folder, bool $content = false): array {
		$row = $this->catalog->song($id);
		if ($row !== null && (int)$row['library_id'] === $libraryId) {
			foreach ($folder->getById((int)$row['file_id']) as $file) {
				if ($file instanceof File && $file->isReadable() && $file->isShareable()
					&& (int)$file->getParent()->getId() === (int)$folder->getId() && $this->chordpro->supported($file->getName())) {
					$result = $this->indexFile($libraryId, $file, $content);
					if ($content) { $result['canEdit'] = false; }
					return $result;
				}
			}
		}
		throw new ApiException('Lied nicht verfügbar.', 404);
	}

	public function update(int $id, string $content, string $revision): array {
		[, $file] = $this->resolve($id);
		$this->songWriter->update($file, $content, $revision);
		return $this->read($id);
	}

	public function import(int $libraryId, string $filename, string $content): array {
		$folder = $this->libraries->resolve($libraryId, true);
		$this->chordpro->validateFilename($filename);
		$this->chordpro->validateContent($content);
		$file = $this->writer->create($folder, $filename, $content);
		// A failed index update leaves the original file intact; listing retries it.
		return ['song' => $this->indexFile($libraryId, $file, true)];
	}
}
