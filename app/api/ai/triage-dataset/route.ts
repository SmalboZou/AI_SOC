import { NextResponse } from "next/server";
import { z } from "zod";
import type { Memory } from "@/lib/types";
import { runSocWorkflow } from "@/lib/soc-workflow";

const MemorySchema = z.object({
  id: z.string(),
  status: z.enum(["active", "expired", "inactive"]),
  kind: z.enum(["benign_context", "missed_detection", "analyst_guidance"]).optional(),
  host: z.string(),
  user: z.string(),
  rule: z.string(),
  target: z.string(),
  summary: z.string(),
  boundaries: z.string(),
  expires: z.string(),
  hits: z.number().default(0),
});

const ToolSchema = z.enum(["decode_base64", "query_cmdb", "query_change_tickets", "query_threat_intel", "query_users", "retrieve_memory"]);
const SkillSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  triggers: z.array(z.string().min(1).max(120)).min(1).max(20),
  steps: z.array(z.string().min(1).max(500)).max(30),
  boundaries: z.string().min(1).max(2000),
  tools: z.array(ToolSchema).max(10),
});

const RequestSchema = z.object({
  alerts: z.array(z.unknown()).min(1).max(5000),
  memories: z.array(MemorySchema).default([]),
  skills: z.array(SkillSchema).max(30).default([]),
  mode: z.enum(["offline", "live"]).default("offline"),
});

export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "请求内容无效", details: parsed.error.flatten() }, { status: 400 });
  try {
    const result = await runSocWorkflow(parsed.data.alerts, parsed.data.memories as Memory[], parsed.data.mode, parsed.data.skills);
    const liveRequested = parsed.data.mode === "live";
    const modelConfigured = Boolean(process.env.AI_API_KEY);
    return NextResponse.json({
      ...result,
      fallbackUsed: !liveRequested || result.execution.modelCalls.succeeded < result.execution.modelCalls.attempted,
      degraded: liveRequested && result.execution.modelCalls.succeeded < result.execution.modelCalls.attempted,
      message: liveRequested && !modelConfigured ? "未配置服务端 AI_API_KEY，已返回确定性流程结果。" : undefined,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "处理告警数据集失败";
    const status = message.includes("5000") ? 413 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
