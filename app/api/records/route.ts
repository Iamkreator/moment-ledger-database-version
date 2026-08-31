import { env } from 'cloudflare:workers';

export const runtime = 'edge';

type RecordInput = { id: string; timestamp: string; value: number; note?: string; details?: string; eventDate?: string; minuteOfDay?: number };
type Bindings = { DB: D1Database };

function database() {
  return (env as unknown as Bindings).DB;
}

function derived(input: RecordInput) {
  const d = new Date(input.timestamp);
  if (!input.id || Number.isNaN(+d) || !Number.isFinite(input.value)) throw new Error('Invalid record');
  const eventDate = input.eventDate || `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return { ...input, eventDate, minuteOfDay: input.minuteOfDay ?? d.getUTCHours() * 60 + d.getUTCMinutes() };
}

async function ready() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS timestamp_records (
      id TEXT PRIMARY KEY NOT NULL,
      timestamp TEXT NOT NULL,
      event_date TEXT NOT NULL,
      minute_of_day INTEGER NOT NULL,
      value INTEGER NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    )`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_timestamp_records_event_date ON timestamp_records (event_date)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_timestamp_records_date_minute ON timestamp_records (event_date, minute_of_day)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_timestamp_records_value_timestamp ON timestamp_records (value, timestamp)'),
  ]);
  return db;
}

export async function GET() {
  try {
    const db = await ready();
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    await db.prepare('DELETE FROM timestamp_records WHERE value < 100 AND timestamp < ?').bind(cutoff).run();
    const result = await db.prepare('SELECT id, timestamp, value, note, details FROM timestamp_records ORDER BY timestamp DESC').all();
    return Response.json({ records: result.results });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const db = await ready();
    const body = await request.json() as { record?: RecordInput; records?: RecordInput[] };
    const items = (body.records || (body.record ? [body.record] : [])).map(derived);
    if (!items.length) return Response.json({ error: 'No records supplied' }, { status: 400 });
    await db.batch(items.map(item => db.prepare(`INSERT INTO timestamp_records
      (id, timestamp, event_date, minute_of_day, value, note, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET timestamp=excluded.timestamp, event_date=excluded.event_date,
      minute_of_day=excluded.minute_of_day, value=excluded.value, note=excluded.note, details=excluded.details`)
      .bind(item.id, item.timestamp, item.eventDate, item.minuteOfDay, item.value, item.note || '', item.details || '', new Date().toISOString())));
    return Response.json({ saved: items.length });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const item = derived(await request.json() as RecordInput);
    const db = await ready();
    await db.prepare(`UPDATE timestamp_records SET timestamp=?, event_date=?, minute_of_day=?, value=?, note=?, details=? WHERE id=?`)
      .bind(item.timestamp, item.eventDate, item.minuteOfDay, item.value, item.note || '', item.details || '', item.id).run();
    return Response.json({ saved: 1 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = await request.json() as { id?: string };
    if (!id) return Response.json({ error: 'Missing id' }, { status: 400 });
    const db = await ready();
    await db.prepare('DELETE FROM timestamp_records WHERE id=?').bind(id).run();
    return Response.json({ deleted: 1 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Database error' }, { status: 400 });
  }
}
