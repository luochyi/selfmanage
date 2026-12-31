import { useMemo, useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useDidShow } from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { QueryState } from '../../components/QueryState'
import { formatDate, formatMonth, shiftMonth } from '../../utils/dates'
import { goToLogin } from '../../utils/session'
import { useAssistantAccess, useTrainingData } from '../../utils/useQuery'
import './index.scss'

interface CalendarWorkout {
  id: number
  workout_date: string
  bodyPart: { name: string, color: string }
}

const weekDays = ['日', '一', '二', '三', '四', '五', '六']

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [selectedDate, setSelectedDate] = useState('')
  const [today, setToday] = useState(() => formatDate(new Date()))
  const month = formatMonth(currentDate)
  const assistant = useAssistantAccess()
  const { data, loading, error, retry, signedIn } = useTrainingData<CalendarWorkout[]>(
    '/workouts?month=' + month + '&view=calendar',
  )

  useDidShow(() => {
    setToday(formatDate(new Date()))
    const page = Taro.getCurrentInstance().page
    Taro.getTabBar<{ setSelected: (index: number) => void }>(page)?.setSelected?.(0)
  })

  const byDay = useMemo(() => {
    const days = new Map<string, CalendarWorkout[]>()
    for (const item of data || []) {
      const date = item.workout_date.slice(0, 10)
      if (!days.has(date)) days.set(date, [])
      days.get(date)!.push(item)
    }
    return days
  }, [data])

  const grid = useMemo(() => {
    const year = currentDate.getFullYear()
    const m = currentDate.getMonth()
    const start = new Date(year, m, 1).getDay()
    const count = new Date(year, m + 1, 0).getDate()
    return Array.from({ length: Math.ceil((start + count) / 7) * 7 }, (_, index) => {
      const date = new Date(year, m, index - start + 1)
      return { date: formatDate(date), day: date.getDate(), inMonth: date.getMonth() === m }
    })
  }, [currentDate])

  const changeMonth = (delta: number) => {
    setCurrentDate(previous => shiftMonth(previous, delta))
    setSelectedDate('')
  }

  const goToToday = () => {
    const now = new Date()
    setCurrentDate(now)
    setSelectedDate(formatDate(now))
  }

  const chosen = selectedDate || (today.startsWith(month) ? today : month + '-01')
  const selected = byDay.get(chosen) || []
  const openDay = (date: string, create = false) => {
    if (!signedIn) return goToLogin()
    if (loading || error) return
    const next = !create && byDay.has(date) ? 'detail' : 'workout'
    Taro.navigateTo({ url: '/pages/' + next + '/index?date=' + date })
  }

  return (
    <View className='calendar-page'>
      <View className='calendar-card'>
        <View className='month-nav'>
          <View className='nav-btn' onClick={() => changeMonth(-1)}><Chevron direction='left' color='#273b55' /></View>
          <Text className='month-title'>{currentDate.getFullYear()}年{currentDate.getMonth() + 1}月</Text>
          <View className='nav-btn' onClick={() => changeMonth(1)}><Chevron color='#273b55' /></View>
          <Text className='today-btn' onClick={goToToday}>今天</Text>
        </View>
        <View className='week-header'>
          {weekDays.map(day => <Text key={day}>{day}</Text>)}
        </View>
        <View className='calendar-grid'>
          {grid.map(({ date, day, inMonth }) => {
            const items = inMonth ? byDay.get(date) : undefined
            const active = date === chosen && inMonth
            return (
              <View key={date}
                className={'calendar-day' + (!inMonth ? ' outside' : '') + (active ? ' selected' : '') + (date === today ? ' today' : '')}
                onClick={() => {
                  if (!inMonth) return
                  if (active) openDay(date)
                  else setSelectedDate(date)
                }}
              >
                <Text className='day-number'>{day}</Text>
                {items && (
                  <View className='day-tag'>
                    <View className='tag-dot' style={{ backgroundColor: items[0].bodyPart.color }} />
                    <Text>{items[0].bodyPart.name}{items.length > 1 ? '+' + (items.length - 1) : ''}</Text>
                  </View>
                )}
              </View>
            )
          })}
        </View>
        {signedIn && data && (
          <View className='month-summary'>
            <Text>本月训练 <Text className='emphasis'>{byDay.size}</Text> 天，共 <Text className='emphasis'>{data.length}</Text> 次</Text>
            <View className='stats-link' onClick={() => Taro.navigateTo({ url: '/pages/stats/index?month=' + month })}>查看统计</View>
          </View>
        )}
      </View>

      {loading || error ? <QueryState error={error} retry={retry} /> : (
        <View className='day-card'>
          <View className='day-overview' onClick={() => openDay(chosen)}>
            <Text className='chosen-date'>{Number(chosen.slice(5, 7))}月{Number(chosen.slice(-2))}日{chosen === today ? ' · 今天' : ''}</Text>
            <Text className='day-summary'>{!signedIn ? '登录后可查看和记录训练' : selected.length ? selected.map(item => item.bodyPart.name).join('、') : '这一天还没有训练记录'}</Text>
          </View>
          {signedIn && selected.length > 0 && <Text className='detail-link' onClick={() => openDay(chosen)}>详情</Text>}
          <View className='record-btn' onClick={() => openDay(chosen, true)}>
            <Text>{signedIn ? '＋ 记训练' : '去登录'}</Text>
          </View>
        </View>
      )}
      {signedIn && assistant.state === 'enabled' && (
        <View className='assistant-entry' onClick={() => Taro.navigateTo({ url: '/pages/assistant/index' })}>
          <View className='entry-spark'><Text>✦</Text></View>
          <View className='entry-main'>
            <Text className='entry-title'>AI 记训练</Text>
            <Text className='entry-subtitle'>用一句话记录今天的运动</Text>
          </View>
          <Chevron color='#3369b5' />
        </View>
      )}
    </View>
  )
}
