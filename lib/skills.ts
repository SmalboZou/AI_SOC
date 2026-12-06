import assets from "@/data/context/cmdb_assets.json";
import users from "@/data/context/users_directory.json";
import tickets from "@/data/context/change_tickets.json";
import threatIntel from "@/data/context/threat_intel.json";
import type { Alert, Memory } from "@/lib/types";
import { retrieveMemories } from "@/lib/pipeline";

export type ToolId = "decode_base64" | "query_cmdb" | "query_change_tickets" | "query_threat_intel" | "query_users" | "retrieve_memory";
export type SopSkill = { id: string; name: string; triggers: string[]; steps: string[]; boundaries: string; tools: ToolId[] };
export type ToolTrace = { id: ToolId; name: string; permission: "read_only" | "local_compute"; input: string; output: string; evidenceRef: string };

export const defaultSkills: SopSkill[] = [
  { id: "SOP-01", name: "可疑编码脚本调查", triggers: ["EDR_ENCODED_POWERSHELL", "powershell", "encoded"], steps: ["解码命令载荷并提取访问目标", "核验父进程和执行主机", "查询变更窗口和上下文记忆", "比对目标地址的威胁情报"], boundaries: "目标命中恶意情报、超出批准目标或执行窗口时升级高危。", tools: ["decode_base64", "query_cmdb", "query_change_tickets", "retrieve_memory", "query_threat_intel"] },
  { id: "SOP-02", name: "异地登录核验", triggers: ["IAM_IMPOSSIBLE_TRAVEL", "identity", "login"], steps: ["核验来源 IP 和地理信誉", "检查用户岗位与 MFA 状态", "检索身份登录边界记忆"], boundaries: "来源不在企业 VPN 范围或 MFA 未通过时升级高危。", tools: ["query_threat_intel", "query_users", "retrieve_memory"] },
  { id: "SOP-03", name: "敏感数据导出调查", triggers: ["DLP_BULK_CUSTOMER_EXPORT", "dlp", "export"], steps: ["核验用户部门和访问权限", "查询审批工单和业务时间窗", "检索相似导出记忆"], boundaries: "缺少审批或存在外发证据时保留人工核验或升级，不自动归档。", tools: ["query_users", "query_change_tickets", "retrieve_memory"] },
  { id: "SOP-04", name: "SSH 暴力破解调查", triggers: ["SSH_BRUTE_FORCE", "ssh", "brute"], steps: ["聚合认证失败次数与时间窗口", "核验来源 IP 信誉", "检查目标资产边界"], boundaries: "持续成功认证或命中恶意来源时升级高危。", tools: ["query_threat_intel", "query_cmdb"] },
  { id: "SOP-05", name: "终端驱动与未知行为核验", triggers: ["DRIVER", "UNSIGNED", "MAIL", "MACRO"], steps: ["核验主机资产与用户", "查询相关部署变更", "检查关联外部地址信誉"], boundaries: "缺少来源或存在异常外联时保持待核验或升级。", tools: ["query_cmdb", "query_users", "query_change_tickets", "query_threat_intel"] },
];

const assetRows = assets as Array<Record<string, string>>;
const userRows = users as Array<Record<string, unknown>>;
const ticketRows = tickets as Array<Record<string, unknown>>;
const intelRows = threatIntel as Array<Record<string, string | number>>;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? value as Record<string, unknown> : undefined;
}

function strings(value: unknown, key = ""): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(item => strings(item, key));
  const object = record(value);
  if (!object) return [];
  return Object.entries(object).flatMap(([childKey, child]) => strings(child, childKey));
}

function findEncodedPayload(alert: Alert): string | undefined {
  if (alert.encoded_segment_utf16le || alert.encoded_segment_utf8) return alert.encoded_segment_utf16le ?? alert.encoded_segment_utf8;
  const raw = record(alert.raw_log);
  const entries = Object.entries(raw ?? {}).flatMap(([key, value]) => strings(value, key).map(text => ({ key, text })));
  const explicit = entries.find(entry => /encoded_segment|encodedcommand/i.test(entry.key) && /^[A-Za-z0-9+/]+={0,2}$/.test(entry.text));
  if (explicit) return explicit.text;
  for (const { text } of entries) {
    const match = text.match(/(?:-enc(?:odedcommand)?\s+)([A-Za-z0-9+/]{12,}={0,2})/i);
    if (match) return match[1];
  }
  return undefined;
}

function decodeBase64Payload(value: string): string {
  try {
    const bytes = Uint8Array.from(atob(value), character => character.charCodeAt(0));
    const utf16 = new TextDecoder("utf-16le").decode(bytes).replaceAll("\0", "").trim();
    if (/^[\x20-\x7e]+$/.test(utf16)) return utf16;
    return new TextDecoder("utf-8").decode(bytes).replaceAll("\0", "").trim();
  } catch {
    return "载荷无法解码";
  }
}

function routeMatch(skill: SopSkill, alert: Alert): boolean {
  const haystack = `${alert.rule} ${alert.source} ${alert.detail}`.toLowerCase();
  return skill.triggers.some(trigger => haystack.includes(trigger.toLowerCase()));
}

export function routeSkill(alertsInCase: Alert[], customSkills: SopSkill[] = []): SopSkill {
  const skills = [...customSkills, ...defaultSkills];
  for (const skill of skills) {
    const matchesCase = alertsInCase.some(alert => routeMatch(skill, alert));
    if (matchesCase) return skill;
  }
  return defaultSkills[4];
}

function contextFor(alert: Alert) {
  const asset = assetRows.find(item => item.host_id === alert.host || item.internal_ip === alert.srcIp || item.internal_ip === alert.dstIp);
  const user = userRows.find(item => item.user_id === alert.user || item.email === alert.user || item.user_id === alert.user.split("@")[0]);
  const ips = new Set([alert.srcIp, alert.dstIp]);
  const intel = intelRows.filter(item => typeof item.ip === "string" && ips.has(item.ip));
  const epoch = Date.parse(alert.timestamp);
  const changes = ticketRows.filter(ticket => {
    const relatedAssets = Array.isArray(ticket.related_assets) ? ticket.related_assets : [];
    const inWindow = epoch >= Date.parse(String(ticket.window_start)) && epoch <= Date.parse(String(ticket.window_end));
    return relatedAssets.includes(alert.host) && inWindow;
  });
  return { asset, user, intel, changes };
}

export function executeTools(alertsInCase: Alert[], skill: SopSkill, memories: Memory[]): ToolTrace[] {
  const traces: ToolTrace[] = [];
  for (const toolId of skill.tools) {
    const toolName: Record<ToolId, string> = {
      decode_base64: "载荷解码器",
      query_cmdb: "资产目录查询",
      query_change_tickets: "变更单查询",
      query_threat_intel: "威胁情报查询",
      query_users: "员工目录查询",
      retrieve_memory: "上下文记忆检索",
    };
    const evidence = alertsInCase.map(alert => {
      const context = contextFor(alert);
      if (toolId === "decode_base64") {
        const payload = findEncodedPayload(alert);
        return payload ? `${alert.id}: ${decodeBase64Payload(payload)}` : `${alert.id}: 未发现可解码的 Base64 载荷`;
      }
      if (toolId === "query_cmdb") return `${alert.id}: ${context.asset ? `${context.asset.host_id} · ${context.asset.role} · criticality=${context.asset.criticality}` : `未找到主机 ${alert.host} 的资产记录`}`;
      if (toolId === "query_change_tickets") return `${alert.id}: ${context.changes.length ? context.changes.map(ticket => `${ticket.ticket_id} ${ticket.status} ${ticket.title}`).join("; ") : "未发现与该主机和事件时间匹配的已登记变更"}`;
      if (toolId === "query_threat_intel") return `${alert.id}: ${context.intel.length ? context.intel.map(item => `${item.ip} ${item.verdict} risk=${item.risk_score} ${item.category}`).join("; ") : "来源和目标 IP 未命中本地威胁情报表"}`;
      if (toolId === "query_users") return `${alert.id}: ${context.user ? `${context.user.user_id} · ${context.user.department} · ${context.user.title} · privilege=${context.user.privilege_level}` : `未找到用户 ${alert.user} 的目录记录`}`;
      const matches = retrieveMemories(alert, memories);
      return `${alert.id}: ${matches.length ? matches.map(match => `${match.memory.id} (${match.matchChannel}, ${match.metadataMatches} 个元数据字段)`).join("; ") : "无有效范围内的记忆命中"}`;
    });
    traces.push({
      id: toolId,
      name: toolName[toolId],
      permission: toolId === "decode_base64" ? "local_compute" : "read_only",
      input: alertsInCase.map(alert => alert.id).join(", "),
      output: evidence.join(String.fromCharCode(10)),
      evidenceRef: alertsInCase.map(alert => `[${alert.id}]`).join(" "),
    });
  }
  return traces;
}

export function enrichAlert(alert: Alert) {
  return contextFor(alert);
}

export function findMaliciousEvidence(alertsInCase: Alert[], traces: ToolTrace[]): string[] {
  const threatTrace = traces.find(trace => trace.id === "query_threat_intel")?.output ?? "";
  const decodedTrace = traces.find(trace => trace.id === "decode_base64")?.output ?? "";
  const evidence: string[] = [];
  for (const alert of alertsInCase) {
    const alertIntel = threatTrace.split(String.fromCharCode(10)).filter(line => line.startsWith(`${alert.id}:`));
    const alertDecoded = decodedTrace.split(String.fromCharCode(10)).find(line => line.startsWith(`${alert.id}:`)) ?? "";
    const addresses = `${alert.srcIp} ${alert.dstIp} ${alertDecoded}`.match(/(?:\d{1,3}\.){3}\d{1,3}/g) ?? [];
    for (const ip of new Set(addresses)) {
      const matchingIntel = alertIntel.some(line => line.includes(ip) && /\b(?:malicious)\b/.test(line));
      if (matchingIntel) evidence.push(`${alert.id}: ${ip} confirmed by local threat intelligence`);
    }
  }
  return [...new Set(evidence)];
}
