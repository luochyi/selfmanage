import { createConnection, createServer } from 'node:net'
import { chmod } from 'node:fs/promises'
import { once } from 'node:events'

// 仅在用户私有目录下使用本地套接字。控制面只能查看状态或停止进程。
export function control(path, command) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(path, () => socket.write(command))
    let text = ''
    socket.setTimeout(2000, () => socket.destroy(new Error('本机控制超时')))
    socket.setEncoding('utf8')
    socket.on('data', value => { text += value })
    socket.on('error', reject)
    socket.on('end', () => resolve(text))
  })
}

export async function listen(path, status, stop) {
  const server = createServer(socket => {
    socket.on('error', () => {})
    socket.setTimeout(2000, () => socket.destroy())
    socket.once('data', value => {
      if (value.toString() === 'stop') {
        socket.end('正在停止')
        stop()
      } else socket.end(status())
    })
  })
  server.listen(path)
  await once(server, 'listening')
  await chmod(path, 0o600)
  return server
}
