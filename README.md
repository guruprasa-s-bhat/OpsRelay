# OpsRelay

IT Operations Handover & Continuity Platform.

## Run locally with Docker

1. Install Docker Desktop.
2. In this folder, copy `.env.example` to `.env`.
3. Change `DB_PASSWORD` and `JWT_SECRET` in `.env`.
4. Open a terminal in this folder and run:

   ```bash
   docker compose up --build
   ```

5. Open http://localhost:5173

The API is available at http://localhost:4000 and its health endpoint is
http://localhost:4000/health. API documentation is at http://localhost:4000/api-docs.

## Demo accounts

The database initializes these accounts on first startup:

- Admin: `admin@opsrelay.local` / `Admin123!`
- Manager: `manager@opsrelay.local` / `Manager123!`
- Engineer: `engineer@opsrelay.local` / `Engineer123!`

Change these demo passwords before any shared or deployed use. This starter
is intended for local development and portfolio implementation, not direct
production deployment.

## Stop

```bash
docker compose down
```

To also delete the local database volume and all local data:

```bash
docker compose down -v
```

## Repository

Initialize Git in this directory and push it to your own GitHub repository.
Do not commit `.env`.
# OpsRelay
