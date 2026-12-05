import { describe, expect, it } from "vitest";
import { alerts, cases, initialMemories } from "@/data/seed";
import { evaluateAlert } from "@/lib/triage";
import { clusterAlerts, deduplicateAlerts, retrieveMemories } from "@/lib/pipeline";

describe("SOC demo seed data", () => {
  it("contains 120 raw alerts and five cases", () => { expect(alerts).toHaveLength(120); expect(cases).toHaveLength(5) ;});
  it("keeps active and expired seed memories distinct", () => { expect(initialMemories.filter(m => m.status === "active")).toHaveLength(2); expect(initialMemories.some(m => m.expires < "2026-12-05")).toBe(true) ;});
});
describe("memory boundaries", () => {
  const memory = { id: "MEM-2026-003", status: "active" as const, host: "JUMP-SERVER-01", user: "svc_backup", rule: "EDR_ENCODED_POWERSHELL", target: "10.20.8.15", summary: "scheduled backup", boundaries: "Tuesday backup window", expires: "2027-03-05", hits: 0 };
  const alert = (dstIp: string, timestamp: string, host = "JUMP-SERVER-01") => ({ id: "ALERT-LIVE", timestamp, source: "Endpoint EDR", rule: memory.rule, severity: "high", host, user: memory.user, srcIp: "10.10.2.10", dstIp, detail: "encoded powershell" });
  it("archives only a matching backup within the expected boundary", () => { expect(evaluateAlert(alert(memory.target, "2026-12-08T02:05:30+08:00"), [memory]).bucket).toBe("auto_archived") ;});
  it("escalates a destination IP boundary violation", () => { expect(evaluateAlert(alert("45.142.212.99", "2026-12-09T15:40:12+08:00"), [memory]).bucket).toBe("priority_action") ;});
  it("sends a semantically matching new host for review", () => { expect(evaluateAlert(alert(memory.target, "2026-12-08T02:08:44+08:00", "JUMP-SERVER-02"), [memory]).bucket).toBe("pending_verification") ;});
});
describe("deterministic pipeline helpers", () => {
  it("folds repeated scanner alerts while preserving time boundaries", () => { const repeated = Array.from({ length: 88 }, (_, index) => ({ ...alerts.find(alert => alert.rule === "SSH_BRUTE_FORCE_ATTEMPT")!, id: `${index}`, timestamp: new Date(Date.parse("2026-12-04T13:45:00+08:00") + index * 4_200).toISOString() })); const [folded] = deduplicateAlerts(repeated); expect(deduplicateAlerts(repeated)).toHaveLength(1); expect(folded.eventCount).toBe(88); expect(deduplicateAlerts([{ ...repeated[0], timestamp: "2026-12-04T13:45:00+08:00" }, { ...repeated[1], timestamp: "2026-12-04T14:01:00+08:00" }])).toHaveLength(2) ;});
  it("joins shared-entity alerts and leaves unrelated alerts separate", () => { const first = alerts.find(item => item.id === "ALERT-102")!; const linked = { ...first, id: "linked", timestamp: "2026-12-04T14:04:00+08:00", source: "Firewall", dstIp: "185.220.101.42" }; const isolated = { ...first, id: "isolated", host: "UNRELATED", user: "other", srcIp: "192.0.2.10", dstIp: "—" }; expect(clusterAlerts([first, linked, isolated])).toHaveLength(2) ;});
  it("hard-filters expired memories and recalls a migrated host semantically", () => { const alert = { id: "x", timestamp: "2026-12-08T02:08:44+08:00", source: "EDR", rule: "EDR_ENCODED_POWERSHELL", severity: "high", host: "JUMP-SERVER-02", user: "svc_backup", srcIp: "10.10.2.11", dstIp: "10.20.8.15", detail: "planned backup script" }; const memories = [{ ...initialMemories[2], status: "active" as const }, { id: "MEM-NEW", status: "active" as const, host: "JUMP-SERVER-01", user: "svc_backup", rule: alert.rule, target: "10.20.8.15", summary: "backup", boundaries: "Tuesday window", expires: "2027-03-05", hits: 0 }]; expect(retrieveMemories(alert, memories).map(result => result.memory.id)).toEqual(["MEM-NEW"]); expect(retrieveMemories(alert, memories)[0].matchChannel).toBe("semantic") ;});
});
