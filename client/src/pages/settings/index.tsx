import { useRef, useState } from 'react'
import { View, Text, Image, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { notifyFailure, put } from '../../utils/request'
import { activeUser, avatarFor, goToLogin, UserInfo } from '../../utils/session'
import './index.scss'

// 微信头像选择器返回临时路径。只在本机按账号保存，绝不将临时路径提交到后端。
async function storeAvatar(id: number, tempFilePath: string) {
  const key = 'avatar-' + id
  const previous = Taro.getStorageSync<string>(key)
  const result = await Taro.saveFile({ tempFilePath })
  if (!('savedFilePath' in result) || !result.savedFilePath) throw new Error('头像未保存')
  const { savedFilePath } = result
  try {
    Taro.setStorageSync(key, savedFilePath)
  } catch (error) {
    await Taro.removeSavedFile({ filePath: savedFilePath }).catch(() => undefined)
    throw error
  }
  if (previous && previous !== savedFilePath) {
    await Taro.removeSavedFile({ filePath: previous }).catch(() => undefined)
  }
}

export default function SettingsPage() {
  const [user] = useState(activeUser)
  const [nickname, setNickname] = useState(user?.nickname || '')
  const [avatarUrl, setAvatarUrl] = useState(() => user ? avatarFor(user) : '')
  const [chosen, setChosen] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  if (!user) return <View className='query-state' onClick={goToLogin}>请先登录</View>

  const handleSave = async () => {
    if (busy.current) return
    const name = nickname.trim()
    if (!name) return Taro.showToast({ title: '昵称不能为空', icon: 'none' })
    if (user.id !== activeUser()?.id) return goToLogin()
    busy.current = true
    setSaving(true)
    try {
      if (name !== user.nickname) {
        const { data } = await put<UserInfo>('/user/profile', { nickname: name })
        Taro.setStorageSync('user', data)
      }
      if (chosen) {
        await storeAvatar(user.id, chosen).catch(() => {
          throw new Error('头像未保存到本机，请检查存储空间后重新选择')
        })
      }
      await Taro.navigateBack()
      Taro.showToast({ title: '保存成功', icon: 'success' })
    } catch (error) {
      busy.current = false
      setSaving(false)
      notifyFailure(error)
    }
  }

  return (
    <View className='settings-page'>
      <View className='avatar-section'>
        <Text className='section-label'>头像</Text>
        <Button className='avatar-row' openType='chooseAvatar' disabled={saving}
          onChooseAvatar={event => {
            const value = event.detail.avatarUrl
            if (value) setChosen(value)
          }}>
          {chosen || avatarUrl
            ? <Image className='avatar-img' src={chosen || avatarUrl} mode='aspectFill'
                onError={() => { setChosen(''); setAvatarUrl('') }} />
            : <View className='avatar-img avatar-default'>{Array.from(nickname || '健')[0]}</View>}
          <Text className='choose-label'>更换头像</Text>
          <Chevron />
        </Button>
        <Text className='avatar-note'>头像仅保存在当前设备，不上传至服务器。</Text>
      </View>
      <View className='nickname-section'>
        <Text className='section-label'>昵称</Text>
        <Input className='nickname-input' type='nickname' value={nickname} disabled={saving}
          placeholder='请输入昵称' maxlength={50}
          onInput={e => setNickname(e.detail.value)}
          onBlur={e => setNickname(e.detail.value)}
        />
      </View>
      <View className='save-section'>
        <View className={'save-btn' + (saving ? ' disabled' : '')} onClick={handleSave}>
          <Text>{saving ? '保存中…' : '保存'}</Text>
        </View>
      </View>
    </View>
  )
}
