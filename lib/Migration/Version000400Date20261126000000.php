<?php

declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Migration;

use OCP\DB\ISchemaWrapper;
use OCP\DB\Types;
use OCP\Migration\IOutput;
use OCP\Migration\SimpleMigrationStep;

final class Version000400Date20261126000000 extends SimpleMigrationStep {
	public function changeSchema(IOutput $output, \Closure $schemaClosure, array $options): ?ISchemaWrapper {
		$schema = $schemaClosure();
		if (!$schema->hasTable('songbook_setlists')) {
			$table = $schema->createTable('songbook_setlists');
			$table->addColumn('id', Types::BIGINT, ['autoincrement' => true, 'notnull' => true]);
			$table->addColumn('library_id', Types::BIGINT, ['notnull' => true]);
			$table->addColumn('name', Types::STRING, ['length' => 100, 'notnull' => true]);
			$table->addColumn('revision', Types::BIGINT, ['notnull' => true, 'default' => 1]);
			$table->addColumn('created_by', Types::STRING, ['length' => 64, 'notnull' => true]);
			$table->addColumn('created_at', Types::BIGINT, ['notnull' => true]);
			$table->addColumn('updated_at', Types::BIGINT, ['notnull' => true]);
			$table->setPrimaryKey(['id']);
			$table->addIndex(['library_id'], 'sb_setlist_library');
		}
		if (!$schema->hasTable('songbook_setlist_items')) {
			$table = $schema->createTable('songbook_setlist_items');
			foreach (['id', 'setlist_id', 'song_id'] as $name) {
				$table->addColumn($name, Types::BIGINT, ['notnull' => true] + ($name === 'id' ? ['autoincrement' => true] : []));
			}
			$table->addColumn('position', Types::INTEGER, ['notnull' => true]);
			$table->addColumn('notes', Types::TEXT, ['notnull' => true]);
			$table->setPrimaryKey(['id']);
			$table->addUniqueIndex(['setlist_id', 'position'], 'sb_setlist_position');
			$table->addIndex(['song_id'], 'sb_setlist_song');
		}
		return $schema;
	}
}
