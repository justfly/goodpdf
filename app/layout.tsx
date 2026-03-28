import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geist = Geist({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "goodpdf - AI PDF 優化器",
  description: "使用 AI 技術優化您的 PDF，提升畫質、清除浮水印、重新設計排版",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-TW">
      <body className={geist.className}>{children}</body>
    </html>
  );
}
