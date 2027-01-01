// 本地替代外部 Codex 进程，模拟协议，不发送网络请求。
import { createInterface } from 'node:readline'
const mode = process.argv[2]
// 用真实子进程核对网络设置，避免将父进程的凭证或无关环境变量传给解析器。
if (['proxy', 'ipv6', 'direct'].includes(mode)) {
  if (process.env.SELFMANAGE_TEST_SECRET || process.env.ALL_PROXY) process.exit(6)
  if (mode === 'proxy' && process.env.HTTPS_PROXY !== 'http://127.0.0.1:9321') process.exit(7)
  if (mode === 'ipv6' && process.env.HTTPS_PROXY !== 'http://[::1]:9322') process.exit(8)
  if (mode === 'direct' && (process.env.HTTPS_PROXY || process.env.NO_PROXY)) process.exit(9)
  if (mode !== 'direct' && !process.env.NO_PROXY?.split(',').includes('.example.org')) process.exit(10)
}
const emit = obj => console.log(JSON.stringify(obj))
for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params } = JSON.parse(line)
  if (method === 'initialize') emit({ id, result: {} })
  if (method === 'account/read') emit({ id, result: { account: { type: 'chatgpt' } } })
  if (method === 'model/list') emit({ id, result: { data: [{ model: 'gpt-6.3-astra', supportedReasoningEfforts: [{ reasoningEffort: 'low' }] }] } })
  if (method === 'thread/start') {
    if (params.ephemeral !== true || !params.isolatedDynamicTools || params.environments?.length !== 0 ||
      params.dynamicTools?.length !== 0 || params.approvalPolicy !== 'never' || params.sandbox !== 'read-only') process.exit(4)
    emit({ id, result: { thread: { id: 'sample', ephemeral: true }, sandbox: { type: 'readOnly' },
      approvalPolicy: 'never', isolatedDynamicTools: mode !== 'unsafe', model: mode === 'wrong-model' ? 'other' : 'gpt-6.3-astra' } })
  }
  if (method === 'turn/start') {
    if (!params.outputSchema || !params.input[0].text.includes('今天攀岩一个小时')) process.exit(5)
    if (mode === 'tool') emit({ id: 22, method: 'item/commandExecution/requestApproval', params: {} })
    emit({ id, result: { turn: { id: 't' } } })
    const data = { items: [{ date: '2025-02-01', part: '攀岩', exercise: '攀岩', seconds: 3600, weight: null, sets: null, reps: null }], unresolved: [] }
    emit({ method: 'item/completed', params: { threadId: 'sample', turnId: 't', item: { type: 'agentMessage',
      phase: 'final_answer', text: mode === 'invalid' ? '无效' : JSON.stringify(data) } } })
    emit({ method: 'turn/completed', params: { threadId: 'sample', turn: { id: 't', status: 'completed' } } })
  }
}
