# Songbook für Nextcloud

Mit Songbook verwaltet eine Band ihre ChordPro-Lieder in einem gemeinsamen Nextcloud-Ordner. Mitglieder können Lieder bearbeiten, Akkorde für die eigene Ansicht transponieren und Setlisten mit Notizen für den Auftritt zusammenstellen. Liedtexte bleiben als Dateien in Nextcloud. Für den Zugriff gelten die aktuellen Ordner- und Dateirechte.

**Kompatibilität:** Nextcloud 35 und PHP 8.3–8.5. Dieser Entwicklungsstand ist als unsigniertes Testpaket baubar.

## Songbook verwenden

1. Einen Ordner in Nextcloud Files anlegen und für die Band freigeben. In Songbook unter **Bibliothekseinstellungen** diesen Ordner auswählen.
2. Unter **Lieder** ChordPro-Dateien importieren oder neue Lieder anlegen. Das [Liedblatt und der Editor](docs/PHASE3.md) zeigen Akkorde über dem Text. [Transponieren](docs/TRANSPOSITION.md) ändert nur die Anzeige.
3. Eine [Setliste](docs/PHASE4.md) zusammenstellen und **Auftritt starten** wählen. Im [Auftrittsmodus](docs/PHASE5.md) lassen sich Schriftgröße und Liedfolge direkt bedienen.

Ein öffentlicher **Ansichtslink** macht die gespeicherte Setliste und ihre enthaltenen Liedblätter zugänglich. Ein **Bearbeitungslink** erlaubt zusätzlich, weitere lesbare und teilbare Lieder aus der gesamten zugehörigen Bibliothek auszuwählen, der Liste hinzuzufügen und anschließend zu lesen. Wer den Link hat, kann ihn verwenden, bis er abläuft oder widerrufen wird. [Bibliothek einrichten](docs/PHASE2.md) · [Setlisten teilen](docs/SHARING.md)

## Lokal entwickeln

Im Projektverzeichnis werden Docker mit Compose und für die Integrationstests Python 3 benötigt. Die Testinstanz verwendet ein eigenes Volume. In der Standardkonfiguration sind ihre Ports nur auf diesem Rechner erreichbar.

1. `cp .env.example .env` ausführen und in `.env` ein eigenes `NEXTCLOUD_ADMIN_PASSWORD` setzen.
2. Abhängigkeiten installieren, Frontend bauen und einmalig das lokale TLS-Zertifikat erzeugen:

   ```sh
   docker compose run --rm node ci
   docker compose run --rm node run build
   docker compose run --rm composer install --no-interaction --prefer-dist
   sh scripts/create-local-tls.sh
   ```

3. Nextcloud starten und Songbook aktivieren:

   ```sh
   docker compose up -d --wait nextcloud
   docker compose exec -u www-data nextcloud php occ app:enable songbook
   docker compose restart nextcloud
   ```

4. [Songbook öffnen](https://localhost:8443/index.php/apps/songbook/). Für die lokale HTTPS-Verbindung das selbst erzeugte öffentliche Zertifikat aus `.tls/localhost.crt` auf dem Testgerät als vertrauenswürdig einrichten. Der private Schlüssel verbleibt auf dem Entwicklungsrechner.

## Tests und Paketbau

```sh
docker compose run --rm node run lint
docker compose run --rm node run typecheck
docker compose run --rm node test
docker compose run --rm node audit
docker compose run --rm composer test
docker compose run --rm composer audit
```

Die HTTP-Tests erzeugen und löschen Testkonten. Die folgenden Befehle auf einer entbehrlichen lokalen Nextcloud-35-Instanz mit aktiviertem Songbook ausführen:

```sh
python3 tests/integration/test_http.py
python3 tests/integration/test_library.py
python3 tests/integration/test_setlists.py
python3 tests/integration/test_shares.py
```

Nach dem Frontend-Build erzeugt `python3 scripts/build-dev-archive.py` aus dem Git-Checkout ein unsigniertes App-Archiv mit SHA-256-Prüfsumme in `dist/`. Für die Veröffentlichung im Nextcloud App Store siehe [Release-Anleitung](docs/RELEASE.md).

[API](docs/API.md) · [Architektur](docs/ARCHITECTURE.md) · [Abhängigkeiten und Lizenzen](docs/DEPENDENCIES.md) · [AGPL-3.0-or-later](LICENSE)
