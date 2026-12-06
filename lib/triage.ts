import type { Alert, CaseIncident, Memory } from "@/lib/types";
import { retrieveMemories } from "@/lib/pipeline";

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" ? value as Record<string, unknown> : undefined;
}

export function evaluateAlert(alert: Alert, memories: Memory[]): CaseIncident {
  const recall = retrieveMemories(alert, memories);
  const memory = recall.find(match => match.memory.kind === "missed_detection")?.memory
    ?? recall.find(match => match.memory.kind === "analyst_guidance")?.memory
    ?? recall.find(match => match.memory.user === alert.user)?.memory
    ?? recall[0]?.memory;
  const hour = Number(alert.timestamp.slice(11, 13));
  const weekdayInBeijing = new Date(Date.parse(alert.timestamp) + 8 * 60 * 60 * 1000).getUTCDay();
  const withinBackupWindow = hour >= 2 && hour < 3 && weekdayInBeijing === 2;
  const rawLog = record(alert.raw_log);
  const authenticationContext = record(rawLog?.authenticationContext);
  const mfaPassed = authenticationContext?.mfaPassed === true
    || (authenticationContext?.mfaPassed !== false && Number(authenticationContext?.authenticationStep ?? 0) >= 2);
  const knownMaliciousAddress = [alert.srcIp, alert.dstIp].some(address => ["45.142.212.99", "185.220.101.42"].includes(address));
  const isIdentityRule = alert.rule === "IAM_IMPOSSIBLE_TRAVEL";
  const identityAddress = alert.srcIp;
  const identityBoundaryViolated = isIdentityRule && Boolean(memory && (identityAddress !== memory.target || !mfaPassed));
  const backupBoundaryViolated = alert.rule === "EDR_ENCODED_POWERSHELL"
    && Boolean(memory && (alert.dstIp !== memory.target || !withinBackupWindow));
  const matchesCorrectionMemory = memory?.kind === "missed_detection";
  const requiresGuidedReview = memory?.kind === "analyst_guidance";
  const breach = knownMaliciousAddress || identityBoundaryViolated || backupBoundaryViolated || matchesCorrectionMemory;
  const semantic = Boolean(memory && alert.host !== memory.host && !breach);
  const autoArchive = Boolean(memory && !breach && !semantic && !requiresGuidedReview);
  const bucket = breach ? "priority_action" : autoArchive ? "auto_archived" : "pending_verification";
  const status = breach
    ? "边界异常 · 升级处置"
    : requiresGuidedReview
      ? "命中分析师指导记忆 · 待人工复核"
      : autoArchive
      ? "命中有效记忆 · 自动归档"
      : semantic
        ? "主机范围变化 · 待人工核验"
        : "等待分析师核验";
  const title = isIdentityRule
    ? breach ? "身份认证超出记忆边界" : "身份认证与有效记忆匹配"
    : alert.rule === "EDR_ENCODED_POWERSHELL"
      ? breach ? "编码 PowerShell 触发边界异常" : semantic ? "新主机命中运维行为记忆" : "运维脚本命中有效记忆"
      : `${alert.rule} 告警需要核验`;
  const explanation = isIdentityRule
    ? `来源 IP ${identityAddress}，MFA ${mfaPassed ? "通过" : "未通过或未记录"}。${memory ? `记忆边界要求来源为 ${memory.target} 并通过 MFA。` : "未找到匹配的有效身份记忆。"}`
    : `告警 ${alert.id} 来自 ${alert.source}，规则为 ${alert.rule}。${memory ? `匹配记忆 ${memory.id}，目标边界为 ${memory.target}。` : "未找到匹配的有效记忆。"}`;
  const observation = isIdentityRule
    ? `身份平台记录 ${alert.user} 从 ${identityAddress} 发起登录，设备为 ${alert.host}，MFA ${mfaPassed ? "通过" : "未通过或未记录"}。`
    : alert.rule === "EDR_ENCODED_POWERSHELL"
      ? `终端进程由 ${String(rawLog?.ParentImage ?? "未知父进程")} 启动，命令行${String(rawLog?.CommandLine ?? "").includes("EncodedCommand") ? "包含编码参数" : "包含脚本参数"}，网络目标为 ${alert.dstIp}。`
      : alert.detail;
  const interpretation = breach
    ? matchesCorrectionMemory
      ? `该事件命中人工确认的误归档纠偏记忆 ${memory.id}。按照纠偏边界进入高危复核，避免再次自动归档。`
      : isIdentityRule
      ? `召回记忆 ${memory?.id ?? ""} 要求来源 IP 为 ${memory?.target ?? "记忆中规定的地址"} 且 MFA 通过。当前记录至少一项不符合，因此升级处置。`
      : `该告警命中当前演示规则中的风险条件。${memory ? `记忆 ${memory.id} 的允许目标为 ${memory.target}，本次告警没有满足该边界。` : "当前没有可用于降低风险的有效记忆。"}`
    : requiresGuidedReview
      ? `命中分析师指导记忆 ${memory?.id}。该记忆要求复核分析师已修订的处置方案，当前案件转入人工核验，不自动归档或执行。`
      : autoArchive
      ? `主机、账号、目标和运行窗口均符合有效记忆 ${memory?.id} 的范围，因此进入自动归档。`
      : semantic
        ? `行为和目标与记忆 ${memory?.id} 相符，但主机 ${alert.host} 不在记忆登记范围内，因此需要人工确认后再扩展记忆。`
        : `当前没有找到能解释这条告警的有效记忆。现有日志只说明检测规则被触发，仍需补充业务上下文。`;

  return {
    id: alert.id.replace("ALERT", "CASE-LIVE"),
    title,
    bucket,
    verdict: breach ? "true_positive" : autoArchive ? "benign_fp" : "inconclusive",
    severity: breach ? "critical" : alert.severity,
    confidence: breach ? .98 : autoArchive ? .99 : semantic ? .74 : .58,
    start: alert.timestamp.slice(11, 19),
    end: alert.timestamp.slice(11, 19),
    count: 1,
    host: alert.host,
    user: alert.user,
    department: "演示环境",
    sop: isIdentityRule ? "SOP-03 · 异常登录核验" : "SOP-01 · 告警边界核验",
    status,
    rule: alert.rule,
    memory: memory?.id,
    source: memory ? `记忆召回 · ${recall.find(match => match.memory.id === memory.id)?.matchChannel}` : "未召回有效记忆",
    summary: explanation,
    steps: [{
      alertId: alert.id,
      time: alert.timestamp.slice(11, 19),
      source: alert.source,
      technique: isIdentityRule ? "T1078" : alert.rule === "EDR_ENCODED_POWERSHELL" ? "T1059.001" : "—",
      summary: alert.detail,
      evidence: String(alert.raw_log?.schema_ref ?? alert.rule),
    }],
    evidence: [{
      label: isIdentityRule ? "身份认证与记忆边界" : "终端行为与记忆边界",
      observation,
      interpretation,
      anchor: alert.id,
    }],
  };
}

export function decodeBase64(value: string): string {
  try { return new TextDecoder().decode(Uint8Array.from(atob(value), character => character.charCodeAt(0))); }
  catch { return "无法解码该载荷"; }
}
