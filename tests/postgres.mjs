// 임시 PostgreSQL 을 띄워 rooms.sql 을 넣고, Supabase 처럼 anon 으로 함수를 부르는 fetch 를 돌려준다. 없으면 null.
import { execFileSync, execFile } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const SQL = new URL('../skills/collect-answers/assets/rooms.sql', import.meta.url);
const findBin = () => { try { const root = '/usr/lib/postgresql'; return readdirSync(root).map((v) => join(root, v, 'bin')).find((d) => existsSync(join(d, 'initdb'))) ?? null; } catch { return process.env.PG_BIN || null; } };

export async function startPostgres() {
  const bin = findBin();
  if (!bin) return null;
  const dir = mkdtempSync('/tmp/collect-pg-');
  const root = process.getuid?.() === 0, port = String(20000 + Math.floor(Math.random() * 20000));
  const as = (cmd, args) => (root ? ['runuser', ['-u', 'postgres', '--', cmd, ...args]] : [cmd, args]);
  const run = (cmd, args, input) => execFileSync(...as(join(bin, cmd), args), { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], cwd: '/tmp' });
  if (root) { execFileSync('chown', ['postgres', dir]); } else chmodSync(dir, 0o700);
  run('initdb', ['-D', join(dir, 'd'), '-U', 'postgres', '-A', 'trust', '--no-sync']);
  run('pg_ctl', ['-D', join(dir, 'd'), '-o', `-p ${port} -k ${dir} -c listen_addresses= -c fsync=off`, '-l', join(dir, 'log'), '-w', 'start']);
  const base = ['-h', dir, '-p', port, '-U', 'postgres', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'];
  const sql = (text) => run('psql', base, text).trim();
  sql('create role anon nologin; create role authenticated nologin; grant usage on schema public to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated;');
  const load = () => sql(readFileSync(SQL, 'utf8'));
  load();
  const quote = (v) => (v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
  const fetch = (url, init) => new Promise((ok) => {
    const name = new URL(url).pathname.split('/').pop(), args = Object.entries(JSON.parse(init.body)).map(([k, v]) => `${k} => ${quote(v)}`).join(', ');
    execFile(...as(join(bin, 'psql'), [...base, '-c', 'set role anon', '-c', `select public.${name}(${args})`]), { encoding: 'utf8', cwd: '/tmp' }, (err, out, errText) => {
      const reply = (status, body) => ok({ ok: status === 200, status, json: async () => body });
      if (err) return reply(400, { message: /ERROR:\s+(.*)/.exec(errText)?.[1] ?? errText });
      reply(200, JSON.parse(out.trim()));
    });
  });
  return { sql, load, fetch, stop() { try { run('pg_ctl', ['-D', join(dir, 'd'), '-m', 'immediate', 'stop']); } catch { /* 이미 멈춤 */ } rmSync(dir, { recursive: true, force: true }); } };
}
