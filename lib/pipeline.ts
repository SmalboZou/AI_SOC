import type { Alert, Memory } from "@/lib/types";

export type DedupedAlert = Alert & { firstSeen: string; lastSeen: string; eventCount: number; };
const fingerprint = (alert: Alert) => `${alert.rule}|${alert.srcIp}|${alert.host}`;

export function deduplicateAlerts(alerts: Alert[], windowMinutes = 15): DedupedAlert[] {
  const ordered = [...alerts].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const result: DedupedAlert[] = [];
  const latestByKey = new Map<string, DedupedAlert>();
  for (const alert of ordered) {
    const key = fingerprint(alert);
    const previous = latestByKey.get(key);
    if (previous && Date.parse(alert.timestamp) - Date.parse(previous.lastSeen) <= windowMinutes * 60_000) {
      previous.lastSeen = alert.timestamp;
      previous.eventCount += 1;
      continue;
    }
    const grouped: DedupedAlert = { ...alert, firstSeen: alert.timestamp, lastSeen: alert.timestamp, eventCount: 1 };
    result.push(grouped);
    latestByKey.set(key, grouped);
  }
  return result;
}

export function clusterAlerts(alerts: Alert[], windowHours = 2): Alert[][] {
  const parent = alerts.map((_, index) => index);
  const find = (index: number): number => parent[index] === index ? index : (parent[index] = find(parent[index]));
  const union = (left: number, right: number) => { const a = find(left); const b = find(right); if (a !== b) parent[b] = a; };
  const entities = (alert: Alert) => [alert.host, alert.user, alert.srcIp, alert.dstIp].filter(value => value && value !== "—");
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
    const sharedBehavior = memory.rule === alert.rule && (alert.detail.toLowerCase().includes("backup") || alert.dstIp.startsWith("10."));
    if (!metadataMatches && !sharedBehavior) return null;
    const hostChanged = memory.host !== "ALL_CORPORATE_ENDPOINTS" && memory.host !== alert.host;
    const matchChannel = sharedBehavior && hostChanged ? "semantic" : metadataMatches && sharedBehavior ? "both" : metadataMatches ? "metadata" : "semantic";
    return { memory, metadataMatches, matchChannel };
  }).filter((match): match is NonNullable<typeof match> => match !== null).sort((a, b) => b.metadataMatches - a.metadataMatches);
}
