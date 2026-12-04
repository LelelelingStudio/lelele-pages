# LelelePages

免费的静态网页云平台前端：**网页版 VS Code 工作台 + 一键发布**。
发布目标：`你的前缀.pages.leleleling.site`，自带 HTTPS 与全球 CDN。

- 线上地址：<https://pages.leleleling.site>
- 后端仓库：`lelele-pages-api`（私密，Node.js + Express + Surge CLI）

## 页面

| 文件 | 作用 |
|---|---|
| `index.html` | 落地页 + 「最近发布」展示厅 |
| `studio.html` | 工作台：虚拟文件树 / 编辑器 / 导入 / 预览 / 发布 |
| `docs.html` | 使用说明、密钥说明、报错对照、平台守则 |
| `404.html` | GitHub Pages 的 404 |

## 纯静态，零构建

不需要 npm、不需要打包。`assets/js/studio.js` 是普通脚本，直接引用 CDN 上的
CodeMirror 5 与 JSZip。CDN 挂掉时编辑器会自动降级成原生 textarea，功能不中断。

## 本地看效果

直接双击 `index.html` 就能看。
工作台里的「发布」需要后端在线；不发布的话，改代码、导入、预览全部可用。

## 部署

推到 GitHub 后，仓库 Settings → Pages → Source 选择 `main` / 根目录。
`CNAME` 文件已经写好 `pages.leleleling.site`，DNS 由根域通配记录接管，无需额外配置。

```bash
git init
git add -A
git commit -m "feat: LelelePages 前端"
git branch -M main
git remote add origin git@github.com:LelelelingStudio/lelele-pages.git
git push -u origin main
```

## 换成你自己的后端地址

`assets/js/studio.js` 顶部：

```js
var API_BASE = window.LP_API_BASE || 'https://lelele-pages-api.onrender.com';
```

部署后把 Render 给的地址填进去即可（后端 CORS 白名单也要同步放行你的前端域名）。

## 体积红线

前端状态栏实时统计**原始文件总字节**，7 MB 转黄、10 MB 转红并锁死发布按钮。
后端另有 `zip ≤ 10 MB`、`解压后 ≤ 30 MB` 两道校验。

---

## 维护：首页「精选作品」

首页的「精选作品」区块读仓库根目录的 `showroom.json`，展示逻辑是**从列表里随机取 3 个**。

数据由脚本生成，不要手改：

```bash
node scripts/showroom.mjs        # 预览
node scripts/showroom.mjs --dry  # 只看结果不写文件
```

脚本从 `surge list` 里筛出所有 `*.pages.leleleling.site` 的站点，自动抓取各站 `<title>` 作为标题，
把 Surge 的「最后部署时间」换算成 `createdAt`。

**刷新节奏**：约每 7 天跑一次即可，见 `AGENTS.md`。
站点还很少的时候不需要自动化——等真实用户多起来，再考虑改成后端发布时自动写入。
