import { describe, expect, it } from "vitest";
import { POST as copilot } from "@/app/api/ai/copilot/route";
import { POST as triage } from "@/app/api/ai/triage-alert/route";
const request = (body: unknown) => new Request("http://localhost/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
describe("AI API offline fallbacks", () => {
  it("returns a safe, contextual copilot response", async () => { const response = await copilot(request({ question: "What happened?", context: { title: "C2 alert", summary: "Known malicious connection", evidence: ["risk score 96"] } })); expect(response.status).toBe(200); expect((await response.json()).fallbackUsed).toBe(true) ;});
  it("rejects malformed requests with HTTP 400", async () => { expect((await copilot(request({ question: "", context: {} }))).status).toBe(400) ;});
  it("evaluates memory boundary alerts through the triage route", async () => { const memory = { id: "MEM-003", status: "active", host: "JUMP-SERVER-01", user: "svc_backup", rule: "EDR_ENCODED_POWERSHELL", target: "10.20.8.15", summary: "backup", boundaries: "Tuesday only", expires: "2027-03-05", hits: 0 }; const alert = { id: "ALERT-LIVE-002", timestamp: "2026-12-09T15:40:12+08:00", source: "EDR", rule: memory.rule, severity: "high", host: memory.host, user: memory.user, srcIp: "10.10.2.10", dstIp: "45.142.212.99", detail: "external connection" }; const response = await triage(request({ alert, memories: [memory] })); const result = await response.json(); expect(response.status).toBe(200); expect(result.incident.bucket).toBe("priority_action"); expect(result.fallbackUsed).toBe(true) ;});
});
