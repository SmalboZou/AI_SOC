"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Activity, AlertOctagon, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Database, FileSearch, Gauge, GitBranch, KeyRound, Layers3, LockKeyhole, MessageSquareText, Plus, RefreshCw, Search, Send, Shield, ShieldAlert, ShieldCheck, Sparkles, Target, X, Workflow } from "lucide-react";
import { alerts as seedAlerts, cases as seedCases, initialMemories, liveTestPackages } from "@/data/seed";
import type { Alert, CaseIncident, Memory } from "@/lib/types";
import { evaluateAlert } from "@/lib/triage";
import SopStudio from "@/components/sop-studio";
import TriageQueue from "@/components/triage-queue";
import RoiDashboard from "@/components/roi-dashboard";
import FlowDemo from "@/components/flow-demo";

type Drawer = "preferences" | "memory" | "inject" | "chatops" | "copilot" | "log" | "extract" | null;
type Theme = "dark" | "light";
type MemoryReviewMode = "benign" | "missed_detection" | "copilot_correction";
type CopilotProposal = { caseId: string; rationale: string; actions: string[]; analystPrompt: string };
type CopilotCorrection = { caseId: string; analystPrompt: string; actions: string[] };

function removeDuplicateCases(items: CaseIncident[]): CaseIncident[] {
  const seen = new Set<string>();
  return items.filter(item => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export default function Workspace() {
  const [items, setItems] = useState<CaseIncident[]>(seedCases);
  const [memories, setMemories] = useState<Memory[]>(initialMemories);
  const [selectedId, setSelectedId] = useState(seedCases[0].id);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [theme, setTheme] = useState<Theme>("dark");
  const [apiBaseUrl, setApiBaseUrl] = useState("https://api.example.com/v1");
  const [aiModel, setAiModel] = useState("SOC-Analyst-Demo");
  const [apiKey, setApiKey] = useState("");
  const [connectionConfigured, setConnectionConfigured] = useState(false);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"triage" | "raw" | "roi" | "sop" | "flow">("triage");
  const [search, setSearch] = useState("");
  const [queueFilter, setQueueFilter] = useState<"all" | CaseIncident["bucket"]>("all");
  const [notice, setNotice] = useState("");
  const [logId, setLogId] = useState("ALERT-401");
  const [injectedAlerts, setInjectedAlerts] = useState<Alert[]>([]);
  const [correction, setCorrection] = useState("运维服务账号每周二凌晨在跳板机执行数据库冷备脚本，目标固定为内网备份服务器。");
  const [boundaries, setBoundaries] = useState("仅限周二 02:00–03:00 且目标为 10.20.8.15；出现外联 IP、非工作窗口或异常提权必须升级。");
  const [jsonDraft, setJsonDraft] = useState(JSON.stringify({ host: "JUMP-SERVER-01", user: "svc_backup", dst_ip: "10.20.8.15", timestamp: "2026-12-08T02:05:30+08:00" }, null, 2));
  const [jsonError, setJsonError] = useState("");
  const [chat, setChat] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [copilotProposal, setCopilotProposal] = useState<CopilotProposal | null>(null);
  const [copilotCorrection, setCopilotCorrection] = useState<CopilotCorrection | null>(null);
  const [playbookActions, setPlaybookActions] = useState(["阻断恶意 C2 地址", "隔离受影响终端", "重置账号与邮箱凭证"]);
  const [actions, setActions] = useState([true, true, true]);
  const [saveMemoryWithCorrection, setSaveMemoryWithCorrection] = useState(true);
  const [memoryReviewMode, setMemoryReviewMode] = useState<MemoryReviewMode>("benign");
  const [focusPlaybook, setFocusPlaybook] = useState(false);
  const playbookRef = useRef<HTMLElement | null>(null);
  const liveAlertSequence = useRef(0);

  const current = items.find(item => item.id === selectedId) ?? items[0];
  const rawAlerts = useMemo(() => [...injectedAlerts, ...seedAlerts], [injectedAlerts]);
  const currentAlert = rawAlerts.find(alert => alert.id === current.steps[0]?.alertId);

  useEffect(() => {
    const themePreference = localStorage.getItem("soc-theme");
    setTheme(themePreference === "light" ? "light" : "dark");
    const saved = localStorage.getItem("soc-demo-state");
    if (saved) {
      try {
        const state = JSON.parse(saved);
        if (state.datasetVersion === 3) {
          setItems(removeDuplicateCases(state.items ?? seedCases));
          setMemories(state.memories ?? initialMemories);
          setInjectedAlerts(state.injectedAlerts ?? []);
          setSelectedId(state.selectedId ?? seedCases[0].id);
          setCopilotCorrection(state.copilotCorrection ?? null);
        } else {
          localStorage.removeItem("soc-demo-state");
        }
      } catch {
        localStorage.removeItem("soc-demo-state");
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("soc-theme", theme);
    localStorage.setItem("soc-demo-state", JSON.stringify({ datasetVersion: 3, items, memories, injectedAlerts, selectedId, copilotCorrection }));
  }, [items, memories, injectedAlerts, selectedId, copilotCorrection, theme, ready]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!focusPlaybook || current.bucket !== "priority_action") return;
    const timer = window.setTimeout(() => {
      playbookRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      setFocusPlaybook(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [focusPlaybook, current.bucket]);

  const selectCase = (item: CaseIncident) => {
    setSelectedId(item.id);
    setTab("triage");
    setDrawer(null);
    setCopilotProposal(null);
    setChat([]);
    setQuestion("");
  };

  const openMemoryReview = () => {
    setMemoryReviewMode("benign");
    setSaveMemoryWithCorrection(true);
    if (current.rule === "IAM_IMPOSSIBLE_TRAVEL") {
      setCorrection("该身份登录行为与员工的正常办公位置或认证流程相关。");
      setBoundaries("仅限公司 VPN 出口 IP 且 MFA 成功；其他来源或认证异常时升级核验。");
    } else {
      setCorrection("该运维脚本属于已确认的业务操作。");
      setBoundaries("仅限批准的主机、目标和维护窗口；目标或时间超出范围时升级核验。");
    }
    setDrawer("extract");
  };

  const openFalseNegativeReview = () => {
    setMemoryReviewMode("missed_detection");
    setSaveMemoryWithCorrection(true);
    setCorrection("该案件被自动归档，但人工复核发现告警证据与良性结论不符，需要按真实攻击升级调查。");
    setBoundaries(`适用范围：主机 ${current.host}、账号 ${current.user}、规则 ${current.rule ?? currentAlert?.rule ?? "未知规则"}。仅用于识别与本次误归档模式相符的事件并强制升级复核，不得作为良性归档依据。`);
    setDrawer("extract");
  };

  const openCopilotMemoryReview = () => {
    if (!copilotCorrection || copilotCorrection.caseId !== current.id) return;
    const target = currentAlert?.dstIp && !["?", "—"].includes(currentAlert.dstIp) ? currentAlert.dstIp : currentAlert?.srcIp ?? "?";
    setMemoryReviewMode("copilot_correction");
    setSaveMemoryWithCorrection(true);
    setCorrection(`分析师指出：${copilotCorrection.analystPrompt}\n\n最终采纳的处置方案：${copilotCorrection.actions.map((action, index) => `${index + 1}. ${action}`).join("；")}`);
    setBoundaries(`适用案件：主机 ${current.host}、账号 ${current.user}、规则 ${current.rule ?? currentAlert?.rule ?? "未知规则"}、目标 ${target}。此记忆记录本次分析师对 Copilot 处置建议的修正。后续命中时必须进入人工复核，禁止仅凭此记忆自动归档或自动执行处置。`);
    setDrawer("extract");
  };

  const finishGuidedExecution = () => {
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, status: "已模拟执行，待确认指导记忆", bucket: "auto_archived", verdict: "true_positive", audit: true } : item));
    openCopilotMemoryReview();
  };

  const approvePlaybook = () => {
    if (copilotCorrection?.caseId === current.id) {
      finishGuidedExecution();
      return;
    }
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, status: "已处置", bucket: "auto_archived" } : item));
    setNotice("处置已模拟执行并记录审计");
  };

  const escalateToHighRisk = () => {
    setItems(previous => previous.map(item => item.id === current.id ? {
      ...item,
      bucket: "priority_action",
      verdict: "true_positive",
      severity: item.severity === "critical" || item.severity === "high" ? item.severity : "high",
      status: "已升级为高危处置",
      summary: "分析师复核后确认存在真实攻击风险，案件已升级并等待人工审批处置。",
    } : item));
    setQueueFilter("priority_action");
    setFocusPlaybook(true);
    setNotice("案件已升级为高危处置，请审核 Playbook 动作");
  };

  const handOffToTierTwo = () => {
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, status: "已转交 Tier-2 复核" } : item));
    setNotice("案件已转交 Tier-2 复核，仍保留在待人工核验队列");
  };

  const escalateArchivedCase = () => {
    setItems(previous => previous.map(item => item.id === current.id ? {
      ...item,
      bucket: "priority_action",
      verdict: "true_positive",
      severity: item.severity === "critical" || item.severity === "high" ? item.severity : "high",
      status: "人工升级自动归档案件",
      summary: "分析师发现自动归档结论可能有误，案件已升级到高危处置队列并等待 Playbook 审批。",
    } : item));
    setQueueFilter("priority_action");
    setFocusPlaybook(true);
    setNotice("自动归档案件已人工升级，请复核 Playbook 处置动作");
  };

  const inject = (testPackage: (typeof liveTestPackages)[number]) => {
    const alert: Alert = {
      ...testPackage.alert,
      id: `${testPackage.alert.id}-${Date.now()}-${++liveAlertSequence.current}`,
      raw_log: testPackage.alert.raw_log ? { ...testPackage.alert.raw_log } : undefined,
    };
    const incident = evaluateAlert(alert, memories);
    setItems(previous => removeDuplicateCases([incident, ...previous]));
    setInjectedAlerts(previous => [alert, ...previous]);
    setSelectedId(incident.id);
    setTab("triage");
    setDrawer(null);
    setNotice(incident.status);
  };

  const injectCustom = () => {
    try {
      const value = JSON.parse(jsonDraft);
      if (!value.host || !value.user || !value.dst_ip || !value.timestamp) throw new Error("请填写 host、user、dst_ip、timestamp 字段");
      const alert: Alert = { id: `ALERT-CUSTOM-${Date.now()}`, timestamp: value.timestamp, source: "Endpoint EDR", rule: "EDR_ENCODED_POWERSHELL", severity: "high", host: value.host, user: value.user, srcIp: value.src_ip ?? "10.10.2.10", dstIp: value.dst_ip, detail: "自定义注入的编码 PowerShell 告警" };
      const incident = evaluateAlert(alert, memories);
      setItems(previous => removeDuplicateCases([incident, ...previous]));
      setInjectedAlerts(previous => [alert, ...previous]);
      setSelectedId(incident.id);
      setTab("triage");
      setDrawer(null);
      setJsonError("");
      setNotice(incident.status);
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : "JSON 格式错误");
    }
  };

  const saveCorrection = () => {
    let memory: Memory | undefined;
    const copilotGuidance = memoryReviewMode === "copilot_correction";
    const shouldStoreMemory = saveMemoryWithCorrection || memoryReviewMode === "missed_detection" || copilotGuidance;
    if (shouldStoreMemory) {
      let number = 3;
      while (memories.some(item => item.id === `MEM-2026-${String(number).padStart(3, "0")}`)) number += 1;
      const rule = current.rule ?? currentAlert?.rule ?? "EDR_ENCODED_POWERSHELL";
      const target = currentAlert?.dstIp && currentAlert.dstIp !== "?" && currentAlert.dstIp !== "—" ? currentAlert.dstIp : currentAlert?.srcIp ?? "?";
      const newMemory: Memory = { id: `MEM-2026-${String(number).padStart(3, "0")}`, status: "active", kind: memoryReviewMode === "missed_detection" ? "missed_detection" : copilotGuidance ? "analyst_guidance" : undefined, host: current.host, user: current.user, rule, target, summary: correction, boundaries, expires: "2027-03-05", hits: 0 };
      memory = newMemory;
      setMemories(previous => [newMemory, ...previous]);
    }
    const missedDetection = memoryReviewMode === "missed_detection";
    setItems(previous => previous.map(item => item.id === current.id ? {
      ...item,
      bucket: missedDetection && !copilotGuidance ? "priority_action" : "auto_archived",
      verdict: missedDetection || copilotGuidance ? "true_positive" : "benign_fp",
      severity: missedDetection && item.severity !== "critical" && item.severity !== "high" ? "high" : item.severity,
      status: missedDetection ? "已确认误归档 · 纠偏记忆已入库" : copilotGuidance ? `处置完成 · 分析师指导记忆 ${memory?.id} 已入库` : memory ? "已纠偏并写入记忆" : "已确认为良性并单次归档",
      memory: memory?.id,
      summary: copilotGuidance ? `分析师通过 Copilot 修订了处置方案，模拟执行已完成。指导记忆 ${memory?.id} 已入库，后续匹配需人工复核。` : missedDetection ? "分析师确认该告警被错误自动归档，纠偏记忆已记录该模式并要求后续匹配事件进入高危复核。" : memory ? "分析师提交了业务上下文并保存边界记忆。后续匹配仍需满足记忆范围与有效期。" : "分析师确认本次操作为良性并完成单次归档，未新增长期记忆。",
    } : item));
    setDrawer(null);
    if (copilotGuidance) setCopilotCorrection(null);
    if (missedDetection) {
      setQueueFilter("priority_action");
      setFocusPlaybook(true);
    }
    setNotice(copilotGuidance ? `分析师指导记忆 ${memory?.id} 已写入企业记忆库` : missedDetection ? `已确认误归档并保存纠偏记忆 ${memory?.id}` : memory ? `已审核并保存 ${memory.id}` : "已确认为良性并单次归档，未写入长期记忆");
  };

  const verifyEmployee = (confirmed: boolean) => {
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, bucket: confirmed ? "auto_archived" : "priority_action", verdict: confirmed ? "benign_fp" : "true_positive", status: confirmed ? "员工确认本人操作" : "员工否认该操作", summary: confirmed ? "员工确认此次导出用于已批准的客户回访活动，案件转入抽检归档。" : "员工否认该操作，案件升级为高优先级安全调查。" } : item));
    setDrawer(null);
  };

  const ask = async (prompt = question) => {
    const analystPrompt = prompt.trim();
    if (!analystPrompt || copilotLoading) return;
    setChat(previous => [...previous, `你：${analystPrompt}`]);
    setQuestion("");
    setCopilotLoading(true);
    await new Promise(resolve => window.setTimeout(resolve, 1100));
    if (current.bucket === "priority_action") {
      const identityCase = current.rule === "IAM_IMPOSSIBLE_TRAVEL";
      const proposal: CopilotProposal = {
        caseId: current.id,
        analystPrompt,
        rationale: `收到分析师对当前处置结论的质疑。我重新核对了「${current.title}」的告警时间线和证据。${identityCase ? "建议先撤销可疑会话并核验 MFA，再限制异常来源 IP，最后根据身份日志决定是否重置凭证。" : "建议先保全终端与邮件证据，再针对已确认的 C2 地址做临时阻断。账号凭证重置需要结合身份日志确认受影响账号后再决定。"}`,
        actions: identityCase
          ? ["撤销该账号的可疑登录会话", "限制异常来源 IP 并复核 MFA", "确认账号受影响后再重置凭证"]
          : ["保全受影响终端与邮件证据", "临时阻断已确认恶意 C2 地址", "核验账号登录后再决定是否重置凭证"],
      };
      setCopilotProposal(proposal);
      setChat(previous => [...previous, `Copilot：我已按你的意见重新评估当前处置建议，并生成一版替代方案。方案需要分析师复核后才能进入 Playbook 审批。`]);
    } else {
      setChat(previous => [...previous, `Copilot：${current.summary} 证据：${current.evidence[0]?.interpretation ?? "请查看原始日志"}`]);
    }
    setCopilotLoading(false);
  };

  const applyCopilotProposal = () => {
    if (!copilotProposal || copilotProposal.caseId !== current.id) return;
    setCopilotCorrection({ caseId: current.id, analystPrompt: copilotProposal.analystPrompt, actions: copilotProposal.actions });
    setPlaybookActions(copilotProposal.actions);
    setActions(copilotProposal.actions.map(() => false));
    setCopilotProposal(null);
    setDrawer(null);
    setNotice("替代方案已带入 Playbook，请逐项复核并勾选后审批");
    window.setTimeout(() => playbookRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 0);
  };

  const reset = () => {
    setItems(seedCases);
    setMemories(initialMemories);
    setSelectedId(seedCases[0].id);
    setInjectedAlerts([]);
    setTab("triage");
    setDrawer(null);
    setChat([]);
    setCopilotProposal(null);
    setCopilotCorrection(null);
    setCopilotLoading(false);
    setPlaybookActions(["阻断恶意 C2 地址", "隔离受影响终端", "重置账号与邮箱凭证"]);
    setActions([true, true, true]);
    localStorage.removeItem("soc-demo-state");
    setNotice("演示状态已重置");
  };

  return <main className={`app-shell theme-${theme}`}>
    <header className="topbar">
      <a className="brand" href="#" onClick={event => event.preventDefault()}><span className="brand-mark"><Shield size={19} /></span><span><strong>Sentinel<span>AI</span></strong><small>SECURITY OPERATIONS</small></span></a>
      <div className="top-divider" /><div className="workspace-name"><span className="workspace-dot" />SOC 工作台<ChevronDown size={14} /></div>
      <div className="top-actions"><span className="mode-label"><span className="dot green" />离线演示</span><button className="icon-button" aria-label="打开偏好设置" data-testid="preferences-button" onClick={() => setDrawer("preferences")}>⚙</button><button className="avatar">ZW</button></div>
    </header>
    <div className="app-body">
      <aside className="rail"><div className="rail-group"><span className="rail-label">工作区</span><button className={tab === "triage" ? "rail-button active" : "rail-button"} onClick={() => setTab("triage")}><Layers3 size={17} /><span>告警分诊</span><b>{items.length}</b></button><button className={tab === "raw" ? "rail-button active" : "rail-button"} aria-label="原始告警流" onClick={() => setTab("raw")}><Activity size={17} /><span>原始告警</span><b>{rawAlerts.length}</b></button><button className={tab === "roi" ? "rail-button active" : "rail-button"} onClick={() => setTab("roi")}><Gauge size={17} /><span>效能分析</span></button><button className={tab === "sop" ? "rail-button active" : "rail-button"} onClick={() => setTab("sop")}><Workflow size={17} /><span>SOP 工作台</span></button><button className={tab === "flow" ? "rail-button active" : "rail-button"} onClick={() => setTab("flow")}><GitBranch size={17} /><span>全流程演示</span></button></div><div className="rail-group"><span className="rail-label">调查工具</span><button className="rail-button" onClick={() => setDrawer("memory")}><Database size={17} /><span>上下文记忆</span><span className="rail-count">{memories.filter(memory => memory.status === "active").length}</span></button><button className="rail-button" onClick={() => setDrawer("inject")}><Plus size={17} /><span>告警注入器</span></button></div><div className="rail-bottom"><div className="system-card"><span className="system-light" /><div><b>所有系统正常</b><small>最后同步 · 刚刚</small></div><ChevronRight size={14} /></div><div className="analyst"><div className="avatar small">ZW</div><div><b>张伟</b><small>一线安全分析师</small></div></div></div></aside>
      <section className="main-column">
        {tab !== "sop" && tab !== "roi" && tab !== "flow" && <div className="page-heading"><div><div className="eyebrow"><span>SECURITY OPERATIONS CENTER</span><span className="eyebrow-line" /><span>2026.12.04 · 周五</span></div><h1>{tab === "raw" ? "原始告警流" : "告警分诊工作台"}</h1><p>从跨源告警中识别值得关注的安全事件，保留可核验的调查证据。</p></div><div className="heading-actions"><button className="button subtle" onClick={() => setDrawer("memory")}><BookOpen size={15} />记忆库</button><button className="button primary" onClick={() => setDrawer("inject")}><Plus size={16} />模拟新告警</button></div></div>}
        {tab !== "roi" && tab !== "sop" && tab !== "flow" && <div className="metric-row"><Metric icon={<Activity size={17} />} label="原始告警" value={String(rawAlerts.length)} caption="过去 24 小时" /><Metric icon={<GitBranch size={17} />} label="聚合案件" value={String(items.length)} caption="跨源关联分组" /><Metric icon={<ShieldCheck size={17} />} label="告警压降率" value={`${((1 - items.length / rawAlerts.length) * 100).toFixed(1)}%`} caption="较原始告警" accent /><Metric icon={<Clock3 size={17} />} label="平均研判时间" value="1.5 min" caption="人工基线 18 分钟" /></div>}
        {tab === "flow" ? <FlowDemo /> : tab === "sop" ? <SopStudio /> : tab === "raw" ? <section className="panel raw-panel"><div className="panel-head"><div><h2>原始告警流</h2><p>确定性去重前的跨源安全事件</p></div><label className="search-field"><Search size={15} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索主机、账号或规则" /></label></div><div className="table-wrap"><table><thead><tr><th>告警 / 时间</th><th>数据源</th><th>规则</th><th>主机 / 用户</th><th>严重性</th><th>摘要</th></tr></thead><tbody>{rawAlerts.filter(alert => `${alert.id} ${alert.host} ${alert.user} ${alert.rule}`.toLowerCase().includes(search.toLowerCase())).map(alert => <tr key={alert.id} onClick={() => { setLogId(alert.id); setDrawer("log"); }}><td>{alert.id}<small>{alert.timestamp.slice(11, 19)}</small></td><td>{alert.source}</td><td className="mono">{alert.rule}</td><td>{alert.host}<small>{alert.user}</small></td><td><Severity value={alert.severity} /></td><td>{alert.detail}</td></tr>)}</tbody></table></div></section> : tab === "roi" ? <RoiDashboard items={items} memories={memories} rawAlertCount={rawAlerts.length} /> : <div className="workspace-grid">
          <TriageQueue items={items} selectedId={selectedId} search={search} queueFilter={queueFilter} rawAlertCount={rawAlerts.length} onSearchChange={setSearch} onFilterChange={setQueueFilter} onSelect={selectCase} />
          <section className="detail-column"><div className="detail-topline"><span className="detail-overline">案件详情 / {current.id}</span><button className="icon-button light" onClick={() => setDrawer("copilot")} aria-label="打开调查 Copilot"><Sparkles size={15} /></button></div><div className="detail-scroll"><div className={`hypothesis ${current.bucket === "priority_action" ? "hypothesis-risk" : ""}`}><div className="hypothesis-label"><Sparkles size={13} />AI 初始调查假设 <span>STARTING HYPOTHESIS</span></div><h2>{current.title}</h2><p>{current.summary}</p><div className="hypothesis-stats"><div><small>置信度</small><b>{Math.round(current.confidence * 100)}%</b></div><div><small>影响资产</small><b>{current.host}</b></div><div><small>风险等级</small><b>{current.severity.toUpperCase()}</b></div></div></div>
            {current.source && <div className="memory-match"><div className="match-icon"><Database size={15} /></div><div><b>{current.source}</b><small>{current.memory ? `命中记忆 ${current.memory}` : "研判保留可验证的证据和边界"}</small></div></div>}
            <section className="detail-section"><SectionTitle icon={<GitBranch size={15} />} title="攻击故事线" action="原始日志" /><div className="timeline">{current.steps.map((step, index) => <div className="timeline-row" key={`${step.alertId}-${index}`}><div className="timeline-time">{step.time}</div><div className="timeline-track"><span className="timeline-node" />{index < current.steps.length - 1 && <i />}</div><div className="timeline-body"><div className="timeline-source"><span>{step.source}</span><span className="mitre">{step.technique}</span></div><b>{step.summary}</b><p>{step.evidence}</p><button className="evidence-link" onClick={() => { setLogId(step.alertId); setDrawer("log"); }}><FileSearch size={12} />查看原始日志 [{step.alertId}]</button></div></div>)}</div></section>
            <section className="detail-section"><SectionTitle icon={<FileSearch size={15} />} title="证据链" /><p className="evidence-intro">按告警发生顺序，将可核验的事实与研判理由逐条对应。</p><div className="evidence-flow">{current.evidence.map((entry, index) => <article className="evidence-card" key={`${entry.anchor ?? entry.label}-${index}`}><div className="evidence-card-head"><span>{String(index + 1).padStart(2, "0")}</span><b>{entry.label}</b></div><div className="evidence-block"><small>观察到</small><p>{entry.observation}</p></div><div className="evidence-block evidence-reasoning"><small>这说明</small><p>{entry.interpretation}</p></div>{entry.anchor && <button className="evidence-link" onClick={() => { setLogId(entry.anchor!); setDrawer("log"); }}><FileSearch size={12} />查看原始事件 [{entry.anchor}]</button>}</article>)}</div>{current.excluded && <div className="excluded"><div><span className="excluded-mark">−</span><b>已剔除的干扰告警</b></div><p>{current.excluded}</p></div>}</section>
            {current.bucket === "priority_action" && <section ref={playbookRef} className="detail-section playbook"><SectionTitle icon={<LockKeyhole size={15} />} title="建议处置 Playbook" action="需人工批准" /><div className="approval-note"><ShieldAlert size={15} />高危动作需分析师逐项确认，执行仅模拟记录审计。</div>{playbookActions.map((action, index) => <label className="action-check" key={`${action}-${index}`}><input type="checkbox" checked={actions[index] ?? false} onChange={event => setActions(previous => previous.map((value, i) => i === index ? event.target.checked : value))} /><span>{action}</span></label>)}{current.status === "人工升级自动归档案件" && <button className="button subtle full" onClick={openFalseNegativeReview}><Database size={15} />确认误归档并记录纠偏记忆</button>}<div className="playbook-copilot-hint"><MessageSquareText size={13} />可以先质疑 Copilot 的判断并讨论替代方案，再决定是否审批执行。</div><button className="button subtle full" onClick={() => setDrawer("copilot")}><MessageSquareText size={15} />质疑方案 / 与 Copilot 讨论</button><button className="button danger full" disabled={!actions.some(Boolean)} onClick={approvePlaybook}><ShieldCheck size={15} />批准并模拟执行</button></section>}
            {current.bucket === "pending_verification" && <div className="pending-action-row">
              <button className="button benign-choice full" onClick={openMemoryReview}><Check size={15} />确认为良性归档</button>
              <button className="button danger full" onClick={escalateToHighRisk}><ShieldAlert size={15} />升级为高危处置</button>
              <button className="button subtle full" onClick={handOffToTierTwo}><GitBranch size={15} />转交二级专家（Tier-2）</button>
              {current.rule === "DLP_BULK_CUSTOMER_EXPORT" && <button className="button subtle full" onClick={() => setDrawer("chatops")}><MessageSquareText size={15} />发起飞书核验</button>}
              <button className="button subtle full" onClick={() => setDrawer("copilot")}><MessageSquareText size={15} />向 Copilot 追问</button>
            </div>}
            {current.bucket === "auto_archived" && <div className="pending-action-row">{copilotCorrection?.caseId === current.id && current.status === "已模拟执行，待确认指导记忆" ? <button className="button primary full" onClick={openCopilotMemoryReview}><Database size={15} />完成分析师指导记忆确认</button> : <button className="button danger full" onClick={escalateArchivedCase}><ShieldAlert size={15} />人工复核误归档并升级</button>}<span className="archived-review-note">发现可能误归档时升级至 Playbook 复核；确认后可记录长期纠偏记忆。</span></div>}
          </div></section>
        </div>}
      </section>
      <aside className="right-rail"><button onClick={() => setDrawer("copilot")} aria-label="打开 Copilot"><Sparkles size={17} /></button><button onClick={() => setDrawer("memory")} aria-label="打开记忆库"><Database size={17} /></button><div className="right-line" /><button aria-label="帮助"><CircleHelp size={17} /></button></aside>
    </div>
    {notice && <div className="toast"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="关闭提示"><X size={14} /></button></div>}
    {drawer && <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) setDrawer(null); }}><div className={`drawer ${["memory", "inject", "extract", "preferences"].includes(drawer) ? "wide-drawer" : ""}`}><div className="drawer-head"><div><span className="drawer-kicker">{drawer === "preferences" ? "PREFERENCES" : drawer === "memory" ? "CONTEXT MEMORY" : drawer === "inject" ? "LIVE TRIAGE SIMULATOR" : drawer === "chatops" ? "CHATOPS VERIFICATION" : drawer === "copilot" ? "AI INVESTIGATION COPILOT" : drawer === "extract" ? "MEMORY REVIEW" : "EVIDENCE SOURCE"}</span><h2>{drawer === "preferences" ? "Preferences" : drawer === "memory" ? "企业上下文记忆" : drawer === "inject" ? "模拟新告警涌入" : drawer === "chatops" ? "员工身份核验" : drawer === "copilot" ? "调查 Copilot" : drawer === "extract" ? "审核记忆卡片" : "原始告警日志"}</h2></div><button className="icon-button light" aria-label="关闭抽屉" onClick={() => setDrawer(null)}><X size={17} /></button></div>
      {drawer === "preferences" && <div className="drawer-body preferences-body"><div className="preferences-intro"><b>Appearance</b><p>Choose a theme for the entire workspace.</p></div><div className="theme-options"><button className={theme === "light" ? "theme-option selected" : "theme-option"} aria-pressed={theme === "light"} onClick={() => setTheme("light")}><span className="theme-preview light-preview"><i /><i /><i /></span><span><b>Light</b><small>Bright workspace</small></span>{theme === "light" && <Check size={15} />}</button><button className={theme === "dark" ? "theme-option selected" : "theme-option"} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}><span className="theme-preview dark-preview"><i /><i /><i /></span><span><b>Dark</b><small>Low light workspace</small></span>{theme === "dark" && <Check size={15} />}</button></div><p className="preference-note">Theme is saved on this device and applied throughout the application.</p><section className="api-settings"><div className="api-settings-head"><span><KeyRound size={15} /></span><div><b>模型连接</b><small>独立配置质量校验与调查模型</small></div><i>{connectionConfigured ? "已配置" : "演示模式"}</i></div><label className="field-label">API Base URL<input className="api-setting-input" value={apiBaseUrl} onChange={event => { setApiBaseUrl(event.target.value); setConnectionConfigured(false); }} /></label><label className="field-label">模型名称<input className="api-setting-input" value={aiModel} onChange={event => { setAiModel(event.target.value); setConnectionConfigured(false); }} /></label><label className="field-label">API Key<input className="api-setting-input" type="password" autoComplete="off" placeholder="输入 API Key" value={apiKey} onChange={event => { setApiKey(event.target.value); setConnectionConfigured(false); }} /></label><button className="button subtle full" onClick={() => setConnectionConfigured(Boolean(apiBaseUrl && aiModel && apiKey))}><KeyRound size={14} />保存模型配置</button><p className="api-settings-note">离线原型状态 · Key 只保留在当前页面，不会发送或写入本地存储。</p></section></div>}
      {drawer === "memory" && <div className="drawer-body"><div className="vault-summary"><Database size={18} /><span><b>{memories.filter(memory => memory.status === "active").length} 条活跃记忆</b><small>记忆命中仍需通过范围与有效期检查</small></span></div>{memories.map(memory => <article className={`memory-card ${memory.status !== "active" ? "expired-memory" : ""}`} key={memory.id}><div className="memory-card-top"><span className={memory.status === "active" ? "memory-status" : "memory-status expired"}>{memory.kind === "missed_detection" ? "误归档纠偏记忆" : memory.kind === "analyst_guidance" ? "分析师指导记忆" : memory.status === "active" ? "有效记忆" : memory.status === "expired" ? "已过期" : "已停用"}</span><b>{memory.id}</b><button className="icon-button light" aria-label={`停用 ${memory.id}`} onClick={() => setMemories(previous => previous.map(item => item.id === memory.id ? { ...item, status: item.status === "active" ? "inactive" : "active" } : item))}><X size={14} /></button></div><h3>{memory.summary}</h3><div className="memory-entities"><span>主机 <b>{memory.host}</b></span><span>账号 <b>{memory.user}</b></span><span>目标 <b>{memory.target}</b></span></div><div className="boundary"><b><LockKeyhole size={12} />越界红线</b><p>{memory.boundaries}</p></div><div className="memory-card-foot"><span>有效至 {memory.expires}</span><span>命中 {memory.hits} 次</span></div></article>)}</div>}
      {drawer === "inject" && <div className="drawer-body"><div className="injection-banner"><div><Sparkles size={18} /></div><span><b>记忆闭环验证</b><small>选择预设场景，基于本地测试包模拟告警，并查看原始遥测与记忆边界结果。</small></span></div><div className="preset-list">{liveTestPackages.map((testPackage, index) => <button className="preset-card" key={testPackage.preset_id} onClick={() => inject(testPackage)}><span className={`preset-icon preset-${index + 1}`}>{index === 1 || index === 3 ? <AlertOctagon size={16} /> : index === 2 ? <GitBranch size={16} /> : <ShieldCheck size={16} />}</span><span><b>{testPackage.preset_name}</b><small>{testPackage.alert.rule} · {testPackage.alert.host}</small></span><ChevronRight size={15} /></button>)}</div><div className="drawer-divider"><span>自定义告警 JSON</span></div><textarea className="json-input" value={jsonDraft} onChange={event => { setJsonDraft(event.target.value); setJsonError(""); }} aria-label="自定义告警 JSON" />{jsonError && <p className="json-error">{jsonError}</p>}<button className="button subtle full" onClick={injectCustom}><FileSearch size={14} />校验并注入</button></div>}
      {drawer === "extract" && <div className="drawer-body"><label className="field-label">{memoryReviewMode === "copilot_correction" ? "分析师指导说明" : "业务纠偏说明"}<textarea className="form-textarea" value={correction} onChange={event => setCorrection(event.target.value)} /></label><label className="field-label">严格边界条件<textarea className="form-textarea" value={boundaries} onChange={event => setBoundaries(event.target.value)} /></label>{memoryReviewMode === "missed_detection" || memoryReviewMode === "copilot_correction" ? <div className="memory-write-option"><input type="checkbox" checked disabled /><span><b>{memoryReviewMode === "copilot_correction" ? "将分析师指导写入企业记忆库" : "记录长期纠偏记忆"}</b><small>{memoryReviewMode === "copilot_correction" ? "记录质疑原因与最终采纳方案；后续同范围案件强制人工复核，不作为自动归档或自动执行依据。" : "该记忆会让匹配的主机、账号、规则和目标进入高危复核，不用于良性归档。"}</small></span></div> : <label className="memory-write-option"><input type="checkbox" checked={saveMemoryWithCorrection} onChange={event => setSaveMemoryWithCorrection(event.target.checked)} /><span><b>同步写入长期记忆</b><small>周期性业务勾选；取消后只归档本次案件</small></span></label>}{memoryReviewMode !== "benign" || saveMemoryWithCorrection ? <div className="draft-memory"><span>{memoryReviewMode === "missed_detection" ? "待审核纠偏记忆卡片" : memoryReviewMode === "copilot_correction" ? "待确认分析师指导记忆" : "待审核记忆卡片"}</span><b>{current.host} · {current.user}</b><small>规则 {current.rule ?? currentAlert?.rule ?? "—"} · 目标 {currentAlert && currentAlert.dstIp !== "—" ? currentAlert.dstIp : currentAlert?.srcIp ?? "—"}</small><small>有效期 90 天 · {memoryReviewMode === "missed_detection" ? "命中后强制升级人工复核" : memoryReviewMode === "copilot_correction" ? "命中后转人工复核，禁止自动归档" : "作为自动归档候选"}</small></div> : <div className="memory-archive-note">本次审核只归档当前案件，不会新增长期记忆。</div>}<button className="button primary full" onClick={saveCorrection}><Check size={15} />{memoryReviewMode === "missed_detection" ? "确认误归档并写入记忆" : memoryReviewMode === "copilot_correction" ? "确认并写入企业记忆库" : saveMemoryWithCorrection ? "审核确认并入库" : "审核确认并归档"}</button></div>}
      {drawer === "chatops" && <div className="drawer-body"><div className="chatops-message"><span className="chatops-icon"><MessageSquareText size={17} /></span><small>发送至飞书 · 赵敏</small><p>请确认 23:12 从 CorpCRM 导出的客户资料是否为本人操作？</p></div><p className="sim-label">模拟员工回复</p><button className="reply-option" onClick={() => verifyEmployee(true)}><span className="reply-avatar">赵</span><span><b>本人操作</b><small>用于已批准的客户回访活动</small></span><ChevronRight size={15} /></button><button className="reply-option" onClick={() => verifyEmployee(false)}><span className="reply-avatar unknown">?</span><span><b>非本人操作</b><small>我没有执行本次导出</small></span><ChevronRight size={15} /></button></div>}
      {drawer === "copilot" && <div className="drawer-body copilot-body"><div className="copilot-context"><span><Sparkles size={14} />已载入案件上下文</span><small>{current.id} · {current.host} · {current.count} 条告警</small></div><div className="chat-messages">{chat.length ? chat.map((message, index) => <div className={message.startsWith("你：") ? "chat-user" : "chat-ai"} key={`${current.id}-${index}`}>{message}</div>) : <div className="copilot-welcome"><div className="copilot-orb"><Sparkles size={20} /></div><b>{current.bucket === "priority_action" ? "复核高危处置建议" : "调查 Copilot"}</b><p>{current.bucket === "priority_action" ? "你可以指出当前方案的问题，让 Copilot 结合案件证据重新给出处置建议。" : "我已载入当前案件的告警与调查证据。"}</p>{current.bucket === "priority_action" ? <><button onClick={() => ask("我认为当前处置方案不够稳妥，请结合证据重新评估并提出替代方案。")}>质疑当前处置方案 <ChevronRight size={13} /></button><button onClick={() => ask("先不要重置账号凭证，请给出影响更小、可验证的处置步骤。")}>要求降低处置影响 <ChevronRight size={13} /></button></> : <><button onClick={() => ask("逐行解释这段混淆命令")}>逐行解释混淆命令 <ChevronRight size={13} /></button><button onClick={() => ask("起草安全事件通报")}>起草安全通报 <ChevronRight size={13} /></button></>}</div>}{copilotLoading && <div className="copilot-thinking"><span /><span /><span />Copilot 正在重新核对证据与处置边界…</div>}{copilotProposal?.caseId === current.id && <section className="copilot-proposal"><div className="proposal-heading"><span><GitBranch size={14} />替代处置方案</span><small>待分析师复核</small></div><p>{copilotProposal.rationale}</p><ol>{copilotProposal.actions.map((action, index) => <li key={`${action}-${index}`}><b>{String(index + 1).padStart(2, "0")}</b>{action}</li>)}</ol><button className="button primary full" onClick={applyCopilotProposal}><Check size={14} />带入 Playbook 并复核</button><small className="proposal-footnote">带入后所有动作默认未勾选，需逐项确认后才能模拟执行。</small></section>}</div><form className="copilot-input" onSubmit={event => { event.preventDefault(); void ask(); }}><textarea value={question} onChange={event => setQuestion(event.target.value)} placeholder={current.bucket === "priority_action" ? "指出你认为有误的判断或补充处置要求…" : "基于当前案件继续追问…"} disabled={copilotLoading} /><button className="send-button" aria-label="发送问题" disabled={copilotLoading || !question.trim()}><Send size={15} /></button><small>本地演示流程 · 建议由分析师复核后再进入审批</small></form></div>}
      {drawer === "log" && <div className="drawer-body"><div className="log-toolbar"><span className="log-dot" />原始事件 <b>{logId}</b></div><pre className="raw-json">{JSON.stringify(rawAlerts.find(alert => alert.id === logId) ?? items.flatMap(item => item.steps).find(step => step.alertId === logId) ?? { alert_id: logId, host: current.host, user: current.user, severity: current.severity }, null, 2)}</pre><div className="log-highlight"><span />证据来源 <b>{logId}</b><small>引用于案件调查轨迹</small></div></div>}
    </div></div>}
    <footer className="statusbar"><span><span className="dot green" />SOC ENGINE ONLINE</span><span>DEMO ENVIRONMENT</span><span>数据保存在本地</span><button onClick={reset}><RefreshCw size={12} />重置演示</button></footer>
    {notice && <div className="toast"><span><Check size={15} /></span>{notice}<button aria-label="关闭提示" onClick={() => setNotice("")}><X size={14} /></button></div>}
  </main>;
}

function Metric({ icon, label, value, caption, accent = false }: { icon: ReactNode; label: string; value: string; caption: string; accent?: boolean }) {
  return <div className="metric-card"><div className="metric-icon">{icon}</div><div><small>{label}</small><b className={accent ? "metric-accent" : ""}>{value}</b><span>{caption}</span></div></div>;
}

function Severity({ value }: { value: string }) {
  const kind = value === "critical" ? "critical" : value === "high" ? "high" : value === "medium" ? "medium" : "low";
  const label = value === "critical" ? "严重" : value === "high" ? "高" : value === "medium" ? "中" : "低";
  return <span className={`severity ${kind}`}><i />{label}</span>;
}

function SectionTitle({ icon, title, action }: { icon: ReactNode; title: string; action?: string }) {
  return <div className="section-title"><span>{icon}</span><h3>{title}</h3>{action && <span className="section-action">{action}</span>}</div>;
}
