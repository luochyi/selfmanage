import { useRef, useState } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { post, notifyFailure } from '../../utils/request'
import { activeUser, avatarFor, clearSession, saveSession, UserInfo } from '../../utils/session'
import './index.scss'

interface Login {
  token: string
  user: UserInfo
}

export default function ProfilePage() {
  const [user, setUser] = useState<UserInfo | null>(null)
  const [avatar, setAvatar] = useState('')
  const [loading, setLoading] = useState(false)
  const busy = useRef(false)
  const version = Taro.getAccountInfoSync?.().miniProgram?.version

  const showUser = (current: UserInfo | null) => {
    setUser(current)
    setAvatar(current ? avatarFor(current) : '')
  }

  useDidShow(() => {
    showUser(activeUser())
    const page = Taro.getCurrentInstance().page
    Taro.getTabBar<{ setSelected: (index: number) => void }>(page)?.setSelected?.(1)
  })

  const handleLogin = async () => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    try {
      const { code } = await Taro.login({ timeout: 10000 }).catch(() => {
        throw new Error('微信登录暂时不可用，请稍后重试')
      })
      if (!code) throw new Error('未获取到微信临时凭证，请重新登录')
      const { data } = await post<Login>('/auth/wx-login', { code })
      saveSession(data.token, data.user)
      showUser(data.user)
      Taro.showToast({ title: '登录成功', icon: 'success' })
    } catch (error) {
      notifyFailure(error)
    } finally {
      busy.current = false
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    const result = await Taro.showModal({ title: '退出登录', content: '下次使用微信登录后可继续查看训练记录。' })
    if (!result.confirm) return
    clearSession()
    showUser(null)
    Taro.showToast({ title: '已退出登录', icon: 'success' })
  }

  const settings = () => Taro.navigateTo({ url: '/pages/settings/index' })
  return (
    <View className='profile-page'>
      <View className='user-card'>
        {user ? (
          <View className='user-info' onClick={settings}>
            {avatar ? <Image className='avatar' src={avatar} mode='aspectFill' onError={() => setAvatar('')} />
              : <View className='avatar avatar-default'>{Array.from(user.nickname || '健')[0]}</View>}
            <View className='info-text'>
              <Text className='nickname'>{user.nickname || '健身用户'}</Text>
              <Text className='user-id'>编辑个人资料</Text>
            </View>
            <Chevron color='#fff' />
          </View>
        ) : (
          <View className='login-prompt'>
            <Text className='login-text'>使用微信登录，同步你的训练记录</Text>
            <View className='login-btn' onClick={handleLogin}>
              <Text>{loading ? '登录中…' : '微信登录'}</Text>
            </View>
          </View>
        )}
      </View>

      {user && (
        <View>
          <View className='menu-section'>
            <View className='menu-item' onClick={() => Taro.navigateTo({ url: '/pages/stats/index' })}>
              <Text className='menu-text'>训练统计</Text>
              <Chevron />
            </View>
            <View className='menu-item' onClick={settings}>
              <Text className='menu-text'>个人设置</Text>
              <Chevron />
            </View>
          </View>
          <View className='logout-section'>
            <View className='logout-btn' onClick={handleLogout}><Text>退出登录</Text></View>
          </View>
        </View>
      )}

      <View className='version-info'>
        <Text>健身记录{version ? ' v' + version : ''}</Text>
      </View>
    </View>
  )
}
