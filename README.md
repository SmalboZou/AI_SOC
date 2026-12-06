# SOC Triage Copilot

面向安全运营中心（SOC）分析师的告警分诊与调查原型。项目包含离线演示界面、可调用的后端调查流程、SOP 配置与校验、Copilot 复核、人工审批以及分析师指导记忆闭环。

## 环境要求

- Windows 10/11、macOS 或 Linux
- Node.js 20 LTS，建议使用 Node.js 20 或更新的 LTS 版本
- npm（随 Node.js 一起安装）

项目依赖安装在仓库的 `node_modules` 目录。Windows 用户可把 npm 下载缓存也放在项目目录，避免占用系统盘空间。

## 安装与启动

在 PowerShell 中进入项目目录，然后运行：

```powershell
$env:npm_config_cache = "$PWD\.npm-cache"
npm.cmd ci
npm.cmd run dev
```

打开 [http://localhost:3000](http://localhost:3000) 查看应用。开发服务器保持运行时，请勿关闭启动它的终端。停止服务器可按 `Ctrl+C`。

`npm ci` 使用 `package-lock.json` 安装锁定的依赖版本。首次安装和运行会在项目目录生成 `node_modules`、`.npm-cache` 和 `.next`，这些目录已加入 `.gitignore`。

如果 3000 端口已被占用，可以运行 `npm.cmd run dev -- -p 3001`，然后打开 `http://localhost:3001`。

## 离线演示

项目默认使用离线模式，不需要配置 API Key。演示入口包括告警分诊、原始告警、SOP 工作台、效能分析和全流程演示。

- 告警分诊展示预置案件、证据链、处置队列、人工升级和 Copilot 复核。
- 告警注入器提供现场验证测试包，可演示记忆边界和身份认证核验。
- SOP 工作台可以编辑、校验和删除演示用 SOP Skills。
- 全流程演示以约 52 秒的前端动画展示 120 条事件经过聚合、因果调查、Copilot 方案复核、人工审批和指导记忆入库。
- 原始遥测位于 `data/soc_realistic_demo_alerts.json`，包含 120 条仿真告警和原始事件字段。演示数据为合成数据，不代表真实组织事件。

页面中的流程动画、工具结果和 Copilot 交互采用预置内容模拟。后端调查 API 可使用离线确定性流程处理请求中的告警数据集。

## Live 模型配置

Live 模式通过服务端环境变量调用 OpenAI 兼容的 Chat Completions API。复制环境模板并填写服务配置：

```powershell
Copy-Item .env.local.example .env.local
```

在 `.env.local` 中设置：

```dotenv
AI_API_KEY=你的服务端API密钥
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini
```

根据所用服务替换 `AI_BASE_URL` 和 `AI_MODEL`。项目示例文件预设为 DeepSeek 地址和模型。修改环境变量后，重启开发服务器使配置生效。

`.env.local` 只供服务端读取，已被 Git 忽略。不要把真实 API Key 写入代码、前端或提交到仓库。Preferences 页面里的模型连接字段用于界面演示，不会替代服务端 `.env.local` 配置。

请求未指定 `mode` 时默认为 `offline`。只有显式传入 `"mode": "live"` 的 API 请求才会尝试调用模型。缺少密钥、模型请求失败或返回无效数据时，后端会使用确定性结果，并在响应中标记 `fallbackUsed` 或 `degraded`。

## 后端 API

所有接口使用 JSON 请求和 JSON 响应。

| 接口 | 用途 |
| --- | --- |
| `POST /api/ai/triage-dataset` | 标准化最多 5000 条告警，执行去重、聚合、关联、SOP 调查和案件分流。可传入 `alerts`，以及可选的 `memories`、`skills` 和 `mode`。 |
| `POST /api/ai/triage-alert` | 调查单条告警并返回案件结果与只读工具调用轨迹。 |
| `POST /api/ai/validate-skill` | 校验 SOP Skill 的触发条件、步骤、工具权限和处置边界。Live 模式下单独请求模型校验。 |
| `POST /api/ai/extract-memory` | 根据分析师纠偏与案件字段生成记忆卡片草稿，支持 `benign_context`、`missed_detection` 和 `analyst_guidance` 类型。 |
| `POST /api/ai/copilot` | 根据案件上下文回答分析师问题。 |

数据集接口请求示例：

```json
{
  "alerts": [
    {
      "id": "ALERT-001",
      "timestamp": "2026-12-04T14:05:18+08:00",
      "source": "Suricata",
      "rule": "FW_MALICIOUS_C2_BEACON",
      "severity": "high",
      "host": "WORKSTATION-01",
      "user": "analyst@example.test",
      "srcIp": "10.10.2.15",
      "dstIp": "185.220.101.42",
      "detail": "Outbound connection to suspicious address"
    }
  ],
  "mode": "offline"
}
```

调用示例：

```powershell
$body = Get-Content -Raw .\alerts.json
Invoke-RestMethod -Uri http://localhost:3000/api/ai/triage-dataset -Method Post -ContentType "application/json" -Body $body
```

`alerts` 也可以直接使用 `data/soc_realistic_demo_alerts.json` 的 `raw_alerts` 数组。字段标准化会识别常见的扁平字段和部分嵌套日志格式。

## 测试与生产构建

运行单元测试和 API 集成测试：

```powershell
npm.cmd test
```

运行 Playwright 浏览器测试前，先将浏览器下载目录设在项目内，再安装 Chromium：

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD\.playwright-browsers"
npx.cmd playwright install chromium
npm.cmd run test:e2e
```

构建和启动生产版本：

```powershell
npm.cmd run build
npm.cmd start
```

默认生产地址为 [http://localhost:3000](http://localhost:3000)。如端口被占用，可用 `npm.cmd start -- -p 3001` 指定其他端口。

## 项目结构

```text
app/                  Next.js 页面与 API 路由
components/           工作台、队列、SOP、效能与流程演示界面
data/                 仿真告警、测试包和只读上下文数据
lib/                  告警标准化、记忆检索、SOP 工具与 SOC 工作流
__tests__/            Vitest 单元与 API 集成测试
e2e/                  Playwright 浏览器演示测试
spec/                 需求分析、设计和开发任务文档
```

## 原型数据与持久化说明

告警、CMDB、用户目录、变更单和威胁情报使用仓库中的仿真数据。调查工具当前只提供本地只读查询和本地解码，不会对真实终端、账号或网络设备执行操作。

前端演示中的案件状态、记忆卡片、主题和 SOP Skills 保存在当前浏览器的 `localStorage` 中。它们不会自动同步到其他浏览器或服务器数据库。页面底部的“重置演示”可以清除演示案件与记忆状态；清理 SOP Skills 需在 SOP 工作台中操作。

Live 模型调用和离线演示应分别使用。即使启用了模型，确定性风险边界仍用于约束案件分流。处置按钮只模拟执行并记录演示审计，不会调用生产响应工具。
