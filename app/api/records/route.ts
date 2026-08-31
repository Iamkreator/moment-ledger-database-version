import { NextResponse } from 'next/server';

type RecordInput = {
  id: string;
  timestamp: string;
  value: number;
  note?: string;
  details?: string;
  eventDate?: string;
  minuteOfDay?: number;
};

// In-memory store for session persistence when DB connection is pending/fallback
let memoryStore: RecordInput[] = [];

function derived(input: RecordInput): RecordInput {
  const d = new Date(input.timestamp);
  if (!input.id || Number.isNaN(+d) || !Number.isFinite(input.value)) {
    throw new Error('Invalid record');
  }
  const eventDate =
    input.eventDate ||
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  return {
    ...input,
    note: input.note ?? '',
    details: input.details ?? '',
    eventDate,
    minuteOfDay: input.minuteOfDay ?? d.getUTCHours() * 60 + d.getUTCMinutes(),
  };
}

async function getSupabaseClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  try {
    const { createClient } = await import('@supabase/supabase-js');
    return createClient(url, key);
  } catch {
    return null;
  }
}

export async function GET() {
  try {
    const supabase = await getSupabaseClient();
    if (supabase) {
      const { data, error } = await supabase
        .from('timestamp_records')
        .select('*')
        .order('timestamp', { ascending: false });

      if (!error && data) {
        return NextResponse.json({ records: data });
      }
    }

    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    memoryStore = memoryStore.filter(
      (r) => r.value >= 100 || new Date(r.timestamp).getTime() >= cutoff
    );

    return NextResponse.json({ records: memoryStore });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Database error' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      record?: RecordInput;
      records?: RecordInput[];
    };
    const items = (body.records || (body.record ? [body.record] : [])).map(derived);

    if (!items.length) {
      return NextResponse.json({ error: 'No records supplied' }, { status: 400 });
    }

    const supabase = await getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from('timestamp_records')
        .upsert(items, { onConflict: 'id' });

      if (!error) {
        return NextResponse.json({ saved: items.length });
      }
    }

    // In-memory fallback
    for (const item of items) {
      const idx = memoryStore.findIndex((r) => r.id === item.id);
      if (idx >= 0) {
        memoryStore[idx] = item;
      } else {
        memoryStore.unshift(item);
      }
    }

    return NextResponse.json({ saved: items.length });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Database error' },
      { status: 400 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const item = derived((await request.json()) as RecordInput);
    const supabase = await getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from('timestamp_records')
        .upsert([item], { onConflict: 'id' });

      if (!error) {
        return NextResponse.json({ saved: 1 });
      }
    }

    const idx = memoryStore.findIndex((r) => r.id === item.id);
    if (idx >= 0) {
      memoryStore[idx] = item;
    } else {
      memoryStore.unshift(item);
    }

    return NextResponse.json({ saved: 1 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Database error' },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { id } = (await request.json()) as { id?: string };
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    const supabase = await getSupabaseClient();
    if (supabase) {
      const { error } = await supabase
        .from('timestamp_records')
        .delete()
        .eq('id', id);

      if (!error) {
        return NextResponse.json({ deleted: 1 });
      }
    }

    memoryStore = memoryStore.filter((r) => r.id !== id);
    return NextResponse.json({ deleted: 1 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Database error' },
      { status: 400 }
    );
  }
}
