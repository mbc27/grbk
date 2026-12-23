# 星成圣耀 · 技术博客（Node.js 版）

标准 Node.js 个人技术博客：Express 服务端渲染 + 可视化内容后台 + 四季/实时天气主题，可部署到任意支持 Node 的平台。

> 站内统一使用化名「星成圣耀」；公司、履历均做泛化处理，电话与微信不对外展示；简历页面与 PDF 仅站长本人登录后可见，公开页面不提供简历下载入口。联系页展示中转邮箱、小程序码、GitHub 与（可选的）公众号推广位。

---

## 一、技术栈

| 层 | 选型 |
| --- | --- |
| 运行时 | Node.js 20.11+（推荐 22 LTS） |
| 服务端 | Express 4 + EJS 模板 |
| 数据 | 单文件 JSON 存储（`data/store.json`，原子写入） |
| 前端 | 原生 CSS + 原生 Canvas 2D（无框架、无 CDN 依赖） |
| 天气 | Open-Meteo 免费接口，服务端代理 + 10 分钟缓存 |
| 安全 | helmet CSP、scrypt、服务端会话、CSRF、限流、全量校验 |

## 二、功能

- 页面：首页 / 关于 / 项目 / 博客 / 文章详情 / 联系 / 404，统一导航与页脚；简历页面不进入公开导航
- 简历模板：`/resume` 由站内资料实时排版成 A4 简历，`/resume.pdf` 服务端打印成 PDF；两条路由均要求站长登录，未登录跳转后台登录页
- 内容后台 `/admin`：左侧收拢为「博客文章 / 项目作品 / 个人资料 / 联系与推广 / 站点配置」五个内容面板，外加「数据统计」「留言与评论」「账号与备份」；个人资料合并了基本资料、技能标签与分组、工作实习、社会实践、学历，站点配置合并了首屏文案、SEO 与默认天气城市
- 互动：文章可点赞（本地浏览器去重，避免重复提交）并记录阅读量；文章评论无需手输昵称，由系统生成匿名昵称，按浏览器本地持久标识（localStorage 随机 ID）固定，清 cookie 不丢失、跨会话保持一致，IP 仅作兜底；前台展示脱敏 IP（IPv4 保留前两段），后台可查看完整 IP；评论提交后直接展示，后台仍可查看、编辑或删除；服务端内置敏感词/违规词过滤，带蜜罐与限流；UA 不记录，站点留言墙不记录 IP
- 后台默认进入「数据统计」面板；数据统计汇总网站访问量（PV，仅统计公开 HTML 页面 200 响应，同一会话 30 分钟内去重，排除接口/机器文件/站长专用简历路由与 404）、文章/项目/评论/留言总数、点赞总数、阅读量前三与最近动态；近 7 天访问/点赞/评论趋势以纯内联 SVG 折线图呈现，阅读量前三以柱状条形呈现，无外部图表依赖；停留在面板时每 30 秒自动刷新
- 四季主题：春夏秋冬自动换色，晴天有阳光、雨天有雨滴、下雪有雪花、秋日落叶、春日花瓣、夜间星空；首次访问主动询问定位授权，授权后按访客所在位置显示天气，未授权或定位失败时回落到后台配置的默认城市（只维护城市名）
- SEO：每页独立 title/description、`robots.txt`、`sitemap.xml`
- 可访问性：键盘导航、跳过链接、`prefers-reduced-motion` 时关闭动效

## 三、目录结构

```
个人网站/
├─ server/                 # 后端
│  ├─ index.js             # 入口：中间件、路由、启动
│  ├─ config.js            # 环境变量与常量
│  ├─ store.js             # JSON 存储（内容/会话/留言/评论/点赞/阅读量/每日统计/访问统计）
│  ├─ auth.js              # scrypt 密码哈希与强度校验
│  ├─ security.js          # 安全头、会话、CSRF、限流
│  ├─ validate.js          # 内容校验与归一化
│  ├─ weather.js           # Open-Meteo 代理与缓存
│  ├─ markdown.js          # 安全 Markdown 渲染
│  ├─ resume-pdf.js        # 调用本机 Chrome 把 /resume 打印成 PDF
│  ├─ profanity.js         # 敏感词归一化与匹配（词表见 profanity-words.json）
│  ├─ seed-data.js         # 首次启动的默认内容
│  ├─ seed-posts.json      # 由旧文章转换的初始博客
│  └─ routes/              # public.js / admin.js
├─ views/                  # EJS 模板（partials + admin + resume.ejs）
├─ public/                 # 静态资源（css/js/images）
├─ data/                   # 运行时数据（不提交 git）
├─ scripts/                # 重置数据（seed.js）
├─ docs/                   # 效果截图（previews/）
├─ render.yaml             # Render 蓝图（可选）
├─ .env.example            # 环境变量样例
└─ package.json
```

## 四、本地运行

```powershell
cd "D:\Trae-AI\Project\个人网站"
npm ci

# 临时设置环境变量（PowerShell）
$env:ADMIN_PASSWORD="你的强密码"
$env:SESSION_SECRET="至少32位随机字符串"
npm start
```

打开 <http://localhost:3000>，后台在 <http://localhost:3000/admin>；前台页脚有低调「管理」入口，未登录会跳到 <http://localhost:3000/admin/login>，登录后头部才出现后台管理按钮。

开发时可热重启：`npm run dev`。

> 没有设置 `ADMIN_PASSWORD` 时，网站正常访问，但后台会禁用并提示配置，**不存在默认弱口令**。

## 五、环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `ADMIN_PASSWORD` | 部署时必填 | 首次启动用它初始化管理员密码（≥10 位，含字母和数字）。已有密码后修改此项不会生效 |
| `SESSION_SECRET` | 推荐 | 会话签名密钥，≥32 位。未设置时自动生成并存到 `data/.session-secret`（重启后旧会话失效） |
| `ADMIN_USERNAME` | 否 | 管理员用户名，默认 `admin` |
| `NODE_ENV` | 否 | `production` 时强制 HTTPS、Secure Cookie、HSTS |
| `PORT` | 否 | 默认 3000，Render 会自动注入 |
| `DATA_DIR` | 否 | 数据目录，默认 `./data`；挂载磁盘时改为 `/var/data` |
| `TRUST_PROXY` | 否 | 默认 1，适配 Render 反向代理 |
| `CHROME_PATH` | 否 | 简历 PDF 生成用的浏览器路径；不填会自动探测 Chrome / Chromium / Edge，找不到时退化为浏览器打印 |

## 六、内容后台

登录 → 左侧切换面板 → 修改 → 点「保存全部修改」。

- 所有字段都会在服务端二次校验（长度、类型、URL 协议白名单），不合法会列出具体字段
- 列表类内容（经历、项目、文章）支持增删，文章正文支持 Markdown：`## 标题`、`- 列表`、`**加粗**`、`` `代码` ``
- 「留言与评论」分组管理站点留言与文章评论；文章评论提交后直接展示，后台可查看完整访客 IP、编辑昵称/内容、取消展示或删除，并标注所属文章；站点留言仍需审核通过后展示
- 「账号与备份」内可修改密码，也可导出整站 JSON、导入 JSON 覆盖后保存
- 修改密码后所有登录状态立即失效，需要重新登录

忘记密码：在服务器上删除 `data/store.json` 中的 `auth` 字段后重启，用新的 `ADMIN_PASSWORD` 重新初始化（内容不受影响）。

### 简历模板（仅站长可见，自动生成 PDF）

网站不保存固定的简历 PDF 文件，简历由站内资料实时排版：

| 地址 | 作用 |
| --- | --- |
| `/resume` | A4 简历预览页；未登录访问会跳转 `/admin/login`，站长登录后顶部出现工具栏（打印 / 下载 / 去后台修改） |
| `/resume.pdf` | 服务端调用本机 Chrome 无头模式打印成 PDF；同样要求登录，公开页面没有任何指向它的下载入口 |
| `/resume?print=1` | 打开后自动唤起浏览器打印面板，可选「另存为 PDF」 |

- 数据来源就是后台的「个人资料 / 技能 / 工作经历 / 社会实践 / 教育背景 / 项目经历」，换个人用这套站点，只要在后台填他自己的资料，简历自动变成他的
- 想调整排版：改 `views/resume.ejs`（结构）和 `public/css/resume.css`（A4 样式），打印时只保留纸张内容，工具栏自动隐藏
- 服务端生成 PDF 需要环境里有 Chrome / Chromium / Edge；没有时会自动退回到 `/resume?print=1`，用浏览器打印，效果一致
- 同一份内容 1 分钟内重复下载会复用已生成的 PDF，避免反复拉起浏览器

![简历模板](docs/previews/resume.png)

## 七、四季与天气机制

1. 服务端按月份和纬度判断季节（北半球 3–5 春、6–8 夏、9–11 秋、12–2 冬；南半球自动反转），首屏即带对应配色，禁用 JS 也有主题。
2. **定位策略**：首次访问主动询问定位授权；已授权则静默定位，每个会话最多询问一次；若访客此前授权过，浏览器读取 `localStorage` 里缓存的坐标（6 小时有效）取天气；未授权或定位失败时回落到后台配置的默认城市。站点上展示的所在地只到城市级，不展示详细地址。
3. 浏览器请求 `/api/weather`，服务端代理 Open-Meteo（无需 Key），按经纬度缓存 10 分钟；后台只维护城市名，服务端按城市名解析坐标；定位坐标只存在访客浏览器 `localStorage` 里 6 小时，不写服务器、不进日志。
4. 拒绝授权、浏览器不支持定位或定位超时，自动回落到后台「天气与主题」里配置的默认城市，不反复弹窗。
5. **4 季节 × 5 天气 = 20 组合**，每个组合由「主体粒子 + 辅助粒子 + 氛围参数」（云量、雾、风、地面积雪、水花、枯枝、闪电）构成：

| 组合 | 主体粒子 | 辅助粒子 / 氛围 |
| --- | --- | --- |
| 春·晴 | 桃花/樱花瓣，粉色系慢旋飘落 | 少量柳絮；柔云 |
| 春·多云 | 樱花瓣，密度更低、更轻慢 | 柳絮；薄云 |
| 春·阴 | 打卷枯残花瓣 | 微尘；灰云与薄雾 |
| 春·雨 | 被雨打落的花瓣 | 斜向雨丝；地面水花 |
| 春·雪 | 小雪粒 | 未落尽花瓣（倒春寒） |
| 夏·晴 | 蒲公英绒毛 | 尘埃；偶发蝴蝶；薄云 |
| 夏·多云 | 蒲公英种子，稀疏大幅飘动 | 薄云 |
| 夏·阴 | 翻动柳叶 | 闷热尘埃；厚云 |
| 夏·雨 | 粗密雨线（力度最强） | 闪电；地面水花 |
| 夏·雪 | 冰雹 / 强对流白粒 | 尘埃 |
| 秋·晴 | 金黄落叶 / 枫叶 / 银杏叶，饱满翻滚 | 少量残絮；薄云 |
| 秋·多云 | 枯黄落叶 | 蒲公英残絮；风稍大 |
| 秋·阴 | 打卷枯叶 | 秋风尘；萧索横飞 |
| 秋·雨 | 湿贴旋转落叶 | 冷雨丝 |
| 秋·雪 | 小雪粒 | 未落尽黄叶（深秋初雪） |
| 冬·晴 | 零星枯叶 | 稀疏雪花；阳光尘光 |
| 冬·多云 | 稀疏雪粒横飞 | 枯枝；薄云 |
| 冬·阴 | 灰白雪粒垂直沉落 | 雾霾颗粒；薄雾 |
| 冬·雨 | 冰粒 / 雨夹雪 | 细冻雨丝 |
| 冬·雪 | 大朵雪花密集纷飞 | 底部积雪 |
| 接口不可用 | 按季节降级（冬季飘雪，其他季节晴天光效），页面不受影响 |

6. 导航栏天气胶囊显示温度与天气；右上角定位按钮可手动重新定位。
7. 系统开启「减少动态效果」时自动关闭 Canvas 动画，只保留静态配色。
8. **效果预览**：想立刻看四季与雨雪效果，在网址后加参数（只影响本机浏览，不改数据）：

```
http://localhost:3000/?season=spring&weather=clear     # 春天 + 晴天（阳光、花瓣）
http://localhost:3000/?season=summer&weather=rain      # 夏天 + 下雨（雨丝）
http://localhost:3000/?season=autumn&weather=partly    # 秋天 + 多云（落叶）
http://localhost:3000/?season=winter&weather=snow      # 冬天 + 下雪（雪花）
# 可组合：weather=clear|partly|cloudy|fog|rain|snow|storm|wind，tod=night 切夜间星空
```

效果参考图在 `docs/previews/`：

| 首页（冬） | 作品集 |
| --- | --- |
| ![首页](docs/previews/home.png) | ![作品集](docs/previews/portfolio.png) |

| 春 · 晴 | 夏 · 雨 |
| --- | --- |
| ![春](docs/previews/season-spring.png) | ![夏雨](docs/previews/season-summer-rain.png) |

| 秋 · 多云 | 冬 · 雪 |
| --- | --- |
| ![秋](docs/previews/season-autumn.png) | ![冬雪](docs/previews/season-winter-snow.png) |

## 八、安全设计

- **密码**：scrypt（N=16384, r=8, p=1）+ 随机盐，`timingSafeEqual` 恒定时间比较；强度校验（长度、字母、数字、常见弱口令）
- **会话**：随机 32 字节令牌，服务端只存 SHA-256 哈希；Cookie 为 `HttpOnly` + `SameSite=Strict` + 生产环境 `Secure`；空闲 2 小时 / 最长 12 小时过期；改密后全部失效
- **CSRF**：登录页双提交 Cookie；后台 API 必须携带与会话绑定的 `x-csrf-token`；写请求校验 Origin
- **暴力破解**：登录接口限流（15 分钟 12 次）+ 同 IP 连续 5 次失败锁定 15 分钟；留言/评论 6 次/小时，点赞 30 次/小时；全局 300 次/分钟
- **XSS**：EJS 默认转义；Markdown 先整体转义再渲染，禁止内联脚本/样式；CSP 为 `default-src 'self'`，无 `unsafe-inline`
- **注入 / 越权**：数据存储无 SQL；无公开注册、无文件上传；管理接口统一鉴权
- **传输**：生产环境 HTTP 自动 308 跳 HTTPS，启用 HSTS；`X-Content-Type-Options`、`Referrer-Policy`、`frame-ancestors 'none'` 等
- **信息泄露**：关闭 `X-Powered-By`；后台页面 `noindex`；数据文件权限 0600；日志不打印密码

## 九、部署到支持 Node 的平台

当前 Git 远程：`https://github.com/mbc27/grbk.git`

任意支持 Node 20+ 的平台均可（如 Render、Railway、Fly、自有 VPS 等）。

| 配置项 | 值 |
| --- | --- |
| Runtime | Node |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/healthz` |
| 环境变量 | `NODE_ENV=production`、`ADMIN_PASSWORD=...`、`SESSION_SECRET=...`（可选 `ADMIN_USERNAME`） |

### 推送代码

```powershell
cd "D:\Trae-AI\Project\个人网站"
git add -A
git commit -m "refactor: 匿名技术博客，含内容后台与天气主题"
git push origin HEAD
```

## 十、数据持久化（重要）

多数免费平台的文件系统是**临时的**：重启、重新部署都会把 `data/store.json` 重置为初始内容（系统会自动按 `server/seed-data.js` 重新生成，站点不会空白）。

三种处理方式：

1. **够用**：内容基本不变时忽略，初始内容已包含完整项目与文章
2. **推荐**：后台「账号与备份」定期导出 JSON；需要恢复时导入并保存
3. **长期**：升级付费实例 → 添加磁盘挂载到 `/var/data` → 设置 `DATA_DIR=/var/data`

## 十一、接口一览

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/weather?lat=&lon=` | 天气（默认城市可省略参数） |
| GET | `/api/messages` | 已审核留言 |
| POST | `/api/messages` | 提交留言（需审核） |
| GET | `/api/posts/:slug/comments` | 某篇文章评论（提交即展示） |
| POST | `/api/posts/:slug/comments` | 发表文章评论（敏感词过滤，提交即展示） |
| POST | `/api/posts/:slug/like` | 为文章点赞；文章阅读量在访问详情页时累加 |
| GET | `/healthz` | 健康检查 |
| GET | `/admin/api/content` | 读取全部内容（需登录） |
| PUT | `/admin/api/content` | 保存内容（需 CSRF） |
| POST | `/admin/api/password` | 修改密码 |
| GET | `/admin/api/stats` | 访问量/点赞/计数/阅读前三/近 7 天趋势等聚合统计（需登录） |
| GET/PATCH/DELETE | `/admin/api/messages[/:id]` | 留言管理 |
| GET/PATCH/DELETE | `/admin/api/comments[/:id]` | 文章评论管理（PATCH 可编辑昵称/内容或取消展示） |
| GET | `/admin/api/export` | 导出 JSON |

## 十二、常见问题

- **后台提示未配置密码**：环境变量没有 `ADMIN_PASSWORD`，或改完没有重新部署
- **登录提示尝试次数过多**：同 IP 15 分钟内失败 5 次会锁定，等待或更换网络
- **天气一直是同一种**：接口缓存 10 分钟；也确认服务端能访问 `api.open-meteo.com`（部分网络需放行）
- **后台保存成功但前台没变化**：强制刷新（`Ctrl+F5`）；静态资源缓存 1 小时，内容页本身不缓存
- **想换默认城市**：后台「天气与主题」从下拉框选择城市并保存（只需城市名，无需经纬度）

## 十三、隐私与授权须知

- 仓库内公开身份为化名「星成圣耀」；电话、微信、真实姓名不入库；公司与履历已做泛化处理，院校仅保留层级与课程信息。
- 简历 PDF 不存静态文件，由 `views/resume.ejs` + 站内资料实时生成，且仅站长登录后可访问；小程序码为推广素材，替换时覆盖 `public/images/wechat-qrcode.png` 即可。
- 预览图（`docs/previews/`）里的姓名、邮箱同样是化名「星成圣耀」；仓库内不存在任何真实简历文件。
- 访客定位：首次访问主动询问定位授权，访客同意后浏览器才上报经纬度，坐标仅保存在访客自己的 `localStorage`（6 小时），服务端只把它转发给 Open-Meteo 取天气，不落库、不写日志；页面展示的所在地只到城市级；留言墙不记录 IP 与 UA，文章评论记录访客 IP（前台脱敏、后台可见），UA 不记录。
- 开源前建议自查：`git log` 历史、`docs/previews/` 截图、`data/`（已在 `.gitignore` 中）、以及任何上传过的图片，确认不含真实个人信息。
- 若曾把真实信息提交进公开仓库，仅改文件不够，必须重写历史或重建仓库；本仓库已采用「单条全新提交 + 强推」的方式清理过历史。