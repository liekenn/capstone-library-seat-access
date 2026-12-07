/**
 * TEST-ONLY stand-in for the parts of supabase-js the app uses (auth + rpc + realtime channel),
 * backed by a real PostgreSQL connection with the Supabase auth stub. Each shim = one device.
 * It lets the real onlineBackend.js and the real React pages run against the real SQL functions.
 * Realtime is NOT emulated: the channel reports CHANNEL_ERROR, so the app uses its polling/refresh path.
 */
import { randomUUID } from 'node:crypto';
import pg from 'pg';

export function createSupabaseShim(db, { onRpc } = {}) {
  let session = null;
  const authListeners = new Set();
  let client = null;

  async function connection() {
    if (!client) {
      client = new pg.Client({ connectionString: db.url });
      await client.connect();
      db.track(client);
    }
    await client.query(session ? 'set role authenticated' : 'set role anon');
    await client.query(`select set_config('request.jwt.claims', $1, false)`, [session ? JSON.stringify({ sub: session.user.id, role: 'authenticated', is_anonymous: true }) : '']);
    return client;
  }

  let queue = Promise.resolve();
  const serial = (fn) => { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; };

  return {
    auth: {
      async getSession() { return { data: { session }, error: null }; },
      async signInAnonymously() {
        const id = randomUUID();
        await db.admin.query('insert into auth.users(id) values ($1)', [id]);
        session = { user: { id, is_anonymous: true }, access_token: `test-${id}` };
        authListeners.forEach((l) => l('SIGNED_IN', session));
        return { data: { session, user: session.user }, error: null };
      },
      async signOut() {
        session = null;
        authListeners.forEach((l) => l('SIGNED_OUT', null));
        return { error: null };
      },
      onAuthStateChange(cb) { authListeners.add(cb); return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } }; },
    },
    rpc(fn, args = {}) {
      return serial(async () => {
        const c = await connection();
        const names = Object.keys(args);
        const sql = `select public.${fn}(${names.map((n, i) => `${n} => $${i + 1}`).join(', ')}) as r`;
        try {
          const { rows } = await c.query(sql, names.map((n) => args[n]));
          onRpc?.(fn, args, rows[0].r);
          return { data: rows[0].r, error: null };
        } catch (e) {
          return { data: null, error: { message: e.message } };
        }
      });
    },
    channel() {
      const ch = { on: () => ch, subscribe: (cb) => { setTimeout(() => cb?.('CHANNEL_ERROR'), 0); return ch; } };
      return ch;
    },
    removeChannel() {},
    get userId() { return session?.user?.id ?? null; },
  };
}
