import { Activity, Archive, Database, Gauge, ShieldCheck, UsersRound } from "lucide-react";
import type { CaseIncident, Memory } from "@/lib/types";
import styles from "./roi-dashboard.module.css";

type RoiDashboardProps = { items: CaseIncident[]; memories: Memory[]; rawAlertCount: number };

export default function RoiDashboard({ items, memories, rawAlertCount }: RoiDashboardProps) {
  const archived = items.filter(item => item.bucket === "auto_archived").length;
  const needsReview = items.filter(item => item.bucket !== "auto_archived").length;
  const urgent = items.filter(item => item.bucket === "priority_action").length;
  const reduction = ((1 - items.length / rawAlertCount) * 100).toFixed(1);
  const archiveRate = items.length ? Math.round((archived / items.length) * 100) : 0;
  const reviewRate = items.length ? Math.round((needsReview / items.length) * 100) : 0;

  return <div className={styles.page}>
    <header className={styles.header}>
      <div><span className={styles.eyebrow}><Gauge size={13} /> SOC TRIAGE PERFORMANCE</span><h1>效能分析</h1><p>查看告警聚合效果、人工复核工作量和自动归档情况，评估分诊流程为分析师减少了多少重复检查。</p></div>
      <span className={styles.demoLabel}><Activity size={13} />当前为演示数据</span>
    </header>

    <section className={styles.kpis} aria-label="核心效能指标">
      <article className={styles.kpiCard}><span className={styles.kpiIcon}><Activity size={16} /></span><small>告警压降率</small><b>{reduction}<i>%</i></b><p>{rawAlertCount} 条原始告警聚合为 {items.length} 个案件</p></article>
      <article className={styles.kpiCard}><span className={styles.kpiIcon}><UsersRound size={16} /></span><small>待人工处理</small><b>{needsReview}<i> 案</i></b><p>优先处置 {urgent} 案 · 待核验 {items.filter(item => item.bucket === "pending_verification").length} 案</p></article>
      <article className={styles.kpiCard}><span className={styles.kpiIcon}><Archive size={16} /></span><small>自动归档占比</small><b>{archiveRate}<i>%</i></b><p>{archived} 案已归档，仍保留人工抽检入口</p></article>
      <article className={styles.kpiCard}><span className={styles.kpiIcon}><Database size={16} /></span><small>有效上下文记忆</small><b>{memories.filter(memory => memory.status === "active").length}<i> 条</i></b><p>只在实体范围和有效期匹配时参与分诊</p></article>
    </section>

    <div className={styles.contentGrid}>
      <section className={styles.panel}>
        <div className={styles.panelHeader}><div><span className={styles.sectionIndex}>01 / WORKLOAD</span><h2>案件流转</h2><p>看清告警从接入到人工处置的数量变化</p></div></div>
        <div className={styles.flow}>
          <div className={styles.flowStep}><span>原始告警</span><b>{rawAlertCount}</b><small>多源遥测事件</small><i style={{ width: "100%" }} /></div>
          <div className={styles.flowStep}><span>聚合案件</span><b>{items.length}</b><small>同类与关联事件合并</small><i style={{ width: `${Math.max(8, items.length / rawAlertCount * 100)}%` }} /></div>
          <div className={styles.flowStep}><span>人工队列</span><b>{needsReview}</b><small>高危处置与待核验</small><i style={{ width: `${Math.max(8, needsReview / rawAlertCount * 100)}%` }} /></div>
        </div>
        <div className={styles.panelFoot}>压降率表示聚合后案件数相对原始告警数的减少比例。</div>
      </section>

      <section className={styles.panel}>
        <div className={styles.panelHeader}><div><span className={styles.sectionIndex}>02 / CONTROL</span><h2>自动化与安全边界</h2><p>自动归档减少重复查看，高风险和信息不足案件仍进入人工队列</p></div></div>
        <div className={styles.distribution}>
          <div className={styles.distributionRow}><span className={`${styles.legendDot} ${styles.archived}`} /><span>自动归档</span><b>{archived}</b><div><i style={{ width: `${archiveRate}%` }} /></div><small>{archiveRate}%</small></div>
          <div className={styles.distributionRow}><span className={`${styles.legendDot} ${styles.review}`} /><span>待人工核验</span><b>{items.filter(item => item.bucket === "pending_verification").length}</b><div><i style={{ width: `${reviewRate}%` }} /></div><small>{reviewRate}%</small></div>
          <div className={styles.distributionRow}><span className={`${styles.legendDot} ${styles.urgent}`} /><span>优先处置</span><b>{urgent}</b><div><i style={{ width: `${items.length ? urgent / items.length * 100 : 0}%` }} /></div><small>{items.length ? Math.round(urgent / items.length * 100) : 0}%</small></div>
        </div>
        <div className={styles.safetyNote}><ShieldCheck size={16} /><span><b>高风险动作需要分析师审批</b><small>面板中的自动归档与处置数量来自演示案件，不代表生产环境运行指标。</small></span></div>
      </section>
    </div>
  </div>;
}
