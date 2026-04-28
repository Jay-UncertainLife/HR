import * as cheerio from "cheerio";
import Parser from "rss-parser";
import type { NewsItem, NewsSource } from "./types";

const parser = new Parser({
  timeout: 12000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36"
  }
});

const HR_KEYWORDS = [
  "人力资源",
  "招聘",
  "薪酬",
  "社保",
  "社会保险",
  "公积金",
  "住房公积金",
  "劳动法",
  "劳动合同",
  "就业",
  "组织管理",
  "员工关系",
  "职场趋势",
  "AI招聘",
  "ai招聘",
  "人力资本",
  "人才政策",
  "灵活用工",
  "培训",
  "福利",
  "毕业生",
  "人才",
  "劳动关系",
  "用工",
  "职业技能"
];

function cleanText(value?: string | null): string {
  return (value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveUrl(href: string, baseUrl: string): string | null {
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}

function isLikelyArticleUrl(url: string): boolean {
  const lower = url.toLowerCase();

  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("mailto:") ||
    /\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|rar|doc|docx|xls|xlsx)$/i.test(lower)
  ) {
    return false;
  }

  return true;
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
    },
    next: { revalidate: 0 }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

async function fetchRssSource(source: NewsSource): Promise<NewsItem[]> {
  const feed = await parser.parseURL(source.url);

  return feed.items.map((item) => ({
    title: cleanText(item.title),
    summary: cleanText(item.contentSnippet || item.summary || item.content),
    url: item.link || source.url,
    publishedAt: item.isoDate || item.pubDate,
    source: source.name
  }));
}

async function fetchWebSource(source: NewsSource): Promise<NewsItem[]> {
  const html = await fetchText(source.url);
  const $ = cheerio.load(html);
  const pageTitle = cleanText($("title").first().text());
  const pageDescription = cleanText(
    $('meta[name="description"]').attr("content") ||
      $('meta[property="og:description"]').attr("content") ||
      $("article").first().text() ||
      $("main").first().text() ||
      $("body").text()
  ).slice(0, 240);

  const items: NewsItem[] = [];

  if (pageTitle) {
    items.push({
      title: pageTitle,
      summary: pageDescription,
      url: source.url,
      source: source.name
    });
  }

  $("a").each((_, element) => {
    const title = cleanText($(element).text() || $(element).attr("title"));
    const href = $(element).attr("href");

    if (!title || title.length < 4 || !href) {
      return;
    }

    const url = resolveUrl(href, source.url);

    if (!url || !isLikelyArticleUrl(url)) {
      return;
    }

    const nearbyText = cleanText(
      $(element).closest("li, article, div, section, tr").text()
    ).slice(0, 220);

    items.push({
      title,
      summary: nearbyText && nearbyText !== title ? nearbyText : undefined,
      url,
      source: source.name
    });
  });

  return items;
}

async function fetchSource(source: NewsSource): Promise<NewsItem[]> {
  if (!source.enabled) {
    return [];
  }

  if (source.type === "rss") {
    return fetchRssSource(source);
  }

  if (source.type === "web" || source.type === "wechat") {
    return fetchWebSource(source);
  }

  try {
    return await fetchRssSource(source);
  } catch {
    return fetchWebSource(source);
  }
}

export function filterRelevantNews(items: NewsItem[]): NewsItem[] {
  return items.filter((item) => {
    const text = `${item.title} ${item.summary ?? ""}`;
    return HR_KEYWORDS.some((keyword) => text.includes(keyword));
  });
}

export function normalizeNewsItems(items: NewsItem[]): NewsItem[] {
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const normalized: NewsItem[] = [];

  for (const item of items) {
    const title = cleanText(item.title).replace(/^[_\-\s]+/, "");
    const url = item.url?.trim();

    if (!title || !url) {
      continue;
    }

    const normalizedUrl = url.replace(/\/$/, "");
    const normalizedTitle = title.replace(/\s+/g, "").toLowerCase();

    if (seenUrls.has(normalizedUrl) || seenTitles.has(normalizedTitle)) {
      continue;
    }

    seenUrls.add(normalizedUrl);
    seenTitles.add(normalizedTitle);
    normalized.push({
      ...item,
      title,
      summary: cleanText(item.summary).slice(0, 320),
      url
    });
  }

  return normalized;
}

export async function fetchNewsFromSources(sources: NewsSource[]): Promise<{
  items: NewsItem[];
  errors: string[];
}> {
  const enabledSources = sources.filter((source) => source.enabled);
  const settled = await Promise.allSettled(enabledSources.map(fetchSource));
  const items: NewsItem[] = [];
  const errors: string[] = [];

  settled.forEach((result, index) => {
    const source = enabledSources[index];

    if (result.status === "fulfilled") {
      items.push(...result.value);
      return;
    }

    errors.push(`${source.name} 抓取失败：${result.reason?.message ?? "未知错误"}`);
  });

  return {
    items,
    errors
  };
}
