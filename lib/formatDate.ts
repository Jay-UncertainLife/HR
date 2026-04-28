export function formatChineseDate(dateInput: string | Date): string {
  const date =
    typeof dateInput === "string" ? new Date(`${dateInput}T00:00:00`) : dateInput;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}年${month}月${day}日`;
}

export function formatInputDate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function emptyDailyMarkdown(): string {
  return "# 每日资讯\n\n今日暂无重要人力资源资讯。";
}
