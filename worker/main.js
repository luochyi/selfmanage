import { createHash, randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdir, lstat, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as pause } from 'node:timers/promises'
import { control, listen } from './control.js'
import { processNext, base } from './bridge.js'
import { parse } from './codex.js'

const root = join(homedir(), 'Library', 'Application Support', 'Selfmanage')
const socket = join(root, 'ai.sock')
const cmd = process.argv[2] || 'start'
const noWorker = '训练助手未启动'
process.umask(0o077)

async function keychain(pair) {
  const { AsyncEntry } = await import('@napi-rs/keyring')
  const entry = new AsyncEntry('me.pdstudios.selfmanage.codex', 'training-worker')
  let key = await entry.getPassword(AbortSignal.timeout(10000))
  if (!key && pair) {
    const candidate = randomBytes(32).toString('hex')
    await entry.setPassword(candidate)
    key = await entry.getPassword(AbortSignal.timeout(10000))
    if (candidate !== key) throw new Error()
  }
  if (!/^[a-f0-9]{64}$/.test(key || '')) throw new Error()
  return key
}

async function state(command = 'status') {
  try {
    return await control(socket, command)
  } catch (error) {
    if (error.code !== 'ENOENT' && error.code !== 'ECONNREFUSED') throw error
    if (error.code === 'ECONNREFUSED' && command === 'start') {
      const file = await lstat(socket)
      if (file.isSocket() && file.uid === process.getuid()) await unlink(socket)
    }
    return noWorker
  }
}

async function serve() {
  const key = await keychain(false)
  const abort = new AbortController()
  let status = '已启动，正在连接'
  const stop = () => abort.abort()
  const server = await listen(socket, () => status, stop)
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  let failures = 0
  try {
    while (!abort.signal.aborted) {
      try {
        const result = await processNext(base, key, async (input, options) => {
          status = '正在通过 Codex 解析'
          return parse(input, options)
        }, abort.signal)
        failures = 0
        status = result === 'failed' ? '上次解析失败，请检查 Codex 登录' : '在线，等待下一次训练'
      } catch (err) {
        if (abort.signal.aborted) break
        failures++
        status = err.message === '接口状态 403' ? '配对未生效，请检查服务配置' : '连接暂不可用，正在重连'
      }
      const ms = failures ? Math.min(60000, 2000 * 2 ** Math.min(failures, 5)) : 600
      await pause(ms, undefined, { signal: abort.signal }).catch(() => {})
    }
  } finally {
    server.close()
  }
}

async function main() {
  if (cmd === 'status' || cmd === 'stop') {
    console.log(await state(cmd))
    return
  }
  if (cmd === 'pair') {
    const key = await keychain(true)
    // 仅输出用于服务器验证的摘要。明文仅留在钥匙串及当前进程内存。
    console.log(createHash('sha256').update(key).digest('hex'))
    return
  }
  await mkdir(root, { recursive: true, mode: 0o700 })
  const info = await lstat(root)
  if (!info.isDirectory() || info.uid !== process.getuid() || (info.mode & 0o077)) throw new Error()
  if (cmd === 'serve') return serve()
  if (cmd !== 'start') throw new Error()
  const prior = await state('start')
  if (prior !== noWorker) return console.log(prior)
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'serve'], {
    cwd: import.meta.dirname, stdio: 'ignore', detached: true,
  })
  child.unref()
  for (let n = 0; n < 50; n++) {
    await pause(250)
    const current = await state()
    if (current !== noWorker) return console.log('训练助手' + current + '。可以关闭此窗口。')
    if (child.exitCode != null) break
  }
  throw new Error()
}

main().catch(() => {
  console.error('训练助手操作未完成，请检查 Node.js、钥匙串配对和本机目录权限。')
  process.exitCode = 1
})
