<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Listener;

use OCA\Songbook\Db\SetlistShareStore;
use OCP\EventDispatcher\Event;
use OCP\EventDispatcher\IEventListener;
use OCP\User\Events\UserCreatedEvent;
use OCP\User\Events\UserDeletedEvent;
use OCP\User\Events\UserIdAssignedEvent;
use OCP\User\Events\UserIdUnassignedEvent;

/** Reusing an account ID must never transfer public setlist grants. */
final class ShareAccountListener implements IEventListener {
	public function __construct(private readonly SetlistShareStore $shares) {
	}

	public function handle(Event $event): void {
		if ($event instanceof UserDeletedEvent || $event instanceof UserCreatedEvent) {
			$this->shares->deleteByCreator($event->getUid());
		} elseif ($event instanceof UserIdAssignedEvent || $event instanceof UserIdUnassignedEvent) {
			$this->shares->deleteByCreator($event->getUserId());
		}
	}
}
