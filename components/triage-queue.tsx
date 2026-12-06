"use client";

import { Database, Layers3, Search, Target } from "lucide-react";
import type { CaseIncident } from "@/lib/types";
import styles from "./triage-queue.module.css";

type QueueFilter = "all" | CaseIncident["bucket"];

type TriageQueueProps = {
  items: CaseIncident[];
  selectedId: string;
  search: string;
  queueFilter: QueueFilter;
  rawAlertCount: number;
  onSearchChange: (value: string) => void;
  onFilterChange: (value: QueueFilter) => void;
  onSelect: (item: CaseIncident) => void;
};

const bucketLabels: Record<CaseIncident["bucket"], string> = {
  priority_action: "优先处置",
  pending_verification: "待人工核验",
  auto_archived: "已自动归档",
};

export default function TriageQueue({ items, selectedId, search, queueFilter, rawAlertCount, onSearchChange, onFilterChange, onSelect }: TriageQueueProps) {
  const counts = {
    priority_action: items.filter(item => item.bucket === "priority_action").length,
    pending_verification: items.filter(item => item.bucket === "pending_verification").length,
    auto_archived: items.filter(item => item.bucket === "auto_archived").length,
  };
  const visibleItems = items.filter(item => {
    const matchesStatus = queueFilter === "all" || item.bucket === queueFilter;
    const matchesSearch = `${item.title} ${item.host} ${item.user}`.toLowerCase().includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });
  const reduction = ((1 - items.length / rawAlertCount) * 100).toFixed(1);

  return <section className={`panel queue-panel ${styles.queuePanel}`}>
    <div className={`panel-head ${styles.queueHeader}`}>
      <div><h2>AI 分诊队列</h2><p>{items.length} 个已聚合案件</p></div>
      <span className={`reduction ${styles.reduction}`}>{rawAlertCount} 条告警聚合为 {items.length} 案件 · 降噪 {reduction}%</span>
    </div>
    <div className={`queue-tools ${styles.queueTools}`}>
      <div className={styles.searchGroup}><span>案件搜索</span><label className="search-field"><Search size={15} /><input value={search} onChange={event => onSearchChange(event.target.value)} placeholder="搜索案件、主机或账号" aria-label="搜索案件、主机或账号" /></label></div>
      <label className={styles.filterField}><span>案件状态</span><select aria-label="按案件状态筛选" value={queueFilter} onChange={event => onFilterChange(event.target.value as QueueFilter)}>
        <option value="all">全部状态 · {items.length}</option>
        <option value="priority_action">优先处置 · {counts.priority_action}</option>
        <option value="pending_verification">待人工核验 · {counts.pending_verification}</option>
        <option value="auto_archived">已自动归档 · {counts.auto_archived}</option>
      </select></label>
    </div>
    <div className={`queue-content ${styles.queueContent}`}>
      {visibleItems.length ? visibleItems.map(item => <button className={`case-card ${selectedId === item.id ? "selected" : ""}`} key={item.id} onClick={() => onSelect(item)}>
        <div className="case-top"><span className={`queue-status status-${item.bucket}`}>{bucketLabels[item.bucket]}</span><span className="case-time">{item.start}</span><span className="confidence">{Math.round(item.confidence * 100)}% 置信</span></div>
        <h3>{item.title}</h3><p>{item.summary}</p>
        <div className="case-meta"><span><Target size={12} />{item.host}</span><span><Layers3 size={12} />{item.count} 条告警</span>{item.memory && <span className="memory-chip"><Database size={11} />{item.memory}</span>}</div>
        <div className="case-bottom"><span>{item.sop}</span><span>{item.status}</span></div>
      </button>) : <div className={styles.emptyQueue}>没有符合当前筛选条件的案件。</div>}
    </div>
    <div className={`queue-footer ${styles.queueFooter}`}><span>显示 {visibleItems.length} / {items.length} 个案件</span><span>演示数据</span></div>
  </section>;
}
