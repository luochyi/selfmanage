# 健身记录小程序

一个基于 Taro + NestJS 的健身记录微信小程序，帮助用户记录每日训练数据。

## 功能特性

- 📅 日历视图：直观查看每月训练记录
- 💪 训练记录：记录训练部位、动作、重量、组数、次数
- 👤 微信登录：每个用户独立数据，互不干扰
- 📱 移动端优化：专为手机端设计的交互体验
- [AI 记训练](worker/README.md) 默认关闭。仅指定的微信账号可以向个人 Mac 上的 Codex 发送训练描述，核对草稿后再保存。

## 技术栈

### 前端
- Taro 4 + React 18 + TypeScript
- 微信小程序按需注入组件
- SCSS 样式

### 后端
- NestJS 12 + TypeORM
- MySQL 8.4（新环境）
- JWT 认证
- Docker 容器化

## 项目结构

```
selfmanage/
├── worker/                    # 可选的 macOS 个人训练解析程序
├── client/                    # Taro 小程序前端
│   ├── src/
│   │   ├── pages/            # 页面组件
│   │   ├── components/       # 公共组件
│   │   └── utils/            # 请求、会话、数据加载和日期处理
│   ├── config/               # Taro 配置
│   └── package.json
│
├── server/                    # NestJS 后端
│   ├── src/
│   │   ├── entities/         # 数据库实体
│   │   ├── modules/          # 业务模块
│   │   │   ├── auth/         # 认证模块
│   │   │   ├── user/         # 用户模块
│   │   │   ├── workout/      # 训练模块
│   │   │   ├── exercise/     # 动作模块
│   │   │   └── body-part/    # 部位模块
│   │   └── guards/           # 认证守卫
│   └── package.json
│
├── docker-compose.yml        # Docker 编排
├── init.sql                  # 数据库初始化
└── README.md
```

## 快速开始

### 1. 环境准备

确保已安装：
- Node.js 22.15+，建议使用 Node.js 24
- npm，请保留各目录的锁文件
- Docker 和 Docker Compose（可选）
- 微信开发者工具

### 2. 准备数据库

Docker Compose 从仓库根目录的 `.env` 读取配置。首次使用请复制 `.env.example` 为 `.env`，分别设置独立的 MySQL 管理密码和业务密码。已有数据库需核对实际账号和权限，修改环境变量不会重置已有账号。

```bash
docker compose up -d mysql
# 在容器就绪后，将本机容器生成的公钥复制到后端目录
docker compose cp mysql:/var/lib/mysql/public_key.pem server/mysql-public.pem
```

### 3. 启动后端服务

```bash
cd server

# 使用锁文件安装后端依赖
npm ci --ignore-scripts

# 首次使用时创建本机配置，已有文件请保留
cp -n .env.example .env
# 编辑 .env，填写数据库业务密码和独立生成的 JWT 签名密钥
# 本机访问上述容器还需设置 DB_SERVER_PUBLIC_KEY_PATH=./mysql-public.pem

# 启动开发服务器
npm run start:dev
```

### 4. 启动前端小程序

```bash
cd client

# 使用锁文件安装依赖并检查类型
npm ci --ignore-scripts
npm run typecheck

# 调试本机服务
npm run dev:weapp
```

### 5. 微信开发者工具

1. 本地调试时，在微信开发者工具中导入 `client/dist`。开发构建请求本机服务，开发登录接口不会在客户端自动调用。
2. 准备发布时，停止开发监听，在 `client` 目录执行 `npm run typecheck && npm run build:weapp`。核对 [API 地址](client/src/config/index.ts) 与公众平台的 request 合法域名，正式包只访问 HTTPS。
3. 用对应小程序的 AppID 导入构建目录，开启域名校验和代码压缩，关闭源码映射上传。工具生成的本机配置由开发者管理，重新构建后需核对。不要将仓库根目录或服务端文件打入小程序。
4. 复测微信登录、日历、训练编辑、统计和个人资料。先检查「代码质量」，再上传、核对体验版、提交审核并在通过后发布。上传前留意是否会覆盖已有体验版。

头像由微信选择器提供，选中的图片只保存在当前设备。昵称更新会同步到后端。切换账号或签名密钥失效后请重新登录。

### 6. 依赖检查

分别在 `client` 和 `server` 下执行 `npm audit --omit=dev` 检查生产依赖，用 `npm audit` 检查完整开发依赖。Taro 脚手架的模板下载、解压与 H5 压缩依赖需要单独跟踪。请使用锁定版本构建当前仓库，避免从不可信来源拉取或解压模板。不要在生产服务器安装前端开发工具。

## 环境变量配置

| 场景 | 模板 | 运行时配置 |
| --- | --- | --- |
| 本地 NestJS | [开发模板](server/.env.example) | `server/.env` |
| systemd 生产部署 | [生产模板](deploy/.env.production.example) | `/etc/selfmanage/server.env`，仅 root 可读写 |
| Docker Compose | [容器模板](.env.example) | 仓库根目录的 `.env` 或 `--env-file` 指定的私有文件 |

只提交留空的示例。使用不同的随机密码和签名密钥，限制配置文件为仅运行账号可读写。禁止将密钥放在小程序、文档、命令参数、构建产物或 Git 中。服务端要求 `DB_PASSWORD` 和 `JWT_SECRET`，生产环境还要求 `WX_APPID` 与 `WX_SECRET`。开发登录仅在显式设置 `NODE_ENV=development` 时开放。

## API 接口

### 认证接口
- `POST /api/auth/wx-login` 通过 JSON 请求体的 `code` 登录，保持对已发布旧客户端的兼容

### 训练记录
- `GET /api/workouts?month=2026-06` - 获取月度训练数据
- `GET /api/workouts?month=2026-06&view=calendar` - 获取日历摘要
- `GET /api/workouts?month=2026-06&date=2026-06-01` - 获取指定日期的明细
- `GET /api/workouts/stats/weekly?date=2026-06-01` - 获取所在周统计
- `GET /api/workouts/stats/monthly?month=2026-06` - 获取所在月统计
- `GET /api/workouts/:id` - 获取训练详情
- `POST /api/workouts` - 创建训练记录
- `PUT /api/workouts/:id` - 更新训练记录
- `DELETE /api/workouts/:id` - 删除训练记录

### 基础数据
- `GET /api/body-parts` - 获取训练部位列表
- `GET /api/exercises?bodyPartId=1` - 获取动作列表

## 预置数据

### 训练部位
- 胸、背、腿、肩、手臂、核心、攀岩

### 常用动作
- **胸部**：卧推、上斜卧推、哑铃飞鸟、龙门架夹胸、俯卧撑
- **背部**：高位下拉、引体向上、杠铃划船、单边划船、后拉
- **腿部**：深蹲、腿举、腿弯举、腿屈伸、硬拉
- **肩部**：推举、侧平举、面拉、绕肩、前平举
- **手臂**：弯举、三头下压、锤式弯举、窄距卧推、颈后臂屈伸
- **核心**：卷腹、平板支撑、悬垂举腿、俄罗斯转体、死虫
- **攀岩** 只记录一次攀岩，时长可写入备注，无需填写重量、组数或次数。

存量库先备份并核验 `body_parts` 和 `exercises`，再在对应库中执行 [攀岩增量脚本](deploy/add-climbing.sql)。脚本按名称补齐缺失项，可重复执行。空库直接运行 `init.sql`。旧版客户端选择「攀岩」后，添加同名动作即可保存。

## 部署

### 独立服务

小内存主机可通过 [systemd 托管 NestJS](deploy/README.md)，复用原有数据库与 HTTPS。

### Docker 部署

填写仓库根目录 `.env` 中的全部配置后，在仓库根目录执行以下命令。

```bash
docker compose config --quiet
docker compose up -d
docker compose ps
```

### 生产环境配置

参见[部署指南](deploy/README.md)和[发布检查清单](deploy/DEPLOY_STEPS.md)。部署前应先轮换所有曾经公开的有效凭证。

## 开发说明

### 代码规范
- 遵循 TypeScript 严格模式
- 使用 ESLint 和 Prettier 格式化代码
- 组件采用函数式组件 + Hooks

### 提交规范
- feat: 新功能
- fix: 修复 bug
- docs: 文档更新
- style: 代码格式（不影响功能）
- refactor: 重构
- test: 测试相关
- chore: 构建/工具相关

## License

MIT
