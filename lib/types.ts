export type Bucket = "priority_action" | "pending_verification" | "auto_archived";
export type Verdict = "true_positive" | "inconclusive" | "benign_noise" | "benign_fp";
export type AttackStep = { alertId: string; time: string; source: string; technique: string; summary: string; evidence: string; };
export type Evidence = { label: string; observation: string; interpretation: string; anchor?: string; };
export type CaseIncident = {
  id: string; title: string; bucket: Bucket; verdict: Verdict; severity: string; confidence: number;
  start: string; end: string; count: number; host: string; user: string; department: string;
  sop: string; summary: string; steps: AttackStep[]; evidence: Evidence[]; excluded?: string;
  status: string; memory?: string; audit?: boolean; source?: string; rule?: string;
  rawAlertIds?: string[];
  investigation?: { boundaryStatus: string; recommendedActions: string[]; correlationRationale: string; toolTrace: Array<{ id: string; name: string; permission: "read_only" | "local_compute"; input: string; output: string; evidenceRef: string }> };
};
export type Memory = { id: string; status: "active" | "expired" | "inactive"; kind?: "benign_context" | "missed_detection" | "analyst_guidance"; host: string; user: string; rule: string; target: string; summary: string; boundaries: string; expires: string; hits: number; };
export type Alert = { id: string; timestamp: string; source: string; rule: string; severity: string; host: string; user: string; srcIp: string; dstIp: string; detail: string; raw_log?: Record<string, unknown>; encoded_segment_utf16le?: string; encoded_segment_utf8?: string; };
