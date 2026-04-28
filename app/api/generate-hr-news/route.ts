import OpenAI from "openai";
import { NextResponse } from "next/server";
import { emptyDailyMarkdown, formatChineseDate } from "@/lib/formatDate";
import {
  fetchNewsFromSources,
  filterRelevantNews,
  normalizeNewsItems
} from "@/lib/fetchNews";
import type {
  GenerateHrNewsRequest,
  GenerateHrNewsResponse,
  NewsItem
} from "@/lib/types";

export const runtime = "nodejs";

function buildPrompt(date: string, newsItems: NewsItem[]): string {
  return `你是一个专业的“人力资源每日资讯”编辑。

请根据我提供的资讯列表，生成一份适合直接发布到微信群、公众号草稿或飞书文档的每日资讯。

重要规则：
1. 全文只输出最终 Markdown，不要输出解释、前言或“整理如下”。
2. 大标题只能出现一次，必须是：# 每日资讯
3. 从资讯列表中筛选 3-5 条最重要、最适合人力资源从业者阅读的新闻。
4. 每条新闻的小标题必须直接使用原始标题，不要改写标题。
5. 每条新闻写一段“简述”，约 100 个中文字符，说明事件、影响和 HR 关注点。
6. 每条新闻必须保留完整 URL。
7. 删除重复资讯，只保留信息更完整的一条。
8. 过滤掉与人力资源、招聘、薪酬、社保、公积金、劳动法、就业、组织管理、员工关系、职场趋势、AI 招聘、人力资本、人才政策、灵活用工、培训、福利无关的内容。
9. 不要编造没有提供的信息，不要补充来源外的事实。
10. 如果没有符合条件的资讯，只输出：
# 每日资讯

今日暂无重要人力资源资讯。

今日日期：${date}
中文日期：${formatChineseDate(date)}

资讯列表：
${JSON.stringify(newsItems, null, 2)}

输出格式必须严格如下：
# 每日资讯

## {{资讯原始标题}}
简述：{{约100字中文简述}}
URL：{{资讯原始URL}}`;
}

function validateMarkdown(markdown: string): string {
  const trimmed = markdown.trim();

  if (!trimmed) {
    throw new Error("AI 返回内容为空");
  }

  if (trimmed.startsWith("# 每日资讯")) {
    return trimmed;
  }

  const headingIndex = trimmed.indexOf("# 每日资讯");

  if (headingIndex >= 0) {
    return trimmed.slice(headingIndex).trim();
  }

  return `# 每日资讯\n\n${trimmed}`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as GenerateHrNewsRequest;
    const date = body.date;
    const sources = Array.isArray(body.sources) ? body.sources : [];

    if (!date) {
      return NextResponse.json<GenerateHrNewsResponse>(
        { success: false, error: "缺少 date 参数" },
        { status: 400 }
      );
    }

    if (!sources.length) {
      return NextResponse.json<GenerateHrNewsResponse>(
        { success: false, error: "请至少提供一个信息源" },
        { status: 400 }
      );
    }

    const { items: rawItems, errors: sourceErrors } =
      await fetchNewsFromSources(sources);
    const normalizedItems = normalizeNewsItems(rawItems);
    const filteredItems = normalizeNewsItems(filterRelevantNews(normalizedItems)).slice(
      0,
      20
    );

    if (sourceErrors.length) {
      console.warn("部分信息源抓取失败：", sourceErrors);
    }

    if (filteredItems.length === 0) {
      return NextResponse.json<GenerateHrNewsResponse>({
        success: true,
        date,
        rawCount: rawItems.length,
        filteredCount: 0,
        markdown: emptyDailyMarkdown(),
        items: [],
        sourceErrors
      });
    }

    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json<GenerateHrNewsResponse>(
        { success: false, error: "未配置 OPENAI_API_KEY 环境变量" },
        { status: 500 }
      );
    }

    const client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: process.env.OPENAI_BASE_URL || "https://api.deepseek.com"
    });

    const completion = await client.chat.completions.create({
      model: process.env.OPENAI_MODEL || "deepseek-chat",
      temperature: 0.2,
      messages: [
        {
          role: "user",
          content: buildPrompt(date, filteredItems)
        }
      ]
    });

    const markdown = completion.choices[0]?.message?.content;

    if (!markdown) {
      return NextResponse.json<GenerateHrNewsResponse>(
        { success: false, error: "AI 返回内容为空" },
        { status: 502 }
      );
    }

    return NextResponse.json<GenerateHrNewsResponse>({
      success: true,
      date,
      rawCount: rawItems.length,
      filteredCount: filteredItems.length,
      markdown: validateMarkdown(markdown),
      items: filteredItems,
      sourceErrors
    });
  } catch (error) {
    return NextResponse.json<GenerateHrNewsResponse>(
      {
        success: false,
        error: error instanceof Error ? error.message : "生成失败，请稍后重试"
      },
      { status: 500 }
    );
  }
}
