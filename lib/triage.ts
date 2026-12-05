import type { Alert, CaseIncident, Memory } from "@/lib/types";
import { retrieveMemories } from "@/lib/pipeline";

export function evaluateAlert(alert: Alert, memories: Memory[]): CaseIncident {
  const recall = retrieveMemories(alert, memories);
  const memory = recall.find(match => match.memory.user === alert.user)?.memory ?? recall[0]?.memory;
  const hour = Number(alert.timestamp.slice(11, 13));
  const weekdayInBeijing = new Date(Date.parse(alert.timestamp) + 8 * 60 * 60 * 1000).getUTCDay();
  const withinBackupWindow = hour >= 2 && hour < 3 && weekdayInBeijing === 2;
  const knownMaliciousDestination = ["45.142.212.99", "185.220.101.42"].includes(alert.dstIp);
  const breach = knownMaliciousDestination || Boolean(memory && (alert.dstIp !== memory.target || !withinBackupWindow));
  const semantic = Boolean(memory && alert.host !== memory.host && !breach);
  const autoArchive = Boolean(memory && !breach && !semantic);
  const bucket = breach ? "priority_action" : autoArchive ? "auto_archived" : "pending_verification";
  return {
    id: alert.id.replace("ALERT", "CASE-LIVE"), title: breach ? "记忆边界触发：服务账号出现异常外联" : autoArchive ? "已知运维备份行为再次出现" : semantic ? "新扩容节点匹配运维脚本行为" : "新告警等待分析师核验",
    bucket, verdict: breach ? "true_positive" : autoArchive ? "benign_fp" : "inconclusive", severity: breach ? "critical" : alert.severity,
    confidence: breach ? .98 : autoArchive ? .99 : semantic ? .74 : .58, start: alert.timestamp.slice(11, 19), end: alert.timestamp.slice(11, 19), count: 1,
    host: alert.host, user: alert.user, department: "基础架构运维部", sop: "SOP-01 可疑编码脚本", status: breach ? "边界越界 · 已升级" : autoArchive ? "命中记忆 · 自动归档" : "语义偏移 · 待人工核验",
    memory: memory?.id, source: breach ? "越界红线：目标 IP / 时间不符" : semantic ? "语义通道召回 · 主机范围待扩展" : memory ? `元数据 + 语义双路召回 · ${recall.find(match => match.memory.id === memory.id)?.matchChannel}` : "无有效记忆命中",
    summary: breach ? `记忆 ${memory?.id} 命中账号与规则，但目标地址 ${alert.dstIp} 超出边界 ${memory?.target}。良性记忆已被推翻，升级为高危调查。` : autoArchive ? `告警与 ${memory?.id} 的主机、账号、目标地址及凌晨运行边界完全吻合，可自动归档。` : semantic ? `行为语义与 ${memory?.id} 匹配，且目标为内网冷备机；新主机需要人工确认后扩展记忆范围。` : "未检索到可解释该告警的有效业务记忆。",
    steps: [{ alertId: alert.id, time: alert.timestamp.slice(11, 19), source: alert.source, technique: "T1059.001", summary: alert.detail, evidence: memory ? `记忆召回 ${memory.id} · ${breach ? "触发越界红线" : semantic ? "语义匹配，元数据偏移" : "所有边界吻合"}` : "等待分析师结合业务上下文核验" }],
    evidence: [{ tool: "retrieve_context_memory", input: `${alert.host} · ${alert.user} · ${alert.dstIp}`, output: memory ? `${memory.id} · ${breach ? "boundary violation" : semantic ? "semantic" : "metadata + semantic"}` : "active memories: 0", conclusion: breach ? "目标 IP 越界，推翻良性记忆并升级 [Boundary]" : semantic ? "语义召回命中，主机元数据有偏移 [Memory]" : autoArchive ? "记忆边界全部吻合 [Memory]" : "没有可用记忆，待人工调查 [Memory]" }]
  };
}

export function decodeBase64(value: string): string {
  try { return new TextDecoder().decode(Uint8Array.from(atob(value), character => character.charCodeAt(0))); }
  catch { return "无法解码该载荷"; }
}
