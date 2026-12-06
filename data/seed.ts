import dataset from "@/data/soc_realistic_demo_alerts.json";
import type { Alert, CaseIncident, Evidence, Memory } from "@/lib/types";

export type LiveTestPackage = {
  preset_id: string;
  preset_name: string;
  expected_demo_effect: string;
  alert: Alert;
};

export const alerts = dataset.raw_alerts as Alert[];
export const liveTestPackages = dataset.live_test_packages as LiveTestPackage[];

function makeIncident(
  id: string,
  title: string,
  bucket: CaseIncident["bucket"],
  verdict: CaseIncident["verdict"],
  severity: string,
  confidence: number,
  relatedAlerts: Alert[],
  summary: string,
  sop: string,
  status: string,
  source: string,
  sourceDetail: string,
  evidence: Evidence[],
  audit = false
): CaseIncident {
  const first = relatedAlerts[0];
  const last = relatedAlerts[relatedAlerts.length - 1];
  const timelineAlerts = relatedAlerts.length > 2 ? [relatedAlerts[0], relatedAlerts[relatedAlerts.length - 1]] : relatedAlerts;
  const techniques: Record<string, string> = {
    MAIL_SUSPICIOUS_MACRO_ATTACHMENT: "T1566.001",
    EDR_ENCODED_POWERSHELL: "T1059.001",
    FW_MALICIOUS_C2_BEACON: "T1071.001",
    SSH_BRUTE_FORCE_ATTEMPT: "T1110.001",
    IAM_IMPOSSIBLE_TRAVEL: "T1078",
    DLP_BULK_CUSTOMER_EXPORT: "T1530",
  };
  const identity = relatedAlerts.find(alert => alert.host !== "—") ?? first;
  const userAlerts = [...new Set(relatedAlerts.map(alert => alert.user).filter(user => user !== "—"))];

  return {
    id,
    title,
    bucket,
    verdict,
    severity,
    confidence,
    start: first.timestamp.slice(11, 19),
    end: last.timestamp.slice(11, 19),
    count: relatedAlerts.length,
    host: identity.host,
    user: userAlerts.length === 1 ? userAlerts[0] : `${userAlerts.length} 个账号`,
    department: "演示环境",
    sop,
    status,
    source: `${source} · ${sourceDetail}`,
    summary,
    audit,
    rule: first.rule,
    steps: timelineAlerts.map(alert => ({
      alertId: alert.id,
      time: alert.timestamp.slice(11, 19),
      source: alert.source,
      technique: techniques[alert.rule] ?? "—",
      summary: alert.detail,
      evidence: String(alert.raw_log?.schema_ref ?? alert.rule),
    })),
    evidence,
  };
}

const findAlerts = (ids: string[]) => ids.map(id => alerts.find(alert => alert.id === id)).filter((alert): alert is Alert => Boolean(alert));
const idsInRange = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, index) => `ALERT-${first + index}`);
const proof = (label: string, observation: string, interpretation: string, anchor: string): Evidence => ({ label, observation, interpretation, anchor });

export const cases: CaseIncident[] = [
  makeIncident(
    "CASE-DEMO-001", "邮件认证异常与终端执行链", "priority_action", "true_positive", "critical", .96,
    findAlerts(["ALERT-101", "ALERT-102", "ALERT-103"]),
    "邮件认证字段出现 softfail 与 fail。随后观测到 WINWORD 启动隐藏 PowerShell，网络侧记录到指向 185.220.101.42 的告警连接。",
    "SOP-01 · 跨源事件调查", "待分析师处置", "邮件网关 · EDR · 网络检测",
    "多源关联 · 需要核验",
    [
      proof("邮件发件人认证", "SPF 为 softfail，DKIM 和 DMARC 均失败，邮件包含启用宏的 Word 附件。", "发件方身份校验没有通过，附件需要提高风险关注；这一步本身还不能证明附件已执行。", "ALERT-101"),
      proof("终端进程创建", "WINWORD.EXE 随后启动隐藏 PowerShell，命令行包含 UTF-16LE Base64 参数。", "邮件到终端出现了时间相邻的父子进程线索，支持两条事件相关联；编码命令的具体内容应通过原始日志核验。", "ALERT-102"),
      proof("网络连接告警", "Suricata 标记了到 185.220.101.42:80 的 Cobalt Strike Beacon 流量，动作记录为 allowed。", "网络侧风险特征与终端脚本活动相互印证，因此案件进入优先调查。告警记录表示流量被检测到，不等于仅凭此记录就确认主机已失陷。", "ALERT-103"),
    ]
  ),
  makeIncident(
    "CASE-DEMO-002", "SSH 登录失败告警集中出现", "auto_archived", "benign_noise", "low", .99,
    findAlerts(idsInRange(201, 288)),
    "15 分钟内收到 88 条 SSH 密码认证失败告警。末条记录显示 fail2ban 已执行封禁。",
    "确定性去重 · SSH_BRUTE_FORCE_ATTEMPT", "重复事件已聚合", "网络检测 · Linux SSH",
    "同规则与来源聚合",
    [
      proof("重复认证失败", "同一来源在约 6 分钟内触发 88 条 SSH 密码失败告警，账号和来源端口不断变化。", "相同检测规则、来源地址和目标主机组成一次扫描活动，可折叠重复事件以便分析师查看整体规模。", "ALERT-201"),
      proof("自动封禁记录", "最后一条记录显示 fail2ban 状态为 banned_by_fail2ban，SSH 认证结果仍为 failed。", "遥测显示防护动作已发生，支持将重复告警聚合归档；封禁记录不代表扫描来源已消失。", "ALERT-288"),
    ], true
  ),
  makeIncident(
    "CASE-DEMO-003", "跳板机出现隐藏编码 PowerShell", "pending_verification", "inconclusive", "high", .58,
    findAlerts(["ALERT-301"]),
    "计划任务启动高完整性 PowerShell，命令行包含 UTF-16LE Base64 参数并访问内网 10.20.8.15。当前记录等待运维变更上下文核验。",
    "SOP-02 · 编码命令调查", "待人工核验", "终端 EDR",
    "单条终端事件 · 等待上下文",
    [proof("PowerShell 进程创建", "计划任务启动隐藏的高完整性 PowerShell，命令使用 -EncodedCommand，网络目标为 10.20.8.15。", "内网目标与运维账号相符，但隐藏编码脚本和高完整性也需要核对批准的维护计划；现有日志不足以单独判断为正常操作。", "ALERT-301")]
  ),
  makeIncident(
    "CASE-DEMO-004", "短时间内出现跨地域身份认证", "pending_verification", "inconclusive", "medium", .62,
    findAlerts(["ALERT-401", "ALERT-402"]),
    "身份平台记录同一受管设备在上海与新加坡登录，时间间隔约 10 分钟，认证记录显示 MFA 成功。",
    "SOP-03 · 异常登录核验", "待人工核验", "身份平台",
    "地理位置与认证上下文",
    [
      proof("上海登录", "设备 LAPTOP-ENG-07 从上海地址 116.228.89.14 登录，MFA 成功。", "这条记录建立了用户和设备的初始登录位置与认证状态。", "ALERT-401"),
      proof("新加坡登录", "约 10 分钟后，同一设备从企业新加坡 VPN 出口 103.21.244.10 登录，MFA 再次成功；规则估算距离为 3,805 公里。", "地理变化触发不可能旅行规则，但企业 VPN 出口和 MFA 成功提供了合规使用的上下文。两类线索需要人工结合行程和设备情况确认。", "ALERT-402"),
    ]
  ),
  makeIncident(
    "CASE-DEMO-005", "CRM 客户资料批量导出告警", "pending_verification", "inconclusive", "medium", .52,
    findAlerts(idsInRange(501, 525)),
    "DLP 记录累计导出 200 条客户记录，数据分类包含手机号与客户账号。当前日志未记录外部分享或 USB、云端上传。",
    "SOP-04 · 敏感数据导出核验", "待人工核验", "Cloud DLP · CASB",
    "导出量与外发遥测",
    [
      proof("导出量增长", "CorpCRM 导出累计达到 200 条，用户近 30 天日均为 15 条，数据分类包含手机号和客户账号。", "本次导出量明显高于用户基线，且内容涉及个人信息，因此需要核验业务目的和审批记录。", "ALERT-525"),
      proof("外发检查", "关联 DLP 记录未发现外部分享、USB 拷贝或云端上传。", "当前证据支持存在批量导出行为，但没有观察到这些外发路径；需要保留这一点，避免把导出直接等同于数据泄露。", "ALERT-525"),
    ]
  ),
  makeIncident(
    "CASE-DEMO-006", "终端记录未签名驱动加载", "pending_verification", "inconclusive", "low", .46,
    findAlerts(["ALERT-104"]),
    "Sysmon Event ID 6 记录打印驱动目录加载未签名驱动。需要结合软件部署记录确认来源。",
    "SOP-05 · 驱动加载核验", "待人工核验", "终端 EDR",
    "Sysmon Event ID 6",
    [proof("驱动签名状态", "Sysmon Event ID 6 记录驱动签名状态为 false，加载路径位于 Windows 打印驱动目录，发起进程为 spoolsv.exe。", "驱动未签名需要核验，但路径和发起进程也符合打印服务活动特征。日志没有提供足够信息判定文件来源或恶意性。", "ALERT-104")]
  ),
];

export const initialMemories: Memory[] = [
  {
    id: "MEM-2026-003", status: "active", host: "JUMP-SERVER-01", user: "svc_backup",
    rule: "EDR_ENCODED_POWERSHELL", target: "10.20.8.15",
    summary: "计划任务在批准窗口执行目标为 10.20.8.15 的冷备任务。",
    boundaries: "仅限周二 02:00–03:00 且目标为 10.20.8.15；非工作窗口或目标变化时升级核验。",
    expires: "2027-03-05", hits: 0,
  },
  {
    id: "MEM-2026-001", status: "active", host: "ALL_CORPORATE_ENDPOINTS", user: "li.dev",
    rule: "IAM_IMPOSSIBLE_TRAVEL", target: "103.21.244.10",
    summary: "身份平台记录 li.dev 从公司新加坡 VPN 出口登录。",
    boundaries: "仅限公司 VPN 出口 103.21.244.10 且 MFA 通过；其他来源或认证异常时升级核验。",
    expires: "2027-01-15", hits: 19,
  },
];
