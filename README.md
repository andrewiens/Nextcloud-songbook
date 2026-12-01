# Songbook

Native Nextcloud-App zur gemeinsamen Liedverwaltung einer Band. Gemeinsame Setlisten bieten Liedreferenzen, Drag-and-drop, Notizen pro Position und Konflikterkennung. **Phase 5** ergänzt einen Auftrittsmodus mit großer Leseansicht, einstellbarer Schriftgröße, Touch-Navigation und optionalem Browser-Vollbild. Der ChordPro-Editor stellt Akkorde präzise über dem Text dar. Bibliotheken und Setlisten verwenden die tatsächlichen Nextcloud-Freigaberechte.

Mit **Setliste teilen** lassen sich Links zum Ansehen auf dem Tablet oder zum Bearbeiten erstellen – ohne Anmeldung, mit Ablaufdatum und Widerruf. Geteilt werden die gewählte Liste und ihre enthaltenen Lieder.

Zum Einstieg: [Bibliothek einrichten](docs/PHASE2.md), [Lieder bearbeiten](docs/PHASE3.md), [Setlisten verwenden](docs/PHASE4.md), [Auftrittsmodus starten](docs/PHASE5.md) und [Setlisten teilen](docs/SHARING.md). Den Code erklärt [CODE_WALKTHROUGH.md](docs/CODE_WALKTHROUGH.md) Schritt für Schritt.

Das Entwicklungsziel ist **Nextcloud 35**. Die Versionsgrenze in `appinfo/info.xml` begrenzt die lokale Installation auf diese Hauptversion; sie ersetzt keine Freigabe für den Produktivbetrieb. Tatsächlich ausgeführte Prüfungen und verbleibende Einschränkungen stehen in [docs/VALIDATION.md](docs/VALIDATION.md).

## Lokaler Start mit Docker

Benötigt werden Docker mit Compose v2 oder neuer und für den HTTP-Integrationstest Python 3. Node, PHP und Composer können vollständig in den bereitgestellten Containern laufen. Alle folgenden Befehle werden **im Verzeichnis `songbook`** ausgeführt.

Die Umgebung verwendet ein eigenes Compose-Projekt `songbook-dev`, ein eigenes Datenvolume und standardmäßig `127.0.0.1:8081`. Eine bereits bestehende Nextcloud auf Port 8080 und deren Datenvolume werden dadurch nicht geändert. SQLite dient ausschließlich der lokalen Entwicklungsumgebung.

1. Lokale Konfiguration anlegen:

   ```sh
   cp .env.example .env
   ```

   In `.env` `NEXTCLOUD_ADMIN_USER` und ein eigenes `NEXTCLOUD_ADMIN_PASSWORD` setzen. Die Datei ist von Git ausgeschlossen. Dieses Passwort gilt nur für die neu angelegte lokale Testinstanz. `SONGBOOK_PORT` kann bei einem Portkonflikt geändert werden.

2. Abhängigkeiten installieren und Oberfläche bauen:

   ```sh
   docker compose run --rm node ci
   docker compose run --rm node run build
   docker compose run --rm composer install --no-interaction --prefer-dist
   ```

   `js/songbook-main.js`, `css/songbook-main.css` und die automatisch erzeugte Datei `THIRD_PARTY_LICENSES.txt` müssen vor dem Öffnen der App vorhanden sein. Composer enthält nur Entwicklungswerkzeuge; zur Laufzeit lädt Nextcloud die PHP-Klassen selbst.

3. Nextcloud starten und Installation abwarten:

   ```sh
   sh scripts/create-local-tls.sh
   docker compose up -d nextcloud
   docker compose logs -f nextcloud
   ```

   Sobald die Installation abgeschlossen ist, die Loganzeige mit Strg+C verlassen. Das beendet den Container nicht.

4. Versionsprüfung und App-Aktivierung:

   ```sh
   docker compose exec --user www-data nextcloud php occ status
   docker compose exec --user www-data nextcloud php occ app:enable songbook
   docker compose exec --user www-data nextcloud php occ config:system:set debug --type=boolean --value=false
   docker compose restart nextcloud
   ```

   Die Ausgabe von `occ status` muss Nextcloud 35 bestätigen. **Keine erzwungene Aktivierung** auf anderen Hauptversionen verwenden.

   Der Neustart nach Installation/Aktivierung sorgt dafür, dass die Webprozesse den neuen App- und Routenstand laden. Die Tests beginnen erst nach dieser Initialisierung.

5. [Lokale Nextcloud öffnen](https://localhost:8443), mit den lokalen Zugangsdaten anmelden und **Songbook** in der App-Navigation öffnen. Die direkte App-Adresse ist [Songbook](https://localhost:8443/index.php/apps/songbook/).

HTTPS verwendet ein selbstsigniertes, ein Jahr gültiges Zertifikat für `localhost` und `127.0.0.1`. Das Zertifikat `.tls/localhost.crt` muss für einen Zugriff ohne Zertifikatswarnung lokal als vertrauenswürdig importiert werden. Der private Schlüssel bleibt in `.tls/localhost.key`; der gesamte Ordner ist von Git ausgeschlossen. Das Erzeugungsskript nur beim ersten Start ausführen. Zur Erneuerung beide Dateien aus `.tls` entfernen, das Skript erneut ausführen und `docker compose restart nextcloud` aufrufen; danach das neue Zertifikat erneut als vertrauenswürdig importieren. `SONGBOOK_HTTPS_PORT` in `.env` ändert den HTTPS-Port (Standard: 8443). HTTP auf Port 8081 bleibt für die lokalen Integrationstests verfügbar. Standardmäßig sind beide Ports nur auf diesem Rechner erreichbar.

Die Compose-Datei bindet diesen Quellordner nach `/var/www/html/custom_apps/songbook` ein. Änderungen an PHP werden direkt verwendet; nach Frontend-Änderungen erneut `npm run build` ausführen. Für fortlaufendes Bauen kann der Build mit `npm run build -- --watch` laufen. Ein separater Frontend-Server ist nicht erforderlich. Debug bleibt deaktiviert, damit Nextcloud versionierte Asset-URLs ausliefert. Bei wiederholten Builds mit derselben App-Version den Browsercache beim Neuladen umgehen oder in den Browser-Entwicklerwerkzeugen deaktivieren.

Beim Upgrade einer bestehenden Installation nach dem Build `docker compose exec --user www-data nextcloud php occ upgrade` ausführen. Die vorhandene `.env` nicht ersetzen. Anmeldename und lokales Initialpasswort stehen dort unter `NEXTCLOUD_ADMIN_USER` und `NEXTCLOUD_ADMIN_PASSWORD`.

Stoppen ohne Datenverlust:

```sh
docker compose down
```

Das lokale Nextcloud-Volume bleibt bestehen. Ein geändertes Initialpasswort in `.env` setzt das Passwort einer bereits installierten Instanz nicht zurück. Für Passwortänderungen den regulären Nextcloud-Weg verwenden.

## Entwicklung und Tests

```sh
docker compose run --rm node run lint
docker compose run --rm node run typecheck
docker compose run --rm node test
docker compose run --rm node run build
docker compose run --rm composer validate --strict
docker compose run --rm composer lint
docker compose run --rm composer test
```

Die HTTP-Tests laufen gegen die oben gestartete und aktivierte **lokale** Instanz:

```sh
python3 tests/integration/test_http.py
python3 tests/integration/test_library.py
python3 tests/integration/test_setlists.py
python3 tests/integration/test_shares.py
```

Die Tests verwenden die Zugangsdaten aus `.env` und entfernen ihre temporären Konten anschließend. Die erste Suite prüft Anmeldung, Assets und CSRF-Schutz. Die Bibliothekssuite verwendet vier Konten und echte Ordnerfreigaben für Import, Erstellen, Bearbeiten, Export, parallele Zugriffe, Leserechte, entzogene Freigaben und externe Dateiänderungen. Sie sind ausschließlich für die lokale Testinstanz bestimmt. Nicht mehr erreichbare Test-Metadaten können im wiederherstellbaren Index verbleiben; Dateien und Konten werden entfernt. Details: [docs/VALIDATION.md](docs/VALIDATION.md).

Mit lokal installiertem Node 24, PHP 8.3–8.5 und Composer 2 können dieselben `npm`- und `composer`-Befehle ohne Docker-Präfix ausgeführt werden. Die PHP-Versionen entsprechen den geprüften offiziellen [Nextcloud-35-Systemanforderungen](https://docs.nextcloud.com/server/stable/admin_manual/installation/system_requirements.html).

Metadaten gegen das offizielle Schema validieren:

```sh
curl --fail --location https://apps.nextcloud.com/schema/apps/info.xsd --output /tmp/songbook-info.xsd
docker compose run --rm -v /tmp/songbook-info.xsd:/tmp/songbook-info.xsd:ro --entrypoint php composer scripts/validate-metadata.php /tmp/songbook-info.xsd
```

Der Schema-Download erfordert Internetzugriff. Das Skript akzeptiert eine lokal vorhandene XSD-Datei und verändert keine Metadaten. Der CI-Workflow führt diese Prüfung ebenfalls aus.

## API und Aufbau

Die API verwendet Nextcloud-Authentifizierung, OCS-Controller und serverseitigen CSRF-Schutz. Sie bietet Bibliothekskonfiguration, Ordnerauswahl, Import, Liedliste, Erstellen, konfliktgeprüftes Speichern, Originalexport und gemeinsame Setlisten. Details: [docs/API.md](docs/API.md).

```text
songbook/
├── appinfo/              App-Metadaten und Seiten-/OCS-Routen
├── lib/
│   ├── AppInfo/          Nextcloud-Bootstrapping
│   ├── Controller/       HTML-Seite und OCS-API
│   ├── Service/          Rechte, ChordPro, Bibliotheken, Import und Speichern
│   ├── Db/               Metadatenindex
│   ├── Migration/        Tabellenschema
│   └── Listener/         Dateisystemereignisse
├── src/                  Vue 3, TypeScript und API-Client
├── templates/            HTML-Einstieg und Asset-Einbindung
├── img/                  App-Icon
├── tests/
│   ├── php/              PHP-Unit-Tests
│   ├── frontend/         Frontend-Tests
│   └── integration/      Tests gegen echte lokale Nextcloud
├── scripts/              Metadatenprüfung und Entwicklungsarchiv
├── docs/                 Architektur, API, Prüfung und Release-Vorbereitung
├── .github/workflows/    Automatische Tests und manueller Artefakt-Build
├── compose.yaml          Isolierte lokale Nextcloud-35-Umgebung
├── composer.json         PHP-Entwicklungsabhängigkeiten
├── package.json          Frontend-Abhängigkeiten und Skripte
├── js/ und css/          Generierte Build-Ergebnisse (nicht in Git)
└── LICENSE               GNU AGPL v3; eigener Code unter AGPL-3.0-or-later
```

## Entwicklungsarchiv und Veröffentlichung

Nach erfolgreichem Build lässt sich ein **unsigniertes lokales Entwicklungsarchiv** erzeugen:

```sh
python3 scripts/build-dev-archive.py
```

Das Ergebnis liegt unter `dist/`. Das Skript verwendet eine ausdrückliche Liste von Laufzeitdateien und Dokumentation und nimmt weder `.env`, Entwicklungsabhängigkeiten, private Schlüssel noch Banddaten auf. Es veröffentlicht nichts. Der manuell auslösbare GitHub-Workflow erzeugt ebenfalls ausschließlich ein Entwicklungsartefakt.

`songbook` ist vorläufige App-ID. Das vom Auftraggeber angegebene Repository [andrewiens/Nextcloud-songbook](https://github.com/andrewiens/Nextcloud-songbook) und dessen Issue-Tracker sind in den Metadaten hinterlegt. App-ID-Registrierung, Signierungszertifikat und App-Store-Freigabe stehen noch aus. Ein nicht erreichbarer Store-Eintrag beweist keine freie App-ID. Die Vorbereitung und die beiden unterschiedlichen Signaturen sind in [docs/RELEASE.md](docs/RELEASE.md) beschrieben.

Der App-Store-Zugriff bei Wolkensicher ist **keine** Zusage, dass dort dieses lokale Archiv manuell installiert werden darf. Eine Produktionsinstallation setzt den späteren veröffentlichten Store-Release und die entsprechenden Berechtigungen voraus.

## Nächster Schritt

Der Funktionsumfang von **Phase 5 ist abgeschlossen** und lokal nutzbar. Phase 6 umfasst die Gerätefreigabe auf physischen iPads/Android-Tablets sowie weitere Integrations-, Sicherheits- und Release-Prüfungen. Architektur und Grenzen: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Die AGPL-Lizenz betrifft den App-Quellcode. Private Lieddateien, Setlisten und Nextcloud-Daten gehören nicht in dieses Repository.

## HTTPS im lokalen Netzwerk

In `.env` `SONGBOOK_HTTPS_BIND=0.0.0.0` und `SONGBOOK_TRUSTED_DOMAINS="localhost 127.0.0.1 <LAN-IP> <Mac-Name>.local"` setzen. Das TLS-Zertifikat muss dieselben Netzwerkadressen enthalten. Vorhandene Dateien in `.tls` vor einer Erneuerung sichern und anschließend aus dem Hauptverzeichnis `.tls` entfernen. Neues Zertifikat erzeugen:

```sh
sh scripts/create-local-tls.sh 'IP:<LAN-IP>,DNS:<Mac-Name>.local'
docker compose up -d --wait nextcloud
```

Bei bestehenden Installationen die Netzwerkadressen zusätzlich mit `docker compose exec --user www-data nextcloud php occ config:system:set trusted_domains <freier-Index> --value=<Adresse>` eintragen. Vorher die belegten Einträge mit `occ config:system:get trusted_domains` prüfen.

Auf anderen Geräten `https://<LAN-IP>:8443` oder `https://<Mac-Name>.local:8443` öffnen. Nur die öffentliche Datei `.tls/localhost.crt` an diese Geräte übertragen und dort als vertrauenswürdig importieren. Nach einer Erneuerung gilt das auch für den Mac. Der private Schlüssel darf nicht weitergegeben werden. Für stabile IP-Adressen eine DHCP-Reservierung im Router verwenden. Der Mac muss wach sein und Docker laufen; Gastnetz-Isolation kann den Zugriff verhindern. HTTP bleibt an die lokale Loopback-Adresse gebunden.

Für den Betrieb im Heimnetz keine Router-Portweiterleitung für diesen Dienst einrichten. `0.0.0.0` bindet HTTPS an alle IPv4-Netzwerkschnittstellen des Macs, auch bei einem Wechsel in ein anderes Netzwerk. Bei Bedarf `SONGBOOK_HTTPS_BIND` auf die feste LAN-IP begrenzen. Let’s Encrypt wird für diesen lokalen Betrieb ohne eigene Domain nicht verwendet; das vorhandene selbstsignierte Zertifikat bleibt aktiv.

Die Dienste `nextcloud` und `cron` starten mit `restart: unless-stopped` automatisch neu, sobald Docker läuft. `docker compose up -d --wait nextcloud cron` startet auch die Hintergrundjobs. Bei einer bestehenden Installation einmal `docker compose exec -u www-data nextcloud php occ background:cron` ausführen. Docker-Logs sind pro Dienst auf drei Dateien à 10 MB begrenzt; dies begrenzt nicht die separate Nextcloud-Protokolldatei im Datenvolume. `no-new-privileges` verhindert zusätzliche Privilegien durch ausführbare Programme im Container.

Prüfstand 30.11.2026: HTTPS über die LAN-IP liefert HTTP 200, sensible Dateien unter dem App-Webpfad liefern HTTP 404. Die Nextcloud-Prüfung bestätigt deaktivierten Debug-Modus, geschütztes Datenverzeichnis und unveränderten Nextcloud-Code. Die CLI-Basisadresse wurde auf die HTTPS-Adresse des Macs gesetzt und Cron aktiviert. Offen bleiben unter anderem Protokollfehler durch nicht mehr vorhandene Testbenutzer, Mimetype-Migrationen, SQLite statt einer Datenbank für größere Installationen und fehlendes HSTS. HSTS wird mit dem selbstsignierten Zertifikat vorerst nicht aktiviert. Ein Zugriffstest von einem zweiten physischen Gerät und die Router-/Firewallprüfung stehen noch aus.

### Nachprüfung der Fehlerprotokolle am 30.11.2026

Die spätere Detailprüfung fand vor allem 5938 Fehler für gelöschte Integrationstest-Benutzer und 988 Schreibrechtefehler bei Update-Prüfungen. Die Metadaten-Jobs für gelöschte Benutzer waren durch Cron bereits abgearbeitet; auch verwaiste Verweise in `job_runs` waren nicht mehr vorhanden. Historische SQLite-Sperrfehler und Songbook-Datenbankfehler stammten aus früheren Testläufen. Die SQLite-Integritätsprüfung meldete `ok`; parallele authentifizierte Lesezugriffe auf Songbook und Nextcloud waren erfolgreich.

Der konkrete Rechtefehler wurde am Elternverzeichnis `/var/www/html/custom_apps` korrigiert. Die Startkonfiguration stellt dessen Besitzer `www-data` jetzt vor jedem Nextcloud-Start sicher, ohne den schreibgeschützten Songbook-Mount rekursiv zu verändern. Zusätzlich ist die Nextcloud-Logrotation auf 10 MiB gesetzt; Warnungen und Fehler werden weiterhin protokolliert.

Vor der Reparatur wurden Datenbank, Konfiguration und Protokoll unter `/var/www/html/data/maintenance-backups/20261130-171439/` im persistenten Docker-Volume gesichert. Diese Sicherung enthält vertrauliche Daten und darf nicht veröffentlicht werden. Die Testprogramme nur gegen eine entbehrliche Entwicklungsinstanz ausführen: Sie erzeugen und löschen Benutzer, deren ausstehende Metadaten-Jobs anschließend noch Protokollmeldungen erzeugen können.
