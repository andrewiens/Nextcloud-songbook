<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Service;

use OCA\Songbook\Exception\ApiException;

final class SetlistInput {
	public const MAX_ITEMS = 200;

	public function name(mixed $value): string {
		if (!is_string($value) || !mb_check_encoding($value, 'UTF-8') || trim($value) === '' || mb_strlen(trim($value)) > 100 || preg_match('/[\x00-\x1f\x7f]/', $value)) {
			throw new ApiException('Der Setlistenname muss 1 bis 100 Zeichen enthalten.', 400);
		}
		return trim($value);
	}

	public function id(mixed $value): int {
		if ((!is_int($value) && !is_string($value)) || filter_var($value, FILTER_VALIDATE_INT) === false || (int)$value < 1 || (int)$value >= 9007199254740991) {
			throw new ApiException('Ungültige ID oder Revision.', 400);
		}
		return (int)$value;
	}

	/** Existing occurrence IDs are stable; only genuinely new references need lookup. */
	public function items(mixed $items, array $existing, callable $validateNewSong): array {
		if (!is_array($items) || !array_is_list($items)) {
			throw new ApiException('Eine geordnete Liste von Einträgen ist erforderlich.', 400);
		}
		if (count($items) > self::MAX_ITEMS) {
			throw new ApiException('Eine Setliste darf höchstens 200 Einträge enthalten.', 413);
		}
		$known = array_column($existing, null, 'id');
		$seen = [];
		$validated = [];
		$result = [];
		foreach ($items as $item) {
			if (!is_array($item) || array_diff(array_keys($item), ['id', 'songId', 'notes'])) {
				throw new ApiException('Ungültiger Setlisteneintrag.', 400);
			}
			$songId = $this->id($item['songId'] ?? null);
			$id = isset($item['id']) ? $this->id($item['id']) : null;
			$notes = $item['notes'] ?? '';
			if (!is_string($notes) || !mb_check_encoding($notes, 'UTF-8') || mb_strlen($notes) > 1000 || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/', $notes)) {
				throw new ApiException('Notizen dürfen höchstens 1000 Zeichen enthalten.', 400);
			}
			if ($id !== null) {
				if (isset($seen[$id]) || !isset($known[$id]) || (int)$known[$id]['song_id'] !== $songId) {
					throw new ApiException('Eintrag gehört nicht zu dieser Setliste oder ist doppelt angegeben.', 400);
				}
				$seen[$id] = true;
			} elseif (!isset($validated[$songId])) {
				$validateNewSong($songId);
				$validated[$songId] = true;
			}
			$result[] = ['id' => $id, 'song_id' => $songId, 'notes' => $notes];
		}
		return $result;
	}
}
