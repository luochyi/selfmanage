// 只有本地开发构建才使用回环地址，其他构建一律走正式 HTTPS。
export default {
  baseUrl: process.env.NODE_ENV === 'development'
    ? 'http://localhost:3000/api'
    : 'https://www.pdstudios.me/api',
}
