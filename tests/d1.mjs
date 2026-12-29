import assert from 'node:assert/strict';
import { readFile, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire, stripTypeScriptTypes } from 'node:module';

// Optional local fixture. Only the two public TypeScript sources and the
// existing booking migration come from the separate portfolio checkout.
const resources = {
  'index.html': 'text/html;charset=utf-8',
  'app.js': 'text/javascript;charset=utf-8',
  'booking.js': 'text/javascript;charset=utf-8',
  'style.css': 'text/css;charset=utf-8',
  'fonts/IBMPlexSans-Regular.ttf': 'font/ttf',
  'fonts/IBMPlexSans-SemiBold.ttf': 'font/ttf',
  'images/studio.webp': 'image/webp',
};

export async function launchD1(root, portfolio, temp) {
  const { Miniflare } = createRequire(import.meta.url)('miniflare');
  const sql = await readFile(join(portfolio, 'drizzle/0001_studio.sql'), 'utf8');
  assert.equal(sql.trim().replaceAll('\r', ''), (await readFile(join(root, 'schema.sql'), 'utf8')).trim().replaceAll('\r', ''));
  const modules = [];
  const files = [];
  for (const [file, type] of Object.entries(resources)) {
    const path = join(root, 'web', file);
    modules.push({ type: 'Data', path, contents: await readFile(path) });
    files.push({ name: 'resource' + modules.length, file, type });
  }
  for (const file of ['app/api/booking/route.ts', 'lib/labs/booking.ts']) {
    const source = await readFile(join(portfolio, file), 'utf8');
    modules.push({ type: 'ESModule', path: join(root, file), contents: stripTypeScriptTypes(source) });
  }
  const worker = `
    import { GET, POST } from './app/api/booking/route.ts';
    ${files.map(({ name, file }) => 'import ' + name + " from './web/" + file + "';").join('\n')}
    const assets = {
      ${files.map(({ name, file, type }) => "'" + file + "': [" + name + ", '" + type + "']").join(',\n')}
    };
    export default {
      fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === '/api/booking') {
          if (request.method === 'GET') return GET();
          if (request.method === 'POST') return POST(request);
          return new Response(null, { status: 405 });
        }
        const file = path === '/' ? 'index.html' : path.slice(1);
        if (!Object.hasOwn(assets, file)) return new Response(null, { status: 404 });
        const [bytes, type] = assets[file];
        return new Response(bytes, { headers: { 'Content-Type': type } });
      }
    };`;
  modules.unshift({ type: 'ESModule', path: join(root, 'index.js'), contents: worker });
  const miniflare = new Miniflare({
    modules,
    modulesRoot: root,
    rootPath: root,
    compatibilityDate: '2026-04-04',
    host: '127.0.0.1',
    port: 0,
    d1Databases: { DB: 'studio' },
    d1Persist: await mkdtemp(join(temp, 'dv-')),
    outboundService: () => new Response(null, { status: 403 }),
  });
  const stop = () => miniflare.dispose();
  try {
    const base = (await miniflare.ready).toString();
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    const db = await miniflare.getD1Database('DB');
    await db.prepare(sql.trim()).run();
    const calendar = await (await fetch(base + 'api/booking')).json();
    assert.deepEqual(calendar.busy, []);
    assert.equal(calendar.days, 42);
    for (const { file } of files) {
      const result = await fetch(base + file);
      assert.equal(result.status, 200);
      const bytes = Buffer.from(await result.arrayBuffer());
      assert.ok(bytes.equals(await readFile(join(root, 'web', file))));
    }
    return { base, stop, name: 'Local D1 / portfolio' };
  } catch (error) {
    await stop();
    throw error;
  }
}
