# 人力资源每日资讯生成器

这是一个可运行的 Next.js 网页工具，用来替代 n8n 中“人力资源每日资讯”的自动化流程。用户点击“抓取今日资讯”后，服务端会抓取预设信息源，过滤人力资源相关内容，并调用 DeepSeek 的 OpenAI 兼容接口生成 Markdown 日报。

当前输出格式为：

```md
# 每日资讯

## 新闻原始标题
简述：约 100 字中文简述，说明事件、影响和 HR 关注点。
URL：原始链接
```

系统会从候选资讯中精选 3-5 条新闻。

## 安装依赖

```bash
npm install
```

## 配置 OPENAI_API_KEY

复制环境变量示例文件：

```bash
cp .env.example .env.local
```

然后在 `.env.local` 中填写 DeepSeek API Key：

```env
OPENAI_API_KEY=sk-your-deepseek-api-key
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-chat
```

项目使用 `openai` SDK 调用 DeepSeek 的 OpenAI 兼容接口。为了兼容既有流程，Key 变量名按需求保留为 `OPENAI_API_KEY`。

## 运行项目

```bash
npm run dev
```

打开浏览器访问：

```text
http://localhost:3000
```

## 替换信息源 URL

默认信息源写在 `app/page.tsx` 的 `presetSources` 中：

```ts
const presetSources = [
  {
    name: "重庆公积金",
    type: "rss_or_web",
    url: "https://example.com/chongqing-gjj",
    enabled: true
  }
];
```

后续可以把 `url` 替换成真实 RSS、新闻列表页、公开网页或微信公众号文章链接。`type` 支持：

- `rss`：明确按 RSS 抓取
- `web`：按普通网页抓取
- `wechat`：按微信公众号文章链接抓取
- `rss_or_web`：先尝试 RSS，失败后按网页抓取

## 为什么抓取逻辑放在服务端

外部网页、RSS 和公众号文章经常不允许浏览器跨域请求。如果把抓取逻辑放在前端，会遇到 CORS 限制，也会暴露抓取细节和 AI Key。

本项目把抓取和 AI 调用都放在 `app/api/generate-hr-news/route.ts` 服务端 API Route 中：

- 前端只发起一次内部 API 请求
- 服务端读取 `OPENAI_API_KEY`
- 服务端使用 `rss-parser` 抓取 RSS
- 服务端使用 `cheerio` 解析网页标题、链接和正文片段
- 单个来源抓取失败不会中断整个流程

## 常见问题：抓不到公众号内容怎么办

微信公众号文章可能有访问限制、反爬策略、登录态要求或动态渲染内容，普通服务端抓取不一定能稳定拿到正文。

建议优先使用：

- 公众号文章的公开永久链接
- 同步发布到官网的文章链接
- RSSHub、官方 RSS 或新闻列表页
- 可公开访问且不依赖登录的网页

如果公众号内容必须稳定抓取，可以后续接入浏览器渲染服务、内容中台或人工维护的文章链接列表。
