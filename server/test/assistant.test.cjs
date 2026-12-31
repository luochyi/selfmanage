// 独立 MySQL、模拟账号和随机测试密钥。全程只访问回环地址，不读取现有训练或微信凭证。
const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const { randomBytes, createHash, randomUUID } = require('node:crypto')
const { execFileSync, spawn } = require('node:child_process')
const { resolve } = require('node:path')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { setTimeout: pause } = require('node:timers/promises')
const { createServer } = require('node:net')
const mysql = require('mysql2/promise')
const { JwtService } = require('@nestjs/jwt')

const key = () => randomBytes(32).toString('hex')
const sha = s => createHash('sha256').update(s).digest('hex')
const worker = key(), ownerWechat = key(), password = key(), signing = key()
const jwt = new JwtService({ secret: signing, signOptions: { expiresIn: '1h' } })
const actor = jwt.sign({ sub: 42 }), other = jwt.sign({ sub: 43 })
const docker = (...args) => execFileSync('docker', args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 50000,
  env: { ...process.env, MYSQL_ROOT_PASSWORD: key(), MYSQL_PASSWORD: password },
}).trim()
const container = 'selfmanage-assistant-test-' + randomUUID()
const temp = mkdtempSync(resolve(tmpdir(), 'selfmanage-test-'))
let processHandle, db, base, cfg
let output = ''
const day = '2025-10-05'
const newMessage = { text: '十月五日卧推 50 公斤三组六次，攀岩一小时' }
const item = { date: day, part: '胸', exercise: '卧推', weight: 50, sets: 3, reps: 6, seconds: null }
const climb = { date: day, part: '攀岩', exercise: '攀岩', weight: null, sets: null, reps: null, seconds: 3600 }
const answer = (job, items = [item, climb]) => ({
  id: job.id, lease: job.lease, items, unresolved: [],
})

async function call(path, who, body, expected = 200) {
  const res = await fetch(base + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: 'Bearer ' + who } : {}) },
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(5000),
  })
  const value = await res.json()
  assert.equal(res.status, expected, path + ' 实际状态 ' + res.status + '，预期 ' + expected)
  for (const secret of [worker, actor, other, password, signing, ownerWechat]) {
    assert.ok(!JSON.stringify(value).includes(secret))
  }
  if (expected < 300) assert.equal(value.code, 0)
  return value.data
}
async function stop() {
  if (processHandle && processHandle.exitCode === null && !processHandle.killed) {
    await new Promise(done => { processHandle.once('exit', done); processHandle.kill('SIGTERM') })
  }
}
async function boot(enabled) {
  await stop()
  const sock = createServer().listen(0, '127.0.0.1')
  await new Promise(resolve => sock.once('listening', resolve))
  const port = sock.address().port
  await new Promise(resolve => sock.close(resolve))
  base = 'http://127.0.0.1:' + port + '/api'
  const env = {
    ...cfg, PORT: String(port),
    AI_OWNER_OPENID_SHA256: enabled ? sha(ownerWechat) : '',
    AI_WORKER_KEY_SHA256: enabled ? sha(worker) : '',
  }
  processHandle = spawn(process.execPath, [resolve(__dirname, '../dist/main.js')], {
    cwd: __dirname, env, stdio: ['ignore', 'pipe', 'pipe'],
  })
  for (const ch of [processHandle.stdout, processHandle.stderr]) ch.on('data', data => { output += data })
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/body-parts')).ok) return } catch {}
    await pause(100)
  }
  assert.fail('本地测试服务未启动')
}

before(async () => {
  docker('run', '-d', '--name', container, '--rm', '--tmpfs', '/var/lib/mysql:rw,size=512m',
    '--memory=900m', '-p', '127.0.0.1::3306',
    '--mount', 'type=bind,source=' + resolve(__dirname, '../../init.sql') + ',target=/docker-entrypoint-initdb.d/init.sql,readonly',
    '-e', 'MYSQL_DATABASE=fitness_tracker', '-e', 'MYSQL_USER=fitness',
    '-e', 'MYSQL_PASSWORD', '-e', 'MYSQL_ROOT_PASSWORD', 'mysql:8.4.13', '--performance-schema=OFF', '--innodb-buffer-pool-size=64M')
  const dbport = docker('port', container, '3306/tcp').split(':').pop()
  const conn = { host: '127.0.0.1', port: Number(dbport), user: 'fitness', database: 'fitness_tracker', password }
  const pem = resolve(temp, 'local-mysql.pem')
  for (let i = 0; i < 150; i++) {
    try {
      if (!conn.serverPublicKey) {
        const pub = docker('exec', container, 'cat', '/var/lib/mysql/public_key.pem')
        if (!pub.startsWith('-----BEGIN PUBLIC KEY-----')) throw new Error('等待测试库就绪')
        writeFileSync(pem, pub + '\n', { encoding: 'utf8', mode: 0o600 })
        conn.serverPublicKey = Buffer.from(pub + '\n')
      }
      db = await mysql.createConnection(conn)
      await db.query('SELECT 1 FROM users LIMIT 1')
      break
    } catch { await db?.end(); db = null; await pause(250) }
  }
  assert.ok(db, '临时数据库不可用')
  await db.execute('INSERT INTO users (id,openid) VALUES (42,?),(43,?)', [ownerWechat, key()])
  cfg = {
    NODE_ENV: 'production', HOST: '127.0.0.1', DB_HOST: conn.host, DB_PORT: dbport,
    DB_DATABASE: conn.database, DB_USERNAME: conn.user, DB_PASSWORD: password,
    DB_SERVER_PUBLIC_KEY_PATH: pem, JWT_SECRET: signing, WX_APPID: 'local-only', WX_SECRET: key(),
  }
  await boot(false)
})
after(async () => {
  await stop()
  await db?.end()
  rmSync(temp, { recursive: true, force: true })
  docker('stop', '--time', '4', container)
  for (const s of [signing, password, actor, worker, ownerWechat, newMessage.text]) assert.ok(!output.includes(s))
})

test('缺少私有配置时默认关闭，不能领任务', async () => {
  assert.deepEqual(await call('/assistant/access', actor), { enabled: false })
  await call('/assistant/draft', actor, undefined, 403)
  await call('/assistant-worker/claim', worker, {}, 403)
})
test('仅已登录的指定微信用户可见，非本人和解析程序无法互相代用', async () => {
  await boot(true)
  await call('/assistant/access', null, undefined, 401)
  assert.deepEqual(await call('/assistant/access', actor), { enabled: true })
  assert.deepEqual(await call('/assistant/access', other), { enabled: false })
  await call('/assistant/messages', actor, { ...newMessage, userId: 43 }, 400)
  await call('/assistant/messages', actor, { text: ' ' }, 400)
  await call('/assistant/messages', other, newMessage, 403)
  await call('/assistant/draft', other, undefined, 403)
  await call('/assistant-worker/claim', actor, {}, 403)
  await call('/assistant-worker/claim', key(), {}, 403)
  await call('/assistant/draft', worker, undefined, 401)
  assert.equal(await call('/assistant/draft', actor), null)
})
test('一人一份草稿，更正使旧结果失效，确认前零写入，重复确认只写一份', async () => {
  const first = await call('/assistant/messages', actor, newMessage)
  assert.equal(first.status, 'queued')
  const firstJob = await call('/assistant-worker/claim', worker, {})
  assert.equal(firstJob.id, first.id)
  assert.equal(await call('/assistant-worker/claim', worker, {}), null)
  assert.equal(firstJob.messages[0], newMessage.text)
  assert.ok(firstJob.catalog.some(x => x.part === '攀岩' && x.exercises.includes('攀岩')))
  assert.ok(!('lease' in await call('/assistant/draft', actor)))
  await call('/assistant/confirm', actor, { id: first.id }, 409)
  await call('/assistant/confirm', other, { id: first.id }, 403)
  await call('/assistant/discard', other, { id: first.id }, 403)
  await call('/assistant-worker/result', other, answer(firstJob), 403)
  await call('/assistant-worker/result', worker, { ...answer(firstJob), lease: randomUUID() }, 409)
  await call('/assistant-worker/result', worker, answer(firstJob))
  const draft = await call('/assistant/draft', actor)
  assert.equal(draft.status, 'ready')
  assert.equal(draft.groups.length, 2)
  assert.equal(draft.groups[1].note, '60 分钟')
  assert.equal(draft.groups[1].details[0].sets, null)
  assert.equal((await call('/workouts?month=2025-10', actor)).length, 0)
  await call('/assistant/messages', actor, newMessage, 409)
  const revised = await call('/assistant/messages', actor, { previousId: draft.id, text: '卧推改成 45 公斤' })
  await call('/assistant/confirm', actor, { id: draft.id }, 409)
  await call('/assistant-worker/result', worker, answer(firstJob), 409)
  const job = await call('/assistant-worker/claim', worker, {})
  assert.deepEqual(job.messages, [newMessage.text, '卧推改成 45 公斤'])
  await call('/assistant-worker/result', worker, answer(job, [{ ...item, weight: 45 }, climb]))
  await call('/assistant/confirm', actor, { id: revised.id, groups: [] }, 400)
  const saved = await call('/assistant/confirm', actor, { id: revised.id })
  assert.equal(saved.created.length, 2)
  assert.deepEqual(await call('/assistant/confirm', actor, { id: revised.id }), saved)
  const rows = await call('/workouts?month=2025-10', actor)
  assert.equal(rows.length, 2)
  assert.equal(Number(rows[0].details[0].weight), 45)
  assert.equal(rows[1].note, '60 分钟')
  assert.equal(rows[1].details[0].reps, null)
  assert.deepEqual(await call('/workouts?month=2025-10', other), [])
  assert.equal(await call('/assistant/draft', actor), null)
})
test('缺失动作、重复日期和无效数值受控，取消后拒绝迟到结果', async () => {
  const draft = await call('/assistant/messages', actor, newMessage)
  const job = await call('/assistant-worker/claim', worker, {})
  await call('/assistant-worker/result', worker, answer(job, [{ ...item, weight: -2 }]), 400)
  await call('/assistant-worker/result', worker, answer(job, [{ ...item, date: '2099-10-06' }]), 400)
  await call('/assistant-worker/result', worker, answer(job, [item, { ...item, exercise: '未收录动作' }]))
  const preview = await call('/assistant/draft', actor)
  assert.equal(preview.groups[0].duplicate, true)
  assert.ok(preview.unresolved.some(x => x.includes('未收录动作')))
  await call('/assistant/confirm', actor, { id: draft.id }, 409)
  await call('/assistant/discard', actor, { id: draft.id })
  await call('/assistant-worker/result', worker, answer(job), 409)
  assert.equal(await call('/assistant/draft', actor), null)
})
test('确认时重新检查手工录入，新分类可保存，旧分类不会再写', async () => {
  const draft = await call('/assistant/messages', actor, { text: '卧推和攀岩' })
  const job = await call('/assistant-worker/claim', worker, {})
  const date = '2025-10-06'
  await call('/assistant-worker/result', worker, answer(job, [{ ...item, date }, { ...climb, date }]))
  await call('/workouts', actor, { workout_date: date, body_part_id: 1, details: [{ exercise_id: 1, weight: 20 }] }, 201)
  const result = await call('/assistant/confirm', actor, { id: draft.id })
  assert.equal(result.created.length, 1)
  assert.equal(result.skipped, 1)
  const rows = await call('/workouts?month=2025-10&date=' + date, actor)
  assert.equal(rows.length, 2)
  assert.equal(Number(rows[0].details[0].weight), 20)
})
test('第二个分类的动作在预览后失效，整批回滚并可在修复后重试', async () => {
  const date = '2025-10-07'
  const draft = await call('/assistant/messages', actor, newMessage)
  const job = await call('/assistant-worker/claim', worker, {})
  await call('/assistant-worker/result', worker, answer(job, [{ ...item, date }, { ...climb, date }]))
  const preview = await call('/assistant/draft', actor)
  const [first, second] = preview.groups
  const id = second.details[0].exerciseId
  const list = () => call('/workouts?month=2025-10&date=' + date, actor)
  // 仅在隔离测试库中模拟动作被调到错误分类的情况。
  await db.execute('UPDATE exercises SET body_part_id=? WHERE id=?', [first.partId, id])
  try {
    await call('/assistant/confirm', actor, { id: draft.id }, 400)
    assert.deepEqual(await list(), [])
    assert.deepEqual((await call('/assistant/draft', actor)).status, 'ready')
  } finally {
    await db.execute('UPDATE exercises SET body_part_id=? WHERE id=?', [second.partId, id])
  }
  const result = await call('/assistant/confirm', actor, { id: draft.id })
  assert.equal(result.created.length, 2)
  assert.equal((await list()).length, 2)
})
