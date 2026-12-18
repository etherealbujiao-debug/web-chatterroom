# Web Chatterroom · 音乐播放器与聊天室

在浏览器里听歌、上传音乐、和同一站点的用户聊天。只在自己电脑上使用，请选 **Windows 本地版**；需要让朋友通过域名访问，请选 **服务器版**。

[![下载 Windows 本地版 ZIP](https://img.shields.io/badge/Windows_本地版-下载_ZIP-0969da?style=for-the-badge)](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.zip)
[![下载 Linux 服务器版 TAR.GZ](https://img.shields.io/badge/Linux_服务器版-下载_TAR.GZ-13795b?style=for-the-badge)](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-production.tar.gz)

| v1.0.0 直接下载 | 需要准备 | 安装说明 |
| --- | --- | --- |
| [Windows 本地版 ZIP](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.zip) | Node.js 24，内置 SQLite | [Windows 零基础安装](部署指南-SQLite.md#windows) |
| [macOS / Linux 本地版 TAR.GZ](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.tar.gz) | Node.js 24，内置 SQLite | [本地命令行启动](部署指南-SQLite.md#terminal) |
| [Linux 服务器版 TAR.GZ](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-production.tar.gz) | Node.js 24、MySQL、SMTP、域名和 HTTPS | [宝塔完整部署](部署指南.md#setup) |

[QQ 邮箱授权码](#qq-mail) · [数据库与备份](#backup) · [常见错误](#faq) · [从源码运行](#source) · [全部发行版](https://github.com/etherealbujiao-debug/web-chatterroom/releases)

安装包不含 Node.js、依赖、账号、私人音乐或真实配置。首次安装依赖需要联网。GitHub 的 **Code → Download ZIP** 是源码，不是上面的 Windows 安装包。

## Windows 快速开始

1. 在 [Node.js 官网](https://nodejs.org/zh-cn/download) 选择 **24.x、Windows、Windows Installer (.msi)**，按默认选项安装，保留 npm。
2. 下载本页的 Windows 本地版，右键 ZIP →「全部解压」。打开解压后的文件夹，双击 `start-local.cmd`，不要双击 HTML。
3. 等窗口显示 `local / SQLite` 和网址，再打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。使用期间不要关窗口。停止时按 `Ctrl+C`。
4. 点击「注册账号」。本地未配置 SMTP 时，测试验证码显示在页面上，不会发邮件。**不要把此模式开放到公网。**

服务器用户请直接按[宝塔部署指南](部署指南.md#setup)配置。正式版必须通过 HTTPS 访问，不能用纯 HTTP 地址代替。

## 第一次使用

- **账号**：用户名 3 至 16 位，密码 6 至 256 位。注册后自动登录，同一浏览器会话有效 3 天。重置密码需要用户名、绑定邮箱和新的找回验证码。
- **音乐**：新安装的曲库为空。点「添加音乐」可多选，单首上限 500 MiB。支持上传 FLAC、MP3、WAV、OGG、AAC、M4A、WMA，实际播放取决于浏览器解码能力。内嵌封面支持常见图片格式，超过 10 MiB 会跳过。
- **播放**：点击歌名播放，可拖动面板分隔条、点击进度条、调音量和切换模式。「下一首播放」会调整当前列表顺序；单曲循环或随机模式下不保证接着播该曲。用户只能删除自己上传的歌曲。
- **共享**：同一站点的登录用户都能看见留言和共享音乐。其他用户刷新即可看到新歌。聊天室按 Enter 或点「发送」，初次显示最近 100 条，约每 2 秒更新一次，数据库保留最近约 2000 条。

只上传有权分享的内容。项目根目录下的受支持音频在重启后会成为所有登录用户可见的默认歌曲，封面可使用同名 JPG 或 PNG。**不要把私人音频放在项目根目录。**

<a id="qq-mail"></a>
## QQ 邮箱授权码与验证码

以下步骤由网站管理员操作。注册用户只需提供收件地址，**不需要向网站提供自己的邮箱授权码**。

1. 在电脑浏览器登录[QQ 邮箱网页版](https://mail.qq.com/)，进入「设置」→「全部设置」→「账号与安全」或「账户」。不同版本菜单名称略有不同。
2. 找到「第三方服务」或「POP3/IMAP/SMTP 服务」，开启包含 **SMTP** 的服务，按提示完成手机或安全验证。已开启的账号可直接选择「生成授权码」或「管理授权码」。
3. 为本站生成一个单独的授权码，保存在密码管理器中。它不是 QQ 登录密码，也不是用户注册时收到的 6 位验证码。[授权码操作图解](https://consumer.huawei.com/cn/support/content/zh-cn16108643/)
4. **服务器版**编辑 `.env.production`，**本地版**按需编辑 `.env.local`。在原文件内修改对应项，保留已有数据库配置，不要重复添加同名变量。替换下面的邮箱和授权码占位值：

```dotenv
SMTP_HOST=smtp.qq.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=你的发件邮箱地址
SMTP_PASS="刚生成的邮箱授权码"
SMTP_FROM=
```

5. `SMTP_FROM` 留空会使用 `SMTP_USER`。587 端口使用 STARTTLS；改用 465 时要同时设 `SMTP_SECURE=true`。不需要改 `index.html`。
6. 本地按 `Ctrl+C` 停止后重开启动脚本。使用本指南的 PM2 部署时，执行 `pm2 restart music-player --update-env`。启动显示 `SMTP` 只代表配置已加载。请用另一收件地址在注册页实际收信、输入验证码并完成注册。
7. 验证码 10 分钟有效，同一邮箱 60 秒后可重发。每个码最多尝试 5 次，注册与找回密码不可混用。使用最新一次收到的对应验证码。服务重启后需重新获取。

正式版不会把验证码返回网页。不要把授权码、数据库密码或完整配置上传到 GitHub、Issue 或聊天记录。若已经泄露，立即撤销旧授权码、更换密码并更新配置。

<a id="backup"></a>
## 数据库与备份

| 内容 | 本地版 | 服务器版 |
| --- | --- | --- |
| 配置文件 | `.env.local`（可选） | `.env.production`（必填） |
| 账号、会话、留言、歌曲索引 | SQLite：`data.db` | MySQL：`users`、`sessions`、`messages`、`tracks` |
| 音频和封面 | 默认 `uploads/` 及自备默认歌曲 | 默认 `uploads/` 及自备默认歌曲 |
| 具体操作 | [本地备份与恢复](部署指南-SQLite.md#backup) | [MySQL 建库](部署指南.md#mysql) · [宝塔备份与恢复](部署指南.md#backup) |

**只备份数据库不能恢复歌曲文件。** 两版不会自动同步数据库，但在同一源码目录下默认共用上传目录和根目录音乐。请分目录安装；也可分别设置 `UPLOADS_DIR` 隔离上传目录。备份含私人数据，请加密并放在网站公开目录之外。

<a id="faq"></a>
## 常见错误

| 现象 | 先检查什么 |
| --- | --- |
| 双击窗口闪退，或找不到 node、npm | 先完整解压；在该文件夹打开 `cmd`，输入 `node -v`、`npm -v`，再运行 `start-local.cmd` 查看错误。 |
| 网页打不开或提示 `EADDRINUSE` | 检查终端网址，避免重复启动。端口占用可改 `PORT`，服务器还要同步修改代理。 |
| 安装时报 `ENOENT` 或 `Cannot find module` | 在同时包含 `package.json`、`package-lock.json` 的目录执行 `npm ci`。 |
| 页面显示验证码、邮箱没收到 | 查启动行是否为 `local / SQLite / 本地测试验证码`。正式部署应显示 `production / MySQL / SMTP`。 |
| 邮件失败、535 或超时 | 核对邮箱授权码、端口和加密方式，检查服务器出站网络及垃圾箱。 |
| 登录后反复跳回登录页 | 正式版必须通过同一 HTTPS 域名访问，允许浏览器使用 Cookie。 |
| 502 / 413 / 数据库拒绝连接 | 查 PM2 日志、反向代理、上传大小与数据库授权，见[服务器排错](部署指南.md#faq)。 |
| 曲库为空、音频不播放 | 先上传一首 MP3 测试，确认备份中有音频文件。支持上传不等于浏览器一定能解码。 |

更多：[Windows 排错](部署指南-SQLite.md#faq) · [服务器排错](部署指南.md#faq)

<a id="source"></a>
## 从 GitHub 源码运行

只适用于 Git 克隆或 Code → Download ZIP 得到的源码。打开包含 `package.json` 的项目根目录：

```sh
npm ci
npm run start:local
```

服务器部署先按[服务器指南](部署指南.md#setup)创建 `.env.production`，再执行 `npm run start:production`。**源码中的 `npm start` 默认启动本地模式**，除非外部设置了 `NODE_ENV=production`。发布包则已固定模式，两版都可用 `npm start`。

源码可用 `npm test` 跑隔离测试。执行 `npm run build` 需要系统 `tar`，在 `dist/` 生成两份 TAR.GZ；Windows 自带的 bsdtar 还会生成本地 ZIP。发布包只保留 `start` 脚本，不包含测试和打包工具。
