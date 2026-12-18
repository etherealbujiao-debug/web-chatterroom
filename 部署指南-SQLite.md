# 本地版：SQLite

安装 Node.js 24 后，解压 music-local.tar.gz，进入包含 package.json 的目录。Windows 可以双击 start-local.cmd。各平台都可以在终端运行：

```sh
npm ci
npm start
```

打开 [http://127.0.0.1:3000](http://127.0.0.1:3000)。从源码运行时也可以使用 npm run start:local。服务仅绑定本机。停止服务请在终端按 Ctrl+C。

## 账号与邮件

默认不依赖 MySQL 或邮箱，注册和找回密码时使用表单显示的测试码。该模式仅用于本机测试，不能对外提供服务。要测试真实邮件，将 .env.local.example 另存为 .env.local，取消 SMTP 行的注释并填写邮箱和 SMTP 授权码，重启。填写 SMTP 后不会再回显验证码，发送失败也不会降级。

## 数据和备份

首次启动自动创建 data.db 和 uploads/。账号、会话、留言和歌曲信息保存在 SQLite，音频与封面文件在 uploads/。在项目根目录放置同名音频和封面，重启后会成为所有本地用户可见的默认音乐。

备份前先停止所有使用该库的进程，再一同备份 data.db、存在的 data.db-wal 和 data.db-shm、uploads/ 和自备默认音乐。不要覆盖正在运行的数据库。旧 SQLite 用户可以沿用这些文件；首次使用新版需重新登录。

## 排错

- 端口占用：在 .env.local 里设置 PORT=3100，重启并打开终端打印的网址。
- 找不到 node:sqlite：检查 node -v，使用 Node.js 24。
- 页面无法连接：确认终端未关闭、地址包含 http:// 和端口，不要使用 file://。
- 没有默认音乐：发布包不含歌曲，可直接在播放器内上传。
- 首次使用及操作见 README.md。
