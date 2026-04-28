import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "人力资源每日资讯生成器",
  description: "自动抓取今日人力资源相关资讯，生成 Markdown 简报。"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
