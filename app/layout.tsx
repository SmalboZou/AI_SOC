import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SOC Triage Copilot | 安全运营中心",
  description: "可溯源的 AI 安全告警分诊工作台",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode; }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
