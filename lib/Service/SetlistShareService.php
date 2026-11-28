<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Service;

use OCA\Songbook\Db\Catalog;
use OCA\Songbook\Db\SetlistShareStore;
use OCA\Songbook\Db\SetlistStore;
use OCA\Songbook\Exception\ApiException;
use OCP\Files\Folder;
use OCP\Files\IRootFolder;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IURLGenerator;
use OCP\IUserManager;
use OCP\Share\IManager;

final class SetlistShareService {
	public function __construct(
		private readonly SetlistShareStore $shares,
		private readonly SetlistStore $setlists,
		private readonly Catalog $catalog,
		private readonly PermissionService $permissions,
		private readonly IRootFolder $root,
		private readonly IUserManager $users,
		private readonly IManager $sharing,
		private readonly SongService $songs,
		private readonly SetlistInput $input,
		private readonly IURLGenerator $urls,
	) {}

	private function policy(string $uid): int {
		$user = $this->users->get($uid);
		if ($user === null || !$user->isEnabled() || !$this->sharing->shareApiEnabled()
			|| !$this->sharing->shareApiAllowLinks($user) || $this->sharing->sharingDisabledForUser($uid)) {
			throw new ApiException('Öffentliche Links sind für dieses Konto nicht erlaubt.', 403);
		}
		// Passwordless setlist links must never bypass the server's password policy.
		if ($this->sharing->shareApiLinkEnforcePassword(false)) {
			throw new ApiException('Nextcloud verlangt ein Passwort für öffentliche Links. Passwortlose Setlisten-Links sind deshalb deaktiviert.', 403);
		}
		return $this->sharing->shareApiLinkDefaultExpireDate() || $this->sharing->shareApiLinkDefaultExpireDateEnforced()
			? max(1, $this->sharing->shareApiLinkDefaultExpireDays()) : 0;
	}

	private function folder(int $libraryId, string $uid, bool $write = false): Folder {
		$row = $this->catalog->library($libraryId) ?? throw new ApiException('Freigabe nicht verfügbar.', 404);
		$home = $this->root->getUserFolder($uid);
		$nodes = (int)$home->getId() === (int)$row['folder_id'] ? [$home] : $home->getById((int)$row['folder_id']);
		foreach ($nodes as $node) {
			if ($node instanceof Folder && $node->isReadable() && $node->isShareable() && (!$write || $node->isUpdateable())) { return $node; }
		}
		throw new ApiException('Keine Berechtigung zum Teilen dieser Setliste.', 403);
	}

	private function managed(int $id, bool $write = false): array {
		$uid = $this->permissions->uid();
		$snapshot = $this->setlists->snapshot($id);
		$folder = $this->folder((int)$snapshot['row']['library_id'], $uid, $write);
		return [$uid, $folder, $this->policy($uid)];
	}

	private function describe(array $row, int $maxDays = 0): array {
		$expires = (int)$row['expires_at'];
		if ($maxDays) { $expires = min($expires ?: PHP_INT_MAX, (int)$row['created_at'] + $maxDays * 86400); }
		return ['id' => (int)$row['id'], 'permission' => $row['permission'], 'createdAt' => (int)$row['created_at'], 'expiresAt' => $expires];
	}

	public function listing(int $id): array {
		$uid = $this->permissions->uid();
		$folder = null; $maxDays = 0; $canCreate = false;
		try { [, $folder, $maxDays] = $this->managed($id); $canCreate = true; }
		catch (ApiException|NotFoundException|NotPermittedException $error) {
			if ($error instanceof ApiException && !in_array($error->getCode(), [403, 404], true)) { throw $error; }
		}
		// A creator can still list and revoke their own tokens after access/policy changes.
		// No setlist metadata or other creators' shares are returned here.
		return ['shares' => array_map(fn (array $row) => $this->describe($row, $maxDays), $this->shares->listing($id, $uid)),
			'canEdit' => $canCreate && $folder->isUpdateable(), 'canCreate' => $canCreate, 'maxDays' => $maxDays];
	}

	public function create(int $id, mixed $permission, mixed $days): array {
		if (!in_array($permission, ['read', 'edit'], true) || !is_int($days) || !in_array($days, [0, 1, 7, 30, 90], true)) { throw new ApiException('Ungültige Linkberechtigung oder Gültigkeit.', 400); }
		[$uid, , $maxDays] = $this->managed($id, $permission === 'edit');
		if (count($this->shares->listing($id, $uid)) >= 100) { throw new ApiException('Bitte widerrufe zuerst ältere Links.', 413); }
		if ($maxDays) { $days = min($days ?: $maxDays, $maxDays); }
		$token = bin2hex(random_bytes(32));
		$row = $this->shares->create($id, $uid, hash('sha256', $token), $permission, $days ? time() + $days * 86400 : 0);
		return ['share' => $this->describe($row), 'url' => $this->urls->linkToRouteAbsolute('songbook.publicSetlist.page', ['token' => $token])];
	}

	public function revoke(int $id, int $shareId): array {
		// Revocation remains possible after administrators disable public sharing.
		$this->shares->delete($shareId, $id, $this->permissions->uid());
		return ['deleted' => true];
	}

	public function context(string $token, bool $write = false): array {
		if (!preg_match('/^[a-f0-9]{64}$/D', $token)) { throw new ApiException('Freigabe nicht verfügbar.', 404); }
		$share = $this->shares->find(hash('sha256', $token)) ?? throw new ApiException('Freigabe nicht verfügbar.', 404);
		$maxDays = $this->policy($share['created_by']);
		$expires = $this->describe($share, $maxDays)['expiresAt'];
		if ($expires && $expires <= time()) { throw new ApiException('Freigabe nicht verfügbar.', 404); }
		if ($write && $share['permission'] !== 'edit') { throw new ApiException('Dieser Link erlaubt nur Ansehen.', 403); }
		$snapshot = $this->setlists->snapshot((int)$share['setlist_id']);
		$folder = $this->folder((int)$snapshot['row']['library_id'], $share['created_by'], $share['permission'] === 'edit');
		return [$share, $snapshot, $folder];
	}

	public function show(string $token): array {
		[$share, $snapshot, $folder] = $this->context($token);
		$row = $snapshot['row']; $metadata = []; $items = [];
		foreach ($snapshot['items'] as $item) {
			$id = (int)$item['song_id'];
			if (!array_key_exists($id, $metadata)) {
				try { $metadata[$id] = $this->songs->shared($id, (int)$row['library_id'], $folder); }
				catch (NotFoundException|NotPermittedException $error) { $metadata[$id] = null; }
				catch (ApiException $error) { if (!in_array($error->getCode(), [403, 404, 413, 422], true)) { throw $error; } $metadata[$id] = null; }
			}
			$items[] = ['id' => (int)$item['id'], 'songId' => $id, 'position' => (int)$item['position'], 'notes' => $item['notes'], 'song' => $metadata[$id]];
		}
		return ['setlist' => ['id' => (int)$row['id'], 'libraryId' => (int)$row['library_id'], 'name' => $row['name'], 'revision' => (int)$row['revision'],
			'createdAt' => (int)$row['created_at'], 'updatedAt' => (int)$row['updated_at'], 'canEdit' => $share['permission'] === 'edit', 'canShare' => false, 'items' => $items]];
	}

	public function song(string $token, int $id): array {
		[, $snapshot, $folder] = $this->context($token);
		if (!in_array($id, array_map('intval', array_column($snapshot['items'], 'song_id')), true)) { throw new ApiException('Lied nicht in dieser Setliste.', 404); }
		return ['song' => $this->songs->shared($id, (int)$snapshot['row']['library_id'], $folder, true)];
	}

	public function update(string $token, int $revision, mixed $name, mixed $items): array {
		[, $snapshot, $folder] = $this->context($token, true);
		$row = $snapshot['row'];
		if ((int)$row['revision'] !== $revision) { throw new ApiException('Die Setliste wurde inzwischen geändert. Bitte neu laden.', 409); }
		$allowed = array_map('intval', array_column($snapshot['items'], 'song_id'));
		$validItems = $this->input->items($items, $snapshot['items'], function (int $songId) use ($allowed, $row, $folder): void {
			if (!in_array($songId, $allowed, true)) { throw new ApiException('Über diesen Link können nur bereits enthaltene Lieder verwendet werden.', 403); }
			$this->songs->shared($songId, (int)$row['library_id'], $folder);
		});
		$this->setlists->replace((int)$row['id'], $revision, $this->input->name($name), $validItems);
		return $this->show($token);
	}
}
