<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Tests\Listener;

use OCA\Songbook\Db\SetlistShareStore;
use OCA\Songbook\Listener\ShareAccountListener;
use OCP\IUser;
use OCP\User\Events\UserCreatedEvent;
use OCP\User\Events\UserDeletedEvent;
use OCP\User\Events\UserIdAssignedEvent;
use OCP\User\Events\UserIdUnassignedEvent;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ShareAccountListenerTest extends TestCase {
	public static function accountEvents(): array {
		return [[UserCreatedEvent::class], [UserDeletedEvent::class], [UserIdAssignedEvent::class], [UserIdUnassignedEvent::class]];
	}

	#[DataProvider('accountEvents')]
	public function testOnlyGrantsForTheAffectedIdAreRevoked(string $type): void {
		$user = $this->createStub(IUser::class);
		$user->method('getUID')->willReturn('member');
		$event = match ($type) {
			UserCreatedEvent::class => new UserCreatedEvent($user, ''),
			UserDeletedEvent::class => new UserDeletedEvent($user),
			default => new $type('member'),
		};

		$shares = $this->createMock(SetlistShareStore::class);
		$shares->expects(self::once())->method('deleteByCreator')->with('member');
		(new ShareAccountListener($shares))->handle($event);
	}
}
