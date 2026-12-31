import { Text, View } from '@tarojs/components'

export function QueryState({ error, retry }: { error?: string, retry: () => void }) {
  return (
    <View className='query-state'>
      <Text>{error || '正在加载…'}</Text>
      {error && <Text className='retry-link' onClick={retry}>重新加载</Text>}
    </View>
  )
}
