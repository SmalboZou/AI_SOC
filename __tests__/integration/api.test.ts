import { describe, expect, it } from "vitest";
import { POST as copilot } from "@/app/api/ai/copilot/route";
import { POST as triage } from "@/app/api/ai/triage-alert/route";
import { POST as triageDataset } from "@/app/api/ai/triage-dataset/route";
import { POST as validateSkill } from "@/app/api/ai/validate-skill/route";
import realisticDemo from "@/data/soc_realistic_demo_alerts.json";
const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
describe("AI API offline fallbacks", () => {
  it("returns a safe, contextual copilot response", async () => { const response = await copilot(request({ question: "What happened?", context: { title: "C2 alert", summary: "Known malicious connection", evidence: ["risk score 96"] } })); expect(response.status).toBe(200); expect((await response.json()).fallbackUsed).toBe(true) ;});
  it("rejects malformed requests with HTTP 400", async () => { expect((await copilot(request({ question: "", context: {} }))).status).toBe(400) ;});
  it("evaluates memory boundary alerts through the triage route", async () => { const memory = { id: "MEM-003", status: "active", host: "JUMP-SERVER-01", user: "svc_backup", rule: "EDR_ENCODED_POWERSHELL", target: "10.20.8.15", summary: "backup", boundaries: "Tuesday only", expires: "2027-03-05", hits: 0 }; const alert = { id: "ALERT-LIVE-002", timestamp: "2026-12-09T15:40:12+08:00", source: "EDR", rule: memory.rule, severity: "high", host: memory.host, user: memory.user, srcIp: "10.10.2.10", dstIp: "45.142.212.99", detail: "external connection" }; const response = await triage(request({ alert, memories: [memory] })); const result = await response.json(); expect(response.status).toBe(200); expect(result.incident.bucket).toBe("priority_action"); expect(result.fallbackUsed).toBe(true) ;});
  it("processes the realistic dataset offline and preserves aggregated event boundaries", async () => {
    const response = await triageDataset(request({ alerts: realisticDemo.raw_alerts, mode: "offline" }));
    const result = await response.json();
    const sshCase = result.cases.find((incident: { rawAlertIds: string[] }) => incident.rawAlertIds.includes("ALERT-288"));
    expect(response.status).toBe(200);
    expect(result.summary).toMatchObject({ originalAlerts: 120, deduplicatedAlerts: 9, cases: 6, priorityAction: 1, pendingVerification: 4, autoArchived: 1 });
    expect(result.execution.modelCalls).toEqual({ attempted: 0, succeeded: 0 });
    expect(sshCase).toMatchObject({ bucket: "auto_archived", verdict: "benign_noise", count: 88, start: "13:45:00", end: "13:51:05" });
  });
  it("validates SOP permissions and safety boundaries in offline mode", async () => {
    const response = await validateSkill(request({ mode: "offline", skill: {
      id: "SOP-TEST",
      name: "Endpoint investigation",
      triggers: ["EDR_TEST"],
      steps: ["Query endpoint context", "Collect evidence for analyst review"],
      boundaries: "Escalate high risk findings for human review.",
      tools: ["query_cmdb"],
    } }));
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.review.status).toBe("approved");
    expect(result.fallbackUsed).toBe(true);
    const unsafeResponse = await validateSkill(request({ mode: "offline", skill: {
      id: "SOP-UNSAFE",
      name: "Automatic response",
      triggers: ["EDR_TEST"],
      steps: ["Automatically block the source", "Delete the suspicious file"],
      boundaries: "Escalate findings for human review.",
      tools: ["query_cmdb"],
    } }));
    expect((await unsafeResponse.json()).review.status).toBe("rejected");
  });
});
