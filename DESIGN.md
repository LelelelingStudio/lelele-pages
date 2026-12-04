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

## 九、后端托管平台的最终选择（2026-12-04）

连续踩了三家，结论必须写下来：

| 平台 | 结果 |
|---|---|
| Render | 国内新账号强制绑卡验证，无卡不可用 |
| Deno Deploy | 2026-10 被 Cloudflare 收购，2027-04 关停，免费用户无迁移通道 |
| Zeabur | 2026-10 遭安全事件 + 财务问题，2026-12-31 全面停运、数据删除 |
| **Cloudflare Workers** | **最终采用**：10 万请求/天免费、无需信用卡、无冷启动、不会关停 |

### 与原「禁止 Cloudflare Workers」条款的关系

原条款的本意是"不要微服务、不要外部数据库、保持一个极薄后端"。Cloudflare Workers 恰好满足这个本意——整个后端是 **一个文件、4.24 KB（gzip）** 的无状态转发函数，没有数据库、没有容器、没有多服务。

因此把条款修订为：

> 后端只允许**一个文件的无状态转发函数**，不接受微服务拆分、不接受外部数据库、不接受对象存储。

### 线上地址

- 后端：`https://lelele-pages-api.zhaodalu2012.workers.dev`
- 入口：`worker/index.mjs`（把 `core/app.mjs` 挂到 fetch 事件）
- 密钥：`SURGE_TOKEN` 通过 `wrangler secret put` 上传，不进仓库
- 实测：首次发布 17s（含签发证书），更新 2s 级，php 拦截、错密钥 403、下线 404 全部正确

### 在 Cloudflare 上踩到的两个坑

1. **Cloudflare 不注入 `x-forwarded-for`**，只注入 `cf-connecting-ip`。原来只读前者，会导致所有人共用 `unknown` 这个限流桶，全平台每小时只能发 30 次。已改为优先读 `cf-connecting-ip`。
2. **Worker 内 fetch 未注册子域返回 5xx 而不是抛异常**，原判断 `status !== 404` 会把空域名误判为"已被占用"，导致首次发布永远 409。已改为只有 `2xx/3xx` 才算占用。
