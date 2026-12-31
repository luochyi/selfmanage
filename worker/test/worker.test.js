import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { randomBytes, randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'

const exercise = { date: '2025-02-01', part: '攀岩', exercise: '攀岩', seconds: 3600, weight: null, sets: null, reps: null }
const job = {
  id: randomUUID(), lease: randomUUID(), day: '2025-02-01',
  messages: ['今天攀岩一个小时'], catalog: [{ part: '攀岩', exercises: ['攀岩'] }],
}
const loadWorker = async () => {
  const mod = await import('../bridge.js').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e })
  assert.ok(mod?.processNext, '未实现单次领取和结构化回填')
  return mod
}

test('只把训练原文、日期、字典交给隔离会话，绝不发送凭证和任务票据', async t => {
  const { processNext } = await loadWorker()
  const token = randomBytes(32).toString('hex')
  const results = []
  let next = job
  const server = createServer(async (req, res) => {
    let raw = ''
    for await (const piece of req) raw += piece
    assert.equal(req.method, 'POST')
    assert.equal(req.headers.authorization, 'Bearer ' + token)
    assert.doesNotMatch(raw, new RegExp(token))
    res.setHeader('Content-Type', 'application/json')
    if (req.url === '/api/assistant-worker/claim') {
      if (next === 'redirect') { res.writeHead(307, { Location: '/refuse' }); return res.end() }
      return res.end(JSON.stringify({ code: 0, data: next }))
    }
    assert.equal(req.url, '/api/assistant-worker/result')
    results.push(JSON.parse(raw))
    res.end(JSON.stringify({ code: 0, data: null }))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server[Symbol.asyncDispose]())
  const endpoint = 'http://127.0.0.1:' + server.address().port + '/api'
  let observed
  await processNext(endpoint, token, async data => {
    observed = data
    return { items: [exercise], unresolved: [] }
  })
  assert.deepEqual(observed, { day: job.day, messages: job.messages, catalog: job.catalog })
  assert.deepEqual(results[0], { id: job.id, lease: job.lease, items: [exercise], unresolved: [] })
  await processNext(endpoint, token, async () => { throw new Error(token) })
  assert.deepEqual(results[1], { id: job.id, lease: job.lease, failed: true, items: [], unresolved: [] })
  next = null
  await processNext(endpoint, token, async () => assert.fail('空队列无需调用解析'))
  next = 'redirect'
  await assert.rejects(processNext(endpoint, token, async () => null))
  await assert.rejects(processNext('https://example.org/api', token, async () => null), /地址/)
  assert.equal(results.length, 2)
})

test('拒绝丧失隔离、请求工具、模型变更和非结构化输出', async () => {
  const mod = await import('../codex.js').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e })
  assert.ok(mod?.parse, '缺少 Codex 解析器')
  const run = mode => mod.parse({ day: job.day, messages: job.messages, catalog: job.catalog }, {
    command: process.execPath, args: [fileURLToPath(new URL('./fixture.mjs', import.meta.url)), mode],
  })
  for (const mode of ['unsafe', 'tool', 'wrong-model', 'invalid']) await assert.rejects(run(mode))
  assert.deepEqual(await run('valid'), { items: [exercise], unresolved: [] })
})

test('本机套接字阻止重复启动，退出时清理，不需要开放网络端口', async t => {
  const mod = await import('../control.js').catch(e => { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e })
  assert.ok(mod?.control, '缺少仅限本机的状态与停止控制')
  const temp = await mkdtemp(join(tmpdir(), 'sm-'))
  const path = join(temp, 'ai.sock')
  t.after(() => rm(temp, { recursive: true, force: true }))
  let stopped = false
  const server = await mod.listen(path, () => '在线', () => { stopped = true })
  try {
    assert.equal(await mod.control(path, 'status'), '在线')
    await assert.rejects(mod.listen(path, () => '', () => {}))
    await mod.control(path, 'stop')
    assert.equal(stopped, true)
  } finally { server.close() }
})

test('全新个人目录可查看未启动状态，无需访问钥匙串或线上服务', async t => {
  const home = await mkdtemp(join(tmpdir(), 'sm-'))
  t.after(() => rm(home, { recursive: true, force: true }))
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('../main.js', import.meta.url)), 'status'],
    { env: { HOME: home, PATH: process.env.PATH }, encoding: 'utf8', timeout: 5000 })
  assert.match(r.stdout, /未启动/)
  assert.equal(r.status, 0)
})
