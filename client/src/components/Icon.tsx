import { View } from '@tarojs/components'

type IconProps = { direction?: 'left' | 'right', color?: string }

export function Chevron({ direction = 'right', color = '#8793a4' }: IconProps) {
  return <View className={'chevron chevron-' + direction} style={{ borderColor: color }} />
}
