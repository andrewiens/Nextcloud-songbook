<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Migration;

use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

final class Version000501Date20261128000000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, \Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();
		if (!$schema->hasTable('songbook_setlist_shares')) {
			$table = $schema->createTable('songbook_setlist_shares');
			$table->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$table->addColumn('setlist_id', Types::BIGINT, ['notnull' => true]);
			$table->addColumn('token_hash', Types::STRING, ['length' => 64, 'notnull' => true]);
			$table->addColumn('permission', Types::STRING, ['length' => 4, 'notnull' => true]);
			$table->addColumn('created_by', Types::STRING, ['length' => 64, 'notnull' => true]);
			$table->addColumn('created_at', Types::BIGINT, ['notnull' => true]);
			$table->addColumn('expires_at', Types::BIGINT, ['notnull' => true, 'default' => 0]);
			$table->setPrimaryKey(['id']);
			$table->addUniqueIndex(['token_hash'], 'sb_share_token');
			$table->addIndex(['setlist_id', 'created_by'], 'sb_share_setlist_user');
		}
		return $schema;
	}
}
