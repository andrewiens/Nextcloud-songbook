<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Tests\Service;

use OCA\Songbook\Db\{Catalog, SetlistStore, SetlistShareStore};
use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\{ChordProService, ImportWriter, LibraryService, PermissionService, SetlistInput, SetlistShareService, SongService, SongWriter};
use OCP\EventDispatcher\IEventDispatcher;
use OCP\Files\{File, Folder, IRootFolder};
use OCP\{IConfig, IUser, IUserManager, IURLGenerator};
use OCP\Share\IManager;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class SetlistShareServiceTest extends TestCase {
	private function service(array $options = [], array $row = []): array {
		$shares = $this->createMock(SetlistShareStore::class);
		$shares->method('find')->with(hash('sha256', str_repeat('a', 64)))->willReturn($row + ['id' => 5, 'setlist_id' => 7, 'created_by' => 'creator', 'permission' => 'read', 'created_at' => time(), 'expires_at' => 0]);
		$shares->method('listing')->willReturn([]);
		$lists = $this->createMock(SetlistStore::class);
		$lists->method('snapshot')->with(7)->willReturn(['row' => ['id' => 7, 'library_id' => 3, 'revision' => 1], 'items' => []]);
		$catalog = $this->createMock(Catalog::class);
		$catalog->method('library')->with(3)->willReturn(['folder_id' => 42]);
		$permissions = $this->createMock(PermissionService::class);
		$permissions->method('uid')->willReturn('creator');
		$folder = $this->createMock(Folder::class);
		$folder->method('getId')->willReturn(42);
		$folder->method('isReadable')->willReturn($options['read'] ?? true);
		$folder->method('isShareable')->willReturn($options['share'] ?? true);
		$folder->method('isUpdateable')->willReturn($options['update'] ?? true);
		$home = $this->createMock(Folder::class);
		$home->method('getId')->willReturn(1);
		$home->method('getById')->with(42)->willReturn(($options['mounted'] ?? true) ? [$folder] : []);
		$root = $this->createMock(IRootFolder::class);
		$root->method('getUserFolder')->with('creator')->willReturn($home);
		$root->expects(self::never())->method('getById');
		$user = $this->createMock(IUser::class);
		$user->method('isEnabled')->willReturn($options['enabled'] ?? true);
		$users = $this->createMock(IUserManager::class);
		$users->method('get')->with('creator')->willReturn($user);
		$policy = $this->createMock(IManager::class);
		$policy->method('shareApiEnabled')->willReturn($options['api'] ?? true);
		$policy->method('shareApiAllowLinks')->with($user)->willReturn($options['links'] ?? true);
		$policy->method('sharingDisabledForUser')->with('creator')->willReturn($options['disabled'] ?? false);
		$policy->method('shareApiLinkEnforcePassword')->with(false)->willReturn($options['password'] ?? false);
		$policy->method('shareApiLinkDefaultExpireDate')->willReturn($options['expiry'] ?? false);
		$policy->method('shareApiLinkDefaultExpireDays')->willReturn(7);
		$urls = $this->createMock(IURLGenerator::class);
		$urls->method('linkToRouteAbsolute')->willReturnCallback(static fn ($route, $args) => 'https://cloud.example/apps/songbook/s/' . $args['token']);
		$chordpro = new ChordProService();
		$events = $this->createMock(IEventDispatcher::class);
		$songs = new SongService($catalog, new LibraryService($catalog, $permissions), $chordpro, new ImportWriter($events), new SongWriter($chordpro, $events, $this->createMock(IConfig::class)));
		return [new SetlistShareService($shares, $lists, $catalog, $permissions, $root, $users, $policy, $songs, new SetlistInput(), $urls), $shares, $catalog, $folder];
	}

	public function testReadLinkCannotListLibraryChoices(): void {
		[$service, , , $folder] = $this->service();
		$folder->expects(self::never())->method('getDirectoryListing');
		$this->expectException(ApiException::class); $this->expectExceptionCode(403);
		$service->choices(str_repeat('a', 64));
	}
	public function testChoicesExcludeUnreadableUnshareableAndNestedFiles(): void {
		[$service, , $catalog, $folder] = $this->service([], ['permission' => 'edit']);
		$files = [];
		foreach ([[false, true, 42], [true, false, 42], [true, true, 99]] as [$read, $share, $parentId]) {
			$file = $this->createMock(File::class);
			$file->method('isReadable')->willReturn($read);
			$file->method('isShareable')->willReturn($share);
			$file->method('getName')->willReturn('restricted.cho');
			$parent = $this->createMock(Folder::class); $parent->method('getId')->willReturn($parentId);
			$file->method('getParent')->willReturn($parent);
			$file->expects(self::never())->method('fopen');
			$files[] = $file;
		}
		$catalog->expects(self::never())->method('saveSong');
		$folder->method('getDirectoryListing')->willReturn($files);
		self::assertSame(['songs' => [], 'warnings' => []], $service->choices(str_repeat('a', 64)));
	}
	public function testEditChoicesRequireCurrentSharingAndUpdateRights(): void {
		[$service, , , $folder] = $this->service(['update' => false], ['permission' => 'edit']);
		$folder->expects(self::never())->method('getDirectoryListing');
		$this->expectException(ApiException::class); $this->expectExceptionCode(403);
		$service->choices(str_repeat('a', 64));
	}

	public function testStoresOnlyHashAndCapsUnlimitedLinkWithServerExpiry(): void {
		[$service, $shares] = $this->service(['expiry' => true]);
		$stored = null;
		$shares->expects(self::once())->method('create')->willReturnCallback(static function ($id, $uid, $hash, $permission, $expires) use (&$stored) {
			$stored = $hash;
			return ['id' => 5, 'permission' => $permission, 'created_at' => time(), 'expires_at' => $expires];
		});
		$result = $service->create(7, 'read', 0);
		$token = basename($result['url']);
		self::assertMatchesRegularExpression('/^[a-f0-9]{64}$/D', $token);
		self::assertSame(hash('sha256', $token), $stored);
		self::assertNotSame($token, $stored);
		self::assertEqualsWithDelta(time() + 7 * 86400, $result['share']['expiresAt'], 2);
	}

	public static function forbiddenPolicies(): array {
		return array_map(static fn ($option) => [$option], [
			['enabled' => false], ['api' => false], ['links' => false], ['disabled' => true], ['password' => true],
			['read' => false], ['share' => false], ['mounted' => false],
		]);
	}
	#[DataProvider('forbiddenPolicies')]
	public function testExistingLinksFollowCurrentRightsAndServerPolicies(array $options): void {
		[$service] = $this->service($options);
		$this->expectException(ApiException::class); $this->expectExceptionCode(403);
		$service->context(str_repeat('a', 64));
	}

	public function testNewExpiryPolicyAlsoLimitsExistingUnlimitedLinks(): void {
		[$service] = $this->service(['expiry' => true], ['created_at' => time() - 8 * 86400]);
		$this->expectException(ApiException::class); $this->expectExceptionCode(404);
		$service->context(str_repeat('a', 64));
	}
	public function testExpiredLinkIsUnavailable(): void {
		[$service] = $this->service([], ['expires_at' => time() - 1]);
		$this->expectException(ApiException::class); $this->expectExceptionCode(404);
		$service->context(str_repeat('a', 64));
	}
	public function testEditLinkRequiresCurrentUpdatePermissionEvenForReads(): void {
		[$service] = $this->service(['update' => false], ['permission' => 'edit']);
		$this->expectException(ApiException::class); $this->expectExceptionCode(403);
		$service->context(str_repeat('a', 64));
	}
	public function testReadLinkCannotWriteEvenIfCreatorCanEdit(): void {
		[$service] = $this->service();
		$this->expectException(ApiException::class); $this->expectExceptionCode(403);
		$service->context(str_repeat('a', 64), true);
	}
	public function testRevocationStillWorksAfterSharingDisabled(): void {
		[$service, $shares] = $this->service(['api' => false]);
		$shares->expects(self::once())->method('delete')->with(5, 7, 'creator');
		self::assertSame(['deleted' => true], $service->revoke(7, 5));
	}
	public function testOwnLinkListingStillWorksWhenPolicyDisallowsCreation(): void {
		[$service] = $this->service(['api' => false]);
		self::assertSame(['shares' => [], 'canEdit' => false, 'canCreate' => false, 'maxDays' => 0], $service->listing(7));
	}
}
