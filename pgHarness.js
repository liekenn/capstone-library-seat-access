/**
 * Test harness for the Supabase SQL on plain PostgreSQL (NOT hosted Supabase).
 * - Applies supabase/tests/auth_stub.sql (auth.uid() from a JWT-claims setting, anon/authenticated roles)
 *   and every file in supabase/migrations/ to a template database once.
 * - Each test gets a fresh copy of the template.
 * - `session(label)` opens a connection that behaves like a signed-in anonymous Supabase user:
 *   SET ROLE authenticated + request.jwt.claims = {"sub": uid}. RLS and grants apply for real.
 * Requires TEST_DATABASE_URL pointing at a superuser connection (e.g. postgres://postgres@localhost:54329/postgres).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import pg from 'pg';

// Resolved from the project root (vitest runs there); import.meta.url is not a file URL under jsdom.
const root = process.cwd();
const ADMIN_URL = process.env.TEST_DATABASE_URL;
// One template per Vitest worker so test files running in parallel never rebuild each other's template.
const TEMPLATE = `akl_template_${process.env.VITEST_POOL_ID ?? process.pid}`;

export const hasDb = Boolean(ADMIN_URL);

const urlFor = (db) => {
  const u = new URL(ADMIN_URL);
  u.pathname = `/${db}`;
  return u.toString();
};

async function withAdmin(fn, db = new URL(ADMIN_URL).pathname.slice(1) || 'postgres') {
  const c = new pg.Client({ connectionString: urlFor(db) });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

let templateReady = null;
export function ensureTemplate() {
  templateReady ??= (async () => {
    await withAdmin(async (c) => {
      await c.query(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`);
      await c.query(`CREATE DATABASE ${TEMPLATE}`);
    });
    await withAdmin(async (c) => {
      await c.query(readFileSync(join(root, 'supabase/tests/auth_stub.sql'), 'utf8'));
      const dir = join(root, 'supabase/migrations');
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
        await c.query(readFileSync(join(dir, f), 'utf8'));
      }
    }, TEMPLATE);
  })();
  return templateReady;
}

/** Monday 7 Dec 2026, 10:00 WIB – inside term opening hours. */
export const DEMO_T0 = Date.UTC(2026, 11, 7, 3, 0);
export const MIN = 60 * 1000;

export async function freshDb({ at = DEMO_T0 } = {}) {
  await ensureTemplate();
  const name = `akl_t_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  await withAdmin((c) => c.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE}`));
  const admin = new pg.Client({ connectionString: urlFor(name) });
  await admin.connect();
  const clients = [admin];

  const db = {
    name,
    admin,
    url: urlFor(name),
    track(c) { clients.push(c); },
    /** Move the shared demo clock so app_now() = `ms`; optionally re-stamp the fixture at that moment. */
    async setNow(ms, { refreshFixture = false } = {}) {
      await admin.query('update public.demo_settings set clock_offset_ms = $1::bigint - (extract(epoch from now()) * 1000)::bigint', [ms]);
      if (refreshFixture) {
        await admin.query(`update public.seat_status set verified_at = private.app_now() where evidence = 'SIMULATED_FIXTURE'`);
      }
    },
    async seatToken(seatId) {
      const { rows } = await admin.query('select token from private.seat_tokens where seat_id = $1', [seatId]);
      return rows[0]?.token;
    },
    async seatRow(seatId) {
      const { rows } = await admin.query('select * from public.seat_status where seat_id = $1', [seatId]);
      return rows[0];
    },
    async booking(id) {
      const { rows } = await admin.query('select * from public.bookings where id = $1', [id]);
      return rows[0];
    },
    /** A device: an anonymous Supabase user (role authenticated) with its own uid. */
    async session(label = 'Demo Student A', { profile = true, uid: existing = null } = {}) {
      const uid = existing ?? randomUUID();
      if (!existing) await admin.query('insert into auth.users(id) values ($1)', [uid]);
      const c = new pg.Client({ connectionString: urlFor(name) });
      await c.connect();
      clients.push(c);
      await c.query('set role authenticated');
      await c.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ sub: uid, role: 'authenticated', is_anonymous: true })]);
      const rpc = async (fn, ...args) => {
        const ph = args.map((_, i) => `$${i + 1}`).join(', ');
        const { rows } = await c.query(`select public.${fn}(${ph}) as r`, args);
        return rows[0].r;
      };
      if (profile) await rpc('start_demo_session', label);
      return { uid, client: c, rpc, query: (q, p) => c.query(q, p) };
    },
    /** A visitor with no session at all (Supabase role anon). */
    async anon() {
      const c = new pg.Client({ connectionString: urlFor(name) });
      await c.connect();
      clients.push(c);
      await c.query('set role anon');
      return { client: c, query: (q, p) => c.query(q, p) };
    },
    async close() {
      await Promise.all(clients.map((c) => c.end().catch(() => {})));
      await withAdmin((c) => c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`));
    },
  };
  await db.setNow(at, { refreshFixture: true });
  return db;
}

export const reqId = () => `req-${randomUUID()}`;
