import { useEffect, useState } from 'react'
import { useDidHide, useDidShow } from '@tarojs/taro'
import { activeUser } from './session'
import { get, reason } from './request'

interface Result<T> {
  path: string
  data?: T
  error?: string
}

export function useQuery<T>(path: string | null) {
  const [result, setResult] = useState<Result<T> | null>(null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let current = true
    setResult(null)
    if (path) {
      get<T>(path).then(({ data }) => {
        if (current) setResult({ path, data })
      }).catch(error => {
        if (current) setResult({ path, error: reason(error) })
      })
    }
    return () => { current = false }
  }, [path, revision])
  const latest = path && result?.path === path ? result : null
  return {
    data: latest?.data,
    error: latest?.error,
    loading: Boolean(path && !latest),
    retry: () => setRevision(n => n + 1),
  }
}

// 只有页面可见并且存在登录会话时才加载个人记录。返回页面后自动刷新。
export function useTrainingData<T>(path: string) {
  const [signedIn, setSignedIn] = useState(false)
  useDidShow(() => setSignedIn(Boolean(activeUser())))
  useDidHide(() => setSignedIn(false))
  return { ...useQuery<T>(signedIn ? path : null), signedIn }
}
