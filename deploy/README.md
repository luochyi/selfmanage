# 阿里云 + 宝塔面板部署指南

## 前置要求

- 阿里云 ECS 服务器（推荐 2核4G）
- 宝塔面板已安装
- 域名已备案（微信小程序要求 HTTPS）

## 一、服务器环境配置

### 1. 宝塔面板安装软件

登录宝塔面板，在 **软件商店** 中安装：
- Node.js 项目管理器（PM2）
- MySQL 8.0
- Nginx（最新版）
- Docker（可选）

### 2. 创建数据库

宝塔 → **数据库** → **添加数据库**：
- 数据库名：`fitness_tracker`
- 用户名使用独立业务账号 `fitness`
- 密码由密码管理器生成，保存在私有配置中
- 备注：健身记录数据库

### 3. 导入数据表

宝塔 → **数据库** → 点击 `fitness_tracker` → **导入** → 上传 `init.sql` 文件

## 二、部署后端服务

### 方案A：PM2 部署（推荐，简单）

#### 1. 上传代码

宝塔 → **文件** → 进入 `/www/wwwroot/` → 创建文件夹 `fitness-server`

将代码放在 Web 静态目录之外，配置文件不能经 Nginx 下载。下文的项目路径仅为示例。

或者在终端执行：
```bash
cd /www/wwwroot/
git clone https://github.com/luochyi/selfmanage.git fitness-server
```

#### 2. 配置环境变量

从 [生产模板](.env.production.example) 复制一份到后端启动目录的 `.env`，已部署的实例请保留现有私有文件。由运行账号在服务器上填写配置，限制文件权限为 `600`。也可以直接通过进程管理器注入环境变量。

- 仅给后端业务账号授予该库需要的权限，禁止使用 MySQL 管理员账号运行后端。
- `JWT_SECRET` 使用独立生成的高强度随机密钥。轮换后旧会话将失效，用户需要重新登录。
- 从微信官方管理后台取得本小程序的 `WX_APPID` 和 `WX_SECRET`。微信密钥仅保存在后端。
- 任何曾经提交到仓库的真实凭证都应按已公开处理。先在源系统轮换，再更新运行配置。仅删除仓库文件无法撤销旧凭证。

#### 3. 安装依赖并构建

宝塔 → **终端**，执行：

```bash
cd /www/wwwroot/fitness-server/server

# 安装依赖
npm install

# 构建项目
npm run build
```

#### 4. 启动服务

```bash
# 安装 PM2
npm install -g pm2

# 启动服务
pm2 start dist/main.js --name fitness-server

# 查看状态
pm2 status

# 查看日志
pm2 logs fitness-server

# 设置开机自启
pm2 startup
pm2 save
```

### 方案B：Docker 部署（可选）

首次部署请按[容器模板](../.env.example)配置仓库根目录的私有 `.env`。设置两套不同的 MySQL 密码，业务账号为 `fitness`。已有数据卷不会因修改环境变量而自动轮换密码，升级前请确认业务账号及其权限，保留现有数据卷。MySQL 的宿主机端口仅绑定回环地址。

```bash
cd /www/wwwroot/fitness-server
docker compose config --quiet
docker compose up -d
docker compose ps
```

## 三、配置 Nginx 反向代理

### 1. 添加站点

宝塔 → **网站** → **添加站点**：
- 域名：`your-domain.com`（你的域名）
- 根目录：`/www/wwwroot/fitness-server/client/dist`（前端构建产物）
- PHP 版本：选择 **纯静态**

### 2. 配置反向代理

点击站点名称 → **设置** → **反向代理** → **添加反向代理**：

- 代理名称：`api`
- 目标 URL：`http://127.0.0.1:3000`
- 发送域名：`$host`

或者手动编辑 Nginx 配置：

```nginx
# 反向代理 API
location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 60s;
    proxy_send_timeout 60s;
    proxy_read_timeout 60s;
}
```

## 四、配置 HTTPS

### 1. 申请 SSL 证书

宝塔 → **网站** → 点击站点名称 → **SSL**：
- 选择 **Let's Encrypt**
- 勾选域名
- 点击 **申请**

### 2. 强制 HTTPS

在 SSL 设置中，开启 **强制 HTTPS**

## 五、更新前端配置

### 1. 修改 API 地址

编辑 `client/src/config/index.ts`，将 production 的 baseUrl 改为你的域名：

```typescript
production: {
  baseUrl: 'https://your-domain.com/api',
},
```

### 2. 构建前端

```bash
cd /www/wwwroot/fitness-server/client

# 安装依赖
npm install

# 构建小程序
npx taro build --type weapp
```

### 3. 上传到微信开发者工具

将 `client/dist` 目录导入微信开发者工具

## 六、微信小程序配置

### 1. 配置合法域名

登录 [微信公众平台](https://mp.weixin.qq.com/)：
- 开发 → 开发管理 → 开发设置 → 服务器域名
- request 合法域名添加：`https://your-domain.com`

### 2. 测试登录

使用正式微信登录验证本人账号和数据。生产环境的开发登录入口应返回 404。

## 常见问题

### 1. 数据库连接失败
检查 `.env` 中的数据库配置是否正确

核对监听进程和 PM2 服务名，确认是否重复启动，避免误停其他服务。

### 3. PM2 服务崩溃
```bash
# 查看错误日志
pm2 logs fitness-server

# 重启服务
pm2 restart fitness-server
```

### 4. Nginx 502 错误
确认后端服务已启动：
```bash
pm2 status
curl http://localhost:3000/api/body-parts
```

## 服务器安全建议

1. 修改宝塔面板默认端口
2. 设置强密码
3. 开启防火墙，只开放必要端口（80, 443, 22）
4. 定期备份数据库
