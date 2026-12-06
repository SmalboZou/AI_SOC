"use client";

import { useEffect, useState } from "react";
import { Activity, Check, CircleAlert, Clock3, Play, Plus, Save, ShieldCheck, Trash2, Wrench } from "lucide-react";
import { alerts as demoAlerts, liveTestPackages } from "@/data/seed";
import styles from "./sop-studio.module.css";

type Skill = { id: string; name: string; description: string; trigger: string; steps: string; boundaries: string; custom?: boolean };
type ToolItem = { id: string; name: string; permission: string; enabled: boolean };
type TimelineItem = { title: string; detail: string; state: "waiting" | "running" | "done" | "skipped" };

const starterSkills: Skill[] = [
  { id: "SOP-01", name: "可疑编码脚本调查", description: "核验编码脚本的执行来源、解码内容、目标资产和变更记录。", trigger: "EDR_ENCODED_POWERSHELL、脚本混淆或编码命令告警", steps: "检查告警原始进程与父进程\n解码命令载荷并提取访问目标\n查询主机资产与维护窗口\n检索相关记忆和变更单\n汇总证据并给出分流建议", boundaries: "命令目标超出已批准网段、执行时间超出维护窗口或发现外联地址时，升级人工处置。" },
  { id: "SOP-02", name: "异地登录核验", description: "核验身份事件中的来源地址、MFA、设备和用户登录基线。", trigger: "IAM_IMPOSSIBLE_TRAVEL 或陌生地理位置登录告警", steps: "提取登录时间、来源 IP 和设备信息\n检查 MFA 结果及身份验证上下文\n核对企业 VPN 出口和用户登录基线\n检索有效记忆\n说明匹配项、差异项和后续核验建议", boundaries: "来源不在批准的 VPN 出口范围或 MFA 未通过时，升级人工处置。" },
  { id: "SOP-03", name: "敏感数据导出调查", description: "核验批量导出行为的用户权限、审批记录和数据范围。", trigger: "DLP_BULK_CUSTOMER_EXPORT 或非工作时间大量下载告警", steps: "识别用户、数据类型和导出规模\n查询用户部门与访问权限\n核对审批工单和业务时间窗\n检查是否存在外发迹象\n形成待核验事项和分流建议", boundaries: "缺少审批、导出规模明显偏离基线或存在外发迹象时，转人工核验。" },
];

const initialTools: ToolItem[] = [
  { id: "decode_payload", name: "载荷解码器", permission: "只读 · 本地计算", enabled: true },
  { id: "query_cmdb", name: "资产目录查询", permission: "只读 · CMDB", enabled: true },
  { id: "query_change_tickets", name: "变更单查询", permission: "只读 · ITSM", enabled: true },
  { id: "retrieve_memory", name: "上下文记忆检索", permission: "只读 · 记忆库", enabled: true },
];

const delay = (milliseconds: number) => new Promise(resolve => window.setTimeout(resolve, milliseconds));

export default function SopStudio() {
  const [skills, setSkills] = useState(starterSkills);
  const [selectedId, setSelectedId] = useState(starterSkills[0].id);
  const [skillsReady, setSkillsReady] = useState(false);
  const [tools, setTools] = useState(initialTools);
  const [skill, setSkill] = useState(starterSkills[0]);
  const [saved, setSaved] = useState(true);
  const [busy, setBusy] = useState(false);
  const [quality, setQuality] = useState<"idle" | "running" | "passed" | "needs_review">("idle");
  const [qualityStep, setQualityStep] = useState(-1);
  const [runSteps, setRunSteps] = useState<TimelineItem[]>([]);
  const [runComplete, setRunComplete] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("soc-sop-skills");
      if (stored) {
        const savedSkills = JSON.parse(stored) as Skill[];
        if (Array.isArray(savedSkills) && savedSkills.length) {
          setSkills(savedSkills);
          const activeSkill = savedSkills.find(item => item.id === localStorage.getItem("soc-sop-selected")) ?? savedSkills[0];
          setSelectedId(activeSkill.id);
          setSkill(activeSkill);
        }
      }
    } catch {
      localStorage.removeItem("soc-sop-skills");
    }
    setSkillsReady(true);
  }, []);

  useEffect(() => {
    if (!skillsReady) return;
    localStorage.setItem("soc-sop-skills", JSON.stringify(skills));
    localStorage.setItem("soc-sop-selected", selectedId);
  }, [skills, selectedId, skillsReady]);

  const updateSkill = (field: keyof Omit<Skill, "id">, value: string) => {
    setSkill(current => ({ ...current, [field]: value }));
    setSaved(false);
    setQuality("idle");
    setRunComplete(false);
  };

  const selectSkill = (next: Skill) => {
    setSelectedId(next.id);
    setSkill(next);
    setSaved(true);
    setQuality("idle");
    setQualityStep(-1);
    setRunSteps([]);
    setRunComplete(false);
  };

  const saveSkill = () => {
    setSkills(current => current.map(item => item.id === selectedId ? skill : item));
    setSaved(true);
  };

  const createSkill = () => {
    const next = { id: `SOP-CUSTOM-${Date.now()}`, name: "新建调查 SOP", description: "描述该分支要调查的问题和目标。", trigger: "填写触发规则或告警类型", steps: "核验告警事实\n调用授权工具查证\n整理证据并给出建议", boundaries: "填写必须升级人工处理的边界条件。", custom: true };
    setSkills(current => [...current, next]);
    setSelectedId(next.id);
    setSkill(next);
    setSaved(false);
    setQuality("idle");
    setRunSteps([]);
  };

  const deleteSkill = (skillToDelete: Skill) => {
    if (!skillToDelete.custom) return;
    const remaining = skills.filter(item => item.id !== skillToDelete.id);
    setSkills(remaining);
    if (selectedId === skillToDelete.id) selectSkill(remaining[0]);
  };

  const validateSkill = async () => {
    if (busy) return;
    setBusy(true);
    setQuality("running");
    setQualityStep(-1);
    const checks = ["检查触发条件是否明确", "检查步骤是否可执行并引用已授权工具", "检查越界条件和人工升级规则", "生成质量评分与修改建议"];
    for (let index = 0; index < checks.length; index += 1) {
      setQualityStep(index);
      await delay(1250);
    }
    const hasEnoughSteps = skill.steps.split("\n").filter(step => step.trim()).length >= 3;
    const qualityPassed = Boolean(skill.name.trim() && skill.trigger.trim() && skill.boundaries.trim() && hasEnoughSteps && tools.some(tool => tool.enabled));
    setQuality(qualityPassed ? "passed" : "needs_review");
    setBusy(false);
  };

  const runInvestigation = async () => {
    if (busy) return;
    setBusy(true);
    setRunComplete(false);
    const alertRule = skill.id === "SOP-02" ? "IAM_IMPOSSIBLE_TRAVEL" : skill.id === "SOP-03" ? "DLP_BULK_CUSTOMER_EXPORT" : "EDR_ENCODED_POWERSHELL";
    const alert = skill.id === "SOP-02"
      ? liveTestPackages[3].alert
      : demoAlerts.find(item => item.rule === alertRule);
    const alertId = alert?.id ?? "ALERT-DEMO-001";
    const toolResults: Record<string, string> = {
      decode_payload: skill.id === "SOP-01" ? "解码结果 · backup.ps1 -Target 10.20.8.15 -Mode ColdDB" : "本分支无需解码 · 结构化事件字段已提取",
      query_cmdb: skill.id === "SOP-01" ? "CMDB · JUMP-SERVER-01 → 生产运维跳板机" : skill.id === "SOP-02" ? "IAM · 来源地址不在企业 VPN 出口列表" : "CMDB · 用户部门与 CRM 导出权限已返回",
      query_change_tickets: skill.id === "SOP-01" ? "ITSM · CHG-2026-1205 维护窗口匹配" : skill.id === "SOP-02" ? "ITSM · 未发现对应差旅或异地登录申请" : "ITSM · 未发现本次批量导出的审批单",
      retrieve_memory: skill.id === "SOP-01" ? "MEM-2026-003 · 目标 10.20.8.15 · 周二维护窗口" : skill.id === "SOP-02" ? "MEM-IAM-001 · 仅批准 VPN 来源且 MFA 通过" : "记忆库 · 未找到相同用户与导出规模的历史基线",
    };
    const phases: TimelineItem[] = [
      { title: "接收并标准化告警", detail: `${alertId} · ${alert?.source ?? "模拟数据源"} · ${alertRule}`, state: "waiting" },
      { title: "路由到 SOP Skill", detail: `${skill.id} · ${skill.name}`, state: "waiting" },
      ...tools.map(tool => ({ title: `调用工具 · ${tool.name}`, detail: tool.enabled ? `权限校验通过 · ${tool.permission} · ${toolResults[tool.id]}` : "权限未授予，本次跳过该工具", state: "waiting" as const })),
      { title: "校验证据与边界", detail: "匹配原始告警、工具返回和 SOP 升级条件", state: "waiting" },
      { title: "生成结构化调查结论", detail: "输出证据摘要、分流建议与人工待办", state: "waiting" },
    ];
    setRunSteps(phases);
    for (let index = 0; index < phases.length; index += 1) {
      setRunSteps(current => current.map((step, stepIndex) => stepIndex === index ? { ...step, state: "running" } : step));
      await delay(1150);
      setRunSteps(current => current.map((step, stepIndex) => stepIndex === index ? { ...step, state: step.detail.startsWith("权限未授予") ? "skipped" : "done" } : step));
    }
    setRunComplete(true);
    setBusy(false);
  };

  const checks = ["检查触发条件是否明确", "检查步骤是否可执行并引用已授权工具", "检查越界条件和人工升级规则", "生成质量评分与修改建议"];

  return <div className={styles.page}>
    <div className={styles.heading}>
      <div><div className={styles.eyebrow}><span /> SOP SKILL STUDIO</div><h1>SOP 分支调查工作台</h1><p>编辑调查技能、配置只读工具权限，并完整演示质量校验与在线调查编排。</p></div>
      <span className={styles.demoBadge}><Activity size={13} />离线模拟演示</span>
    </div>

    <div className={styles.layout}>
      <aside className={styles.skillList}>
        <div className={styles.panelTitle}><div><b>调查 Skills</b><small>按告警类型路由</small></div><button className={styles.iconButton} aria-label="新建 SOP Skill" onClick={createSkill}><Plus size={16} /></button></div>
        {skills.map(item => <div key={item.id} className={`${styles.skillItem} ${selectedId === item.id ? styles.selected : ""}`}><button className={styles.skillSelect} onClick={() => selectSkill(item)}><span className={styles.skillIcon}><ShieldCheck size={15} /></span><span><b>{item.name}</b><small>{item.id}</small></span><span className={styles.skillState}>{item.id === selectedId && quality === "passed" ? "已校验" : "草稿"}</span></button>{item.custom && <button className={styles.deleteSkill} aria-label={`删除 ${item.name}`} title="删除自定义 Skill" onClick={() => deleteSkill(item)}><Trash2 size={13} /></button>}</div>)}
        <div className={styles.routeNote}><GitRouteIcon /><span><b>路由依据</b><small>告警规则、事件类型与 SOP 触发条件匹配</small></span></div>
      </aside>

      <main className={styles.editor}>
        <div className={styles.editorHead}><div><span className={styles.kicker}>{skill.id} / SKILL EDITOR</span><h2>Skill 规则与调查步骤</h2><p>定义触发条件、调查流程和必须升级人工处理的边界。</p></div><div className={styles.editorActions}>{skill.custom && <button className={styles.deleteButton} onClick={() => deleteSkill(skill)}><Trash2 size={13} />删除 Skill</button>}<button className={styles.secondaryButton} onClick={saveSkill} disabled={saved}><Save size={14} />{saved ? "已保存" : "保存变更"}</button></div></div>
        <label className={styles.field}>Skill 名称<input value={skill.name} onChange={event => updateSkill("name", event.target.value)} /></label>
        <label className={styles.field}>调查目标<input value={skill.description} onChange={event => updateSkill("description", event.target.value)} /></label>
        <label className={styles.field}>触发条件<textarea rows={2} value={skill.trigger} onChange={event => updateSkill("trigger", event.target.value)} /></label>
        <label className={styles.field}>调查步骤 <span>每行一个步骤，执行时按顺序推进</span><textarea className={styles.stepsInput} rows={5} value={skill.steps} onChange={event => updateSkill("steps", event.target.value)} /></label>
        <label className={`${styles.field} ${styles.boundaryField}`}>升级边界<textarea rows={3} value={skill.boundaries} onChange={event => updateSkill("boundaries", event.target.value)} /></label>
        <div className={styles.editorFooter}><span><LockIcon />只读调查 · 高风险动作需分析师审批</span><span>{saved ? "变更已保存" : "未保存的草稿"}</span></div>
      </main>

      <aside className={styles.configColumn}>
        <section className={styles.configCard}>
          <div className={styles.cardHead}><span className={styles.cardIcon}><Wrench size={15} /></span><div><b>工具与权限</b><small>本次调查使用只读 Mock Tools</small></div></div>
          <div className={styles.toolList}>{tools.map(tool => <label key={tool.id} className={styles.toolItem}><input type="checkbox" checked={tool.enabled} onChange={event => setTools(current => current.map(item => item.id === tool.id ? { ...item, enabled: event.target.checked } : item))} /><span><b>{tool.name}</b><small>{tool.permission} · 模拟数据</small></span><span className={tool.enabled ? styles.readonly : styles.disabled}>{tool.enabled ? "允许" : "禁用"}</span></label>)}</div>
          <div className={styles.permissionNote}><LockIcon />执行权限仅限查询与本地解码</div>
        </section>

        <section className={`${styles.configCard} ${styles.validationCard}`}>
          <div className={styles.cardHead}><span className={styles.cardIcon}><ShieldCheck size={15} /></span><div><b>SOP 质量校验</b><small>独立校验 Agent · 预设评估提示词</small></div></div>
          <p className={styles.validationIntro}>检查步骤完整性、工具权限匹配、证据要求和升级边界。</p>
          <div className={styles.checkList}>{checks.map((item, index) => <div key={item} className={styles.checkRow}>{qualityStep >= index && quality === "running" ? <span className={styles.spinner} /> : quality === "passed" ? <Check size={13} /> : <span className={styles.checkDot} />}<span>{item}</span>{qualityStep === index && quality === "running" && <small>检测中</small>}</div>)}</div>
          {quality === "passed" && <div className={styles.qualityResult}><b>质量评分 92 / 100</b><span>通过 · 建议补充工具返回字段说明</span></div>}
          {quality === "needs_review" && <div className={styles.qualityWarning}><b>校验未通过</b><span>请补充触发条件、升级边界、至少 3 个调查步骤，并启用一个只读工具。</span></div>}
          <button className={styles.primaryButton} disabled={busy || !saved} onClick={validateSkill}>{quality === "running" ? "质量检测中…" : "调用质量校验 Agent"}</button>
          {!saved && <small className={styles.inlineHint}>先保存草稿再开始校验</small>}
        </section>
      </aside>
    </div>

    <section className={styles.runPanel}>
      <div className={styles.runHead}><div><span className={styles.kicker}>LIVE CASE WALKTHROUGH</span><h2>在线案例深度调查</h2><p>使用预置告警与模拟工具返回，逐步展示 SOP 路由、工具调用、证据校验和调查结论。</p></div><button className={styles.runButton} disabled={busy || !saved} onClick={runInvestigation}><Play size={15} />{busy ? "调查流程运行中" : "运行演示调查"}</button></div>
      {runSteps.length > 0 ? <div className={styles.runTimeline}>{runSteps.map((step, index) => <div key={`${step.title}-${index}`} className={`${styles.runStep} ${styles[step.state]}`}><span className={styles.stepMarker}>{step.state === "running" ? <span className={styles.spinner} /> : step.state === "done" ? <Check size={13} /> : step.state === "skipped" ? <CircleAlert size={13} /> : <span>{String(index + 1).padStart(2, "0")}</span>}</span><div><b>{step.title}</b><small>{step.detail}</small></div><span className={styles.stepStatus}>{step.state === "running" ? "处理中" : step.state === "done" ? "完成" : step.state === "skipped" ? "已跳过" : "等待中"}</span></div>)}</div> : <div className={styles.emptyRun}><Clock3 size={15} />等待启动 · 每个阶段会停留约 1 秒，供演示者讲解</div>}
      {runComplete && <div className={styles.finalResult}><ShieldCheck size={17} /><div><b>调查完成 · 建议人工核验</b><small>来源 IP 与 MFA 结果已纳入边界检查。调查结论附有事件引用，处置动作等待分析师审批。</small></div><span>INCONCLUSIVE</span></div>}
      <div className={styles.runFoot}><span><span className={styles.greenDot} />演示数据 · 不连接生产工具</span><span>质量校验与案件调查为独立调用流程</span></div>
    </section>
  </div>;
}

function GitRouteIcon() {
  return <span className={styles.routeIcon}><Activity size={14} /></span>;
}

function LockIcon() {
  return <span className={styles.lockIcon}>●</span>;
}
