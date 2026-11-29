<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Controller;

use OCA\Songbook\AppInfo\Application;
use OCA\Songbook\Exception\ApiException;
use OCA\Songbook\Service\SetlistInput;
use OCA\Songbook\Service\SetlistShareService;
use OCP\AppFramework\Http\Attribute\AnonRateLimit;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Attribute\NoCSRFRequired;
use OCP\AppFramework\Http\Attribute\PublicPage;
use OCP\AppFramework\Http\DataResponse;
use OCP\AppFramework\Http\Template\PublicTemplateResponse;
use OCP\AppFramework\PublicShareController;
use OCP\IRequest;
use OCP\ISession;
use Psr\Log\LoggerInterface;

final class PublicSetlistController extends PublicShareController {
	private const HEADERS = ['Cache-Control' => 'no-store', 'Referrer-Policy' => 'no-referrer', 'X-Robots-Tag' => 'noindex, nofollow'];
	public function __construct(IRequest $request, ISession $session, private readonly SetlistShareService $shares, private readonly SetlistInput $input, private readonly LoggerInterface $logger) { parent::__construct(Application::APP_ID, $request, $session); }
	protected function getPasswordHash(): ?string { return null; }
	protected function isPasswordProtected(): bool { return false; }
	public function isValidToken(): bool {
		try { $this->shares->context($this->getToken()); return true; }
		catch (ApiException|\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException $error) { return false; }
	}
	private function execute(callable $operation): DataResponse {
		try { return new DataResponse($operation(), 200, self::HEADERS); }
		catch (ApiException $error) { return new DataResponse(['message' => $error->getMessage()], $error->getCode(), self::HEADERS); }
		catch (\OCP\Files\NotFoundException|\OCP\Files\NotPermittedException $error) { return new DataResponse(['message' => 'Freigabe oder Lied nicht verfügbar.'], 404, self::HEADERS); }
		catch (\Throwable $error) {
			$this->logger->error('Songbook public setlist request failed.', ['app' => Application::APP_ID, 'errorType' => get_class($error)]);
			return new DataResponse(['message' => 'Freigabe momentan nicht verfügbar.'], 503, self::HEADERS);
		}
	}
	#[PublicPage]
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[AnonRateLimit(limit: 120, period: 60)]
	public function page(): PublicTemplateResponse {
		$response = new PublicTemplateResponse(Application::APP_ID, 'public', ['token' => $this->getToken()], 200, self::HEADERS);
		$response->setHeaderTitle('Songbook'); $response->setHeaderDetails('Geteilte Setliste'); $response->setFooterVisible(false);
		return $response;
	}
	#[PublicPage]
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[AnonRateLimit(limit: 300, period: 60)]
	public function show(): DataResponse { return $this->execute(fn () => $this->shares->show($this->getToken())); }
	#[PublicPage]
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[AnonRateLimit(limit: 300, period: 60)]
	public function song(mixed $songId = null): DataResponse { return $this->execute(fn () => $this->shares->song($this->getToken(), $this->input->id($songId))); }
	#[PublicPage]
	#[NoAdminRequired]
	#[NoCSRFRequired]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function choices(): DataResponse { return $this->execute(fn () => $this->shares->choices($this->getToken())); }
	#[PublicPage]
	#[NoAdminRequired]
	#[AnonRateLimit(limit: 60, period: 60)]
	public function update(mixed $revision = null, mixed $name = '', mixed $items = null): DataResponse { return $this->execute(fn () => $this->shares->update($this->getToken(), $this->input->id($revision), $name, $items)); }
}
