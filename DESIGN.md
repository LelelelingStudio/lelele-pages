# LelelePages 设计说明

> 这份文档记录"为什么这么做"，代码只是结果。改动前先读一遍。

## 一、域名规划

| 域名 | 指向 | 用途 |
|---|---|---|
| `leleleling.site` / `*.leleleling.site` | GitHub Pages | 老资产，**绝不动** |
| `pages.leleleling.site` | GitHub Pages（本仓库 CNAME） | LelelePages 平台前端 |
| `*.pages.leleleling.site` | Cloudflare CNAME → `geo.surge.world`（灰云） | 用户站点 |
| `showroom.pages.leleleling.site` | Surge | 展示厅数据仓（只放 projects.json） |

**为什么 `pages.leleleling.site` 能和 `*.pages` 共存**：`*.pages.leleleling.site` 通配要求前缀非空，
所以 `pages` 本身不匹配它，而是回落到 `*.leleleling.site` → GitHub Pages。两条链路互不干扰，
这也是平台前端「零 DNS 改动」的原因。

保留词（不可注册）：`www api admin test root mail surge login auth support official
dashboard pages showroom platform studio docs static cdn status`

## 二、账号归属（实测结论，别重复踩）

Surge 的授权粒度是**根域**，不是单个域名。

实验记录（2026-12-04）：

| 谁发 | 发到哪 | 结果 |
|---|---|---|
| 新账号 | `xxx.surge.sh` | ✅ |
| 新账号 | `任意.pages.leleleling.site` | ❌ no permission |
| 主账号 | `全新前缀.pages.leleleling.site` | ✅ |
| 新账号 | 无关根域 `*.com` | ✅ |

结论：`leleleling.site` 一旦被主账号发布过，该根域下所有子域的发布权都归主账号，
别的账号拿不走（`surge transfer` 只能逐个域名转，未来子域权限不跟随）。

因此：**平台固定使用主账号 `zhaodalu2012@sina.com`**，用
`surge tokens add --domain pages.leleleling.site` 签一个 scoped token 塞进后端环境变量，
把泄露爆炸半径限制在 `*.pages` 这一族。

## 三、为什么零数据库也能管站点

每个站点的根目录里有一个 `.deploy-meta.json`：

```json
{ "hash": "<sha256(manageKey)>", "createdAt": 1764800000000 }
```

- 新建：生成 12 位随机密钥 → 写哈希 → 部署 → 明文只返回给用户一次
- 更新 / 下线：后端 `GET https://{prefix}..../.deploy-meta.json` 取哈希 → 比对 → 决定放行

两个实现坑：
1. CDN 会缓存，读 meta 必须带时间戳参数 + `no-cache`。
2. 站点存在但 meta 被删时，Surge 会返回用户自己的 404.html，**状态码可能是 200**，
   所以不能只看状态码，`JSON.parse` 失败也算无效。

## 四、展示厅（最近发布）

`showroom.pages.leleleling.site` 上放一个 `projects.json`：

```json
{ "rev": 37, "updatedAt": 1764800000000,
  "items": [{ "prefix": "my-game", "title": "我的小游戏", "createdAt": 1764790000000 }] }
```

- 每次发布成功后，后端「读 → 插一条 → 写回 → 重新推这个站」，成本 +1 次 Surge 发布。
- 带 `rev` 乐观锁，撞车重试 2 次，仍失败只记日志，**绝不影响主部署**。
- 下线时同步移除条目，避免展示厅留死链。
- 站点根放一个无扩展名的 `CORS` 文件，前端才能直接 fetch。

## 五、前端技术决策

| 决策 | 选择 | 理由 |
|---|---|---|
| 编辑器 | **CodeMirror 5** | CodeMirror 6 走 CDN 需要 importmap 对齐所有 `@codemirror/*`，否则 state 双实例报错；CM5 是零依赖 UMD，约 200KB，绝不会崩 |
| 打包 | **JSZip（浏览器内）** | 省后端带宽，压缩比 level 9 |
| 预览 | **DOMParser 内联 + srcdoc/新窗口** | 不消耗服务器；把 css/js/img 内联成单文件，覆盖 90% 场景 |
| 展示卡 | 纯 CSS 渐变卡 | 用 iframe 缩略图会拉整个站，违背省流量原则 |

## 六、体积口径

- 前端：按**原始文件总字节**统计，7MB 黄 / 10MB 红并锁死发布。
- 后端：`zip ≤ 10MB`、`解压后 ≤ 30MB`（防 ZIP 炸弹）。
- 前端更严，所以正常使用不会出现"前端放行、后端拒绝"的割裂。

## 七、配额预算

| 资源 | 上限 | 单次发布消耗 |
|---|---|---|
| Surge 账号 | 500 次/天、60 次/15min | 2 次 |
| Surge 单域名 | 200 次/天、30 次/15min | showroom 被所有用户共用 |
| 本服务 | 200 次/天熔断、单 IP 8 次/小时 | — |

## 八、里程碑

- [x] M0 前端三页 + 4 套内置模版
- [x] M1 后端 9 步流水线 + 20 个单测
- [ ] M2 后端推 Render + 前端推 GitHub Pages + 真机验收
- [ ] M3 展示厅上线、文档完善
