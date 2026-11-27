<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Controller;

use OCA\Songbook\AppInfo\Application;
use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\SetlistInput;
use OCA\Songbook\Service\SetlistService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\Files\NotFoundException;
use OCP\Files\NotPermittedException;
use OCP\IRequest;
use OCP\Lock\LockedException;
use Psr\Log\LoggerInterface;

final class SetlistController extends OCSController {
	public function __construct(IRequest $request, private readonly SetlistService $setlists, private readonly SetlistInput $input, private readonly LoggerInterface $logger) {
		parent::__construct(Application::APP_ID, $request);
	}

	private function execute(callable $operation): DataResponse {
		try { return new DataResponse($operation()); }
		catch (ApiException $error) { throw $error; }
		catch (NotFoundException|NotPermittedException $error) { throw new ApiException('Setliste oder Bibliothek nicht verfügbar.', 404); }
		catch (LockedException $error) { throw new ApiException('Momentan gesperrt. Bitte erneut versuchen.', 409); }
		catch (\Throwable $error) {
			$this->logger->error('Songbook setlist operation failed.', ['app' => Application::APP_ID, 'errorType' => get_class($error)]);
			throw new ApiException('Setlisten sind momentan nicht verfügbar. Bitte erneut versuchen.', 503);
		}
	}

	#[NoAdminRequired]
	public function index(mixed $libraryId = null): DataResponse {
		return $this->execute(fn () => $this->setlists->listing($this->input->id($libraryId)));
	}

	#[NoAdminRequired]
	public function show(mixed $id = null): DataResponse {
		return $this->execute(fn () => $this->setlists->show($this->input->id($id)));
	}

	#[NoAdminRequired]
	public function create(mixed $libraryId = null, mixed $name = ''): DataResponse {
		return $this->execute(fn () => $this->setlists->create($this->input->id($libraryId), $name));
	}

	#[NoAdminRequired]
	public function update(mixed $id = null, mixed $revision = null, mixed $name = '', mixed $items = null): DataResponse {
		return $this->execute(fn () => $this->setlists->update($this->input->id($id), $this->input->id($revision), $name, $items));
	}

	#[NoAdminRequired]
	public function items(mixed $id = null, mixed $revision = null, mixed $items = null): DataResponse {
		return $this->execute(fn () => $this->setlists->update($this->input->id($id), $this->input->id($revision), null, $items, true));
	}

	#[NoAdminRequired]
	public function delete(mixed $id = null, mixed $revision = null): DataResponse {
		return $this->execute(fn () => $this->setlists->delete($this->input->id($id), $this->input->id($revision)));
	}
}
