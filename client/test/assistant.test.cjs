// 在内存 DOM 里驱动真实 React 页面，替代微信容器和 HTTP 请求。
const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync, existsSync } = require('node:fs')
const { resolve } = require('node:path')
const { compileFunction } = require('node:vm')
const ts = require('typescript')
const { JSDOM } = require('jsdom')
const dom = new JSDOM('<main></main>', { url: 'https://localhost/' })
global.window = dom.window
global.document = window.document
global.IS_REACT_ACT_ENVIRONMENT = true
const React = require('react')
const { act } = React
const root = require('react-dom/client').createRoot(document.querySelector('main'))
const load = file => {
  const path = resolve(__dirname, '../src/' + file)
  assert.ok(existsSync(path), '缺少页面 ' + file)
  const source = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const exports = {}
  compileFunction(source, ['exports', 'require'])(exports, id => {
    if (id.endsWith('.scss')) return {}
    if (id.startsWith('../../utils/') && !(id in mocks)) return load(id.slice(6) + '.ts')
    return mocks[id] || require(id)
  })
  return exports
}

let uid = 43, token = 'ordinary', grant = false, pending = null
let shown, hidden, writes, draft, back
const messages = ['卧推 50 千克三组六次，攀岩一个小时']
const group = {
  date: '2026-01-02', part: '攀岩', duplicate: false, note: '60 分钟',
  details: [{ exercise: '攀岩', weight: null, sets: null, reps: null, seconds: 3600 }],
}
const chat = { status: 'ready', messages, id: 'old', day: '2026-01-02', groups: [group], unresolved: [] }
const activeUser = () => token ? { id: uid, nickname: '同名账号' } : null
const api = {
  get: async path => {
    if (path === '/assistant/access') return pending || { data: { enabled: grant } }
    if (path === '/assistant/draft') return { data: draft }
    return { data: [] }
  },
  post: async (path, body) => {
    writes.push([path, body])
    if (path === '/assistant/messages') return { data: { ...chat, id: 'revised', messages: [...messages, body.text] } }
    return { data: { created: [12], skipped: 0 } }
  },
  reason: err => err.message, notifyFailure: err => { throw err },
}
const session = { activeUser, goToLogin: () => {} }
const mocks = {
  '@tarojs/taro': {
    default: {
      getCurrentInstance: () => ({}), getTabBar: () => null, getStorageSync: key => key === 'token' ? token : activeUser(),
      navigateTo: async () => {}, navigateBack: async () => { back = true }, switchTab: async () => {},
      showModal: async () => ({ confirm: true }), showToast: () => {},
    },
    useDidShow: fn => { React.useEffect(() => { shown.add(fn); fn(); return () => shown.delete(fn) }, []) },
    useDidHide: fn => { React.useEffect(() => { hidden.add(fn); return () => hidden.delete(fn) }, []) },
  },
  '@tarojs/components': {
    View: 'div', Text: 'span', ScrollView: 'section', Image: () => null,
    Textarea: props => React.createElement('textarea', { value: props.value, placeholder: props.placeholder,
      onChange: () => {}, onInput: e => props.onInput({ detail: { value: e.target.value } }) }),
  },
  '../../utils/session': session, './session': session, '../../utils/request': api, './request': api,
  '../../components/Icon': { Chevron: () => null }, '../../components/QueryState': { QueryState: () => '读取中' },
}
mocks['../../utils/useQuery'] = load('utils/useQuery.ts')
const text = () => document.body.textContent
async function render(name) {
  await act(async () => root.render(null))
  shown = new Set(); hidden = new Set(); writes = []; back = false
  const Component = load('pages/' + name + '/index.tsx').default
  await act(async () => root.render(React.createElement(Component)))
}
async function click(pattern) {
  const element = [...document.querySelectorAll('div,span,button')].reverse().find(el => pattern.test(el.textContent))
  assert.ok(element, '缺少操作 ' + pattern)
  await act(async () => { element.click() })
}
const hide = () => act(async () => { for (const fn of hidden) fn() })
const show = () => act(async () => { for (const fn of shown) fn() })
after(async () => { await act(async () => root.unmount()); dom.window.close() })

test('普通用户和未登录状态均无入口，切换到本人后才显示，切走立即消失', async () => {
  await render('calendar')
  assert.doesNotMatch(text(), /AI 记训练/)
  await hide()
  token = ''; await show()
  assert.doesNotMatch(text(), /AI 记训练/)
  await hide()
  uid = 42; token = 'owner'; grant = true; await show()
  assert.match(text(), /AI 记训练/)
  await hide()
  uid = 43; token = 'ordinary'; grant = false; await show()
  assert.doesNotMatch(text(), /AI 记训练/)
})

test('直接跳转和迟到的上一账号授权均不能显示对话框', async () => {
  draft = chat
  grant = false
  await render('assistant')
  assert.equal(document.querySelector('textarea'), null)
  assert.doesNotMatch(text(), /60 分钟/)
  let allow
  pending = new Promise(resolve => { allow = resolve })
  uid = 42; token = 'owner'
  await render('assistant')
  await hide()
  pending = null
  uid = 43; token = 'other'; await show()
  await act(async () => { allow({ data: { enabled: true } }) })
  assert.equal(document.querySelector('textarea'), null)
  assert.doesNotMatch(text(), /60 分钟/)
})
test('本人能更正草稿，只在明确确认后保存最新版本', async () => {
  grant = true; token = 'owner'; uid = 42; draft = chat
  await render('assistant')
  assert.match(text(), /60 分钟/)
  assert.deepEqual(writes, [])
  const input = document.querySelector('textarea')
  await act(async () => {
    input.value = '卧推改成45公斤'
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
  assert.doesNotMatch(text(), /确认保存/)
  await click(/^发送更正$/)
  assert.deepEqual(writes, [['/assistant/messages', { text: '卧推改成45公斤', previousId: 'old' }]])
  await click(/确认保存/)
  assert.deepEqual(writes[1], ['/assistant/confirm', { id: 'revised' }])
  assert.equal(back, true)
})
test('离线排队、空草稿和全重复草稿都没有确认按钮', async () => {
  grant = true; token = 'owner'; uid = 42
  for (const data of [null, { ...chat, status: 'queued', online: false, groups: [] },
    { ...chat, groups: [{ ...group, duplicate: true }] }]) {
    draft = data
    await render('assistant')
    assert.doesNotMatch(text(), /确认保存/)
    assert.ok(document.querySelector('textarea'))
    if (data?.status === 'queued') assert.match(text(), /Mac/)
    if (data?.status === 'ready') assert.match(text(), /已有/)
  }
})
