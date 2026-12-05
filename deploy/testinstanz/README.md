# Testinstanz im Fork

Einmalig auf dem Server, getrennt von der echten Instanz. Der Workflow [`.github/workflows/testinstanz.yml`](../../.github/workflows/testinstanz.yml) baut danach nur das Image und startet in diesem Ordner neu. Er läuft nicht im Repository `Speicherstadt/haben`.

## Ordner und Compose

Ordner `/opt/haben-test`, darin `compose.yml` und `.env`. Projektname `haben-test`, damit Volumes und Netz nicht die echte Instanz treffen.

Die Datei folgt `deploy/compose.yml`: Datenbank und App, kein Backup, kein Caddy. Das Image ist `ghcr.io/<Besitzer des Forks>/haben:test` (klein geschrieben). Die App hört im Container auf Port 3000 und ist nur unter `127.0.0.1:3100` erreichbar. Datenbank und Belege liegen in eigenen Volumes.

```yaml
name: haben-test

services:
  db:
    image: tristanteu/haben-db:latest
    restart: unless-stopped
    environment:
      POSTGRES_USER: haben
      POSTGRES_DB: haben
      POSTGRES_PASSWORD: ${DB_PASSWORD:?DB_PASSWORD fehlt in .env}
    volumes:
      - db:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "haben"]
      interval: 5s
      retries: 20
      start_period: 10m

  app:
    image: ghcr.io/joxkna/haben:test
    restart: unless-stopped
    depends_on:
      db:
        condition: service_healthy
    read_only: true
    tmpfs:
      - /tmp
    cap_drop: [ALL]
    security_opt:
      - no-new-privileges:true
    ports:
      - "127.0.0.1:3100:3000"
    environment:
      DATABASE_URL: postgres://haben:${DB_PASSWORD}@db:5432/haben
      BETTER_AUTH_URL: https://${DOMAIN:?DOMAIN fehlt in .env}
      BETTER_AUTH_SECRET: ${AUTH_SECRET:?AUTH_SECRET fehlt in .env}
      HABEN_ENCRYPTION_KEY: ${ENCRYPTION_KEY:?ENCRYPTION_KEY fehlt in .env}
    volumes:
      - belege:/var/lib/haben/belege

volumes:
  db:
  belege:
```

Ist der Fork nicht `joxkna`, die Zeile `image` anpassen. Einmalig auf dem Server bei GHCR anmelden, damit `docker compose pull` das Paket lesen kann. Den Token nur auf dem Server halten, nicht in Git.

## `.env`

Eigene Werte, nicht die der echten Instanz. `ENCRYPTION_KEY` neu erzeugen (`openssl rand -base64 32`) und an einem zweiten Ort sichern. Ohne ihn sind verschlüsselte Daten nach einer Wiederherstellung verloren. `DB_PASSWORD` und `AUTH_SECRET` ebenso neu (`openssl rand -hex 24`, `openssl rand -base64 32`). `DOMAIN` ist die Test-Subdomain ohne `https://`.

```
DOMAIN=test.example.de
DB_PASSWORD=
AUTH_SECRET=
ENCRYPTION_KEY=
```

Die Datei bleibt auf dem Server.

## Reverse-Proxy

Die echte Instanz und ihr Proxy bleiben. Für die Test-Subdomain ein eigener Eintrag auf `127.0.0.1:3100`. Kein zweiter Dienst, der Port 80 oder 443 der echten Instanz bindet.

## SSH

Eigener Benutzer, nur für Docker und `/opt/haben-test`. Er ist in der Gruppe `docker` und besitzt diesen Ordner. Der Schlüssel dient sonst nichts. Die Gruppe `docker` darf den Daemon steuern. Den privaten Schlüssel nicht auf den Server legen.

In GitHub, Repository des Forks, unter Settings › Secrets and variables › Actions:

| Name | Art | Inhalt |
| --- | --- | --- |
| `TEST_SSH_HOST` | Secret | Host oder IP |
| `TEST_SSH_USER` | Secret | der Benutzer |
| `TEST_SSH_KEY` | Secret | privater Schlüssel, komplett |
| `TEST_SSH_KNOWN_HOSTS` | Secret | eine Zeile aus `ssh-keyscan -H <Host>` |
| `TEST_URL` | Variable | `https://` und die Test-Subdomain |

Start: Actions › Testinstanz › Run workflow, Feld `ref` ist der Branch. Der Lauf gibt `TEST_URL` aus. Auf dem Server führt er nur `docker compose -p haben-test pull app` und `docker compose -p haben-test up -d` in `/opt/haben-test` aus.
