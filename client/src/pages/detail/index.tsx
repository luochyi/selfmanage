import { useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { useTrainingData } from '../../utils/useQuery'
import { formatDate, localDay, shiftDay } from '../../utils/dates'
import { QueryState } from '../../components/QueryState'
import { goToLogin } from '../../utils/session'
import './index.scss'

interface WorkoutDetail {
  id: number
  workout_date: string
  body_part_id: number
  note: string
  bodyPart: {
    id: number
    name: string
    color: string
  }
  details: {
    id: number
    exercise_id: number
    weight: number
    sets_count: number
    reps: number
    exercise: {
      id: number
      name: string
    }
  }[]
}

export default function DetailPage() {
  const router = useRouter()
  const [currentDate, setCurrentDate] = useState(() => formatDate(localDay(router.params.date)))
  const { data: workouts = [], loading, error, retry, signedIn } = useTrainingData<WorkoutDetail[]>(
    '/workouts?month=' + currentDate.slice(0, 7) + '&date=' + currentDate,
  )

  const changeDate = (delta: number) => {
    setCurrentDate(previous => formatDate(shiftDay(localDay(previous), delta)))
  }

  // 编辑训练
  const handleEdit = (workoutId: number) => {
    Taro.navigateTo({
      url: `/pages/workout/index?id=${workoutId}&date=${currentDate}`,
    })
  }

  // 新建训练
  const handleAdd = () => {
    Taro.navigateTo({
      url: `/pages/workout/index?date=${currentDate}`,
    })
  }

  return (
    <View className="detail-page">
      {/* 头部 */}
      <View className="header">
        <View className="nav-row">
          <View className="nav-btn" onClick={() => changeDate(-1)}>
            <Chevron direction='left' color='#fff' />
          </View>
          <View className="header-center">
            <Text className="date-text">{currentDate}</Text>
            <Text className="title-text">训练详情</Text>
          </View>
          <View className="nav-btn" onClick={() => changeDate(1)}>
            <Chevron color='#fff' />
          </View>
        </View>
      </View>

      {/* 训练记录列表 */}
      {!signedIn ? (
        <View className='query-state' onClick={goToLogin}>登录后查看训练记录</View>
      ) : loading || error ? (
        <QueryState error={error} retry={retry} />
      ) : workouts.length > 0 ? (
        <View className="workout-list">
          {workouts.map((workout) => (
            <View key={workout.id} className="workout-card">
              <View className="workout-header">
                <View
                  className="body-part-tag"
                  style={{ backgroundColor: workout.bodyPart.color + '30' }}
                >
                  <Text style={{ color: workout.bodyPart.color }}>
                    {workout.bodyPart.name}
                  </Text>
                </View>
                <View className="edit-btn" onClick={() => handleEdit(workout.id)}>
                  <Text>编辑</Text>
                </View>
              </View>

              <View className="exercise-list">
                {(workout.details || []).map((detail) => (
                  <View key={detail.id} className="exercise-item">
                    <Text className="exercise-name">{detail.exercise.name}</Text>
                    <View className="exercise-data">
                      {detail.weight > 0 && (
                        <Text className="data-item">{detail.weight}kg</Text>
                      )}
                      {detail.sets_count > 0 && (
                        <Text className="data-item">{detail.sets_count}组</Text>
                      )}
                      {detail.reps > 0 && (
                        <Text className="data-item">{detail.reps}次</Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>

              {workout.note && (
                <View className="note-section">
                  <Text className="note-text">备注 · {workout.note}</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      ) : (
        <View className="empty-state">
          <Text className="empty-text">当天没有训练记录</Text>
          <View className="add-btn" onClick={handleAdd}>
            <Text>添加训练</Text>
          </View>
        </View>
      )}

      {/* 底部添加按钮 */}
      {workouts.length > 0 && (
        <View className="add-bottom-btn" onClick={handleAdd}>
          <Text>+ 添加更多训练</Text>
        </View>
      )}
    </View>
  )
}
