// 本地替代外部 Codex 进程，模拟协议，不发送网络请求。
import { createInterface } from 'node:readline'
const mode = process.argv[2]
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
