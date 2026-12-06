import type { Alert, Memory } from "@/lib/types";

export type DedupedAlert = Alert & { firstSeen: string; lastSeen: string; firstDetail: string; lastDetail: string; eventCount: number; alertIds: string[] };
const fingerprint = (alert: Alert) => alert.srcIp === "?" && alert.host === "?"
  ? alert.rule + "|unscoped|" + alert.id
  : alert.rule + "|" + alert.srcIp + "|" + alert.host;

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}


function text(value: unknown, fallback: string): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : fallback;
}

function scalarPath(value: unknown, ...paths: string[][]): unknown {
  for (const path of paths) {
    let current: unknown = value;
    for (const segment of path) current = asRecord(current)?.[segment];
    if ((typeof current === "string" || typeof current === "number") && current !== "") return current;
  }
  return undefined;
}

export function standardizeAlerts(input: unknown[]): { alerts: Alert[]; rejected: number } {
  const alerts: Alert[] = [];
  for (const [index, value] of input.entries()) {
    const raw = asRecord(value);
    if (!raw) continue;
    const timestamp = text(scalarPath(raw, ["timestamp"], ["@timestamp"], ["event", "created"], ["event", "start"]), "");
    if (!timestamp || !Number.isFinite(Date.parse(timestamp))) continue;
    const rawLog = asRecord(raw.raw_log) ?? asRecord(raw.raw_payload) ?? asRecord(raw.event) ?? raw;
    const sourceIp = text(scalarPath(raw, ["srcIp"], ["src_ip"], ["source", "ip"], ["source", "address"]), "?");
    const destinationIp = text(scalarPath(raw, ["dstIp"], ["dst_ip"], ["destination", "ip"], ["destination", "address"]), "?");
    const severityValue = text(scalarPath(raw, ["severity"], ["log", "level"]), "medium").toLowerCase();
    const severity = ["critical", "crit", "fatal"].includes(severityValue) ? "critical"
      : ["high", "error"].includes(severityValue) ? "high"
        : ["low", "info", "informational"].includes(severityValue) ? "low" : "medium";
    const detail = text(scalarPath(raw, ["detail"], ["message"], ["event", "original"], ["summary"]), JSON.stringify(raw));
    alerts.push({
      id: text(scalarPath(raw, ["id"], ["alert_id"], ["event", "id"]), `ALERT-IMPORTED-${index + 1}`),
      timestamp,
      source: text(scalarPath(raw, ["source"], ["source_tool"], ["source", "name"], ["observer", "name"]), "Imported telemetry"),
      rule: text(scalarPath(raw, ["rule"], ["rule_id"], ["rule", "id"], ["rule", "name"]), "UNKNOWN_RULE"),
      severity,
      host: text(scalarPath(raw, ["host"], ["host", "name"], ["host", "hostname"], ["agent", "name"]), "?"),
      user: text(scalarPath(raw, ["user"], ["user", "name"], ["user", "id"]), "?"),
      srcIp: sourceIp,
      dstIp: destinationIp,
      detail,
      raw_log: rawLog,
      encoded_segment_utf16le: text(scalarPath(raw, ["encoded_segment_utf16le"], ["encoded_segment"], ["raw_payload", "encoded_segment"]), "") || undefined,
      encoded_segment_utf8: text(scalarPath(raw, ["encoded_segment_utf8"]), "") || undefined,
    });
  }
  return { alerts, rejected: input.length - alerts.length };
}

export function deduplicateAlerts(alerts: Alert[], windowMinutes = 15): DedupedAlert[] {
  const ordered = [...alerts].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const result: DedupedAlert[] = [];
  const latestByKey = new Map<string, DedupedAlert>();
  for (const alert of ordered) {
    const key = fingerprint(alert);
    const previous = latestByKey.get(key);
    if (previous && Date.parse(alert.timestamp) - Date.parse(previous.lastSeen) <= windowMinutes * 60_000) {
      previous.lastSeen = alert.timestamp;
      previous.lastDetail = alert.detail;
      previous.eventCount += 1;
      previous.alertIds.push(alert.id);
      continue;
    }
    const grouped: DedupedAlert = { ...alert, firstSeen: alert.timestamp, lastSeen: alert.timestamp, firstDetail: alert.detail, lastDetail: alert.detail, eventCount: 1, alertIds: [alert.id] };
    result.push(grouped);
    latestByKey.set(key, grouped);
  }
  return result;
}

export function clusterAlerts(alerts: Alert[], windowHours = 2): Alert[][] {
  const parent = alerts.map((_, index) => index);
  const find = (index: number): number => parent[index] === index ? index : (parent[index] = find(parent[index]));
  const union = (left: number, right: number) => { const a = find(left); const b = find(right); if (a !== b) parent[b] = a; };
  const entities = (alert: Alert) => [alert.host, alert.user, alert.srcIp, alert.dstIp].filter(value => value && value !== "—" && value !== "?");
  for (let left = 0; left < alerts.length; left += 1) {
    for (let right = left + 1; right < alerts.length; right += 1) {
      const closeInTime = Math.abs(Date.parse(alerts[left].timestamp) - Date.parse(alerts[right].timestamp)) <= windowHours * 3_600_000;
      if (closeInTime && entities(alerts[left]).some(entity => entities(alerts[right]).includes(entity))) union(left, right);
    }
  }
  const clusters = new Map<number, Alert[]>();
  alerts.forEach((alert, index) => { const root = find(index); const group = clusters.get(root) ?? []; group.push(alert); clusters.set(root, group); });
  return [...clusters.values()];
}

export function retrieveMemories(alert: Alert, memories: Memory[], now = new Date().toISOString().slice(0, 10)) {
  return memories.filter(memory => memory.status === "active" && memory.expires > now).map(memory => {
    const metadataMatches = [[memory.host, alert.host], [memory.user, alert.user], [memory.rule, alert.rule], [memory.target, alert.dstIp]]
      .filter(([stored]) => stored !== "ALL_CORPORATE_ENDPOINTS" && stored !== "ALL_USERS")
      .filter(([stored, observed]) => stored === observed).length;
    const matchesScopedGuidance = (memory.kind === "missed_detection" || memory.kind === "analyst_guidance")
      && memory.host === alert.host
      && memory.user === alert.user
      && memory.rule === alert.rule
      && [alert.srcIp, alert.dstIp].includes(memory.target);
    if ((memory.kind === "missed_detection" || memory.kind === "analyst_guidance") && !matchesScopedGuidance) return null;
    const sharedBehavior = memory.rule === alert.rule && (alert.detail.toLowerCase().includes("backup") || alert.dstIp.startsWith("10."));
    if (!metadataMatches && !sharedBehavior && !matchesScopedGuidance) return null;
    const hostChanged = memory.host !== "ALL_CORPORATE_ENDPOINTS" && memory.host !== alert.host;
    const matchChannel = sharedBehavior && hostChanged ? "semantic" : metadataMatches && sharedBehavior ? "both" : metadataMatches ? "metadata" : "semantic";
    return { memory, metadataMatches, matchChannel };
  }).filter((match): match is NonNullable<typeof match> => match !== null).sort((a, b) => Number(["missed_detection", "analyst_guidance"].includes(b.memory.kind ?? "")) - Number(["missed_detection", "analyst_guidance"].includes(a.memory.kind ?? "")) || b.metadataMatches - a.metadataMatches);
}
