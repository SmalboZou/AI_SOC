# SOC Triage Copilot

面向安全运营中心一线分析师的可溯源告警分诊原型。演示数据在本地运行，支持跨源关联、攻击链调查、原始日志溯源、人工处置审批、ChatOps 核验、上下文记忆闭环和新告警边界验证。

## 本地运行

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`。运行 `npm test` 执行单元及接口集成测试，运行 `npm run test:e2e` 执行 Playwright 演示流程。

## AI 配置

复制 `.env.local.example` 为 `.env.local` 并填写 OpenAI 兼容服务的 API Key、Base URL 和模型名称。原型离线演示不需要 API Key。当前接口在离线状态返回基于案件上下文的安全兜底结果，并设置 `fallbackUsed` 标记。

## 数据与演示路径

离线演示读取 `data/soc_realistic_demo_alerts.json` 中的 120 条原始遥测，保留每条事件的 `raw_log` 供调查追溯，并呈现邮件与终端事件、SSH 失败聚合、身份认证、DLP 导出和未签名驱动等案例。告警注入器提供数据文件内的四个现场测试包，覆盖运维记忆边界和 IAM 会话认证边界。原始事件详情可从告警表格或案件故事线打开。交互状态写入浏览器 `localStorage`，更换数据集后会迁移到新演示数据，也可随时重置。

数据文件的 `dataset_metadata.public_references` 记录了其声明参考的公开数据集与日志 Schema 来源。数据为本地合成演示数据，不代表真实组织事件。

## 实现说明

界面基于 Next.js App Router、React、TypeScript、浏览器本地持久状态与 Lucide 图标实现。开发过程中使用 Codex 对需求文档进行拆解、生成界面与业务逻辑，并通过单元、接口集成和浏览器自动化测试验证演示流程。
