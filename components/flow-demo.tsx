"use client";

import { useState } from "react";
import { Activity, ArrowDown, ArrowRight, Check, Clock3, Database, FileSearch, GitBranch, LockKeyhole, Play, RotateCcw, ShieldCheck, Sparkles, Terminal, UserRoundCheck, Waypoints, Workflow } from "lucide-react";
import styles from "./flow-demo.module.css";

type Phase = { id: number; title: string; short: string; icon: typeof Activity };
type DemoStep = { phase: number; title: string; agent: string; detail: string; result: string };

const stepDuration = 5200;

const phases: Phase[] = [
  { id: 0, title: "告警聚合", short: "归一聚合", icon: Activity },
  { id: 1, title: "因果调查", short: "因果调查", icon: Waypoints },
  { id: 2, title: "风险研判与 Copilot 复核", short: "研判复核", icon: Workflow },
  { id: 3, title: "人工审批与执行", short: "审批执行", icon: UserRoundCheck },
  { id: 4, title: "指导记忆闭环", short: "记忆闭环", icon: Database },
];

const demoSteps: DemoStep[] = [
  { phase: 0, title: "注入并标准化 120 条原始告警", agent: "Event Intake", detail: "读取 EDR、身份平台、邮件网关、网络检测和 DLP 事件，统一时间、账号、主机、规则及原始事件引用。", result: "120 条告警完成标准化，原始事件仍可追溯。" },
  { phase: 0, title: "同质去重、静态富化并保留时间范围", agent: "Aggregation Engine", detail: "按规则、实体和时间窗口聚合同质事件，补充资产、用户和情报上下文。88 条 SSH 失败告警聚为一个事件组。", result: "120 条原始告警 → 9 个聚合事件，SSH 组覆盖 13:45:00–13:51:05。" },
  { phase: 1, title: "跨维度关联为安全案件", agent: "Correlation Agent", detail: "结合主机、账号、地址和时间关系检查因果链，只有证据支持的事件才合并。", result: "9 个聚合事件 → 6 个案件，邮件、终端和网络信号形成一条攻击链。" },
  { phase: 1, title: "召回记忆并按 SOP 分支调查", agent: "SOP Orchestrator", detail: "先检索匹配范围内的记忆，再按告警类型选择身份、终端、网络或 DLP 分支，调用只读工具核验。", result: "案件分别进入对应 SOP，保留证据引用、调查结论和记忆边界。" },
  { phase: 2, title: "风险分流并呈现初始处置建议", agent: "Triage Agent", detail: "确定性边界优先于模型建议。高危案件进入审批，证据不足的案件等待分析师核验，边界匹配的良性噪声归档。", result: "1 个高危处置、4 个待人工核验、1 个自动归档。" },
  { phase: 2, title: "分析师质疑 Copilot 的初始方案", agent: "Analyst + Copilot", detail: "分析师指出当前建议可能过度处置或缺少关键核验，并用自然语言补充期望的处置边界。", result: "质疑原因与当前案件上下文进入本轮复核。" },
  { phase: 2, title: "Copilot 重评并给出替代方案", agent: "Investigation Copilot", detail: "重新对照告警时间线和调查证据，调整处置顺序与影响范围，形成新的 Playbook 草案。", result: "替代动作进入待复核状态，默认未勾选。" },
  { phase: 3, title: "分析师确认方案并审批执行", agent: "Human Approval", detail: "分析师逐项检查替代动作，勾选批准后模拟执行。系统记录审批人、动作和审计结果。", result: "只执行已确认动作，案件保留真实高危结论。" },
  { phase: 4, title: "提炼指导记忆并由人工确认入库", agent: "Memory Extraction Agent", detail: "将分析师的质疑原因、最终采纳方案、案件关键字段和严格适用范围整理成记忆卡片，分析师确认后写入企业记忆库。", result: "新增分析师指导记忆，明确后续匹配必须人工复核。" },
  { phase: 4, title: "后续命中记忆时转人工复核", agent: "Memory Retriever", detail: "之后的告警同时检查记忆元数据、行为相似性、有效期和边界条件。指导记忆只提供复核上下文，不单独触发放行或执行。", result: "同范围事件进入人工复核，完成处置纠偏闭环。" },
];

const aggregateSamples = [
  { id: "AGG-SSH-001", count: 88, source: "Suricata / SSH", start: "13:45:00", end: "13:51:05", content: "同一来源对边界 SSH 网关连续认证失败，末条遥测记录 fail2ban 已封禁。", result: "聚合为受控扫描事件" },
  { id: "CASE-CHAIN-01", count: 4, source: "邮件 / EDR / 网络", start: "14:01:12", end: "14:05:18", content: "宏附件、终端 PowerShell 和可疑 C2 网络连接在同一攻击链上关联。", result: "合并为高危调查案件" },
  { id: "AGG-IAM-001", count: 2, source: "Okta System Log", start: "10:05:10", end: "10:15:22", content: "同一身份在短时间内出现不同地理位置的登录会话。", result: "进入身份 SOP 核验" },
];

const wait = (milliseconds: number) => new Promise(resolve => window.setTimeout(resolve, milliseconds));

export default function FlowDemo() {
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);
  const [activeStep, setActiveStep] = useState(-1);
  const [elapsed, setElapsed] = useState(0);
  const [expandedTrace, setExpandedTrace] = useState(false);
  const durationMs = demoSteps.length * stepDuration;
  const currentStep = demoSteps[activeStep];
  const activePhase = currentStep?.phase ?? -1;
  const visibleTrace = expandedTrace ? demoSteps.slice(0, activeStep + 1) : demoSteps.slice(Math.max(0, activeStep - 4), activeStep + 1);

  const startDemo = async () => {
    if (running) return;
    setRunning(true);
    setComplete(false);
    setActiveStep(-1);
    setElapsed(0);
    setExpandedTrace(false);
    const startTime = Date.now();
    for (let index = 0; index < demoSteps.length; index += 1) {
      setActiveStep(index);
      await wait(stepDuration);
      setElapsed(Math.min(Date.now() - startTime, durationMs));
    }
    setElapsed(durationMs);
    setComplete(true);
    setRunning(false);
  };

  const progress = complete ? 100 : Math.round((activeStep + 1) / demoSteps.length * 100);
  const elapsedSeconds = Math.floor(elapsed / 1000);
  const remainingSeconds = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));

  return <main className={styles.page}>
    <header className={styles.header}>
      <div className={styles.brandLine}><span className={styles.brandIcon}><Workflow size={18} /></span><span>FIELD DEMO / SOC INVESTIGATION</span><b>纯前端流程模拟</b></div>
      <div className={styles.titleRow}><div><h1>120 条安全事件全流程演示</h1><p>从告警归一聚合、因果调查到 Copilot 复核、人工处置和指导记忆复用。</p></div><button className={styles.startButton} onClick={startDemo} disabled={running}>{running ? <><span className={styles.spinner} />流程演示中</> : complete ? <><RotateCcw size={16} />重新演示</> : <><Play size={16} />注入 120 条事件</>}</button></div>
      <div className={styles.progressLine}><div><span>{complete ? "演示完成" : running ? "正在推进流程" : "等待事件注入"}</span><b>{complete ? "指导记忆已闭环" : running ? `剩余约 ${remainingSeconds} 秒` : "预计 52 秒"}</b></div><div className={styles.progressTrack}><i style={{ width: `${progress}%` }} /></div><small>{elapsedSeconds}s / 52s</small></div>
    </header>

    <nav className={styles.phaseNav} aria-label="安全事件处置阶段">
      {phases.map((phase, index) => {
        const Icon = phase.icon;
        const state = complete || index < activePhase ? "done" : index === activePhase ? "active" : "waiting";
        return <div key={phase.id} className={`${styles.phase} ${styles[state]}`}><span className={styles.phaseIcon}>{state === "done" ? <Check size={15} /> : <Icon size={15} />}</span><span><small>PHASE 0{index + 1}</small><b>{phase.short}</b></span>{index < phases.length - 1 && <span className={styles.phaseConnector} />}</div>;
      })}
    </nav>

    <section className={styles.summaryRow}>
      <div><small>原始安全事件</small><b>120</b><span>5 类遥测源</span></div><ArrowRight className={styles.summaryArrow} size={17} /><div><small>聚合事件</small><b>{activeStep < 1 ? "—" : "9"}</b><span>同质去重与富化</span></div><ArrowRight className={styles.summaryArrow} size={17} /><div><small>关联案件</small><b>{activeStep < 2 ? "—" : "6"}</b><span>因果证据校验</span></div><ArrowRight className={styles.summaryArrow} size={17} /><div><small>指导记忆</small><b>{complete ? "1" : activePhase < 4 ? "—" : "待确认"}</b><span>后续匹配人工复核</span></div>
    </section>

    <div className={styles.mainGrid}>
      <section className={styles.stageCard}>
        <div className={styles.cardHeader}><div><span className={styles.sectionEyebrow}>{currentStep ? `PHASE 0${currentStep.phase + 1} · ${phases[currentStep.phase].title}` : "INJECTION PREVIEW"}</span><h2>{currentStep ? currentStep.title : "准备开始演示"}</h2></div><span className={running ? styles.liveState : complete ? styles.completeState : styles.idleState}>{running ? "实时推进" : complete ? "已完成" : "待启动"}</span></div>
        <div className={styles.currentAgent}><span className={styles.agentOrb}><Sparkles size={16} /></span><span><small>当前模拟 Agent / 角色</small><b>{currentStep?.agent ?? "SOC Orchestrator"}</b></span><span className={styles.thinking}>{running ? "分析中" : complete ? "流程已结束" : "等待注入"}</span></div>
        <div className={styles.reasoning}><small>{running ? "模拟处理过程" : "演示内容"}</small><p>{currentStep?.detail ?? "点击注入后，页面会依次展示 10 个关键步骤。流程和 Copilot 回复使用预设内容模拟，不连接真实模型或生产工具。"}</p></div>
        <div className={styles.resultBox}><span className={styles.resultIcon}>{complete ? <Check size={15} /> : <Activity size={15} />}</span><div><small>本步输出</small><b>{currentStep?.result ?? "准备处理 120 条原始安全事件"}</b></div></div>
        <div className={styles.stageMeta}><span><Clock3 size={13} />共 10 个关键步骤</span><span><LockKeyhole size={13} />高危处置需人工审批</span><span><FileSearch size={13} />案件证据可回溯</span></div>
      </section>

      <section className={styles.traceCard}>
        <div className={styles.cardHeader}><div><span className={styles.sectionEyebrow}>AGENT EXECUTION TRACE</span><h2>关键步骤</h2></div><button className={styles.traceToggle} onClick={() => setExpandedTrace(value => !value)} disabled={activeStep < 0}>{expandedTrace ? "显示最近 5 步" : "查看全部 10 步"}</button></div>
        {activeStep < 0 ? <div className={styles.traceEmpty}><Terminal size={18} /><span>等待事件注入<br /><small>Agent、工具和结果会按关键阶段依次显示</small></span></div> : <div className={styles.traceList}>{visibleTrace.map((step, index) => {
          const stepIndex = expandedTrace ? index : Math.max(0, activeStep - 4) + index;
          const isActive = stepIndex === activeStep && running;
          return <article key={`${step.phase}-${step.title}`} className={`${styles.traceItem} ${isActive ? styles.traceActive : ""}`}><span className={styles.traceMark}>{isActive ? <span className={styles.spinnerSmall} /> : <Check size={12} />}</span><div><div className={styles.traceTop}><b>{step.title}</b><small>{phases[step.phase].short}</small></div><p>{step.detail}</p><span className={styles.traceResult}>{step.result}</span></div></article>;
        })}</div>}
        <div className={styles.traceFooter}><span><span className={styles.liveDot} />固定脚本与预置结果</span><span>{activeStep < 0 ? "0" : activeStep + 1} / 10 步</span></div>
      </section>
    </div>

    <section className={styles.aggregateSection}>
      <div className={styles.sectionHeading}><div><span className={styles.sectionEyebrow}>01 / AGGREGATION OUTPUT</span><h2>代表性聚合与案件</h2><p>显示起止时间、原始事件数量和合并依据，概览 120 条事件如何形成案件。</p></div><span className={styles.counter}>{activeStep < 1 ? "等待聚合" : "9 个聚合事件 · 6 个案件"}</span></div>
      <div className={`${styles.aggregateGrid} ${styles.aggregateGridCompact}`}>{aggregateSamples.map((sample, index) => <article key={sample.id} className={`${styles.aggregateCard} ${activeStep >= 1 ? styles.revealed : ""}`} style={{ animationDelay: `${index * 90}ms` }}><div className={styles.aggregateTop}><span>{sample.id}</span><b>{sample.count} 条原始事件</b></div><h3>{sample.content}</h3><div className={styles.aggregateTimes}><span>开始 <b>{sample.start}</b></span><ArrowDown size={12} /><span>结束 <b>{sample.end}</b></span></div><div className={styles.aggregateFoot}><span>{sample.source}</span><i>{sample.result}</i></div></article>)}</div>
    </section>

    <section className={styles.memorySection}>
      <div className={styles.sectionHeading}><div><span className={styles.sectionEyebrow}>GUIDANCE MEMORY LOOP</span><h2>分析师指导记忆闭环</h2><p>沉淀本次纠正过程，并将相同范围的后续事件送回人工复核。</p></div></div>
      <div className={`${styles.memoryFlow} ${styles.memoryFlowCompact}`}>
        <article className={activePhase >= 2 ? styles.memoryActive : ""}><span>01</span><b>质疑并指导 Copilot</b><p>分析师说明原方案的问题和期望边界，Copilot据此重评。</p><small>人类提供原因</small></article><ArrowRight size={16} />
        <article className={activePhase >= 3 ? styles.memoryActive : ""}><span>02</span><b>替代方案审批与执行</b><p>逐项确认新 Playbook，执行后记录审批人与审计结果。</p><small>人工逐项确认</small></article><ArrowRight size={16} />
        <article className={activePhase >= 4 ? styles.memoryActive : ""}><span>03</span><b>记忆入库与边界复用</b><p>原因、最终方案和案件字段形成记忆卡片；后续匹配必须人工复核。</p><small>不自动归档或执行</small></article>
      </div>
      {complete && <div className={styles.completionBanner}><ShieldCheck size={17} /><span><b>全流程演示完成</b><small>120 条事件完成归一、聚合、因果调查、Copilot 方案修订、人工审批执行和分析师指导记忆入库。</small></span><span className={styles.donePill}>10 STEPS</span></div>}
    </section>
  </main>;
}
