import { useEffect, useRef, useState } from 'react'
import { View, Text, Input } from '@tarojs/components'
import Taro, { useRouter } from '@tarojs/taro'
import { Chevron } from '../../components/Icon'
import { QueryState } from '../../components/QueryState'
import { post, put, del, notifyFailure } from '../../utils/request'
import { useQuery } from '../../utils/useQuery'
import { activeUser, goToLogin } from '../../utils/session'
import { formatDate, localDay } from '../../utils/dates'
import './index.scss'

interface BodyPart {
  id: number
  name: string
}

interface Exercise {
  id: number
  name: string
}

interface WorkoutDetail {
  exercise_id: number
  exercise_name: string
  weight: string
  sets_count: string
  reps: string
}

interface SavedWorkout {
  id: number
  workout_date: string
  bodyPart: BodyPart
  note: string | null
  details: Array<{
    exercise: Exercise
    weight: string | null
    sets_count: number | null
    reps: number | null
  }>
}

function validateDetail(detail: WorkoutDetail) {
  if (!detail.exercise_id) return '请选择训练动作'
  if (detail.weight && !/^(?:\d{1,5}(?:\.\d?)?|\.\d)$/.test(detail.weight)) return '重量仅支持五位整数和一位小数'
  if (!/^\d{0,4}$/.test(detail.sets_count) || !/^\d{0,4}$/.test(detail.reps)) return '组数和次数请填写 0 到 9999 的整数'
}

export default function WorkoutPage() {
  const { id, date: initialDate } = useRouter().params
  const [owner] = useState(activeUser)
  const isEdit = id !== undefined
  const validId = Boolean(id && /^[1-9]\d{0,9}$/.test(id))
  const [date, setDate] = useState(() => formatDate(localDay(initialDate)))
  const [selectedBodyPart, setSelectedBodyPart] = useState<BodyPart | null>(null)
  const [workoutDetails, setWorkoutDetails] = useState<WorkoutDetail[]>([])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [loaded, setLoaded] = useState(!isEdit)
  const busy = useRef(false)
  const [showBodyPartPicker, setShowBodyPartPicker] = useState(false)
  const [showExercisePicker, setShowExercisePicker] = useState(false)
  const [exercisePickerIndex, setExercisePickerIndex] = useState(-1)
  const parts = useQuery<BodyPart[]>(owner ? '/body-parts' : null)
  const record = useQuery<SavedWorkout>(owner && validId ? '/workouts/' + id : null)
  const choices = useQuery<Exercise[]>(selectedBodyPart ? '/exercises?bodyPartId=' + selectedBodyPart.id : null)
  const bodyParts = parts.data || []
  const exercises = choices.data || []
  // 攀岩只选一次。旧版若填过具体数值或有多条明细，编辑时照常显示并保留。
  const saved = record.data?.bodyPart.id === selectedBodyPart?.id ? record.data?.details : undefined
  const simpleClimb = selectedBodyPart?.name === '攀岩' && (!saved?.length || (
    saved.length === 1 && saved[0].exercise.name === '攀岩' &&
    !Number(saved[0].weight) && !saved[0].sets_count && !saved[0].reps
  ))
  const climb = simpleClimb ? exercises.find(item => item.name === '攀岩') : undefined

  useEffect(() => {
    if (!record.data) return
    const workout = record.data
    setDate(workout.workout_date.slice(0, 10))
    setSelectedBodyPart(workout.bodyPart)
    setWorkoutDetails(workout.details.map(d => ({
      exercise_id: d.exercise.id,
      exercise_name: d.exercise.name,
      weight: String(d.weight ?? ''),
      sets_count: String(d.sets_count ?? ''),
      reps: String(d.reps ?? ''),
    })))
    setNote(workout.note || '')
    setLoaded(true)
  }, [record.data])

  if (!owner) return <View className='query-state' onClick={goToLogin}>登录后记录训练</View>
  if (isEdit && !validId) return <View className='query-state'>记录编号无效，请从日历重新进入</View>
  if (parts.error || parts.loading) return <QueryState error={parts.error} retry={parts.retry} />
  if (!loaded || record.error) return <QueryState error={record.error} retry={record.retry} />

  const handleBodyPartSelect = async (part: BodyPart) => {
    setShowBodyPartPicker(false)
    if (selectedBodyPart?.id === part.id) return
    if (workoutDetails.length) {
      const answer = await Taro.showModal({ title: '更换训练部位', content: '更换后会清空当前的动作明细。确定更换吗？' })
      if (!answer.confirm) return
    }
    setSelectedBodyPart(part)
    setWorkoutDetails([])
  }

  const openExercisePicker = (index: number) => {
    if (choices.error) return choices.retry()
    if (choices.loading) return
    if (!exercises.length) return Taro.showToast({ title: '此部位暂无动作，请更换部位', icon: 'none' })
    setExercisePickerIndex(index)
    setShowExercisePicker(true)
  }

  const handleExerciseSelect = (exercise: Exercise) => {
    const fields = { exercise_id: exercise.id, exercise_name: exercise.name }
    setWorkoutDetails(previous => exercisePickerIndex === -1
      ? [...previous, { ...fields, weight: '', sets_count: '', reps: '' }]
      : previous.map((value, i) => i === exercisePickerIndex ? { ...value, ...fields } : value))
    setShowExercisePicker(false)
  }

  const handleAddExercise = () => {
    if (!selectedBodyPart) return setShowBodyPartPicker(true)
    if (workoutDetails.length >= 100) return Taro.showToast({ title: '每次最多 100 条动作', icon: 'none' })
    openExercisePicker(-1)
  }

  const handleRemoveExercise = (index: number) => {
    setWorkoutDetails(previous => previous.filter((_, i) => i !== index))
  }

  // 输入时保留小数点等中间状态，仅在提交时校验并转为数值。
  const handleDetailChange = (index: number, field: 'weight' | 'sets_count' | 'reps', value: string) => {
    setWorkoutDetails(previous => previous.map((item, i) => i === index ? { ...item, [field]: value } : item))
  }

  const submit = async (remove: boolean) => {
    if (busy.current) return
    if (owner.id !== activeUser()?.id) return goToLogin()
    busy.current = true
    let complete = false
    try {
      if (remove) {
        if (!validId) return
        const answer = await Taro.showModal({
          title: '删除这次训练？',
          content: '删除后无法恢复这次训练的动作和备注。',
          confirmText: '删除',
          confirmColor: '#c13535',
        })
        if (!answer.confirm) return
        setSaving(true)
        await del('/workouts/' + id)
      } else {
        if (!selectedBodyPart) throw new Error('请选择训练部位')
        if (simpleClimb && !climb) throw new Error(choices.loading ? '攀岩选项加载中，请稍候' : '未能加载攀岩选项，请重试')
        if (!climb && !workoutDetails.length) throw new Error('请添加至少一个动作')
        for (const item of workoutDetails) {
          const problem = validateDetail(item)
          if (problem) throw new Error(problem)
        }
        const data = {
          workout_date: date,
          body_part_id: selectedBodyPart.id,
          note,
          details: climb ? [{ exercise_id: climb.id, sort_order: 0 }] : workoutDetails.map((item, sort_order) => ({
            exercise_id: item.exercise_id,
            weight: Number(item.weight),
            sets_count: Number(item.sets_count),
            reps: Number(item.reps),
            sort_order,
          })),
        }
        setSaving(true)
        if (isEdit) await put('/workouts/' + id, data)
        else await post('/workouts', data)
      }
      complete = true
      await Taro.navigateBack().catch(() => Taro.switchTab({ url: '/pages/calendar/index' }))
      Taro.showToast({ title: remove ? '删除成功' : '保存成功', icon: 'success' })
    } catch (error) {
      notifyFailure(error)
    } finally {
      if (!complete) {
        busy.current = false
        setSaving(false)
      }
    }
  }

  return (
    <View className={'workout-page' + (saving ? ' is-saving' : '')}>
      {/* 头部信息 */}
      <View className="header">
        <Text className="date-text">{date}</Text>
        <Text className="title-text">{isEdit ? '编辑训练' : '新建训练'}</Text>
      </View>

      {/* 选择部位 */}
      <View className="section">
        <Text className="section-title">训练部位</Text>
        <View className="picker-btn" onClick={() => setShowBodyPartPicker(true)}>
          <Text>{selectedBodyPart ? selectedBodyPart.name : '请选择部位'}</Text>
          <Chevron />
        </View>
      </View>

      {/* 动作列表 */}
      {simpleClimb && !climb && (
        <QueryState error={choices.loading ? undefined : choices.error || '未能加载攀岩选项'} retry={choices.retry} />
      )}
      {!simpleClimb && <View className="section">
        <View className="section-header">
          <Text className="section-title">训练动作</Text>
          <View className="add-btn" onClick={handleAddExercise}>
            <Text>{choices.loading ? '加载中…' : '+ 添加动作'}</Text>
          </View>
        </View>

        {choices.error && <QueryState error={choices.error} retry={choices.retry} />}
        {workoutDetails.map((detail, index) => (
          <View key={index} className="exercise-card">
            <View className="exercise-header">
              <View className="exercise-name" onClick={() => openExercisePicker(index)}>
                <Text>{detail.exercise_name || '选择动作'}</Text>
                <Chevron />
              </View>
              <View className="delete-btn" onClick={() => handleRemoveExercise(index)}>
                <Text>×</Text>
              </View>
            </View>

            <View className="exercise-fields">
              <View className="field">
                <Text className="field-label">重量(kg)</Text>
                <Input
                  type="digit"
                  value={detail.weight}
                  maxlength={7}
                  placeholder="0"
                  onInput={(e) => handleDetailChange(index, 'weight', e.detail.value)}
                />
              </View>
              <View className="field">
                <Text className="field-label">组数</Text>
                <Input
                  type="number"
                  value={detail.sets_count}
                  maxlength={4}
                  placeholder="0"
                  onInput={(e) => handleDetailChange(index, 'sets_count', e.detail.value)}
                />
              </View>
              <View className="field">
                <Text className="field-label">次数</Text>
                <Input
                  type="number"
                  value={detail.reps}
                  maxlength={4}
                  placeholder="0"
                  onInput={(e) => handleDetailChange(index, 'reps', e.detail.value)}
                />
              </View>
            </View>
          </View>
        ))}
      </View>}

      {/* 备注 */}
      <View className="section">
        <Text className="section-title">备注</Text>
        <Input
          className="note-input"
          placeholder={simpleClimb ? '可选填攀岩时长，例如 60 分钟' : '添加备注…'}
          maxlength={2000}
          value={note}
          onInput={(e) => setNote(e.detail.value)}
        />
      </View>

      {/* 操作按钮 */}
      <View className="actions">
        {isEdit && (
          <View className="delete-action" onClick={() => submit(true)}>
            <Text>删除记录</Text>
          </View>
        )}
        <View className="save-btn" onClick={() => submit(false)}>
          <Text>{saving ? '处理中…' : '保存'}</Text>
        </View>
      </View>

      {/* 部位选择弹窗 */}
      {showBodyPartPicker && (
        <View>
          <View className="modal-mask" onClick={() => setShowBodyPartPicker(false)} />
          <View className="modal-content">
            <View className="modal-header">
              <Text className="modal-cancel" onClick={() => setShowBodyPartPicker(false)}>取消</Text>
              <Text className="modal-confirm">请选择部位</Text>
              <Text style={{ width: 60 }} />
            </View>
            <View className="modal-list">
              {bodyParts.map((part) => (
                <View
                  key={part.id}
                  className="modal-item"
                  onClick={() => handleBodyPartSelect(part)}
                >
                  <Text>{part.name}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* 动作选择弹窗 */}
      {showExercisePicker && (
        <View>
          <View className="modal-mask" onClick={() => setShowExercisePicker(false)} />
          <View className="modal-content">
            <View className="modal-header">
              <Text className="modal-cancel" onClick={() => setShowExercisePicker(false)}>取消</Text>
              <Text className="modal-confirm">请选择动作</Text>
              <Text style={{ width: 60 }} />
            </View>
            <View className="modal-list">
              {exercises.map((exercise) => (
                <View
                  key={exercise.id}
                  className="modal-item"
                  onClick={() => handleExerciseSelect(exercise)}
                >
                  <Text>{exercise.name}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}
    </View>
  )
}
