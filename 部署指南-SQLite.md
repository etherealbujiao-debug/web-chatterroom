# 本地版安装指南

[返回使用说明](README.md) · [Windows ZIP 下载](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.zip) · [macOS / Linux 下载](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.tar.gz)

适合在自己的电脑上听歌、试用注册和聊天。无需安装 MySQL、宝塔或配置邮箱。服务只监听本机。要让朋友用自己的设备访问，请使用[服务器版](部署指南.md#setup)，不要把本地测试验证码暴露到公网。

<a id="windows"></a>
## 1. Windows 从零安装

### 安装 Node.js

1. 打开 [Node.js 官网](https://nodejs.org/zh-cn/download)，选择 **24.x**、Windows、**Windows Installer (.msi)**。大多数普通电脑选 x64；如果「设置 → 系统 → 系统信息 → 系统类型」显示 ARM，则选 ARM64。
2. 双击下载的安装程序，按默认设置安装，保留 npm 和添加到 PATH 的选项。完成后关闭旧的命令窗口。
3. 按 `Win+R`，输入 `cmd`，回车。下面两行分别输入，每行输完按一次回车：

```bat
node -v
npm -v
```

第一行显示 `v24.x.x`，第二行有版本号就可以继续。只需安装一次。

### 下载与解压

1. 点击[下载本地版 ZIP](https://github.com/etherealbujiao-debug/web-chatterroom/releases/download/v1.0.0/music-local.zip)，在「下载」中找到 `music-local.zip`。不要点 GitHub 自动生成的 `Source code (zip)`。
2. 右键 ZIP，选「全部解压」或「解压缩全部」，选择自己有写入权限的空文件夹，例如「文档」下的 `MusicPlayer`。**不要在压缩包预览窗口中启动。**
3. 进入解压好的文件夹，应同时看到 `start-local.cmd`、`server.js`、`package.json` 和 `package-lock.json`。如果看不到扩展名，在资源管理器的「查看」中勾选「文件扩展名」。
4. 双击 `start-local.cmd`。首次启动会联网安装依赖，请等到窗口打印类似以下两行：

```text
local / SQLite / 本地测试验证码
http://127.0.0.1:3000
```

5. 保持该窗口打开，在浏览器访问 [http://127.0.0.1:3000](http://127.0.0.1:3000)。脚本不会自动打开网页。不要用双击 `index.html` 的方式访问。

### 第一次试用和下次启动

1. 点击「注册账号」，填用户名、密码、确认密码和格式正确的邮箱。未配邮箱时，点击「发送验证码」会在页面显示测试码，用这个码完成注册即可。只使用测试密码。
2. 注册成功后自动进入播放器。点「添加音乐」，选一首本机 MP3 或 FLAC，等待上传完成后点击歌名。歌曲会复制进本地上传目录，注意磁盘空间。
3. 试聊天时，在另一个浏览器或无痕窗口中打开**同一个网址**，注册另一个账号。发送一条消息，等待约 2 秒检查对方窗口。
4. 停止：在黑色命令窗口按 `Ctrl+C`，若询问是否终止批处理，输入 `Y` 再回车。关闭网页不会停止服务。
5. 下次双击同一个 `start-local.cmd`，用相同浏览器打开同一地址。已注册的账号和上传记录会保留，不必重新解压。

<a id="terminal"></a>
## 2. 命令行启动

Windows 不方便双击时，在解压文件夹顶部地址栏输入 `cmd` 并回车。在打开的窗口中执行：

```bat
npm ci
npm start
```

macOS 或 Linux 先安装 Node.js 24。将终端切换至下载文件所在目录，以下示例把安装包解压到新的 `music-local` 文件夹：

```sh
mkdir music-local
tar -xzf music-local.tar.gz -C music-local
cd music-local
npm ci
npm start
```

以上命令针对**发布包**。如果下载的是 GitHub 源码，建议执行 `npm ci` 后使用 `npm run start:local` 明确选择本地模式。

## 3. 可选配置

不需要修改端口、数据库位置或邮箱时，直接跳过。在项目目录将 `.env.local.example` 复制一份并改名为 `.env.local`。若资源管理器不方便操作，在该文件夹打开 `cmd`，输入：

```bat
if not exist .env.local copy .env.local.example .env.local
notepad .env.local
```

- `PORT=3000`：改成 `3100` 后访问 `http://127.0.0.1:3100`。
- `DB_FILE=data.db`：SQLite 文件路径。改成新文件名会创建空库，不会自动搬迁旧账号。
- `UPLOADS_DIR=uploads`：可添加此行指定音频和封面目录。相对路径以项目根目录为准，换目录前先移动数据副本并核对。
- 想收真实邮件，请取消模板中 SMTP 设置行的 `#`，按 [QQ 邮箱授权码教程](README.md#qq-mail)填写。启用后发送失败也不会回显验证码。

保存后确认没有变成 `.env.local.txt`。停止服务并重开启动脚本。不要把真实配置发给别人。

<a id="backup"></a>
## 4. 备份、搬家与升级

**备份**：先停止所有正在使用这份数据库的服务，再在项目目录之外创建带日期的备份文件夹。以下内容按同一时间点一起备份：

| 内容 | 默认位置 |
| --- | --- |
| 账号、会话、聊天和歌曲信息 | `data.db`，以及存在的 `data.db-wal` 和 `data.db-shm` |
| 上传的音乐和封面 | 整个 `uploads` 文件夹，含 `covers` |
| 自备的默认音乐 | 根目录下的音频、同名图片和歌词 |
| 自定义端口、路径和邮件配置 | `.env.local`（如有，请单独加密保管） |

**恢复**：先将同版本安装包解压到新的空目录。在第一次启动前放入备份的数据库及配套文件、上传目录、默认音乐和所需配置。自定义绝对路径要改成新电脑上的路径。不要把旧库和新库的 WAL 文件混在一起。

启动后用旧账号登录，核对一条留言和一首已上传歌曲能否播放。确认无误前不要删除原目录。升级也建议先在新目录试运行。SQLite 与服务器 MySQL 不会自动互相导入。

<a id="faq"></a>
## 5. Windows 常见错误

| 现象 | 解决方法 |
| --- | --- |
| 启动脚本闪退 | 在项目文件夹地址栏输入 `cmd`，执行 `start-local.cmd`，读取第一条错误。 |
| `node` 不是内部或外部命令 | 重新打开命令行，确认安装了 Node.js 和 npm。用 `where node` 查看实际调用路径。 |
| 找不到 `node:sqlite` | 检查 `node -v`，使用 Node.js 24。单独的实验性功能警告不等同于启动失败，请看是否已打印网址。 |
| PowerShell 禁止运行 `npm.ps1` | 使用「命令提示符」运行命令，或改用 `npm.cmd ci` 和 `npm.cmd start`，不必关闭系统安全策略。 |
| `ENOENT`、缺少 `package.json` | 进入真正解压后的项目目录，确认能看到两个 package 文件。 |
| `ENOTFOUND`、`ETIMEDOUT`、依赖安装中断 | 检查网络、代理或防火墙；网络恢复后在项目目录执行 `npm ci`，成功后再启动。 |
| `EADDRINUSE` | 先检查是否已有启动窗口；不确定哪个服务占用端口时，按第 3 节改端口，不要批量结束进程。 |
| 数据库只读或 `EACCES` | 把整个项目搬到当前用户可写的目录，检查数据库和上传目录权限。 |
| 账号或歌曲突然为空 | 确认打开的是上次那个项目目录、端口和数据库，检查 `DB_FILE` 和 `UPLOADS_DIR`。新版本目录不会自动继承旧数据。 |
| 有曲名但不能播放 | 确认对应音频仍在上传目录；用浏览器支持的 MP3 测试，并检查系统和播放器是否静音。 |
