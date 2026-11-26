<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Tests\Service;

use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\ChordProService;
use OCA\Songbook\Service\SongWriter;
use OCP\EventDispatcher\IEventDispatcher;
use OCP\Files\Cache\ICache;
use OCP\Files\Cache\IUpdater;
use OCP\Files\File;
use OCP\Files\Storage\IStorage;
use OCP\IConfig;
use PHPUnit\Framework\TestCase;

final class SongWriterTest extends TestCase {
	private string $path;
	private const ORIGINAL = "\xEF\xBB\xBF{title: Old}\r\n[G]Long original text\r\n";

	protected function setUp(): void {
		$this->path = tempnam(sys_get_temp_dir(), 'songbook-test-');
		file_put_contents($this->path, self::ORIGINAL);
	}

	protected function tearDown(): void {
		unlink($this->path);
	}

	private function writer(bool $locking = true): SongWriter {
		$config = $this->createMock(IConfig::class);
		$config->method('getSystemValueBool')->with('filelocking.enabled', true)->willReturn($locking);
		return new SongWriter(new ChordProService(), $this->createMock(IEventDispatcher::class), $config);
	}

	private function file(bool $writable = true, int $space = 10000, int $currentId = 42): File {
		$file = $this->createMock(File::class);
		$file->method('isReadable')->willReturn(true);
		$file->method('isUpdateable')->willReturn($writable);
		$file->method('getId')->willReturn(42);
		$file->method('getInternalPath')->willReturn('song.cho');
		$file->method('fopen')->with('r+')->willReturnCallback(fn () => fopen($this->path, 'r+'));
		$storage = $this->createMock(IStorage::class);
		$cache = $this->createMock(ICache::class);
		$cache->method('getId')->with('song.cho')->willReturn($currentId);
		$storage->method('getCache')->willReturn($cache);
		$storage->method('free_space')->willReturn($space);
		$storage->method('getUpdater')->willReturn($this->createMock(IUpdater::class));
		$file->method('getStorage')->willReturn($storage);
		return $file;
	}

	public function testShorterContentTruncatesOnlyAfterComparison(): void {
		$content = "\xEF\xBB\xBF[D]Neu\r\n";
		$this->writer()->update($this->file(), $content, hash('sha256', self::ORIGINAL));
		self::assertSame($content, file_get_contents($this->path));
	}

	public function testStaleRevisionLeavesEveryOriginalByteUntouched(): void {
		try {
			$this->writer()->update($this->file(), '[C]New', str_repeat('a', 64));
			self::fail('Expected conflict');
		} catch (ApiException $error) {
			self::assertSame(409, $error->getCode());
			self::assertSame(self::ORIGINAL, file_get_contents($this->path));
		}
	}

	public function testReadOnlyFileIsRejectedBeforeOpening(): void {
		$file = $this->file(false);
		$file->expects(self::never())->method('fopen');
		$this->expectExceptionCode(403);
		$this->writer()->update($file, 'new', hash('sha256', self::ORIGINAL));
	}

	public function testDisabledLockingFailsClosed(): void {
		$file = $this->file();
		$file->expects(self::never())->method('fopen');
		$this->expectExceptionCode(503);
		$this->writer(false)->update($file, 'new', hash('sha256', self::ORIGINAL));
	}

	public function testInsufficientSpaceDoesNotModifyOriginal(): void {
		try {
			$this->writer()->update($this->file(true, 1), self::ORIGINAL . 'Too long', hash('sha256', self::ORIGINAL));
			self::fail('Expected quota failure');
		} catch (ApiException $error) {
			self::assertSame(507, $error->getCode());
			self::assertSame(self::ORIGINAL, file_get_contents($this->path));
		}
	}

	public function testReplacedFileIsNotModifiedThroughOldReference(): void {
		try {
			$this->writer()->update($this->file(true, 1000, 99), 'new', hash('sha256', self::ORIGINAL));
			self::fail('Expected identity conflict');
		} catch (ApiException $error) {
			self::assertSame(409, $error->getCode());
			self::assertSame(self::ORIGINAL, file_get_contents($this->path));
		}
	}

	public function testPartialStorageExceptionRestoresOriginal(): void {
		stream_wrapper_register('songbook-failure', WriteFailureStream::class);
		WriteFailureStream::$content = self::ORIGINAL;
		$file = $this->file();
		// A failing stream is injected at the same public File boundary as real storage.
		$localPath = $this->path;
		$this->path = 'songbook-failure://source';
		try {
			$this->writer()->update($file, '[D]Replacement', hash('sha256', self::ORIGINAL));
			self::fail('Expected storage error');
		} catch (ApiException $error) {
			self::assertSame(507, $error->getCode());
			self::assertSame(self::ORIGINAL, WriteFailureStream::$content);
		} finally {
			$this->path = $localPath;
			stream_wrapper_unregister('songbook-failure');
		}
	}
}

/** Test storage that throws once after overwriting a few original bytes. */
final class WriteFailureStream {
	public $context;
	public static string $content = '';
	private int $position = 0;
	private bool $fail = true;
	public function stream_open($path, $mode, $options, &$openedPath): bool { return true; }
	public function stream_read($length): string {
		$result = substr(self::$content, $this->position, $length);
		$this->position += strlen($result);
		return $result;
	}
	public function stream_eof(): bool { return $this->position >= strlen(self::$content); }
	public function stream_tell(): int { return $this->position; }
	public function stream_seek($offset, $whence): bool {
		$this->position = match ($whence) { SEEK_SET => $offset, SEEK_CUR => $this->position + $offset, SEEK_END => strlen(self::$content) + $offset };
		return true;
	}
	public function stream_truncate($size): bool { self::$content = substr(self::$content, 0, $size); return true; }
	public function stream_flush(): bool { return true; }
	public function stream_stat(): array { return []; }
	public function stream_write($data): int {
		if ($this->fail) {
			$this->fail = false;
			self::$content = substr_replace(self::$content, substr($data, 0, 3), $this->position, 3);
			throw new \RuntimeException('Simulated backend failure after partial write');
		}
		self::$content = substr_replace(self::$content, $data, $this->position, strlen($data));
		$this->position += strlen($data);
		return strlen($data);
	}
}
