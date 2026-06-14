import express from 'express';
import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3000;
const SCHEMA = process.env.PGSCHEMA || 'focus_funnel';
const DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgres://admin:sacrificedson@localhost:5432/general';

// ---- Database ----------------------------------------------------------
// `options` is applied during the connection handshake, so every connection in
// the pool is already scoped to our schema before any query runs — unqualified
// queries land in `focus_funnel` without repeating it everywhere.
const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  options: `-c search_path=${SCHEMA},public`,
});

async function migrate() {
  const sql = await readFile(join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(`CREATE SCHEMA IF NOT EXISTS ${SCHEMA}`);
  await pool.query(sql);
}

async function loadState() {
  const tasks = await pool.query(
    'SELECT id, text, chosen FROM tasks ORDER BY created_at ASC, id ASC'
  );
  const setting = await pool.query(
    "SELECT value FROM settings WHERE key = 'durationMin'"
  );
  const chosen = tasks.rows.find((t) => t.chosen);
  return {
    tasks: tasks.rows.map((t) => ({ id: String(t.id), text: t.text })),
    chosenId: chosen ? String(chosen.id) : null,
    durationMin: setting.rows[0]?.value ?? 25,
  };
}

// ---- HTTP --------------------------------------------------------------
const app = express();
app.use(express.json());
app.use(express.static(__dirname));

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error(err);
    res.status(500).json({ error: err.message });
  });

app.get('/api/health', wrap(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
}));

app.get('/api/state', wrap(async (_req, res) => {
  res.json(await loadState());
}));

app.post('/api/tasks', wrap(async (req, res) => {
  const text = (req.body?.text || '').trim();
  if (!text) return res.status(400).json({ error: 'text is required' });
  await pool.query('INSERT INTO tasks (text) VALUES ($1)', [text.slice(0, 120)]);
  res.status(201).json(await loadState());
}));

// Choose a task as the one thing. Atomically releases any current choice,
// so this doubles as "swap in".
app.post('/api/tasks/:id/choose', wrap(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE tasks SET chosen = false WHERE chosen = true');
    const r = await client.query(
      'UPDATE tasks SET chosen = true WHERE id = $1 RETURNING id',
      [req.params.id]
    );
    await client.query('COMMIT');
    if (r.rowCount === 0) return res.status(404).json({ error: 'not found' });
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  res.json(await loadState());
}));

app.post('/api/release', wrap(async (_req, res) => {
  await pool.query('UPDATE tasks SET chosen = false WHERE chosen = true');
  res.json(await loadState());
}));

app.delete('/api/tasks/:id', wrap(async (req, res) => {
  await pool.query('DELETE FROM tasks WHERE id = $1', [req.params.id]);
  res.json(await loadState());
}));

app.put('/api/settings', wrap(async (req, res) => {
  const min = parseInt(req.body?.durationMin, 10);
  if (![15, 25, 50].includes(min))
    return res.status(400).json({ error: 'durationMin must be 15, 25 or 50' });
  await pool.query(
    `INSERT INTO settings (key, value) VALUES ('durationMin', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [JSON.stringify(min)]
  );
  res.json(await loadState());
}));

// ---- Boot --------------------------------------------------------------
migrate()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Focus Funnel running on http://localhost:${PORT}`);
      console.log(`DB schema: ${SCHEMA}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start — could not initialise database:');
    console.error(err.message);
    process.exit(1);
  });
