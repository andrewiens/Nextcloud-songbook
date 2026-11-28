<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Controller;

use OCA\Songbook\AppInfo\Application;
use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\SetlistInput;
use OCA\Songbook\Service\SetlistShareService;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\OCSController;
use OCP\IRequest;
use Psr\Log\LoggerInterface;

final class SetlistShareController extends OCSController {
	public function __construct(IRequest $request, private readonly SetlistShareService $shares, private readonly SetlistInput $input, private readonly LoggerInterface $logger) { parent::__construct(Application::APP_ID, $request); }
	private function execute(callable $operation): DataResponse {
		try { return new DataResponse($operation(), 200, ['Cache-Control' => 'no-store', 'Referrer-Policy' => 'no-referrer']); }
		catch (ApiException $error) { throw $error; }
		catch (\Throwable $error) {
			$this->logger->error('Songbook share management failed.', ['app' => Application::APP_ID, 'errorType' => get_class($error)]);
			throw new ApiException('Freigaben sind momentan nicht verfügbar.', 503);
		}
	}
	#[NoAdminRequired]
	public function index(mixed $id = null): DataResponse { return $this->execute(fn () => $this->shares->listing($this->input->id($id))); }
	#[NoAdminRequired]
	public function create(mixed $id = null, mixed $permission = 'read', mixed $days = 30): DataResponse { return $this->execute(fn () => $this->shares->create($this->input->id($id), $permission, $days)); }
	#[NoAdminRequired]
	public function delete(mixed $id = null, mixed $shareId = null): DataResponse { return $this->execute(fn () => $this->shares->revoke($this->input->id($id), $this->input->id($shareId))); }
}
