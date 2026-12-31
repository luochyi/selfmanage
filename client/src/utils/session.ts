import Taro from '@tarojs/taro'

export interface UserInfo {
  id: number
  nickname: string
  avatar_url: string | null
}

export function activeUser(): UserInfo | null {
  const user = Taro.getStorageSync<UserInfo>('user')
  return Taro.getStorageSync('token') && user?.id ? user : null
}

export function saveSession(token: string, user: UserInfo) {
  if (!token || !user?.id) throw new Error('微信登录数据不完整，请重试')
  try {
    Taro.setStorageSync('user', user)
    Taro.setStorageSync('token', token)
  } catch {
    clearSession()
    throw new Error('本机存储空间不足，请清理后重新登录')
  }
}

export function clearSession() {
  Taro.removeStorageSync('token')
  Taro.removeStorageSync('user')
}

export function goToLogin() {
  return Taro.switchTab({ url: '/pages/profile/index' })
}

// 服务端历史资料里可能存有已失效的本地路径，只允许加载微信图片域名。
export function avatarFor(user: UserInfo) {
  const saved = Taro.getStorageSync<string>('avatar-' + user.id)
  if (saved && /^(?:wxfile:\/\/|https?:\/\/(?:usr|store)\/)/.test(saved)) return saved
  return user.avatar_url && /^https:\/\/(?:[a-z0-9-]+\.)*(?:qlogo\.cn|qpic\.cn)\//i.test(user.avatar_url)
    ? user.avatar_url
    : ''
}
