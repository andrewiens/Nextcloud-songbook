<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Service;

use OCA\Songbook\Exception\ApiException;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\Files\Events\Node\NodeWrittenEvent;
use OCP\Files\File;
use OCP\IConfig;

/** Compare and write through one non-truncating, exclusively locked Nextcloud stream. */
final class SongWriter {
	public function __construct(private readonly ChordProService $chordpro, private readonly IEventDispatcher $events, private readonly IConfig $config) {
	}

	public function update(File $file, string $content, string $revision): void {
		$this->chordpro->validateContent($content);
		if (!preg_match('/^[a-f0-9]{64}$/D', $revision)) {
			throw new ApiException('Eine gültige Dateirevision ist erforderlich.', 400);
		}
		if (!$file->isReadable() || !$file->isUpdateable()) {
			throw new ApiException('Keine Schreibberechtigung für dieses Lied.', 403);
		}
		if (!$this->config->getSystemValueBool('filelocking.enabled', true)) {
			throw new ApiException('Zum sicheren Speichern muss Nextcloud-Dateisperrung aktiviert sein.', 503);
		}
		// File::fopen checks permissions and runs the native pre-write hooks (versions).
		// Nextcloud 35 holds its exclusive lock until fclose. Never use w/w+ here.
		$stream = $file->fopen('r+');
		if (!is_resource($stream)) {
			throw new ApiException('Dieser Speicher unterstützt kein sicheres Bearbeiten.', 503);
		}
		try {
			$original = stream_get_contents($stream, ChordProService::MAX_BYTES + 1);
			if ($original === false) {
				throw new ApiException('Lied konnte nicht gelesen werden.', 503);
			}
			$this->chordpro->validateContent($original);
			if (!hash_equals(hash('sha256', $original), $revision)) {
				throw new ApiException('Die Datei wurde inzwischen geändert. Lade den aktuellen Stand, bevor du erneut speicherst.', 409);
			}
			$storage = $file->getStorage();
			$path = $file->getInternalPath();
			if ((int)$storage->getCache()->getId($path) !== (int)$file->getId()) {
				throw new ApiException('Die Datei wurde inzwischen ersetzt.', 409);
			}
			$free = $storage->free_space($path);
			if ($free >= 0 && strlen($content) - strlen($original) > $free) {
				throw new ApiException('Nicht genügend freier Speicher.', 507);
			}
			// Check stream support without shortening the original, before any write.
			if (!stream_get_meta_data($stream)['seekable'] || @fseek($stream, 0) !== 0 || !@ftruncate($stream, strlen($original))) {
				throw new ApiException('Dieser Speicher unterstützt kein sicheres Bearbeiten.', 503);
			}
			if (!$this->writeAll($stream, $content)) {
				$restored = $this->writeAll($stream, $original);
				throw new ApiException($restored ? 'Speichern fehlgeschlagen. Der bisherige Inhalt wurde wiederhergestellt.' : 'Speicherfehler. Bitte den Entwurf herunterladen und die Datei in Nextcloud prüfen.', 507);
			}
			$storage->getUpdater()->update($path);
		} finally {
			fclose($stream);
		}
		$this->events->dispatchTyped(new NodeWrittenEvent($file));
	}

	/** @param resource $stream */
	private function writeAll($stream, string $content): bool {
		try {
			if (@fseek($stream, 0) !== 0) {
				return false;
			}
			$offset = 0;
			while ($offset < strlen($content)) {
				$written = @fwrite($stream, substr($content, $offset));
				if ($written === false || $written === 0) {
					return false;
				}
				$offset += $written;
			}
			return @ftruncate($stream, strlen($content)) && @fflush($stream);
		} catch (\Throwable $error) {
			// Storage wrappers can throw after writing some bytes. Let the caller
			// restore the original through the still-locked stream in that case too.
			return false;
		}
	}
}
