# NestJS 生产部署

小内存主机使用单进程 systemd 服务。沿用已验证的数据库、Nginx 和 HTTPS。新包在构建机生成，生产机无需安装 npm 开发依赖或启动编译器。

## 先保留恢复能力

1. 核对现有 MySQL 版本、数据目录、字符集、实际业务账号及开机启动方式。保留原数据目录和证书续期任务。不要卸载仍提供数据库或 HTTPS 的软件。
2. 用受限账号做一致性逻辑备份，禁止在参数、命令历史或日志中带密码。将备份放在站点之外的受限目录，核对校验和，在隔离的同版本数据库中试恢复并比较各表行数和有序数据。另存一份加密异机备份。
3. 保留上一版本、启动配置和反向代理配置。存量数据库不运行 `init.sql`。应用已关闭自动表结构同步。新增索引、变更表结构或升级数据库需另行验证并安排维护窗口。

## 准备发布包

在与目标匹配的 Linux 架构和 Node.js 24 环境中，从干净的检出目录运行。示例中的 `release` 必须是空目录。

```bash
cd server
npm ci --ignore-scripts
npm audit
npm run build
mkdir -p ../release/bin
cp package.json package-lock.json ../release/
cp -R dist ../release/
cd ../release
npm ci --omit=dev --ignore-scripts
npm audit --omit=dev
```

将经官方校验和验证的目标平台 Node.js 24 可执行文件和许可证放在包内的 `bin/node`、`bin/LICENSE`。只上传 `bin`、`dist`、运行依赖和包清单。校验传输前后的 SHA-256。不要打包私有配置、Git 历史、源映射、日志或数据库文件。将包解压到 `/opt/selfmanage/releases/<版本>`，目录和代码归 root 管理，服务账号只读，`bin/node` 必须可执行。

## 首次接入 systemd

- 创建无登录权限、无主目录的专用系统用户和组 `selfmanage`。将 `/opt/selfmanage/current` 指向已验证的发布目录。
- 在 root 专用目录 `/etc/selfmanage`（权限 0700）按[生产模板](.env.production.example)准备 `server.env`（root 所有，权限 0600）。现有私有配置不要被空模板覆盖。用独立业务账号和至少 32 字节随机签名密钥。仅服务端保存微信密钥。模板按 Node.js 的 env 文件格式读取，含特殊字符的值要正确引用。
- 将 [selfmanage.service](selfmanage.service) 安装至 `/etc/systemd/system/`。机密通过 systemd 的 `LoadCredential` 提供给本次进程。需要支持该指令与 `%d` 的 systemd。服务固定为生产模式并仅监听回环地址。默认连接池为 4，最多排队 32 个请求。示例限制为 1 核 CPU、224 MiB 内存高水位、320 MiB 内存上限。按实测的工作集与峰值调整。
- 可先复制为临时单元，仅将 `PORT` 改为另一个未用的回环端口，核验数据读取、未登录拒绝和开发登录关闭后停止临时单元。旧服务使用相同端口时，先确认并停止对应实例，再启动新服务。不要同时开启 PM2 和 systemd 托管同一服务。

```bash
systemd-analyze verify /etc/systemd/system/selfmanage.service
systemctl daemon-reload
systemctl start selfmanage
systemctl is-active selfmanage
curl -fsS http://127.0.0.1:3000/api/body-parts
systemctl show selfmanage -p NRestarts -p MemoryCurrent -p MemoryPeak
```

核对公网 HTTPS、微信登录和本人数据后执行 `systemctl enable selfmanage`。只停用已确认闲置且不管理其他应用的进程管理器，保留恢复清单。更新版本时重新校验包并原子切换 `current`，执行 `systemctl restart selfmanage`。失败时切回上一个验证过的版本，保留已轮换的新密钥，重新检查接口。数据库未改动时无需还原备份。

## 反向代理和配置轮换

保留现有 HTTPS 站点，只将业务流量转发至 `http://127.0.0.1:3000`。设置可信的客户端地址转发头，禁止缓存私有响应，避免访问日志记录查询串、认证头或请求体。站点根目录不得包含应用源码、凭证和备份。旧版小程序仍可能从查询串传递登录临时码，升级后优先使用 POST。不要在日志或工单中粘贴完整 URL。

更新数据库业务密码和微信密钥时，在对应平台与服务器私有配置同步更新。JWT 轮换会使已有会话失效。变更配置后重启服务并核验站点和微信登录，日志仅查看经脱敏的错误类型和请求编号。详见[发布检查清单](DEPLOY_STEPS.md)。

## Docker 可选方案

仅用于独立新环境。按[容器模板](../.env.example)在项目根目录配置私有文件，MySQL 管理和业务密码必须不同。容器内后端通过只读挂载的 Unix 套接字目录连接 MySQL 8.4。宿主机仅回环绑定。已有旧版数据卷请先核对兼容性，不能直接覆盖或用初始化脚本重建。

```bash
docker compose config --quiet
docker compose up -d
docker compose ps
```

## 微信小程序

在开发机的 `client` 目录安装锁定依赖并构建微信包。只导入 `client/dist`，确认 AppID、正式 HTTPS 请求域名、隐私声明及权限。使用微信开发者工具验证真机预览并上传，在微信公众平台的小程序版本管理中提审。审核通过后发布，最后用正式版验证登录与数据读取。
