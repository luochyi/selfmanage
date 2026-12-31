export default defineAppConfig({
  lazyCodeLoading: 'requiredComponents',
  pages: [
    'pages/calendar/index',
    'pages/workout/index',
    'pages/assistant/index',
    'pages/detail/index',
    'pages/profile/index',
    'pages/stats/index',
    'pages/settings/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#ffffff',
    navigationBarTitleText: '健身记录',
    navigationBarTextStyle: 'black',
  },
  tabBar: {
    custom: true,
    color: '#68778b',
    selectedColor: '#4A90E2',
    backgroundColor: '#ffffff',
    list: [
      {
        pagePath: 'pages/calendar/index',
        text: '日历',
      },
      {
        pagePath: 'pages/profile/index',
        text: '我的',
      },
    ],
  },
})
