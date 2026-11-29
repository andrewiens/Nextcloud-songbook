<?php

declare(strict_types=1);

// SPDX-FileCopyrightText: 2026 Songbook contributors
// SPDX-License-Identifier: AGPL-3.0-or-later

return [
	'routes' => [
		['name' => 'page#index', 'url' => '/', 'verb' => 'GET'],
		['name' => 'publicSetlist#page', 'url' => '/s/{token}', 'verb' => 'GET'],
		['name' => 'publicSetlist#show', 'url' => '/s/{token}/setlist', 'verb' => 'GET'],
		['name' => 'publicSetlist#choices', 'url' => '/s/{token}/choices', 'verb' => 'GET'],
		['name' => 'publicSetlist#song', 'url' => '/s/{token}/songs/{songId}', 'verb' => 'GET'],
		['name' => 'publicSetlist#update', 'url' => '/s/{token}/setlist', 'verb' => 'PUT'],
	],
	'ocs' => [
		['name' => 'setlistShare#index', 'url' => '/api/v1/setlists/{id}/shares', 'verb' => 'GET'],
		['name' => 'setlistShare#create', 'url' => '/api/v1/setlists/{id}/shares', 'verb' => 'POST'],
		['name' => 'setlistShare#delete', 'url' => '/api/v1/setlists/{id}/shares/{shareId}', 'verb' => 'DELETE'],
		['name' => 'setlist#index', 'url' => '/api/v1/setlists', 'verb' => 'GET'],
		['name' => 'setlist#create', 'url' => '/api/v1/setlists', 'verb' => 'POST'],
		['name' => 'setlist#show', 'url' => '/api/v1/setlists/{id}', 'verb' => 'GET'],
		['name' => 'setlist#update', 'url' => '/api/v1/setlists/{id}', 'verb' => 'PUT'],
		['name' => 'setlist#items', 'url' => '/api/v1/setlists/{id}/items', 'verb' => 'PUT'],
		['name' => 'setlist#delete', 'url' => '/api/v1/setlists/{id}', 'verb' => 'DELETE'],
		['name' => 'status#show', 'url' => '/api/v1/status', 'verb' => 'GET'],
		['name' => 'library#folders', 'url' => '/api/v1/folders', 'verb' => 'GET'],
		['name' => 'library#index', 'url' => '/api/v1/libraries', 'verb' => 'GET'],
		['name' => 'library#create', 'url' => '/api/v1/libraries', 'verb' => 'POST'],
		['name' => 'library#sync', 'url' => '/api/v1/libraries/{id}/sync', 'verb' => 'POST'],
		['name' => 'library#songs', 'url' => '/api/v1/songs', 'verb' => 'GET'],
		['name' => 'library#createSong', 'url' => '/api/v1/songs', 'verb' => 'POST'],
		['name' => 'library#update', 'url' => '/api/v1/songs/{id}', 'verb' => 'PUT'],
		['name' => 'library#export', 'url' => '/api/v1/songs/{id}/export', 'verb' => 'GET'],
		['name' => 'library#import', 'url' => '/api/v1/songs/import', 'verb' => 'POST'],
		['name' => 'library#show', 'url' => '/api/v1/songs/{id}', 'verb' => 'GET'],
	],
];
