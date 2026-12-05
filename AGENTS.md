# 仓库约定（给在本仓库工作的 AI / 协作者）

## 一、展示厅数据需要按月级别自动刷新

首页「精选作品」区块读取仓库根目录的 **`showroom.json`**。

### 触发规则（不需要用户提醒）

每轮与本项目相关的对话开始时，先读取 `showroom.json` 里的 `updatedAt`：

- 如果 **不存在**，或 **距当前时间 ≥ 7 天** → 执行刷新
- 否则 → 不动作，不要为了"顺便"去重跑

### 刷新步骤

```bash
cd lelele-pages
node scripts/showroom.mjs      # 只收录 surge 主账号下 *.pages.leleleling.site
git add showroom.json
git commit -m "chore(showroom): 刷新精选作品数据"
git push
```

然后在回复里用一句话说明：刷新到几个站点、新增了哪些。

### 约定细节

- **数据来源**：`surge list` 输出里所有 `*.pages.leleleling.site` 的站点。不收 `*.surge.sh`（那是我们自己的预览站）。
- **站点标题**：自动从站点 `<title>` 抓取，抓不到则用前缀首字母大写。想固定标题就改脚本里的 `TITLE_OVERRIDE`。
- **线上只随机展示 6 个**（`index.html` 里的 `pickRandom(items, 6)`），不足 6 个就全展示。站点变多以后可以调大这个数。
- **不要手工编辑 `showroom.json`**：`createdAt` 由脚本从 Surge 的"最后部署时间"换算，手改会在下次刷新时被覆盖。

### 前置条件

`surge list` 需要 surge CLI 处于登录状态（主账号 `zhaodalu2012@sina.com`）。若报错，先确认：

```bash
surge list | head
```

## 二、不要起本地服务器

所有验证走线上（GitHub Pages 自动发布）或纯静态的 Node 脚本。本地 `localhost` 服务会让用户的电脑卡死，明确被禁止。

## 三、改动说明

完成改动后要如实报告：改了什么、新增/删除了哪些文件、磁盘增减多少。大改动先开分支。
