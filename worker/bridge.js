export const base = 'https://www.pdstudios.me/api'

async function post(endpoint, key, action, body, abort) {
  const timeout = AbortSignal.timeout(action === 'claim' ? 29000 : 10000)
  const res = await fetch(endpoint + '/assistant-worker/' + action, {
    method: 'POST', redirect: 'manual', headers: {
      Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json',
    },
    body: JSON.stringify(body), signal: abort ? AbortSignal.any([abort, timeout]) : timeout,
  })
  if (!res.ok) {
    await res.body?.cancel()
    throw new Error('接口状态 ' + res.status)
  }
  const result = await res.json()
  if (result?.code !== 0) throw new Error('服务器返回错误')
  return result.data
}

export async function processNext(endpoint, key, parse, signal) {
  if (endpoint !== base && !/^http:\/\/127\.0\.0\.1:\d{1,5}\/api$/.test(endpoint)) throw new Error('地址无效')
  const job = await post(endpoint, key, 'claim', { wait: true }, signal)
  if (!job) return 'idle'
  const { id, lease, day, messages, catalog } = job
  if (![id, lease].every(v => typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v)) ||
    !Array.isArray(messages) || messages.length > 10 || !messages.every(x => typeof x === 'string' && x.length <= 600) ||
    !Array.isArray(catalog) || catalog.length > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('无效任务')
  let output
  try {
    // 会话只能得到这份草稿的训练内容和公开动作名，不能接触微信登录态或任务凭证。
    const { items, unresolved } = await parse({ day, messages, catalog }, { signal })
    if (!Array.isArray(items) || !Array.isArray(unresolved)) throw new Error('无效结果')
    output = { id, lease, items, unresolved }
  } catch {
    output = { id, lease, failed: true, items: [], unresolved: [] }
  }
  try {
    await post(endpoint, key, 'result', output, signal)
  } catch (error) {
    if (error.message !== '接口状态 400' || output.failed) throw error
    await post(endpoint, key, 'result', { id, lease, failed: true, items: [], unresolved: [] }, signal)
    return 'failed'
  }
  return output.failed ? 'failed' : 'ready'
}
