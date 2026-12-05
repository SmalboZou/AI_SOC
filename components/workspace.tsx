"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Activity, AlertOctagon, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, Clock3, Database, FileSearch, Gauge, GitBranch, Layers3, LockKeyhole, MessageSquareText, Plus, RefreshCw, Search, Send, Shield, ShieldAlert, ShieldCheck, Sparkles, Target, X } from "lucide-react";
import { alerts as seedAlerts, cases as seedCases, initialMemories } from "@/data/seed";
import type { Alert, CaseIncident, Memory } from "@/lib/types";
import { evaluateAlert } from "@/lib/triage";

type Drawer = "preferences" | "memory" | "inject" | "chatops" | "copilot" | "log" | "extract" | null;
type Theme = "dark" | "light";

const buckets = ["priority_action", "pending_verification", "auto_archived"] as const;
const labels = { priority_action: "优先处置", pending_verification: "待人工核验", auto_archived: "已自动归档" };

export default function Workspace() {
  const [items, setItems] = useState<CaseIncident[]>(seedCases);
  const [memories, setMemories] = useState<Memory[]>(initialMemories);
  const [selectedId, setSelectedId] = useState(seedCases[0].id);
  const [drawer, setDrawer] = useState<Drawer>(null);
  const [theme, setTheme] = useState<Theme>("dark");
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"triage" | "raw" | "roi">("triage");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [logId, setLogId] = useState("ALERT-102");
  const [alertOverride, setAlertOverride] = useState<Alert | null>(null);
  const [correction, setCorrection] = useState("运维服务账号每周二凌晨在跳板机执行数据库冷备脚本，目标固定为内网备份服务器。");
  const [boundaries, setBoundaries] = useState("仅限周二 02:00–03:00 且目标为 10.20.8.15；出现外联 IP、非工作窗口或异常提权必须升级。");
  const [jsonDraft, setJsonDraft] = useState(JSON.stringify({ host: "JUMP-SERVER-01", user: "svc_backup", dst_ip: "10.20.8.15", timestamp: "2026-12-08T02:05:30+08:00" }, null, 2));
  const [jsonError, setJsonError] = useState("");
  const [chat, setChat] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [expandedArchive, setExpandedArchive] = useState(false);
  const [actions, setActions] = useState([true, true, true]);

  const current = items.find(item => item.id === selectedId) ?? items[0];
  const rawAlerts = useMemo(() => alertOverride ? [alertOverride, ...seedAlerts] : seedAlerts, [alertOverride]);
  const visibleCases = items.filter(item => `${item.title} ${item.host} ${item.user}`.toLowerCase().includes(search.toLowerCase()));

  useEffect(() => {
    const themePreference = localStorage.getItem("soc-theme");
    setTheme(themePreference === "light" ? "light" : "dark");
    const saved = localStorage.getItem("soc-demo-state");
    if (saved) {
      try {
        const state = JSON.parse(saved);
        setItems(state.items ?? seedCases);
        setMemories(state.memories ?? initialMemories);
        setSelectedId(state.selectedId ?? seedCases[0].id);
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
    localStorage.setItem("soc-demo-state", JSON.stringify({ items, memories, selectedId }));
  }, [items, memories, selectedId, theme, ready]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const selectCase = (item: CaseIncident) => {
    setSelectedId(item.id);
    setTab("triage");
    setDrawer(null);
  };

  const inject = (kind: number) => {
    const timestamp = kind === 1 ? "2026-12-08T02:05:30+08:00" : kind === 2 ? "2026-12-09T15:40:12+08:00" : "2026-12-08T02:08:44+08:00";
    const alert: Alert = {
      id: `ALERT-LIVE-00${kind}`, timestamp, source: "Endpoint EDR", rule: "EDR_ENCODED_POWERSHELL", severity: "high",
      host: kind === 3 ? "JUMP-SERVER-02" : "JUMP-SERVER-01", user: "svc_backup", srcIp: "10.10.2.10",
      dstIp: kind === 2 ? "45.142.212.99" : "10.20.8.15", detail: kind === 2 ? "编码载荷指向境外 IP" : "计划任务执行数据库备份脚本"
    };
    const incident = evaluateAlert(alert, memories);
    setItems(previous => [incident, ...previous]);
    setAlertOverride(alert);
    setSelectedId(incident.id);
    setDrawer(null);
    setNotice(incident.status);
  };

  const injectCustom = () => {
    try {
      const value = JSON.parse(jsonDraft);
      if (!value.host || !value.user || !value.dst_ip || !value.timestamp) throw new Error("请填写 host、user、dst_ip、timestamp 字段");
      const alert: Alert = { id: `ALERT-CUSTOM-${Date.now()}`, timestamp: value.timestamp, source: "Endpoint EDR", rule: "EDR_ENCODED_POWERSHELL", severity: "high", host: value.host, user: value.user, srcIp: value.src_ip ?? "10.10.2.10", dstIp: value.dst_ip, detail: "自定义注入的编码 PowerShell 告警" };
      const incident = evaluateAlert(alert, memories);
      setItems(previous => [incident, ...previous]);
      setAlertOverride(alert);
      setSelectedId(incident.id);
      setDrawer(null);
      setJsonError("");
      setNotice(incident.status);
    } catch (error) {
      setJsonError(error instanceof Error ? error.message : "JSON 格式错误");
    }
  };

  const saveCorrection = () => {
    let number = 3;
    while (memories.some(memory => memory.id === `MEM-2026-${String(number).padStart(3, "0")}`)) number += 1;
    const memory: Memory = { id: `MEM-2026-${String(number).padStart(3, "0")}`, status: "active", host: current.host, user: current.user, rule: "EDR_ENCODED_POWERSHELL", target: "10.20.8.15", summary: correction, boundaries, expires: "2027-03-05", hits: 0 };
    setMemories(previous => [memory, ...previous]);
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, bucket: "auto_archived", verdict: "benign_fp", status: "已纠偏并写入记忆", memory: memory.id, summary: "分析师确认这是固定周期的数据库备份行为。记忆已入库，后续告警仍会严格检查目标和时间边界。" } : item));
    setDrawer(null);
    setNotice(`已审核并保存 ${memory.id}`);
  };

  const verifyEmployee = (confirmed: boolean) => {
    setItems(previous => previous.map(item => item.id === current.id ? { ...item, bucket: confirmed ? "auto_archived" : "priority_action", verdict: confirmed ? "benign_fp" : "true_positive", status: confirmed ? "员工确认本人操作" : "员工否认该操作", summary: confirmed ? "员工确认此次导出用于已批准的客户回访活动，案件转入抽检归档。" : "员工否认该操作，案件升级为高优先级安全调查。" } : item));
    setDrawer(null);
  };

  const ask = () => {
    if (!question.trim()) return;
    setChat(previous => [...previous, `你：${question}`, `AI：${current.summary} 证据：${current.evidence[0]?.conclusion ?? "请查看原始日志"}`]);
    setQuestion("");
  };

  const reset = () => {
    setItems(seedCases);
    setMemories(initialMemories);
    setSelectedId(seedCases[0].id);
    setAlertOverride(null);
    setTab("triage");
    setDrawer(null);
    setChat([]);
    localStorage.removeItem("soc-demo-state");
    setNotice("演示状态已重置");
  };

  return <main className={`app-shell theme-${theme}`}>
    <header className="topbar">
      <a className="brand" href="#" onClick={event => event.preventDefault()}><span className="brand-mark"><Shield size={19} /></span><span><strong>Sentinel<span>AI</span></strong><small>SECURITY OPERATIONS</small></span></a>
      <div className="top-divider" /><div className="workspace-name"><span className="workspace-dot" />SOC 工作台 <ChevronDown size={14} /></div>
      <div className="top-actions"><span className="mode-label"><span className="dot green" />离线演示</span><button className="icon-button" aria-label="打开偏好设置" data-testid="preferences-button" onClick={() => setDrawer("preferences")}>⚙</button><button className="avatar">ZW</button></div>
    </header>
    <div className="app-body">
      <aside className="rail"><div className="rail-group"><span className="rail-label">工作区</span><button className={tab === "triage" ? "rail-button active" : "rail-button"} onClick={() => setTab("triage")}><Layers3 size={17} /><span>告警分诊</span><b>{items.length}</b></button><button className={tab === "raw" ? "rail-button active" : "rail-button"} aria-label="原始告警流" onClick={() => setTab("raw")}><Activity size={17} /><span>原始告警</span><b>{rawAlerts.length}</b></button><button className={tab === "roi" ? "rail-button active" : "rail-button"} onClick={() => setTab("roi")}><Gauge size={17} /><span>效能分析</span></button></div><div className="rail-group"><span className="rail-label">调查工具</span><button className="rail-button" onClick={() => setDrawer("memory")}><Database size={17} /><span>上下文记忆</span><span className="rail-count">{memories.filter(memory => memory.status === "active").length}</span></button><button className="rail-button" onClick={() => setDrawer("inject")}><Plus size={17} /><span>告警注入器</span></button></div><div className="rail-bottom"><div className="system-card"><span className="system-light" /><div><b>所有系统正常</b><small>最后同步 · 刚刚</small></div><ChevronRight size={14} /></div><div className="analyst"><div className="avatar small">ZW</div><div><b>张伟</b><small>一线安全分析师</small></div></div></div></aside>
      <section className="main-column">
        <div className="page-heading"><div><div className="eyebrow"><span>SECURITY OPERATIONS CENTER</span><span className="eyebrow-line" /><span>2026.12.04 · 周五</span></div><h1>{tab === "roi" ? "效能与安全底线" : tab === "raw" ? "原始告警流" : "告警分诊工作台"}</h1><p>从跨源告警中识别值得关注的安全事件，保留可核验的调查证据。</p></div><div className="heading-actions"><button className="button subtle" onClick={() => setDrawer("memory")}><BookOpen size={15} />记忆库</button><button className="button primary" onClick={() => setDrawer("inject")}><Plus size={16} />模拟新告警</button></div></div>
        {tab !== "roi" && <div className="metric-row"><Metric icon={<Activity size={17} />} label="原始告警" value={String(rawAlerts.length)} caption="过去 24 小时" /><Metric icon={<GitBranch size={17} />} label="聚合案件" value={String(items.length)} caption="跨源关联分组" /><Metric icon={<ShieldCheck size={17} />} label="告警压降率" value={`${((1 - items.length / rawAlerts.length) * 100).toFixed(1)}%`} caption="较原始告警" accent /><Metric icon={<Clock3 size={17} />} label="平均研判时间" value="1.5 min" caption="人工基线 18 分钟" /></div>}
        {tab === "raw" ? <section className="panel raw-panel"><div className="panel-head"><div><h2>原始告警流</h2><p>确定性去重前的跨源安全事件</p></div><label className="search-field"><Search size={15} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索主机、账号或规则" /></label></div><div className="table-wrap"><table><thead><tr><th>告警 / 时间</th><th>数据源</th><th>规则</th><th>主机 / 用户</th><th>严重性</th><th>摘要</th></tr></thead><tbody>{rawAlerts.filter(alert => `${alert.id} ${alert.host} ${alert.user} ${alert.rule}`.toLowerCase().includes(search.toLowerCase())).map(alert => <tr key={alert.id} onClick={() => { setLogId(alert.id); setDrawer("log"); }}><td>{alert.id}<small>{alert.timestamp.slice(11, 19)}</small></td><td>{alert.source}</td><td className="mono">{alert.rule}</td><td>{alert.host}<small>{alert.user}</small></td><td><Severity value={alert.severity} /></td><td>{alert.detail}</td></tr>)}</tbody></table></div></section> : tab === "roi" ? <Roi items={items} memories={memories} /> : <div className="workspace-grid">
          <section className="panel queue-panel"><div className="panel-head"><div><h2>AI 分诊队列</h2><p>AI 汇总事件，分析师掌握最终裁决</p></div><span className="reduction">{rawAlerts.length} → {items.length} · 降噪 {((1 - items.length / rawAlerts.length) * 100).toFixed(1)}%</span></div><div className="queue-tools"><label className="search-field"><Search size={15} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="搜索案件、主机或账号" /></label></div><div className="queue-content">{buckets.map(bucket => { const group = visibleCases.filter(item => item.bucket === bucket); if (!group.length) return null; const collapsed = bucket === "auto_archived" && !expandedArchive; return <div className={`bucket bucket-${bucket}`} key={bucket}><button className="bucket-head" onClick={() => bucket === "auto_archived" && setExpandedArchive(value => !value)}><span className="bucket-pip" /><b>{labels[bucket]}</b><span className="bucket-count">{group.length}</span>{bucket === "auto_archived" && (collapsed ? <ChevronRight size={15} /> : <ChevronDown size={15} />)}</button>{!collapsed && group.map(item => <button className={`case-card ${selectedId === item.id ? "selected" : ""}`} key={item.id} onClick={() => selectCase(item)}><div className="case-top"><Severity value={item.severity} /><span className="case-time">{item.start}</span><span className="confidence"><Sparkles size={12} />{Math.round(item.confidence * 100)}%</span></div><h3>{item.title}</h3><p>{item.summary}</p><div className="case-meta"><span><Target size={12} />{item.host}</span><span><Layers3 size={12} />{item.count} 条告警</span>{item.memory && <span className="memory-chip"><Database size={11} />{item.memory}</span>}</div><div className="case-bottom"><span>{item.sop}</span><span>{item.status}<ChevronRight size={13} /></span></div></button>)}</div>; })}</div><div className="queue-footer"><span><span className="dot green" />研判服务运行中</span><span>演示数据</span></div></section>
          <section className="detail-column"><div className="detail-topline"><span className="detail-overline">案件详情 / {current.id}</span><button className="icon-button light" onClick={() => setDrawer("copilot")} aria-label="打开调查 Copilot"><Sparkles size={15} /></button></div><div className="detail-scroll"><div className={`hypothesis ${current.bucket === "priority_action" ? "hypothesis-risk" : ""}`}><div className="hypothesis-label"><Sparkles size={13} />AI 初始调查假设 <span>STARTING HYPOTHESIS</span></div><h2>{current.title}</h2><p>{current.summary}</p><div className="hypothesis-stats"><div><small>置信度</small><b>{Math.round(current.confidence * 100)}%</b></div><div><small>影响资产</small><b>{current.host}</b></div><div><small>风险等级</small><b>{current.severity.toUpperCase()}</b></div></div></div>
            {current.source && <div className="memory-match"><div className="match-icon"><Database size={15} /></div><div><b>{current.source}</b><small>{current.memory ? `命中记忆 ${current.memory}` : "研判保留可验证的证据和边界"}</small></div></div>}
            <section className="detail-section"><SectionTitle icon={<GitBranch size={15} />} title="攻击故事线" action="原始日志" /><div className="timeline">{current.steps.map((step, index) => <div className="timeline-row" key={`${step.alertId}-${index}`}><div className="timeline-time">{step.time}</div><div className="timeline-track"><span className="timeline-node" />{index < current.steps.length - 1 && <i />}</div><div className="timeline-body"><div className="timeline-source"><span>{step.source}</span><span className="mitre">{step.technique}</span></div><b>{step.summary}</b><p>{step.evidence}</p><button className="evidence-link" onClick={() => { setLogId(step.alertId); setDrawer("log"); }}><FileSearch size={12} />查看原始日志 [{step.alertId}]</button></div></div>)}</div></section>
            <section className="detail-section"><SectionTitle icon={<FileSearch size={15} />} title="调查证据链" action={current.sop} /><div className="evidence-list">{current.evidence.map((entry, index) => <div className="evidence-item" key={`${entry.tool}-${index}`}><span className="evidence-index">0{index + 1}</span><div className="evidence-content"><b>{entry.tool}</b><small>输入：{entry.input}</small><small>返回：{entry.output}</small><p>{entry.conclusion}</p>{entry.anchor && <button className="evidence-link" onClick={() => { setLogId(entry.anchor!); setDrawer("log"); }}>[{entry.anchor}]查看原始证据</button>}</div><Check size={14} className="evidence-check" /></div>)}</div>{current.excluded && <div className="excluded"><div><span className="excluded-mark">−</span><b>已剔除的干扰告警</b></div><p>{current.excluded}</p></div>}</section>
            {current.bucket === "priority_action" && <section className="detail-section playbook"><SectionTitle icon={<LockKeyhole size={15} />} title="建议处置 Playbook" action="需人工批准" /><div className="approval-note"><ShieldAlert size={15} />高危动作需分析师逐项确认，执行仅模拟记录审计。</div>{["阻断恶意 C2 地址", "隔离受影响终端", "重置账号与邮箱凭证"].map((action, index) => <label className="action-check" key={action}><input type="checkbox" checked={actions[index]} onChange={event => setActions(previous => previous.map((value, i) => i === index ? event.target.checked : value))} /><span>{action}</span></label>)}<button className="button danger full" disabled={!actions.some(Boolean)} onClick={() => { setItems(previous => previous.map(item => item.id === current.id ? { ...item, status: "已处置", bucket: "auto_archived" } : item)); setNotice("处置已模拟执行并记录审计"); }}><ShieldCheck size={15} />批准并模拟执行</button></section>}
            {current.bucket === "pending_verification" && <div className="action-row"><button className="button primary full" onClick={() => current.id.endsWith("005") ? setDrawer("chatops") : setDrawer("extract")}>{current.id.endsWith("005") ? <MessageSquareText size={15} /> : <Sparkles size={15} />}{current.id.endsWith("005") ? "发起飞书核验" : "纠正为良性并写入记忆"}</button><button className="button subtle full" onClick={() => setDrawer("copilot")}><MessageSquareText size={15} />向 Copilot 追问</button></div>}
          </div></section>
        </div>}
      </section>
      <aside className="right-rail"><button onClick={() => setDrawer("copilot")} aria-label="打开 Copilot"><Sparkles size={17} /></button><button onClick={() => setDrawer("memory")} aria-label="打开记忆库"><Database size={17} /></button><div className="right-line" /><button aria-label="帮助"><CircleHelp size={17} /></button></aside>
    </div>
    {notice && <div className="toast"><span><Check size={15} /></span>{notice}<button onClick={() => setNotice("")} aria-label="关闭提示"><X size={14} /></button></div>}
    {drawer && <div className="overlay" onMouseDown={event => { if (event.target === event.currentTarget) setDrawer(null); }}><div className={`drawer ${["memory", "inject", "extract", "preferences"].includes(drawer) ? "wide-drawer" : ""}`}><div className="drawer-head"><div><span className="drawer-kicker">{drawer === "preferences" ? "PREFERENCES" : drawer === "memory" ? "CONTEXT MEMORY" : drawer === "inject" ? "LIVE TRIAGE SIMULATOR" : drawer === "chatops" ? "CHATOPS VERIFICATION" : drawer === "copilot" ? "AI INVESTIGATION COPILOT" : drawer === "extract" ? "MEMORY REVIEW" : "EVIDENCE SOURCE"}</span><h2>{drawer === "preferences" ? "Preferences" : drawer === "memory" ? "企业上下文记忆" : drawer === "inject" ? "模拟新告警涌入" : drawer === "chatops" ? "员工身份核验" : drawer === "copilot" ? "调查 Copilot" : drawer === "extract" ? "审核记忆卡片" : "原始告警日志"}</h2></div><button className="icon-button light" aria-label="关闭抽屉" onClick={() => setDrawer(null)}><X size={17} /></button></div>
      {drawer === "preferences" && <div className="drawer-body preferences-body"><div className="preferences-intro"><b>Appearance</b><p>Choose a theme for the entire workspace.</p></div><div className="theme-options"><button className={theme === "light" ? "theme-option selected" : "theme-option"} aria-pressed={theme === "light"} onClick={() => setTheme("light")}><span className="theme-preview light-preview"><i /><i /><i /></span><span><b>Light</b><small>Bright workspace</small></span>{theme === "light" && <Check size={15} />}</button><button className={theme === "dark" ? "theme-option selected" : "theme-option"} aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}><span className="theme-preview dark-preview"><i /><i /><i /></span><span><b>Dark</b><small>Low light workspace</small></span>{theme === "dark" && <Check size={15} />}</button></div><p className="preference-note">Theme is saved on this device and applied throughout the application.</p></div>}
      {drawer === "memory" && <div className="drawer-body"><div className="vault-summary"><Database size={18} /><span><b>{memories.filter(memory => memory.status === "active").length} 条活跃记忆</b><small>记忆命中仍需通过范围与有效期检查</small></span></div>{memories.map(memory => <article className={`memory-card ${memory.status !== "active" ? "expired-memory" : ""}`} key={memory.id}><div className="memory-card-top"><span className={memory.status === "active" ? "memory-status" : "memory-status expired"}>{memory.status === "active" ? "有效记忆" : memory.status === "expired" ? "已过期" : "已停用"}</span><b>{memory.id}</b><button className="icon-button light" aria-label={`停用 ${memory.id}`} onClick={() => setMemories(previous => previous.map(item => item.id === memory.id ? { ...item, status: item.status === "active" ? "inactive" : "active" } : item))}><X size={14} /></button></div><h3>{memory.summary}</h3><div className="memory-entities"><span>主机 <b>{memory.host}</b></span><span>账号 <b>{memory.user}</b></span><span>目标 <b>{memory.target}</b></span></div><div className="boundary"><b><LockKeyhole size={12} />越界红线</b><p>{memory.boundaries}</p></div><div className="memory-card-foot"><span>有效至 {memory.expires}</span><span>命中 {memory.hits} 次</span></div></article>)}</div>}
      {drawer === "inject" && <div className="drawer-body"><div className="injection-banner"><div><Sparkles size={18} /></div><span><b>记忆闭环验证</b><small>选择预设场景，查看记忆召回与越界检查。</small></span></div><div className="preset-list">{[{ title: "场景 A · 常规备份自动归档", detail: "周二凌晨 · 内网冷备目标", kind: 1 }, { title: "场景 B · 越界外联升级高危", detail: "境外恶意 IP · 推翻良性记忆", kind: 2 }, { title: "场景 C · 新主机语义迁移", detail: "扩容跳板机 · 待人工确认", kind: 3 }].map(preset => <button className="preset-card" key={preset.kind} onClick={() => inject(preset.kind)}><span className={`preset-icon preset-${preset.kind}`}>{preset.kind === 2 ? <AlertOctagon size={16} /> : preset.kind === 3 ? <GitBranch size={16} /> : <ShieldCheck size={16} />}</span><span><b>{preset.title}</b><small>{preset.detail}</small></span><ChevronRight size={15} /></button>)}</div><div className="drawer-divider"><span>自定义告警 JSON</span></div><textarea className="json-input" value={jsonDraft} onChange={event => { setJsonDraft(event.target.value); setJsonError(""); }} aria-label="自定义告警 JSON" />{jsonError && <p className="json-error">{jsonError}</p>}<button className="button subtle full" onClick={injectCustom}><FileSearch size={14} />校验并注入</button></div>}
      {drawer === "extract" && <div className="drawer-body"><label className="field-label">业务纠偏说明<textarea className="form-textarea" value={correction} onChange={event => setCorrection(event.target.value)} /></label><label className="field-label">严格边界条件<textarea className="form-textarea" value={boundaries} onChange={event => setBoundaries(event.target.value)} /></label><div className="draft-memory"><span>待审核记忆卡片</span><b>{current.host} · {current.user}</b><small>规则 EDR_ENCODED_POWERSHELL · 目标 10.20.8.15</small><small>有效期 90 天 · 作为自动归档候选</small></div><button className="button primary full" onClick={saveCorrection}><Check size={15} />审核确认并入库</button></div>}
      {drawer === "chatops" && <div className="drawer-body"><div className="chatops-message"><span className="chatops-icon"><MessageSquareText size={17} /></span><small>发送至飞书 · 赵敏</small><p>请确认 23:12 从 CorpCRM 导出的客户资料是否为本人操作？</p></div><p className="sim-label">模拟员工回复</p><button className="reply-option" onClick={() => verifyEmployee(true)}><span className="reply-avatar">赵</span><span><b>本人操作</b><small>用于已批准的客户回访活动</small></span><ChevronRight size={15} /></button><button className="reply-option" onClick={() => verifyEmployee(false)}><span className="reply-avatar unknown">?</span><span><b>非本人操作</b><small>我没有执行本次导出</small></span><ChevronRight size={15} /></button></div>}
      {drawer === "copilot" && <div className="drawer-body copilot-body"><div className="copilot-context"><span><Sparkles size={14} />已载入案件上下文</span><small>{current.id} · {current.host} · {current.count} 条告警</small></div><div className="chat-messages">{chat.length ? chat.map((message, index) => <div className={message.startsWith("你：") ? "chat-user" : "chat-ai"} key={index}>{message}</div>) : <div className="copilot-welcome"><div className="copilot-orb"><Sparkles size={20} /></div><b>调查 Copilot</b><p>我已载入当前案件的告警与调查证据。</p><button onClick={() => { setQuestion("逐行解释这段混淆命令"); setChat(previous => [...previous, `AI：${current.summary}`]); }}>逐行解释混淆命令 <ChevronRight size={13} /></button><button onClick={() => { setQuestion("起草安全事件通报"); setChat(previous => [...previous, `AI：${current.summary}`]); }}>起草安全通报 <ChevronRight size={13} /></button></div>}</div><form className="copilot-input" onSubmit={event => { event.preventDefault(); ask(); }}><textarea value={question} onChange={event => setQuestion(event.target.value)} placeholder="基于当前案件继续追问…" /><button className="send-button" aria-label="发送问题"><Send size={15} /></button><small>AI 生成内容需要由分析师复核</small></form></div>}
      {drawer === "log" && <div className="drawer-body"><div className="log-toolbar"><span className="log-dot" />原始事件 <b>{logId}</b></div><pre className="raw-json">{JSON.stringify(rawAlerts.find(alert => alert.id === logId) ?? { alert_id: logId, host: current.host, user: current.user, severity: current.severity, evidence: current.steps.find(step => step.alertId === logId) }, null, 2)}</pre><div className="log-highlight"><span />证据来源 <b>{logId}</b><small>引用于案件调查轨迹</small></div></div>}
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

function Roi({ items, memories }: { items: CaseIncident[]; memories: Memory[] }) {
  const raw = 120;
  const reduced = ((1 - items.length / raw) * 100).toFixed(1);
  return <div className="roi-page"><div className="roi-title"><div><span className="eyebrow">SOC TRIAGE PERFORMANCE</span><h2>研判效能与安全底线</h2><p>演示数据实时统计</p></div></div><div className="roi-kpis"><div><small>原始告警压降率</small><b>{reduced}%</b><span>120 条聚合为 {items.length} 个案件</span></div><div><small>平均分诊耗时</small><b>1.5 <i>min</i></b><span>较人工基线提速 91.7%</span></div><div><small>高危事件召回</small><b>100 <i>%</i></b><span>高危案件进入优先处置</span></div><div><small>活跃上下文记忆</small><b>{memories.filter(memory => memory.status === "active").length}</b><span>记忆边界检查已启用</span></div></div><div className="roi-grid"><section className="panel chart-panel"><div className="panel-head"><div><h3>告警降噪漏斗</h3><p>确定性折叠与事件聚合</p></div></div><div className="funnel"><div className="funnel-step"><span>原始安全告警</span><b>120</b><i style={{ width: "100%" }} /><small>4 个数据源</small></div><div className="funnel-step"><span>待人工处理案件</span><b>{items.filter(item => item.bucket !== "auto_archived").length}</b><i style={{ width: "20%" }} /><small>分析师保留最终裁决权</small></div></div></section><section className="panel audit-panel"><div className="panel-head"><div><h3>安全底线</h3><p>高风险操作经过人工确认</p></div></div><div className="audit-stats"><span>自动归档抽检<b>10%</b></span><span>越界记忆保护<b className="safe-text">已启用</b></span></div></section></div></div>;
}
