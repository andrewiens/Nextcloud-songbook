<?php
declare(strict_types=1);
// SPDX-License-Identifier: AGPL-3.0-or-later
namespace OCA\Songbook\Db;

use OCP\DB\QueryBuilder\IQueryBuilder;
use OCP\IDBConnection;

class SetlistShareStore {
	public function __construct(private readonly IDBConnection $db) {}
	public function find(string $hash): ?array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('songbook_setlist_shares')->where($q->expr()->eq('token_hash', $q->createNamedParameter($hash)));
		$r = $q->executeQuery();
		try { return $r->fetchAssociative() ?: null; } finally { $r->closeCursor(); }
	}
	public function listing(int $id, string $uid): array {
		$q = $this->db->getQueryBuilder();
		$q->select('*')->from('songbook_setlist_shares')->where($q->expr()->eq('setlist_id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('created_by', $q->createNamedParameter($uid)))->orderBy('id', 'DESC')->setMaxResults(101);
		$r = $q->executeQuery();
		try { return $r->fetchAllAssociative(); } finally { $r->closeCursor(); }
	}
	public function create(int $id, string $uid, string $hash, string $permission, int $expires): array {
		$values = ['setlist_id' => $id, 'created_by' => $uid, 'token_hash' => $hash, 'permission' => $permission, 'created_at' => time(), 'expires_at' => $expires];
		$q = $this->db->getQueryBuilder(); $q->insert('songbook_setlist_shares');
		foreach ($values as $key => $value) { $q->setValue($key, $q->createNamedParameter($value, is_int($value) ? IQueryBuilder::PARAM_INT : IQueryBuilder::PARAM_STR)); }
		$q->executeStatement();
		return ['id' => (int)$this->db->lastInsertId('songbook_setlist_shares')] + $values;
	}
	public function deleteByCreator(string $uid): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('songbook_setlist_shares')
			->where($q->expr()->eq('created_by', $q->createNamedParameter($uid)))
			->executeStatement();
	}

	public function delete(int $id, int $setlistId, string $uid): void {
		$q = $this->db->getQueryBuilder();
		$q->delete('songbook_setlist_shares')->where($q->expr()->eq('id', $q->createNamedParameter($id, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('setlist_id', $q->createNamedParameter($setlistId, IQueryBuilder::PARAM_INT)))
			->andWhere($q->expr()->eq('created_by', $q->createNamedParameter($uid)))->executeStatement();
	}
}
