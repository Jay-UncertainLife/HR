export type SourceType = "rss" | "web" | "wechat" | "rss_or_web";

export type NewsSource = {
  name: string;
  type: SourceType;
  url: string;
  enabled: boolean;
};

export type NewsItem = {
  title: string;
  summary?: string;
  url: string;
  publishedAt?: string;
  source: string;
};

export type GenerateHrNewsRequest = {
  date: string;
  sources: NewsSource[];
};

export type GenerateHrNewsSuccessResponse = {
  success: true;
  date: string;
  rawCount: number;
  filteredCount: number;
  markdown: string;
  items: NewsItem[];
  sourceErrors?: string[];
};

export type GenerateHrNewsErrorResponse = {
  success: false;
  error: string;
};

export type GenerateHrNewsResponse =
  | GenerateHrNewsSuccessResponse
  | GenerateHrNewsErrorResponse;
