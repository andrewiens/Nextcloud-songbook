<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Tests\Service;

use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\SetlistInput;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SetlistInputTest extends TestCase {
	public function testReordersAndRemovesOccurrencesWithoutRevalidatingMissingFiles(): void {
		$existing = [['id' => 10, 'song_id' => 2], ['id' => 11, 'song_id' => 2], ['id' => 12, 'song_id' => 3]];
		$result = (new SetlistInput())->items([['id' => 12, 'songId' => 3, 'notes' => "Capo 2\nLangsam"], ['id' => 10, 'songId' => 2]], $existing, static function () { self::fail('Existing references must survive missing files.'); });
		self::assertSame([['id' => 12, 'song_id' => 3, 'notes' => "Capo 2\nLangsam"], ['id' => 10, 'song_id' => 2, 'notes' => '']], $result);
	}

	public function testRepeatedSongsHaveIndependentNotesAndOneAuthorizationLookup(): void {
		$calls = [];
		$result = (new SetlistInput())->items([['songId' => 2, 'notes' => 'Intro'], ['songId' => 2, 'notes' => 'Zugabe']], [], static function ($id) use (&$calls) { $calls[] = $id; });
		self::assertSame([2], $calls);
		self::assertSame(['Intro', 'Zugabe'], array_column($result, 'notes'));
		self::assertSame([null, null], array_column($result, 'id'));
	}

	public static function invalidItems(): array {
		return [
			'object' => [['a' => []], 400], 'scalar' => ['x', 400], 'too many' => [array_fill(0, 201, ['songId' => 1]), 413],
			'foreign occurrence' => [[['id' => 99, 'songId' => 2]], 400],
			'duplicate occurrence' => [[['id' => 10, 'songId' => 2], ['id' => 10, 'songId' => 2]], 400],
			'changed reference' => [[['id' => 10, 'songId' => 3]], 400],
			'unknown field' => [[['songId' => 2, 'content' => 'secret']], 400],
			'bad note' => [[['songId' => 2, 'notes' => []]], 400],
			'long note' => [[['songId' => 2, 'notes' => str_repeat('ä', 1001)]], 400],
			'control note' => [[['songId' => 2, 'notes' => "a\0b"]], 400],
			'missing song' => [[['notes' => 'x']], 400],
		];
	}
	#[DataProvider('invalidItems')]
	public function testRejectsInvalidItems(mixed $items, int $status): void {
		$this->expectException(ApiException::class); $this->expectExceptionCode($status);
		(new SetlistInput())->items($items, [['id' => 10, 'song_id' => 2]], static fn () => null);
	}

	public function testAcceptsEmptyListAndTrimsUnicodeName(): void {
		$input = new SetlistInput();
		self::assertSame([], $input->items([], [], static fn () => null));
		self::assertSame('Frühlingsprobe', $input->name(' Frühlingsprobe '));
	}

	public static function invalidNames(): array { return [[null], [' '], [str_repeat('ä', 101)], ["name\nother"], ["\xff"]]; }
	#[DataProvider('invalidNames')]
	public function testRejectsInvalidNames(mixed $name): void {
		$this->expectException(ApiException::class); $this->expectExceptionCode(400);
		(new SetlistInput())->name($name);
	}

	public function testRejectsUnsafeRevisionBeforeArithmetic(): void {
		$this->expectException(ApiException::class);
		(new SetlistInput())->id(PHP_INT_MAX);
	}
}
