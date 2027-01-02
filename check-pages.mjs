import assert from 'node:assert/strict'
import { readFileSync as file, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = process.argv[2] || 'pages'
const html = file(dir + '/index.html', 'utf8')
const front = 'https://codwe.github.io'
const og = front + '/Taal/og-cover.jpg?v=black-1'
for (const k of ['og:image', 'twitter:image']) assert(html.includes('="' + k + '" content="' + og + '"'))
assert(!html.includes('skyhost.tech'))
for (const [, path] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
  assert(path.startsWith('/Taal/'), path)
  assert(existsSync(dir + path.slice(5)), path)
}
assert.deepEqual(file(dir + '/og-cover.jpg'), file('public/og-cover.jpg'))
const data = mkdtempSync(join(tmpdir(), 'pages-test-'))
const proc = spawn(process.execPath, ['server.mjs'], {
  env: {
    ...process.env,
    PORT: '0',
    HOST: '127.0.0.1',
    PUBLIC_ORIGIN: 'https://test.invalid',
    PAGES_ORIGIN: front,
    TAAL_STORAGE: 'sqlite',
    DATABASE_URL: '',
    DATA_DIR: data,
  },
})
try {
  const [out] = await once(proc.stdout, 'data', { signal: AbortSignal.timeout(6000) })
  const url = 'http://127.0.0.1:' + out.toString().match(/port (\d+)/)[1]
  const visit = (origin) =>
    fetch(url + '/api', {
      method: 'POST',
      headers: { origin, 'Content-Type': 'text/plain' },
      body: '{"op":"visit"}',
    })
  assert.equal((await visit(front + '.invalid')).status, 403)
  assert.equal((await visit('https://test.invalid')).status, 415)
  const res = await visit(front)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('access-control-allow-origin'), front)
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true')
  assert.match(
    res.headers.get('set-cookie'),
    /__Host-taal-practice-pages=.*HttpOnly.*SameSite=None; Partitioned.*Secure/,
  )
  assert((await res.json()).guest)
  console.log('Pages OG, asset paths, trusted origin and isolated secure cookie PASS')
} finally {
  if (proc.exitCode === null) {
    proc.kill()
    await once(proc, 'exit')
  }
  rmSync(data, { recursive: true, force: true })
}
