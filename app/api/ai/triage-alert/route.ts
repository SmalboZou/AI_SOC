import { NextResponse } from "next/server";
import { z } from "zod";
import type { Memory } from "@/lib/types";
import { runSocWorkflow } from "@/lib/soc-workflow";

const AlertSchema = z.object({
  id: z.string().optional(),
  alert_id: z.string().optional(),
}).passthrough();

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

const RequestSchema = z.object({
  alert: AlertSchema,
  memories: z.array(MemorySchema).default([]),
  mode: z.enum(["offline", "live"]).default("offline"),
});

export async function POST(request: Request) {
  const parsed = RequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "请求内容无效", details: parsed.error.flatten() }, { status: 400 });
  try {
    const result = await runSocWorkflow([parsed.data.alert], parsed.data.memories as Memory[], parsed.data.mode);
    const fallbackUsed = parsed.data.mode === "offline" || result.execution.modelCalls.succeeded === 0;
    return NextResponse.json({
      incident: result.cases[0] ?? null,
      tool_calls_trace: result.cases[0]?.investigation?.toolTrace ?? [],
      fallbackUsed,
      degraded: parsed.data.mode === "live" && fallbackUsed,
      execution: result.execution,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "告警调查失败";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
