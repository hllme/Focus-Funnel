# Focus Funnel

> Dump everything. Commit to one. The rest can wait.

A tiny single-focus productivity app: brain-dump every task, then pick exactly
**one** to work on with a built-in Pomodoro timer. Everything else collapses into
a muted backlog. Now backed by a real Express + Postgres server.

## Architecture

```
browser ──HTTP──► Express (server.js) ──pg──► Postgres
  index.html        /api/*                    db: general
                                              schema: focus_funnel
```

- **No own database.** The app reuses your existing `postgres` container, storing
  data in the `general` database under the `focus_funnel` schema.
- **Connection is env-driven** via `DATABASE_URL` (+ `PGSCHEMA`). See `.env.example`.
- **Single chosen task** is enforced by the database — a partial unique index
  (`one_chosen_task`) guarantees at most one row can be `chosen = true`.
- The schema is applied automatically on startup (`schema.sql`, idempotent).

## API

| Method | Path                    | Purpose                                  |
|--------|-------------------------|------------------------------------------|
| GET    | `/api/health`           | DB ping                                  |
| GET    | `/api/state`            | Full app state `{ tasks, chosenId, durationMin }` |
| POST   | `/api/tasks`            | Add a task `{ text }`                    |
| POST   | `/api/tasks/:id/choose` | Make it the one thing (swaps any current)|
| POST   | `/api/release`          | Send the chosen task back to the backlog |
| DELETE | `/api/tasks/:id`        | Delete / mark done                       |
| PUT    | `/api/settings`         | Set timer duration `{ durationMin }`     |

Every mutating call returns the fresh full state.

## Run it

### With Docker (recommended)

Joins your existing `resources-net` network and talks to the `postgres` container.

```bash
docker compose up --build
```

Open <http://localhost:8080>.

### On the host

Requires Node 18+. Point `DATABASE_URL` at `localhost`:

```bash
npm install
DATABASE_URL=postgres://admin:YOUR_DB_PASSWORD@localhost:5432/general npm start
```

Open <http://localhost:3000>.

## Configuration

| Variable       | Default                                                       |
|----------------|---------------------------------------------------------------|
| `DATABASE_URL` | `postgres://admin:YOUR_DB_PASSWORD@localhost:5432/general`      |
| `PGSCHEMA`     | `focus_funnel`                                                |
| `PORT`         | `3000`                                                         |
