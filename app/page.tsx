"use client";

import { useMemo, useState } from "react";
import type {
  GenerateHrNewsResponse,
  NewsItem,
  NewsSource
} from "@/lib/types";
import { formatChineseDate, formatInputDate } from "@/lib/formatDate";

const presetSources: NewsSource[] = [
  {
    name: "人社部动态新闻",
    type: "rss_or_web",
    url: "https://www.mohrss.gov.cn/SYrlzyhshbzb/dongtaixinwen/",
    enabled: true
  },
  {
    name: "人社部政策文件",
    type: "web",
    url: "https://www.mohrss.gov.cn/SYrlzyhshbzb/zwgk/zcwj/",
    enabled: true
  },
  {
    name: "北京人社通知公告",
    type: "rss_or_web",
    url: "https://rsj.beijing.gov.cn/xxgk/tzgg/",
    enabled: true
  }
];

type RunStatus = "idle" | "fetching" | "summarizing" | "completed" | "failed";

const statusText: Record<RunStatus, string> = {
  idle: "等待开始",
  fetching: "正在抓取",
  summarizing: "正在总结",
  completed: "已完成",
  failed: "失败"
};

const statusStyles: Record<RunStatus, string> = {
  idle: "bg-gray-100 text-gray-700",
  fetching: "bg-blue-50 text-blue-700",
  summarizing: "bg-violet-50 text-violet-700",
  completed: "bg-emerald-50 text-emerald-700",
  failed: "bg-red-50 text-red-700"
};

function sourceTypeLabel(type: NewsSource["type"]): string {
  const map: Record<NewsSource["type"], string> = {
    rss: "RSS",
    web: "网页",
    wechat: "微信公众号文章链接",
    rss_or_web: "RSS / 网页"
  };

  return map[type];
}

function markdownToPreview(markdown: string) {
  const blocks = markdown
    .split(/\n(?=## )/g)
    .map((block) => block.trim())
    .filter(Boolean);

  const title = blocks[0]?.startsWith("# ")
    ? blocks[0].split("\n")[0].replace(/^#\s*/, "")
    : "每日资讯";

  const items = blocks
    .filter((block) => block.startsWith("## "))
    .map((block) => {
      const lines = block.split("\n").filter(Boolean);
      return {
        title: lines[0]?.replace(/^##\s*/, "") ?? "",
        summary:
          lines
            .find((line) => line.startsWith("简述："))
            ?.replace("简述：", "") ?? "",
        url: lines.find((line) => line.startsWith("URL："))?.replace("URL：", "") ?? ""
      };
    });

  return { title, items };
}

export default function Home() {
  const [status, setStatus] = useState<RunStatus>("idle");
  const [rawCount, setRawCount] = useState(0);
  const [filteredCount, setFilteredCount] = useState(0);
  const [generatedAt, setGeneratedAt] = useState("");
  const [markdown, setMarkdown] = useState("");
  const [items, setItems] = useState<NewsItem[]>([]);
  const [error, setError] = useState("");
  const [sourceErrors, setSourceErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const isLoading = status === "fetching" || status === "summarizing";
  const today = useMemo(() => formatInputDate(), []);
  const preview = useMemo(() => markdownToPreview(markdown), [markdown]);

  async function generateNews() {
    setError("");
    setStatus("fetching");
    setRawCount(0);
    setFilteredCount(0);
    setSourceErrors([]);

    const summarizingTimer = window.setTimeout(() => {
      setStatus((currentStatus) =>
        currentStatus === "fetching" ? "summarizing" : currentStatus
      );
    }, 1200);

    try {
      const response = await fetch("/api/generate-hr-news", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          date: today,
          sources: presetSources
        })
      });

      const data = (await response.json()) as GenerateHrNewsResponse;
      window.clearTimeout(summarizingTimer);

      if (!response.ok || !data.success) {
        throw new Error(data.success ? "生成失败" : data.error);
      }

      setRawCount(data.rawCount);
      setFilteredCount(data.filteredCount);
      setMarkdown(data.markdown);
      setItems(data.items);
      setSourceErrors(data.sourceErrors ?? []);
      setGeneratedAt(new Date().toLocaleString("zh-CN", { hour12: false }));
      setStatus("completed");
    } catch (caughtError) {
      window.clearTimeout(summarizingTimer);
      setStatus("failed");
      setError(caughtError instanceof Error ? caughtError.message : "生成失败");
    }
  }

  async function copyMarkdown() {
    if (!markdown) {
      return;
    }

    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function clearResult() {
    setStatus("idle");
    setRawCount(0);
    setFilteredCount(0);
    setGeneratedAt("");
    setMarkdown("");
    setItems([]);
    setError("");
    setSourceErrors([]);
  }

  return (
    <main className="min-h-screen bg-[#f7f8fb] px-4 py-8 text-gray-950 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1100px] space-y-6">
        <header className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="grid gap-6 p-6 md:grid-cols-[1fr_auto] md:items-center">
            <div>
              <div className="mb-3 inline-flex rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-600">
                {formatChineseDate(today)}
              </div>
              <h1 className="text-3xl font-semibold tracking-normal text-gray-950 sm:text-4xl">
                人力资源每日资讯生成器
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-gray-600">
                自动抓取今日人力资源相关资讯，筛选重点新闻，并生成可直接发布的 Markdown 简报。
              </p>
            </div>

            <div className="flex flex-wrap gap-2 md:justify-end">
              <button
                type="button"
                onClick={generateNews}
                disabled={isLoading}
                className="rounded-xl bg-gray-950 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:bg-gray-800 disabled:bg-gray-400"
              >
                {isLoading ? "正在抓取并生成..." : "抓取今日资讯"}
              </button>
              <button
                type="button"
                onClick={generateNews}
                disabled={isLoading}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 transition hover:bg-gray-50 disabled:text-gray-400"
              >
                重新生成
              </button>
              <button
                type="button"
                onClick={copyMarkdown}
                disabled={!markdown}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 transition hover:bg-gray-50 disabled:text-gray-400"
              >
                {copied ? "已复制" : "复制结果"}
              </button>
              <button
                type="button"
                onClick={clearResult}
                className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-800 transition hover:bg-gray-50"
              >
                清空结果
              </button>
            </div>
          </div>
        </header>

        <section className="grid gap-4 md:grid-cols-4">
          {[
            ["当前状态", statusText[status]],
            ["原始资讯", String(rawCount)],
            ["入选候选", String(filteredCount)],
            ["生成时间", generatedAt || "-"]
          ].map(([label, value], index) => (
            <div
              key={label}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <p className="text-sm text-gray-500">{label}</p>
              <p
                className={`mt-3 text-lg font-semibold ${
                  index === 0 ? "inline-flex rounded-full px-3 py-1 text-sm" : ""
                } ${index === 0 ? statusStyles[status] : "text-gray-950"}`}
              >
                {value}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">信息源设置</h2>
              <p className="mt-1 text-sm text-gray-500">
                当前使用公开新闻列表页，后续可替换为 RSS、官网列表页或公开文章链接。
              </p>
            </div>
            <span className="text-xs font-medium text-gray-500">
              {presetSources.filter((source) => source.enabled).length} 个来源启用
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {presetSources.map((source) => (
              <div
                key={`${source.name}-${source.url}`}
                className="rounded-xl border border-gray-200 bg-gray-50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-medium text-gray-950">{source.name}</h3>
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
                    启用
                  </span>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  {sourceTypeLabel(source.type)}
                </p>
                <p className="mt-3 break-all font-mono text-xs leading-5 text-gray-600">
                  {source.url}
                </p>
              </div>
            ))}
          </div>
        </section>

        {(error || sourceErrors.length > 0) && (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {error ? <p className="font-medium text-red-700">{error}</p> : null}
            {sourceErrors.length ? (
              <div>
                <p className="font-medium">部分来源抓取失败</p>
                <ul className="mt-2 space-y-1">
                  {sourceErrors.map((sourceError) => (
                    <li key={sourceError}>{sourceError}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        )}

        <section className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <aside className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">候选新闻</h2>
              <span className="text-sm text-gray-500">{items.length} 条</span>
            </div>

            <div className="mt-4 max-h-[640px] space-y-3 overflow-auto pr-1">
              {items.length ? (
                items.map((item) => (
                  <a
                    key={`${item.title}-${item.url}`}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl border border-gray-200 p-4 transition hover:border-gray-300 hover:bg-gray-50"
                  >
                    <p className="line-clamp-2 text-sm font-medium leading-6 text-gray-950">
                      {item.title}
                    </p>
                    <p className="mt-2 text-xs text-gray-500">{item.source}</p>
                  </a>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
                  暂无候选新闻，点击抓取后会在这里显示。
                </div>
              )}
            </div>
          </aside>

          <section className="space-y-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">最终呈现</h2>
                  <p className="mt-1 text-sm text-gray-500">
                    预览发布效果，复制按钮会复制 Markdown 原文。
                  </p>
                </div>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600">
                  3-5 条精选
                </span>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-[#fbfbfd] p-6">
                {markdown ? (
                  <article className="space-y-5">
                    <h3 className="border-b border-gray-200 pb-4 text-2xl font-semibold">
                      {preview.title}
                    </h3>
                    {preview.items.length ? (
                      preview.items.map((item) => (
                        <section
                          key={`${item.title}-${item.url}`}
                          className="rounded-xl border border-gray-200 bg-white p-5"
                        >
                          <h4 className="text-base font-semibold leading-7">
                            {item.title}
                          </h4>
                          <p className="mt-3 text-sm leading-7 text-gray-700">
                            {item.summary}
                          </p>
                          <p className="mt-3 break-all font-mono text-xs leading-5 text-gray-500">
                            {item.url}
                          </p>
                        </section>
                      ))
                    ) : (
                      <p className="text-sm leading-7 text-gray-600">
                        今日暂无重要人力资源资讯。
                      </p>
                    )}
                  </article>
                ) : (
                  <div className="flex min-h-[300px] items-center justify-center rounded-xl border border-dashed border-gray-300 text-sm text-gray-500">
                    暂无结果
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-lg font-semibold">Markdown 原文</h2>
                <button
                  type="button"
                  onClick={copyMarkdown}
                  disabled={!markdown}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-800 transition hover:bg-gray-50 disabled:text-gray-400"
                >
                  {copied ? "已复制" : "复制"}
                </button>
              </div>
              <textarea
                value={markdown || "暂无结果"}
                onChange={(event) => setMarkdown(event.target.value)}
                className="min-h-[280px] w-full resize-y rounded-xl border border-gray-200 bg-gray-50 p-4 font-mono text-sm leading-6 text-gray-900 outline-none transition focus:border-gray-400 focus:bg-white"
                spellCheck={false}
              />
            </div>
          </section>
        </section>

        <footer className="pb-4 text-sm text-gray-500">
          提示：如果某些网页无法抓取，请优先使用 RSS、新闻列表页或可公开访问的网页链接。
        </footer>
      </div>
    </main>
  );
}
