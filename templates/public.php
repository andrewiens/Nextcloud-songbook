<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
script('songbook', 'songbook-main');
style('songbook', 'songbook-main');
?>
<div id="songbook-app" data-share-token="<?php p($_['token']); ?>"></div>
