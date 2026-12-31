import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { QueryState } from '../../components/QueryState'
import { formatDate, formatMonth, localDay, shiftDay, shiftMonth } from '../../utils/dates'
import { goToLogin } from '../../utils/session'
import { useTrainingData } from '../../utils/useQuery'
import './index.scss'

interface Overview {
  totalWorkouts: number
  trainingDays: number
  totalSets: number
  bodyPartStats: Array<{ name: string, color: string, count: number }>
}

interface WeeklyStats extends Overview {
  dailyWorkouts: Array<{ date: string, count: number }>
}

interface MonthlyStats extends Overview {
  weeklyStats: Array<{ week: string, count: number }>
}

const weekDayNames = ['一', '二', '三', '四', '五', '六', '日']

function Report({ data }: { data: WeeklyStats | MonthlyStats }) {
  const weekly = 'dailyWorkouts' in data
  if (!data.totalWorkouts) {
    return (
      <View className='empty-state'>
        <Text className='empty-title'>{weekly ? '这一周' : '这个月'}还没有训练记录</Text>
        <Text className='empty-text'>在日历中选好日期，记下训练后就能看到统计。</Text>
        <View className='calendar-link' onClick={() => Taro.switchTab({ url: '/pages/calendar/index' })}>
          去日历
        </View>
      </View>
    )
  }

  const bars = weekly
    ? data.dailyWorkouts.map((day, i) => ({ label: weekDayNames[i], count: day.count }))
    : data.weeklyStats.map(week => ({ label: week.week, count: week.count }))
  const maximum = Math.max(...bars.map(bar => bar.count), 1)

  return (
    <View className='stats-content'>
      <View className='overview-card'>
        <View className='stat-item'>
          <Text className='stat-num'>{data.totalWorkouts}</Text>
          <Text className='stat-label'>训练次数</Text>
        </View>
        <View className='stat-divider' />
        <View className='stat-item'>
          <Text className='stat-num'>{data.trainingDays}</Text>
          <Text className='stat-label'>训练天数</Text>
        </View>
        <View className='stat-divider' />
        <View className='stat-item'>
          <Text className='stat-num'>{data.totalSets}</Text>
          <Text className='stat-label'>总组数</Text>
        </View>
      </View>

      <View className='chart-card'>
        <Text className='card-title'>{weekly ? '每日训练次数' : '每七天训练次数'}</Text>
        <View className='bar-chart'>
          {bars.map(({ label, count }) => (
            <View key={label} className='bar-col'>
              <View className='bar-wrapper'>
                {count > 0 && <Text className='bar-value'>{count}</Text>}
                <View className='bar' style={{
                  height: count > 0 ? Math.max((count / maximum) * 190, 24) + 'rpx' : '6rpx',
                  background: count > 0 ? '#357fd5' : '#e8edf3',
                }} />
              </View>
              <Text className={weekly ? 'bar-label' : 'bar-label-small'}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      {data.bodyPartStats.length > 0 && (
        <View className='chart-card'>
          <Text className='card-title'>肌群分布</Text>
          <View className='body-part-list'>
            {data.bodyPartStats.map(part => (
              <View key={part.name} className='body-part-item'>
                <View className='bp-left'>
                  <View className='bp-dot' style={{ background: part.color }} />
                  <Text className='bp-name'>{part.name}</Text>
                </View>
                <Text className='bp-count'>{part.count}次</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  )
}

export default function StatsPage() {
  const { month } = useRouter().params
  const [activeTab, setActiveTab] = useState<'week' | 'month'>(month ? 'month' : 'week')
  const [currentDate, setCurrentDate] = useState(() => month ? localDay(month + '-01') : new Date())
  const weekly = activeTab === 'week'
  const { data, loading, error, retry, signedIn } = useTrainingData<WeeklyStats | MonthlyStats>(
    weekly
      ? '/workouts/stats/weekly?date=' + formatDate(currentDate)
      : '/workouts/stats/monthly?month=' + formatMonth(currentDate),
  )
  const monday = shiftDay(currentDate, -((currentDate.getDay() + 6) % 7))
  const changeDate = (delta: number) => {
    setCurrentDate(previous => weekly ? shiftDay(previous, delta * 7) : shiftMonth(previous, delta))
  }

  return (
    <View className='stats-page'>
      <View className='tab-bar'>
        <View className={weekly ? 'tab active' : 'tab'} onClick={() => setActiveTab('week')}>按周</View>
        <View className={weekly ? 'tab' : 'tab active'} onClick={() => setActiveTab('month')}>按月</View>
      </View>
      <View className='date-nav'>
        <View className='nav-btn' onClick={() => changeDate(-1)}>
          <Chevron direction='left' color='#273b55' />
        </View>
        <Text className='date-text'>
          {weekly ? formatDate(monday) + ' ~ ' + formatDate(shiftDay(monday, 6))
            : currentDate.getFullYear() + '年' + (currentDate.getMonth() + 1) + '月'}
        </Text>
        <View className='nav-btn' onClick={() => changeDate(1)}>
          <Chevron color='#273b55' />
        </View>
      </View>
      {!signedIn ? (
        <View className='query-state' onClick={goToLogin}>登录后查看训练统计</View>
      ) : loading || error || !data ? (
        <QueryState error={error} retry={retry} />
      ) : (
        <Report data={data} />
      )}
    </View>
  )
}
