import Taro from '@tarojs/taro'
import config from '../config'
import { clearSession, goToLogin } from './session'

interface ApiResponse<T> {
  code: number
  message: string
  data: T
  requestId?: string
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

export function reason(error: unknown) {
  return error instanceof Error ? error.message : '暂时无法完成操作，请重试'
}

export function notifyFailure(error: unknown) {
  Taro.showToast({ title: reason(error), icon: 'none', duration: 2600 })
}

async function request<T>(url: string, method: Method, data?: object): Promise<ApiResponse<T>> {
  const isLogin = url === '/auth/wx-login'
  const token = isLogin ? '' : Taro.getStorageSync<string>('token')
  const header: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) header.Authorization = 'Bearer ' + token

  const response = await Taro.request<ApiResponse<T>>({
    url: config.baseUrl + url,
    method,
    data,
    header,
    timeout: 12000,
  }).catch((error: { errMsg?: string }) => {
    throw new Error(error.errMsg?.includes('timeout') ? '请求超时，请重试' : '网络连接失败，请检查网络')
  })

  // 已切换账号时丢弃旧请求的结果，迟到的 401 不应清除新会话。
  if (!isLogin && token !== Taro.getStorageSync('token')) {
    throw new Error('登录状态已变更，请刷新')
  }
  const result = response.data
  if (response.statusCode === 401 && !isLogin) {
    clearSession()
    goToLogin()
    const message = result?.message || '请重新登录'
    Taro.showToast({ title: message, icon: 'none' })
    throw new Error(message)
  }
  if (response.statusCode < 200 || response.statusCode >= 300 || result?.code !== 0) {
    const fallback = response.statusCode >= 500 ? '服务暂时不可用，请稍后重试' : '响应内容异常，请刷新'
    const message = typeof result?.message === 'string' && result.message ? result.message : fallback
    throw new Error(result?.requestId && response.statusCode === 500 ? message + ' ' + result.requestId : message)
  }
  return result
}

export const get = <T>(url: string) => request<T>(url, 'GET')
export const post = <T = unknown>(url: string, data: object) => request<T>(url, 'POST', data)
export const put = <T = unknown>(url: string, data: object) => request<T>(url, 'PUT', data)
export const del = (url: string) => request<void>(url, 'DELETE')
