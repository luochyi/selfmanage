import { useEffect, useRef, useState } from 'react'
import { Text, Textarea, View } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { QueryState } from '../../components/QueryState'
import { get, post, reason } from '../../utils/request'
import { useAssistantAccess } from '../../utils/useQuery'
import './index.scss'

interface Detail {
  exercise: string
  weight: number | null
  sets: number | null
  reps: number | null
}

interface Draft {
  id: string
  messages: string[]
  status: 'queued' | 'working' | 'ready' | 'failed' | 'saving'
  online: boolean
  groups: { part: string, date: string, duplicate: boolean, details: Detail[], note: string }[]
  unresolved: string[]
}

function numbers(d: Detail) {
  return [
    d.weight != null ? d.weight + ' kg' : '',
    d.sets != null ? d.sets + ' 组' : '',
    d.reps != null ? d.reps + ' 次' : '',
  ].filter(Boolean).join(' · ')
}

function DraftCard({ draft }: { draft: Draft }) {
  if (draft.status !== 'ready') {
    const labels = {
      queued: draft.online ? '已收到，正在等待解析…' : '已排队。Mac 上的训练助手连接后会自动整理，可以先离开。',
      working: '正在整理动作、重量和组次…',
      saving: '正在保存…',
      failed: '这次没有解析成功。请检查 Mac 上的训练助手，或补充说明后再试。',
    }
    return <View className='ai-card ai-status'>{labels[draft.status]}</View>
  }
  return (
    <View className='ai-card'>
      <View className='ai-preview-title'>核对训练</View>
      {!draft.groups.length && <View className='ai-hint'>暂时没有可记录的动作，请补充实际完成的项目。</View>}
      {draft.groups.map(g => (
        <View key={g.date + g.part} className={'ai-group' + (g.duplicate ? ' ai-duplicate' : '')}>
          <View className='ai-row'>
            <Text className='ai-part'>{g.part}</Text>
            <Text className='ai-date'>{g.date}</Text>
          </View>
          {g.part !== '攀岩' && g.details.map((d, i) => (
            <View className='ai-row ai-item' key={i}>
              <Text>{d.exercise}</Text>
              <Text className='ai-values'>{numbers(d)}</Text>
            </View>
          ))}
          {!!g.note && <View className='ai-item'>{g.note}</View>}
          {g.duplicate && <View className='ai-warning'>当天已有该分类，将保留原记录并跳过</View>}
        </View>
      ))}
      {draft.unresolved.length > 0 && (
        <View className='ai-warning'>
          <View>以下内容不会保存，可发消息补充</View>
          {draft.unresolved.map((s, i) => <View key={i}>{s}</View>)}
        </View>
      )}
    </View>
  )
}

function Chat() {
  const [draft, setDraft] = useState<Draft | null>()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const serial = useRef(0)
  const lock = useRef(false)
  const current = useRef(true)
  const pending = draft?.groups.filter(g => !g.duplicate).length || 0
  const turnLimit = (draft?.messages.length || 0) >= 10
  const waiting = draft && ['queued', 'working', 'saving'].includes(draft.status)

  const refresh = async () => {
    if (lock.current || !current.current) return
    const ticket = ++serial.current
    try {
      const { data } = await get<Draft | null>('/assistant/draft')
      if (ticket !== serial.current) return
      setDraft(data)
      setError('')
    } catch (err) {
      if (ticket === serial.current) setError(reason(err))
    }
  }
  useEffect(() => {
    current.current = true
    void refresh()
    return () => { current.current = false; serial.current++ }
  }, [])
  useEffect(() => {
    if (!waiting || busy || error) return
    const timer = setTimeout(refresh, draft?.online ? 2500 : 6000)
    return () => clearTimeout(timer)
  }, [draft, busy, error])

  const update = async (action: 'send' | 'discard' | 'confirm') => {
    if (lock.current || draft === undefined || !current.current) return
    if (action === 'send' && (!text.trim() || turnLimit)) return
    if (action === 'confirm' && (!pending || draft?.status !== 'ready' || text.trim())) return
    lock.current = true
    setBusy(true)
    ++serial.current
    try {
      if (action === 'send') {
        const { data } = await post<Draft>('/assistant/messages', {
          text: text.trim(), ...(draft ? { previousId: draft.id } : {}),
        })
        if (!current.current) return
        setDraft(data)
        setText('')
      } else if (action === 'discard' && draft) {
        const answer = await Taro.showModal({ title: '清空本次对话？', content: '草稿和待处理的消息会一起清除，已保存的记录不受影响。' })
        if (!answer.confirm || !current.current) return
        await post('/assistant/discard', { id: draft.id })
        if (!current.current) return
        setDraft(null)
        setText('')
      } else if (action === 'confirm' && draft) {
        const { data } = await post<{ created: number[], skipped: number }>('/assistant/confirm', { id: draft.id })
        if (!current.current) return
        setDraft(null)
        const title = '已保存 ' + data.created.length + ' 条' + (data.skipped ? '，跳过 ' + data.skipped + ' 条已有记录' : '')
        Taro.showToast({ title, icon: 'none' })
        await Taro.navigateBack().catch(() => Taro.switchTab({ url: '/pages/calendar/index' }))
      }
    } catch (err) {
      if (current.current) setError(reason(err))
    } finally {
      lock.current = false
      if (current.current) setBusy(false)
    }
  }

  if (draft === undefined || error) return <QueryState error={error || undefined} retry={refresh} />
  return (
    <View className='ai-page'>
      <View className='ai-row ai-top'>
        <Text className='ai-label'>✦　AI 记训练</Text>
        {draft && <View className='ai-clear' onClick={() => update('discard')}>清空对话</View>}
      </View>
      {!draft && (
        <View className='ai-intro'>
          <View className='ai-title'>今天练了什么？</View>
          <View className='ai-lead'>把做完的运动一起发来，核对后再保存。</View>
          <View className='ai-sample' onClick={() => { if (!text) setText('卧推 50 公斤 3 组 6 次，高位下拉 40 公斤 3 组 8 次，攀岩 1 小时') }}>
            <View className='ai-example'>试试这样写</View>
            <Text>卧推 50 公斤 3 组 6 次，高位下拉 40 公斤 3 组 8 次，攀岩 1 小时</Text>
          </View>
        </View>
      )}
      {draft && (
        <View>
          {draft.messages.map((s, i) => <View key={i} className='ai-bubble'>{s}</View>)}
          <DraftCard draft={draft} />
        </View>
      )}
      <View className='ai-card ai-input'>
        {turnLimit ? <Text className='ai-hint'>已到 10 条消息，请核对保存或清空后重新记录。</Text> : (
          <Textarea
            className='ai-textarea' value={text} maxlength={600} disabled={busy} autoHeight
            cursorSpacing={24} placeholder={draft ? '补充或更正，例如卧推改成 45 公斤' : '输入今天完成的运动…'}
            onInput={e => setText(e.detail.value)}
          />
        )}
        <View className='ai-row'>
          <Text className='ai-count'>{text.length} / 600</Text>
          <View className={'ai-send' + (!text.trim() || busy || turnLimit ? ' muted' : '')}
            onClick={() => update('send')}>{busy ? '处理中…' : draft ? '发送更正' : '整理训练'}</View>
        </View>
      </View>
      {draft?.status === 'ready' && pending > 0 && (
        text.trim() ? <View className='ai-hint'>请先发送更正，或清除未发送的文字。</View> :
          <View className={'ai-save' + (busy ? ' muted' : '')} onClick={() => update('confirm')}>确认保存 {pending} 条</View>
      )}
      <View className='ai-footnote'>仅本人可用。发送的文字由你的 Mac 调用 Codex 解析，确认后才写入训练记录。未保存的草稿最多保留 24 小时，服务重启会清空。</View>
    </View>
  )
}

export default function AssistantPage() {
  const { state, refresh } = useAssistantAccess()
  if (state === 'denied') return <View className='query-state' onClick={() => Taro.switchTab({ url: '/pages/calendar/index' })}>返回日历</View>
  if (state !== 'enabled') return <QueryState error={state === 'error' ? '暂时无法连接，请重试' : undefined} retry={refresh} />
  return <Chat />
}
