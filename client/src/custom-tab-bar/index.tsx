import { Component } from 'react'
import { View, Text, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

const tabs = [
  {
    text: '日历',
    pagePath: '/pages/calendar/index',
    icon: require('../assets/tab-calendar.png'),
    activeIcon: require('../assets/tab-calendar-active.png'),
  },
  {
    text: '我的',
    pagePath: '/pages/profile/index',
    icon: require('../assets/tab-profile.png'),
    activeIcon: require('../assets/tab-profile-active.png'),
  },
]

export default class CustomTabBar extends Component {
  state = {
    selected: 0,
  }

  setSelected(index: number) {
    this.setState({ selected: index })
  }

  switchTab = (index: number, url: string) => {
    const { selected } = this.state
    if (selected === index) return
    Taro.switchTab({ url }).catch(() => {
      Taro.showToast({ title: '暂时无法切换页面，请重试', icon: 'none' })
    })
  }

  render() {
    const { selected } = this.state

    return (
      <View className='custom-tab-bar'>
        {tabs.map((tab, index) => (
          <View
            key={index}
            className={`tab-item ${selected === index ? 'active' : ''}`}
            onClick={() => this.switchTab(index, tab.pagePath)}
          >
            <Image className='tab-icon' src={selected === index ? tab.activeIcon : tab.icon} mode='aspectFit' />
            <Text className='tab-text'>{tab.text}</Text>
          </View>
        ))}
      </View>
    )
  }
}
