# Changelog

All notable changes to iterate-plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [3.28.0] - 2027-01-01

分诊判定闭环补齐：`skip`（n 跳过）不再只活在 localStorage，可导出完整分诊
报告；指派修复尊重 `y/n/a` 判定；分诊面板补齐无障碍语义；`iterate_triage`
空操作不再重写配置 / 生成备份 / 创建配置文件；空白验证命令被拒绝（防止空
shell 命令伪造 exit 0）。按语义化版本是一次 minor（纯增量 UX/行为修正）。

- **分诊导出（新功能）**：
  - `lib/parse.js` 新增纯函数 `buildTriageExport(triageState, findings, lang)`：
    产出可直接粘贴的 Markdown 分诊报告，覆盖全部 finding 的 `keep`（修复）/
    `skip`（跳过）/ `ignore`（已知有意）判定，含总数与三类计数、1-based 序号、
    `file:line`、维度、严重度、摘要；表格单元格转义 `|` 与换行；中英双语；
    无 findings 返回 `''`；恶意/畸形 state 或 findings 不抛错（非法判定回退
    `keep`，缺失字段以占位符呈现）。
  - `TriagePanel` 底栏新增**导出分诊结果**按钮（`Export triage`）：复制完整
    Markdown 报告并显示已复制/复制失败状态；无 findings 时禁用并说明原因。
- **指派修复尊重判定（行为修正）**：`指派修复` 此前会交付出当前范围内全部
  finding（包括标为 `n 跳过` 和 `a 已知有意` 的），让用户的分诊决定在修复步
  骤形同虚设。现在只指派判定为 `y`（keep）的 finding，按钮标题显示可修复
  数量，全部被跳过/已知有意时禁用并解释原因。
- **分诊面板无障碍**：finding 行列表包裹 `role="listbox"` + `aria-label`；
  每条判定按钮 `aria-pressed`；批量 `y/n/a` 按钮补齐 `aria-label` 与
  `title`；新增/更新的中英文案均入 `src/client/i18n.ts`（契约测试通过）。
- **`iterate_triage` 空操作不再落盘**：
  - 重复 `apply`（全是重复项）或空 payload、未命中任何条目的 `remove`、对
    已空/不存在的列表执行 `clear`，都直接返回结果（`added/removed/cleared: 0`，
    `backupPath: null`），不再重写等价的 `iterate.config.yaml`、不生成无意义
    备份、也不会在配置不存在时凭空创建它。工具描述同步说明。
- **空白验证命令硬化**：
  - `validateConfig` / `validateConfigUpdates` 拒绝 `validation.commands` 中的
    空白命令（纯空格也算）——空 shell 命令会以 exit 0 假装验证通过。
  - `flattenCommands` 裁剪首尾空白并丢弃空白/非字符串条目；`isCommandAllowed`
    对裁剪后为空的命令直接拒绝。
- **测试**：新增/更新用例覆盖 `buildTriageExport`（5）、`iterate_triage` 空
  操作（5）、分诊面板渲染/导出/指派（4）、空白命令校验（2）。另加固
  `test/fence.test.ts` 的剪贴板失败用例：改为在 `act` 内仅冲刷 microtask，
  避免高负载下 1600ms 自动复位计时器抢先触发导致假失败。全量
  **1698 passed / 0 failed**（363 suites，此前 1683 / 362）。

## [3.27.0] - 2026-12-30

工具调用行内结论徽章（dsh 0.4.1-alpha.1 `tool.call.annotation` 槽位转化）+
dsh `0.4.0-alpha.3` / `0.4.0-rc.1` / `0.4.0-rc.2` / `0.4.1-alpha.1` 兼容迁移
（50 个兼容版本）。此前 iterate 的审查/门禁/验证/修复结果只存在于展开的工具卡片或
F1–F12 观测台里，聊天中扫一眼调用行看不出这一跑是绿是红、门禁几分、验证为何失败；
dsh 0.4.1-alpha.1 新增 `tool.call.annotation` 附属槽位恰好把「一行结论」放回调用行。
本轮将插件的真实会话结果压缩成中英双语徽章。按语义化版本是一次 minor（纯增量新交互
面 + 兼容扩展）。

- **`tool.call.annotation` 行内结论徽章**：
  - `lib/parse.js` 新增纯函数 `findToolCallResultById(session, callId)`——按
    `callId` / `call_id` / `toolCallId` / `tool_call_id` / `id` 在
    `session.toolCalls[]`（最新优先）、tool-result 消息、assistant `tool_calls[]`
    内联结果以及有界深度扫描（事件/日志嵌套）中定位真实结果，兼容 JSON 字符串与
    content-block 包装，对代理/敌意对象逐属性安全读取，不抛错。
  - `deriveToolCallAnnotation(toolName, rawResult)` 将结果归约为描述符：
    `review`（严重/高/中/低计数、总数、收敛、轮次；`review-plan`）、`gate`
    （状态/得分/失败检查数/总检查数/验证通过率/失败原因；`gate-clear`）、
    `validate`（是否允许、退出码、超时/取消/截断、命令、耗时、拒绝原因）、
    `preflight`（就绪/阻断/警告/检查项数）、`fix`（文件/新增/删除/diff 摘要/
    警告）、`rollback`（文件）、`triage`（apply/remove/clear/list 计数）、
    `error`（失败工具 + 错误信息）。未知工具、散文文本、空/敌意载荷返回 `null`，
    对应调用行不渲染任何东西。
  - `src/client/session-cache.ts` 新增单调 `version`、`readSessionVersion()` 与
    `readCachedSessions()`（当前会话优先、按身份去重），仅在缓存真实变化时递增，
    并在 `noteSession` / `primeSession` / `resetSessionCache` 维护，避免
    `useSyncExternalStore` 快照失稳。
  - `src/client/index.ts` 注册 `iterate-tool-annotation`（`tool.call.annotation`，
    order 40）：组件用 `useSyncExternalStore` 订阅会话缓存版本，按宿主传入的
    `{callId, toolName}` 推导并格式化徽章；`.iterate-tool-annotation` 单行 18px、
    最大宽 260px（≤480px 时 160px）、`ok`/`warn`/`bad`/`info` 语义色、`title` 与
    `aria-label` 提供完整详情；宿主早于该槽位时 inject 为 no-op，调用行保持原样。
  - i18n：`src/client/i18n.ts` 新增 35 个英文键（中文为键），中英双语占位符对齐；
    `test/client-i18n.test.ts` 契约通过。
- **dsh 兼容迁移**：`dshReleases` 46 → 50（追加 `0.4.0-alpha.3`、`0.4.0-rc.1`、
  `0.4.0-rc.2`、`0.4.1-alpha.1`）；四个 dsh peer（`dsh-session`、`dsh-session-store`、
  `dsh-tools`、`dsh-util-values`）范围追加四版本，`@deepseek-ai/cordis` peer 追加
  `~4.3.0 || ~4.3.1-alpha.1`；全部 `@deepseek-ai/dsh-*` devDeps 对齐
  `0.4.1-alpha.1`，`@deepseek-ai/cordis` 对齐 `4.3.1-alpha.1`；两份 README 同步。
- **dsh 新能力逐版本判定（release notes 全文核验）**：
  - **`0.4.0-alpha.3`**：【不可转化】长会话输入/加载/切换侧栏流畅度（宿主 UI）、
    上下文压缩摘要沿用推理档位修复（宿主请求）；【breaking 需核验】自定义消息来源
    `MessageSourceMap` 合并声明目标改为 `@deepseek-ai/dsh-llm/types` → grep 无引用，
    不受影响。
  - **`0.4.0-rc.1`**：【可转化·本轮未转化→backlog】侧栏工作区操作与标记渲染插槽
    （`sidebar.workspaces.header.action`、`conversation.hero.workspace.mark`，及后续
    会话行动作/前后缀槽位）；【不可转化】会话全文搜索（插件不索引会话库）、辅助模型
    配置（宿主标题/翻译/时间线/自动审查任务）、多目录工作区（插件按会话单一项目根）、
    长会话流畅度、停止后队列恢复、后台任务列表、聊天引用、智能体团队开关继承、CUA、
    插件管理双栏、MCP 导入来源、推荐卡、输入框统计、Forge 大 diff 悬停、PDF/Office
    预览、全部 bugfix 与桌面/IM/LiveShare/埋点变更；【breaking 需核验】Cordis 服务键
    `.`→`:`（`ctx.get` 全为单段名，不受影响）、`ctx.on`/`ctx.once` 仅接受
    EventOptions 对象（插件仅传监听器，不传选项）、`Fiber.signal`/`task()`、
    `workflow`/Ralph 移除与子智能体结构化输出移除（v3.26 已迁移为直接子智能体协议，
    运行时不调用）、`agents.create` / `AgentLoop.create`、`AgentFactory.start`、
    `agentCarrier` / `parentAgentOptionsForDelegation`、`agent/request-finish`、
    Session fork 统一、`SessionPersistence.capabilities`/`reserveDeletion`、
    `workspace/session-stop`、`dsh-agent-tool-presentation`、`run_code` 沙箱继承、
    PTC `scoped-repl`/`tools:sdk`、TS 7.1、Forge 拆六子服务 —— 逐项 grep 均未使用或
    已迁移。
  - **`0.4.0-rc.2`**：【不可转化】`write`/`apply_patch` 新建文件 0644 权限（宿主工具）、
    已结束/停止轮次分叉按钮修复（宿主 UI）；无插件面新能力与破坏。
  - **`0.4.1-alpha.1`**：【可转化·已转化】`tool.call.annotation` 工具调用界面附属槽位
    → 上述行内结论徽章；【不可转化】自动权限审查模式升级、五种会话模式简化为智能体
    模式、Markdown 排版、失败提示本地化、子智能体按提供方选模型、Computer Use 按预设
    开关、侧栏纯文本 CodeMirror 预览、全部宿主 bugfix；【breaking 需核验】Cordis
    `ctx.use()` 取代 `ctx.plugin()`、生命周期 `id`/`isLive`/`isReady`/`isDisposed`、
    `FiberError` 取代 `CordisError`、`ctx.serial()`/`ctx.bail()` 终止规则、
    `fiber.signal`、`deepseekAccount` 拆分、`ctx.agentPresets.select` 取代
    `recompose`、Bash/PowerShell 共用 `dsh-shell-local`、`writeText`/`writeBytes`
    显式 `FsWriteOptions`、SSH 协议 4、pi-ai/OAR 1.12.0 —— 逐项 grep 均未使用；
    实验性插件分组新增会话搜索插件属宿主功能。
- **未转化可转化项（§11 backlog）**：侧栏工作区动作/标记与会话行槽位需要按会话 id 的
  数据管线与独立交互设计，本轮不堆叠半成品面板。
- **测试**：`test/parse.test.ts` 新增注解定位/推导/会话聚合/敌意输入 12 例；
  `test/client-render.test.ts` 槽位计数 9 → 10（8 个槽位）、新增 zh/en 徽章渲染、
  缓存订阅更新、全部工具族 tone 与空渲染/敌意 props 4 例；
  `test/session-cache.test.ts` 新增版本快照/订阅静默/缓存快照 4 例。全量 1683 tests /
  362 suites 通过，typecheck 通过，`dist/` 与 `lib/client.js` 重建。

## [3.26.0] - 2026-12-26

HTML 运行报告导出（`iterate_report format:"html"` + 观测台导出栏「导出 HTML 报告」）+
dsh 0.4+ 直接子智能体编排协议 + dsh `0.3.0-rc.5` / `0.4.0-alpha.1` / `0.4.0-alpha.2`
兼容迁移（46 个兼容版本）。此前运行报告只有 Markdown / SARIF / JSON / 聊天卡片四种
形态，用户要把 run 分享给不跑 CI 的同事或离线存档时，只能看原始 Markdown 或把 JSON
交给别的工具渲染；另外 dsh `0.4.0-alpha.1` 移除了 `workflow` 工具与子智能体结构化
输出，旧提示词仍要求模型调用 `workflow`，会让插件在最新宿主上直接跑不起来。本轮同时
补上「可离线打开的自包含 HTML 报告」与「无 workflow 工具时的对等编排协议」。按语义化
版本是一次 minor（新增导出格式 + F8 按钮 + 提示词协议迁移，纯增量）。

- **`iterate_report` 新增 `format:"html"`**：`src/report-render.ts` 新增
  `renderRunReportHtml(manifest, extra, opts)`，产出**自包含单文件 HTML**——内联 CSS
  （无 `@import` / `url()` / 外链）、**无 `<script>`、无图片或任何外部资源**，离线双击
  即可在浏览器打开。内容覆盖运行头部与摘要指标、每轮收敛进度条、质量门禁（状态 / 总分
  / 验证通过率 / 失败理由 / 分维度评分与收敛率）、发现（严重度 / 维度 / 位置 / 摘要 /
  失败场景 / 建议修法）、修复、验证、防御事件与经验银行；中英双语（`lang: "zh" | "en"`，
  默认跟随配置语言），无运行记录时渲染显式空态。`REPORT_FORMATS` 与
  `runReportFilename("html")` 同步扩展（`.html`），`write:true` 持久化到
  `.iterate/report.html`（原子写）。
- **HTML 安全硬化**：所有来自项目名、模型输出、文件路径、finding 摘要/建议/场景、
  门禁/防御/经验字段的字符串一律经 `escHtml` 转义（`& < > " '`）；严重度 CSS 类只从
  `critical/high/medium/low` 白名单映射（未知值回退 `low`），属性值不反射用户输入——
  敌意数据无法注入标签、事件处理器或属性。收敛条宽度夹取在 0–100 的整数百分比。
- **观测台导出栏新增「导出 HTML 报告」按钮**：位于 JSON 导出按钮之后，调用共享渲染器
  生成当前会话 run 的 HTML 并以 `text/html;charset=utf-8` 下载
  `iterate-report-<timestamp>.html`；下载不可用时回退剪贴板复制，剪贴板也不可用时原样
  展示导出文档供手动复制（沿用既有复制失败回退面板）。Markdown 导出现在显式使用
  `text/markdown;charset=utf-8`（JSON / SARIF 继续 `application/json;charset=utf-8`）。
  2 个新英文文案键，中英双语齐备。
- **dsh 0.4+ 直接子智能体编排协议（`src/skill-prompt.ts`）**：dsh `0.4.0-alpha.1`
  移除 `workflow` 工具与子智能体结构化输出（`schema` / `outputSchema`）。提示词新增
  **Orchestration tool selection (read first)**：存在 `workflow` 工具（dsh ≤ 0.3.x）
  可运行既有两段经典脚本（仍在提示词中，标注 `legacy workflow tool only`，并把两份
  ```js 脚本原样保留）；无 `workflow` 工具（dsh 0.4+）时禁止调用不存在的工具或传
  `schema`，改走**Direct Subagent Orchestration Protocol**：
  - **职责划分**：确定性 iterate 工具（`iterate_config` / `iterate_review` /
    `iterate_transcript` / `iterate_validate` / `iterate_decision_log` /
    `iterate_checkpoint` / `iterate_quality_gate` / `iterate_report` /
    `iterate_experience` / `iterate_triage` / `iterate_status` / `iterate_history` /
    `iterate_defense_events`）全部由父智能体直接调用；只有只读评审子智能体和按文件
    串行修复子智能体被委派。评审者只读、绝不改文件或调 `iterate_fix`；修复者只经
    `iterate_fix` 落盘（同一文件串行、不同文件并行），父智能体不直接改文件。
  - **委派契约**：`subagent`（或 `subagent_fork`）只传 `description` + 自包含 `prompt`
    （+ 可选确定性 `name`）；路由字段 `provider` / `model` / `reasoning_effort` 仅在
    schema 暴露且经 `list_subagent_models` 验证后才可传；绝不传 `schema` /
    `outputSchema` / `label` / `phase`。同一轮所有独立评审者在**单条** assistant 消息
    并行启动，默认并发上限 8（超出分批）；等待完成通知时**结束本轮**，不轮询
    `list_agents` / 不 sleep；`wait_agent` 只在需要显式阻塞时用；`send_message` 用于
    纠偏或重试。
  - **严格 JSON 返回契约**：评审提示追加固定 JSON 形状与 `readFiles`；父解析器依次
    剥离空白/可选 JSON 围栏、用字符串感知的括号配对提取首个平衡 `{...}`、`JSON.parse`
    并做形状校验；解析或形状失败时向该命名子智能体发**一次** `send_message` 要求仅返回
    严格 JSON 再解析一次，仍失败则丢弃并计为该评审者失败；合法 JSON 内的坏 finding
    交给 `iterate_review aggregate` 的 schema 校验（不手筛）。
  - **与经典脚本等价的 fail-closed 序列**：dry-run 与 normal 全流程逐步写明——每轮读
    steering、聚合、schema 无效重试 ≤ 3 次后停止（`schema_invalid` /
    `no_usable_reviewer_output`，绝不当作收敛）、质量门禁只以仍开放的 findings 计算、
    验证失败回滚全部本轮修复并记 `rollback` 防御事件、`allowed:false` 配置错误不回滚
    直接中止、验证工具失败 / 零结果按 fail-closed 中止（`validation_unavailable` /
    `zero_validation_results`）、未验证运行不写经验银行、断点仅干净收尾时清除、abort
    后保留断点供续跑、防御事件在回滚 / 前置失败 / 修复被拒时记录。宿主两种编排面都
    不存在时要求直接告知用户而不是模拟闭环。
- **dsh 上游三连发布全文核验（`0.3.0-rc.5` / `0.4.0-alpha.1` / `0.4.0-alpha.2`）**：
  - **`0.3.0-rc.5`**：仅 pwsh 工具 `description` 可省略与前台命令超时转后台的状态显示，
    属宿主 / CLI 侧，无插件面可消费能力。
  - **`0.4.0-alpha.1` 已适配**：移除 `workflow` 工具 → 直接子智能体编排协议（见上）；
    移除子智能体结构化输出协议 → 评审者读最终回复的严格 JSON 契约 + `send_message`
    重试；Cordis 服务键 `.` → `:`（本插件所有 `ctx.get` 均为单段名，不受影响）；
    `ctx.on` / `ctx.once` 仅接受 `EventOptions` 对象（本插件两处调用均不传第三参，且
    `src/client/index.ts` 对 `ctx.on` 做 typeof 防御探测）；devDeps 对齐
    `0.4.0-alpha.2` 与 `@deepseek-ai/cordis` `4.2.2-alpha.4`。
  - **`0.4.0-alpha.1` breaking 逐条核验未使用**：`agentCarrier` /
    `parentAgentOptionsForDelegation`、`agent/request-finish`（取代
    `agent/request-error`）、`AgentFactory.start`、Session fork 统一、Forge 拆出
    worktree 逻辑、`SessionPersistence.capabilities` / `reserveDeletion`、
    `dsh-agent-tool-presentation`、PTC `tools:sdk` 提示词结构调整、`run_code` 沙箱
    提权继承。
  - **`0.4.0-alpha.2` breaking 核验未使用**：`Fiber.signal` / `task()`、`agents.create`
    取代 `AgentLoop.create`、Forge 拆分为六个子服务、PTC 统一 `scoped-repl`、
    `workspace/session-stop` 参数调整、默认 TS 7.1。
  - **不可转化 / 宿主侧（具体理由）**：`0.4.0-alpha.1` 的辅助模型配置（标题 / 翻译 /
    时间线 / 自动审查任务模型选择，宿主配置面）、多目录工作区（插件通过会话
    `workingDirectory` 解析单一项目根，不管理宿主工作区目录列表）、CUA 键鼠 / 暂停态 /
    状态胶囊、MCP 导入来源（Kimi Code / ZCode / Antigravity）、输入框统计、Forge
    diff 悬停、PDF / Office 预览、插件管理双栏、停止后排队消息恢复、后台任务列表、
    QQ / 飞书 IM、LiveShare、Web / Linux / Windows 打包、桌面凭据文件、CodeMirror
    文件预览、系统提示词进度播报、Creator 插件自动启用等均属宿主 UI / 运行时；
    `0.4.0-alpha.2` 的会话全文搜索（插件不索引会话库，F2/F3 只扫当前会话流）、长会话
    性能、引用 Markdown、插件推荐卡、上下文压缩、CUA 低像素 / 多屏缩放、Windows
    Python SDK、工具摘要计数等均无插件面可消费点。
  - **可转化待下轮（记入 `DESIGN-iterate-plugin.md` §11 backlog，不叠半成品）**：
    `0.4.0-alpha.1` 的侧栏工作区操作插槽（`sidebar.workspaces.header.action`）与工作区
    标记渲染插槽（`conversation.hero.workspace.mark`）可在侧栏 / 首页工作区条目上展示
    iterate 门禁摘要或快速入口；辅助模型路由可让迭代内的低风险摘要任务（如报告总结）
    不再占用主模型。两者都需要独立的 UI / 配置设计，与既有 backlog（代码评审扩展
    接口、侧栏行尾内容插槽、`cordis_inspect` 预检自诊断、environment 元数据 / 远端
    Environment）一起排下轮优先。**既有 backlog 保持待评估，不删除。**
- **兼容范围**：`dshReleases` 43 → 46（追加 `0.3.0-rc.5`、`0.4.0-alpha.1`、
  `0.4.0-alpha.2`），三个 dsh peer 范围同步追加；全部 `@deepseek-ai/dsh-*` devDeps
  对齐 `0.4.0-alpha.2`，`@deepseek-ai/cordis` devDep `4.2.2-alpha.4`（peer 追加
  `~4.2.2-alpha.4`）；`engines.dsh` 下界不变（`>=0.1.1-rc.1`）。两份 README 兼容列表
  逐字镜像并更新 HTML 报告 / 直接协议 / 上游采纳记录。
- **已知开发期依赖审计项（非发布运行时暴露）**：`npm audit` 报 2 个 high，均来自
  devDependency `jsdom@26.1.0` 传递依赖 `parse5 <8.1.1`（客户端渲染测试用）。修复需
  `jsdom@31.3.0`（要求 Node `^22.22.2 || ^24.15.0 || >=26`，而本包 `engines.node`
  为 `>=20`）且 `parse5@8` 为纯 ESM——不升级大版本，保留现状并在本节记录；此前
  dependabot 告警 #4 已自动 dismissed，运行时依赖 `js-yaml` / `iterate-kernel` 无告警。

### Added

- `src/report-render.ts`：`renderRunReportHtml`、`HTML_REPORT_CSS`、`escHtml` /
  `severityClass`、HTML 标签（中英）与 `REPORT_FORMATS` / `runReportFilename` 的
  `html` 分支。
- `src/tools/report.ts`：`format:"html"` 枚举 / 执行分支 / `.iterate/report.html`
  持久化路径与文档。
- `src/client/index.ts` + `src/client/i18n.ts`：观测台导出栏「导出 HTML 报告」按钮、
  `downloadTextFile` MIME 参数、HTML / Markdown 导出 MIME、10 个英文文案键。
- `src/skill-prompt.ts`：Orchestration tool selection + Direct Subagent Orchestration
  Protocol（约 200 行协议正文）与 legacy 标注。
- 测试：`test/skill-prompt.test.ts` +7（直接协议路由 / 工具名 / 职责划分 / 并行与
  并发上限 / 路由验证 / JSON 契约 / fail-closed 保证 / 仍保留恰好 2 段 legacy 脚本）；
  `test/report.test.ts` +8（`REPORT_FORMATS`、HTML 自包含 / 无脚本 / 无外链 / 指标 /
  收敛条 / 门禁 / 发现 / 修复 / 验证 / 防御 / 经验、en/zh、空态、敌意数据转义、严重度
  白名单、工具 html 渲染 / 写入 `.iterate/report.html` / 空项目降级）；
  `test/client-render.test.ts` +2（观测台导出栏 HTML 按钮与复制回退、HTML/Markdown 下载 MIME
  与文件名）。

### Compatibility

- 无破坏性变更：`iterate_report` 既有 `markdown` / `sarif` / `json` / `fence` 输出
  不变，导出栏既有导出按钮行为不变（Markdown 下载 MIME 由 JSON 默认值改为
  `text/markdown;charset=utf-8`，更准确）；`workflow` 工具存在时经典脚本行为不变。
- dsh 基线 `0.3.0-rc.4 → 0.4.0-alpha.2`，46 个声明兼容版本。
- `dsh 0.4+` 不再有 `workflow` 工具：插件通过直接子智能体协议保持工作流等价能力
  （非降级占位）。

### Tests

- 全量 `npm test`：1660 pass / 0 fail（358 suites；新增 17 个用例 + 4 个套件）；
  `npm run typecheck` 通过。

## [3.25.0] - 2026-12-24

经验匹配（当前发现 × 经验库）+ F9 匹配结果面板 + dsh `0.3.0-rc.4` 兼容迁移（43 个兼容
版本）。经验银行此前只能「查」——评审过程中面对当前 findings，用户仍要自己逐条搜索历史
经验并肉眼判断是否同源；本轮把 `iterate_experience` 变成可评分、可排序、可直接采纳的
匹配面，并在 F9 一键完成「匹配当前发现 → 查看排序结果 → 采纳修法」。按语义化版本是一次
minor（纯增量新操作 + F9 增量 UI + 兼容窗口扩展）。

- **`iterate_experience` 新增只读 `match` 操作**：传入当前评审 `findings` 数组（接受
  transcript 的 `ObsFinding` 形状与 `message` / `description` / `text` / `findingSummary`
  等别名），逐条对经验库历史条目打分 `0–100` 并返回
  `{findingIndex, score, matchedFields, reasons, entry}`，按分数降序、并依次以发现序号 /
  命中次数 / id 确定性打破平局。评分权重：维度 35、路径邻近度 25（完全一致）/18（同名文件）
  /14（祖先-后代路径）/12（共享两段）/6（共享一段）、共享文本重叠 30（含词组加成）、
  严重度 10、标签 9（每个 3，上限 9）、重复命中加成 5（`floor(hitCount/2)`，上限 5）。
  `limit`（默认 50，上限 100）、`perFinding`（默认 3，上限 10）、`minScore`（默认 1，
  0–100）约束输出；`limit: 0` / `perFinding: 0` 明确返回空集而非悄悄夹到 1。可选
  `dimension` / `tags` 过滤先收窄候选库再评分。`findings` 缺失/非数组/all-invalid 分别给出
  明确错误（schema 先拦截非数组，execute 兜底校验），空数组是显式 no-op；被跳过的坏
  finding 仍保留原始 `findingIndex`，调用方可以准确对应回原数组。`match` 只读、并发安全
  （`isConcurrencySafe` 为 true）。
- **F9 经验银行新增「匹配当前发现」与匹配结果渲染**：按钮复制预填当前 transcript
  findings 的 `iterate_experience` `match` 指令（`buildExperienceMatchInstruction`），无
  findings 时禁用并给出解释性 tooltip；结果回显后（`scanSessionForExperienceMatch` /
  `normalizeExperienceMatchResult`）内联渲染排序后的匹配卡片——评分芯片（≥70 绿色）、
  发现序号、模式名、命中次数、理由、描述与一键「采纳」（复制 `operation:"get"` 指令）；
  零匹配时显示显式空态（已比较多少经验 / 多少发现），绝不显示空白。中英双语齐全
  （9 个新文案键，`client-i18n` 契约覆盖）。
- **防御与鲁棒性**：`src/experience-match.ts` 对坏/敌意经验条目、非有限/字符串/NaN
  选项、非对象 finding 全部做归一与夹取，不抛错且输出恒为有限整数分；`lib/parse.js` 的
  扫描器与归一器对 junk `matches`、越界分数（夹到 0–100）、坏理由/命中字段容错；
  `normalizeExperienceEntry` 由银行与匹配扫描共享，两种结果形状不会互相误认（`match`
  结果不会被 `scanSessionForExperienceBank` 当作银行列表，反之亦然）。
- **上游 dsh `0.3.0-alpha.1`、`0.3.0-rc.1`–`rc.4`（5 个新发布，release notes 全文逐条
  核验）**：
  - **已适配 / 可转化**：工具扩展接口改为可组合的 Native/PTC 注册表——插件只依赖公开
    `tools.register` / `defineTool` 契约，20 个工具在 `0.3.0-rc.4` 下 typecheck + 全测
    通过；Session 职责拆分（生命周期 / 数据状态 / 前端投影）与弃用 `Session.create`——
    插件生产代码使用 `appendPluginRecord` / `pluginRecordOf` 会话记录接口，仅测试夹具改用
    `ArraySessionData(log, detachedSessionDataService())`；Cordis 升 `4.2.1`（peer 追加
    `~4.2.1`，devDep `4.2.1`）。
  - **breaking 逐条 grep 核验（均未使用，不踩坑）**：移除 `agent-loop` 工厂与声明式
    `agents` 配置（0 命中）；`dsh-session-projection` 状态迁入 `SessionData` /
    `evaluateState`（0 命中，插件只用会话记录 API）；`ctx.emit()` 聚合抛错（0 命中）；
    `ctx.deepseekAuth`、`list_agents` 结构化 `agents` 字段、`working_directory` 工具与
    委派 cwd 参数、`enter_worktree` / `exit_worktree`、`tools.resolve`、`run_code`、
    `dsh-client-ui-session-status` 读取（均 0 命中）；插件不使用旧插槽 DOM 层级选择器
    或全局 Hook，客户端仍按防御式 slots + theme 运行。
  - **不可转化（具体理由，非「无新能力」一句带过）**：
    `0.3.0-alpha.1` 的 DeepSeek 对话导入/聊天模式、远程设备管理、会话面板统一、侧栏终端
    交还、子智能体列表加速、会话拖入引用及各项 bugfix 均属宿主 UI/运行时；开发者工具
    Slot 声明与布局定位、Computer Use、Codex/Claude MCP 导入、CodeMirror 文件预览、
    `sdk-preset`、PTC 禁用 Node API、AppImage、pi-ai 1.9.0 均为宿主级或域外。
    `0.3.0-rc.1` 的代码评审页、MCP/CLI 连接器、Web 远程连接、会话状态面板、已读/未读、
    语音输入/朗读、插件市场 Git 源、会话续跑、时间线、侧栏对话、IM 插件均属独立宿主
    插件或域外；`directory.browser` 目录选择器插槽（插件无目录选择 UI，项目根由会话
    cwd 决定）、自动化任务观测数据提交（插件不管理自动化任务，缺少任务身份绑定，
    与 iterate 闭环域不相关）、进度条开发指引（客户端按钮仅复制指令、不执行长耗时操作）
    不可转化；`0.3.0-rc.2`（Computer Use 启用入口、CUA 签名、旧 profile `agents`
    兼容、会话面板展开修复）、`0.3.0-rc.3`（CUA 默认启用与投屏虚拟指针、聊天模式工具
    隔离与窗口/按键修复）、`0.3.0-rc.4`（Bash 工具 `description` 可省略）均无本插件
    可消费的插件面新能力。
  - **可转化但本轮未做（进入 `DESIGN-iterate-plugin.md` §11 backlog，下轮优先）**：
    `0.3.0-rc.1` 新增的代码评审扩展接口（自定义评审透镜、行内注解、工具栏/文件菜单/
    评论框操作）可把 iterate findings 与质量门禁直接叠加到宿主代码评审页；侧栏行尾内容
    插槽可在会话列表行展示 iterate 运行摘要；`cordis_inspect` 可在 F11 预检里补充宿主
    版本自诊断。这些都需要独立的 UI/集成设计，本轮已交付经验匹配净新增功能，故记录
    待下轮，不堆叠半成品。
- **兼容范围**：`dshReleases` 38 → 43（追加 `0.3.0-alpha.1`、`0.3.0-rc.1`、
  `0.3.0-rc.2`、`0.3.0-rc.3`、`0.3.0-rc.4`），三个 dsh peer 范围同步追加；所有
  `@deepseek-ai/dsh-*` devDeps 对齐 `0.3.0-rc.4`，`@deepseek-ai/cordis` devDep `4.2.1`
  （peer 追加 `~4.2.1`）。两份 README 的兼容列表逐字镜像并更新功能/工具/F9 说明。

### Added

- `src/experience-match.ts`：`normalizeExperienceFinding` / `scoreExperienceMatch` /
  `matchExperiences` 及 `ExperienceFinding` / `ExperienceMatch` / `ExperienceMatchOptions`
  类型。
- `src/tools/experience-bank.ts`：`match` 操作（校验、过滤、评分、渲染、presentResult）。
- `lib/parse.js`：`normalizeExperienceEntry`、`isExperienceMatchResult`、
  `findExperienceMatchInObject`、`normalizeExperienceMatchResult`、
  `scanSessionForExperienceMatch`、`buildExperienceMatchInstruction`。
- `src/client/index.ts` + `src/client/i18n.ts`：F9 匹配按钮、禁用态提示、匹配结果卡片
  / 零匹配空态 / 采纳按钮与 9 个英文文案条目。
- `test/experience-match.test.ts` 新套件。

### Compatibility

- 无破坏性变更：`iterate_experience` 新增 `match`（`list`/`search`/`get`/`add`/`remove`
  行为不变），F9 原有列表/搜索/采纳行为不变。
- dsh 基线 `0.2.3-alpha.4 → 0.3.0-rc.4`，43 个声明兼容版本。

### Tests

- 全量 `npm test`：1643 pass / 0 fail（新增 34 个用例：experience-match 20、
  experience-bank `match` 6、parse 3、client-render F9 5）。新增用例覆盖正常路径、
  异常/敌意输入、边界夹取（limit/perFinding/minScore 0 与上限、分数 0–100）、确定性
  平局、原始发现索引保持、空 findings 数组 no-op、零匹配渲染、双语渲染与按钮禁用态。

## [3.24.0] - 2026-12-11

对话用户消息操作 + 四项审计修复：把「开跑前预检 / 复算门禁 / 拉取快照」从观测台与右键
菜单搬进开启轮次的用户消息（dsh `0.2.3-alpha.4` `conversation.chat.user-actions` 列表槽），
并修掉代码审计发现的 1 个 MEDIUM + 3 个 LOW 缺口。这是用户今天还拿不到的能力：开跑那一
条用户消息的图标操作行可以直接复制指令，不必切到 F1–F12 面板或右键菜单。按语义化版本
是一次 minor（新增一个 UI 槽位贡献，纯增量）。

- **`conversation.chat.user-actions` 新槽位贡献（第 7 个槽 / 第 9 个渲染条目）**：每个
  持久用户消息的图标操作行（宿主复制 / 分支按钮之间）出现三个 iterate 操作——「预检 /
  Preflight」、「复算门禁 / Recompute gate」、「拉取快照 / Pull snapshot」。每个按钮只
  *复制一条指令*，模型再通过常规审批门禁调用对应工具——用户操作永远不直接执行工具，也
  不在点击时写盘，因此无法绕过 `tools/pre-execute` 审批门（与其它 iterate 按钮同一安全
  规则）。
- **安全边界（消息级 action → 工具指令）**：`src/client/user-actions.ts` 纯模块导出
  `USER_ACTIONS`（本地化描述符，中文键 + 英文条目）与 `instructionForUserAction(id,
  computeInput?)`（解析到可粘贴指令）。`recompute-gate` 复用会话派生载荷
  （`deriveQualityGateComputeInput`，与 F8 一键重算同源），无会话时构建器回退裸
  `{operation:"compute"}` 载荷——从不伪造数据。`preflight` / `pull` 复用既有
  `buildPreflightInstruction` / `buildDiskSnapshotInstruction`。
- **防御式设计**：合成投影（无持久消息 id）不渲染任何操作；早于该槽的宿主从不声明它，
  inject 为 no-op，宿主内置图标操作行原样保留——无崩溃、无数据丢失。操作图标用
  `aria-label` + `title` 双语 tooltip，悬停 / 聚焦 / 复制成功（✓）/ 复制失败状态齐全。
- **上游 dsh `0.2.3-alpha.4`（2026-12-05）**：核验 release notes 与槽契约
  （`packages/client/ui-chat/src/client/contract/slots.ts`：`UserActionOwnerProps` 只含
  `messageId`；`MessageItem.tsx` 在 `renderSlot('conversation.chat.user-actions',
  {messageId})` 中把贡献传给 `MessageIconActions` 作为 `extraActions`）。`environment`
  工具元数据与 Environment 远端执行接口本轮仍不接入（只服务宿主远程执行策略，非用户可
  感知），留在 DESIGN backlog ①。兼容声明 `dshReleases` 不变（38）。
- **审计修复（1 MEDIUM + 3 LOW）**：
  - `src/tools/report.ts`：`iterate_report` 的 `write:true` 由裸 `writeFileSync` 改为
    `writeTextAtomic`（tmp + fsync + rename），崩溃不再留下截断报告，与 `.iterate/` 其它
    写入契约对齐。
  - `src/trend-model.ts`：weak-dimension 的 `runs`（"不是 pass 的点数"）不再把终止的
    pass 点计进去——接口明示"points it was not pass in"，pass 点既不是失败也不延续
    streak；修正既有用例并新增"pass 点终止计数"用例。
  - `src/live.ts`：`readLive` 只接受封闭联合 `LIVE_ACTIVITY_TYPES` 内的 `type`，且
    `tool` / `target` 必须是字符串——手改或敌意喂入的行被丢弃而不是渲染为垃圾条目
    （客户端按 `type` 着色分组）。
  - `src/client/session-cache.ts`：键控 `byId` 会话缓存无上界 → FIFO 上限 64
    （`MAX_KEYED_SESSIONS`），超限淘汰最旧；新增 `resetSessionCache` 测试钩子。
- **纯模块共享**：`user-actions.ts` 无 React / DOM / 剪贴板，描述符与指令解析可直接单测；
  React 渲染在 `client-render.test.ts` 的 jsdom 启动环境覆盖（成功复制 / 剪贴板拒绝 /
  合成投影空渲染 / 双语 tooltip）。

### Added

- `src/client/user-actions.ts`：`USER_ACTIONS` / `instructionForUserAction` /
  `UserActionId` / `UserActionDescriptor`。
- `src/client/index.ts`：`UserMessageActions` + `LangUserMessageActions` 组件、槽位注册
  `iterate-user-actions`（order 30）、CSS `.iterate-user-actions` / `.iterate-user-action`
  （含 `@media (hover:hover)`、`focus-visible`、`[data-copied]` / `[data-copy-error]`）。
- `src/client/live.ts`：`LIVE_ACTIVITY_TYPES` / `isLiveActivityType`。
- `src/client/session-cache.ts`：`MAX_KEYED_SESSIONS` / `resetSessionCache`。
- `test/user-actions.test.ts`（6）、`test/session-cache.test.ts`（5），以及
  report / trend-model / live / client-render 增补。

### Compatibility

- 无破坏性变更：新增一个 UI 槽位贡献，原有 20 个工具与 F1–F12 / 右键 / 观测台行为不变。
  dsh 基线保持 `0.2.3-alpha.4`（早于该槽的宿主 no-op 降级）。

### Tests

- 新增 21 个单测（user-actions 6、session-cache 5、report +1、trend-model +1、
  live +1、client-render +5 与既有用例校正），另修正 trend-model 一处错误期望。

## [3.23.0] - 2026-12-09

跨会话质量趋势档案 + F12 趋势面板（`iterate_trend`）：此前 `.iterate/transcript.json`
每次 capture 都被覆盖，观测台永远只能看到「当前这一跑」——一个项目门禁分从 92 掉到
61，面板依旧显示绿色的当前轮次，跨会话回归完全不可见。现在 capture 把每个 dsh 会话
归档为 `.iterate/runs.json` 的一个点（`session:<id>` 身份，重复 capture upsert 同一行），
`iterate_trend` 提供 list/record/remove/clear，F12 面板对比最新与上一次会话的差异并
画出 12 点 sparkline。这是用户今天还拿不到的能力：问题从「这一轮绿不绿」升级为
「这个项目是否真的比上次更好」。按语义化版本是一次 minor（新增工具 + 新面板标签页，纯增量）。

- **`iterate_trend` 新工具（第 20 个）**：`list`（默认）读档并归一为
  `{count, summary, markdown}`，给出最新 vs 上次的 gateScore / verificationPassRate /
  critical / findings / rounds 差值、显式 regressions、跨会话持续失败的维度（sticky）、
  12 点序列、平均轮次与收敛速度，外加可直接贴 PR 的 Markdown 表（`lang` zh|en）。
  `record` 显式把当前 transcript + 质量门禁归档（capture 已自动归档，用于导入旧 run）。
  `remove` 按 `runId` 删除一行，`clear` 重置整档。
- **会话归档（capture 自动写入）**：`iterate_transcript capture` 从宿主会话身份
  （`session.id` / `sessionId` / `header` / `session` 逐级探测）派生 `session:<id>` 作为
  稳定身份；无会话时回退显式 `runId` → manifest 既有 `runId` → 旧版稳定哈希，因此重复
  capture 更新同一行而不是制造重复点。归档失败不会让 capture 失败，而是以 `trendError`
  单独报告；capture 结果新增 `trend` 快照。
- **纯模型共享（server + 浏览器）**：`src/trend-model.ts` 无任何依赖，服务端工具与客户端
  bundle 共用同一套归一 / 差值 / 回归 / Markdown 逻辑，保证面板显示与工具返回永不漂移。
  所有输入按敌意数据防御：手工编辑、跨机器拷贝、旧版本产物都逐项 guard、数值 clamp，
  坏点跳过而不是污染渲染。
- **持久化安全**：`.iterate/runs.json` 写操作走共享 `trend` 锁 + 原子写；损坏归档在下次
  写入前备份为 `runs.corrupt-<timestamp>.json`；最多保留 200 点（最旧先淘汰）；同一 id 的
  迟到 capture 不会覆盖更新的数据。
- **F12 观测台面板**：新增「跨会话趋势 / Session trend」标签页，渲染最新会话 vs 上一次的
  差值、回归列表、sticky 维度、12 点 gate sparkline 与逐会话表；按钮复制 `iterate_trend
  list`（兼作刷新，浏览器无文件系统访问）/ `record` / `remove` 指令与 Markdown 表。
- **`iterate_report` 只读 `trend` 字段**：报告导出携带跨会话趋势快照，CI / PR 可一并带走。
- **快照拉取**：空会话的「拉取磁盘快照」指令列表加入 `iterate_trend`，新会话也能立即看到
  历史趋势。
- **上游 dsh `0.2.3-alpha.3` / `0.2.3-alpha.4`（2026-12-05）**：两版 release notes 全文
  核验。alpha.3 把工具扩展接口从单一执行器改为可组合的 Native/PTC 注册表、Web 插件启用
  JS/样式隔离并把 `ui-slots`/`ui-primitives`/`ui-dockkit` 改为包内分片加载——插件只使用
  公开的 `tools.register`、slots + theme 与 bundle patch，alpha.4 下 1590 个测试全绿，
  无需迁移。alpha.4 把会话实现拆分为 `SessionStore` / `SessionData` 并弃用
  `Session.create`，`appendPluginRecord` / `pluginRecordOf` 从 `@deepseek-ai/dsh-session`
  移到 `@deepseek-ai/dsh-session-store`——运行时改为优先从 session-store 解析、旧宿主回退
  session 包，测试夹具改用 `Session.fromData` 构造真实会话。`ctx.emit` 聚合错误、工具
  `environment` 元数据、对话用户操作槽与 Environment 远端执行接口均不改变现有行为；
  `environment` 与 user-actions 槽记入 DESIGN backlog，本轮净新增功能来自自身缺口
  backlog（跨会话趋势不可见）。兼容声明：`dshReleases` 36 → 38，三个 dsh peer 追加
  `|| 0.2.3-alpha.3 || 0.2.3-alpha.4`，新增可选 peer
  `@deepseek-ai/dsh-session-store`，devDependencies 对齐 `0.2.3-alpha.4`
  （cordis `4.2.0-alpha.3`）。

### Added

- `src/trend-model.ts`：纯趋势模型（schema、归一、差值 / 回归 / sticky、序列、Markdown、
  `legacyRunId`）。
- `src/tools/trend-store.ts`：`.iterate/runs.json` 读 / upsert / remove / clear + 会话身份
  探测 + 损坏备份 + 200 点上限。
- `src/tools/trend.ts`：`iterate_trend` 工具（list / record / remove / clear）。
- `src/paths.ts`：`trendArchivePath` / `trendArchiveBackupPath`。
- `src/client/index.ts` + `src/client/i18n.ts`：F12 标签页、面板渲染、双语键、快捷键说明更新。
- `lib/parse.js`：`isTrendSummary` / `isTrendResult` / `extractTrendSummary` /
  `scanSessionForTrend` + 指令构建器；`DISK_SNAPSHOT_SOURCES` 纳入 `iterate_trend`。
- `test/trend-model.test.ts`（30）、`test/trend-store.test.ts`（15）、
  `test/trend-tool.test.ts`（20），以及 transcript / parse / client-render 增补。

### Compatibility

- 无破坏性变更：新增工具 + 新增标签页，原有 19 个工具与 F1–F11 行为不变。dsh 基线由
  `0.2.3-alpha.2` 升至 `0.2.3-alpha.4`；会话记录 API 双路径解析
  （`dsh-session-store` → `dsh-session`）保持对旧宿主兼容。

### Tests

- 新增 56 个趋势单测（模型 / 存储 / 工具），另 transcript +4（capture 归档 / 身份稳定 /
  失败隔离）、parse +7（trend 扫描与指令）、client-render +4（F12 渲染 / 空态 / 双语）。
  测试 1518 → 1590（含 session 记录 API 双路径 + `Session.fromData` 夹具迁移）。

## [3.22.0] - 2026-11-26

分诊撤销干预（un-triage intervention）：把 `iterate_triage` 从「只写不删」补成完整的
「写 → 回读 → 撤销/清空」闭环，并在 F3 分诊面板给用户一个可操作的撤销/清空入口。
这是用户今天还拿不到的能力：此前一旦把某个 finding 标成 `known_intentional`（或整个列表被
误标/已过时），没有工具路径能撤销，只能手改 `iterate.config.yaml`。现在 `remove` 用与
`apply` 完全相同的 `file|dimension|line` 键匹配撤销（`reason` 不是身份的一部分），
`clear` 一键重置整个列表，两者都与 `apply` 同样走「备份 + 原子写 + 失败回滚」，绝不丢数据。
按语义化版本是一次 minor。

- **`iterate_triage` 新增 `remove` 操作**：按 `file|dimension|line` 撤销一条或多条
  `known_intentional` 条目。与 `apply` 共用同一把 `config-write` 锁与同一备份/回滚周期；
  结果报告 `removed`（实际删除数）与 `skipped`（目标键不在列表中），重复 remove 一个
  已删条目不会静默吞掉。`reason` 在 remove 时**不要求**（它只属于 apply 的负载，
  不属于身份键）——新增 `validateRemoveTargets` 做这一语义差异。
- **`iterate_triage` 新增 `clear` 操作**：清空整个 `personalization.known_intentional`
  列表，配置其余顶层字段不动；结果报告 `cleared`（重置前条目数，空列表为 0）。
- **纯函数 `removeKnownIntentional`**：按 `entryKey` 去重移除集合、逐条匹配删除、报告
  `removed`/`skipped`，且不修改入参列表——与 `mergeKnownIntentional` 对称，可直接单测。
- **F3 分诊面板撤销/清空入口（UX）**：新增「撤销已标记条目」按钮——复制一条
  `iterate_triage remove` 指令（同一批 `ignored` 条目、同样的键匹配），以及
  「清空全部条目」按钮——复制一条 `iterate_triage clear` 指令。复制载荷与目标工具 schema
  对齐（remove 载荷不含 `reason`）。背后是 `lib/parse.js` 新增的
  `buildRemoveInstruction` / `buildClearInstruction`（纯函数，已单测）。
- **上游 dsh `0.2.3-alpha.2`**：release notes 全文核验——该发布仅调整宿主 Node.js 版本要求
  （24.22.3+/26.13.1+），**无任何插件面新能力或破坏性变更**。但 `dsh-agent@0.2.3-alpha.2`
  起所有 `@deepseek-ai/dsh-*` 包的 cordis peer 升至 `~4.2.0-alpha.1`，故同步 cordis peer
  追加 `|| ~4.2.0-alpha.1`、devDep cordis `4.1.0 → 4.2.0-alpha.1`、其余 devDeps 对齐
  `0.2.3-alpha.2`。声明 compatible：`dshReleases` 35 → 36、三个 dsh peer 追加
  `|| 0.2.3-alpha.2`。

### Added

- `src/tools/triage.ts`：`remove` / `clear` 操作 + `removeEntries` / `clearEntries` /
  `persistKnownIntentional`（共享写回周期）+ `validateRemoveTargets` + `removeKnownIntentional`。
- `lib/parse.js`：`buildRemoveInstruction` / `buildClearInstruction`。
- `src/client/index.ts`：`doRemoveInstruction` / `doClearInstruction` + 两个按钮 +
  `.iterate-btn` 复制状态（`cmdCopied`/`cmdFailed` 的 `remove`/`clear` 分支）。
- `src/client/i18n.ts`：7 个新双语键（撤销/清空按钮标题、tooltip、复制成功提示）。

### Compatibility

- `dsh.compatibility.dshReleases` 增加 `0.2.3-alpha.2`（36 个版本）；三个 dsh peer 追加
  `|| 0.2.3-alpha.2`；cordis peer 追加 `|| ~4.2.0-alpha.1`；devDependencies 对齐
  `0.2.3-alpha.2`（cordis `4.2.0-alpha.1`）。`0.2.3-alpha.2` 经 release notes 全文核验
  无插件面能力、无破坏性变更（仅宿主 Node 版本要求），compatible 成立。

### Tests

- `test/triage.test.ts` +9：`removeKnownIntentional`（按键删除 / 整文件与行级键区分 /
  去重 + skipped / 空目标 / 不改入参）+ `remove`/`clear` execute（删除 + 备份 / 重复删除 /
  清空 + 保留其它字段 / 空列表 / 非法条目不落盘）。
- `test/parse.test.ts` +4：`buildRemoveInstruction`（命名 iterate_triage、省略 reason、
  保留 line、空列表）+ `buildClearInstruction`。
- 全量：1504 → 1518 测试，`npm run typecheck` 与 `npm test` 全绿。


空输入框运行提示 + 会话运行指示（Empty-composer run hint + session run indicator）。
把 dsh `0.2.3-alpha.1` 的「插件可为空白输入框提供行内提示」新能力转成插件的**净新增交互面**——
iterate 状态跟着用户走到不看仪表盘时真正注视的两处（输入框 + 会话面板开关）。
按语义化版本是一次 minor。

- **空输入框运行提示（dsh 0.2.3-alpha.1 `conversation.input.placeholder` 链式槽位）**：
  此前空输入框只有宿主默认提示，用户一旦收起仪表盘就看不到「现在处于哪一阶段、还剩什么、按什么」。
  现在插件为该槽位注册 `iterate-composer-hint` 贡献，**仅为携带 iterate 上下文的会话认领**
  （`select` 读取键控会话缓存，无上下文返回 `null` 交由宿主内置提示，绝不劫持非 iterate 会话）：
  运行中显示「输入消息 · iterate 第 2 轮 · review — F8 质量面板 · F9 经验库」；停止后显示停止原因与轮次；
  收敛后显示「已收敛 · 轮次 · 发现数」；进行中（报告已落地未收敛）显示轮次与发现数。
  背后是 `lib/parse.js` 的纯状态机 `composerHintState(session)`（运行中/停止/收敛/进行中/null），
  与仪表盘共用同一会话状态，绝不伪造。
- **会话运行指示（`conversation.session.panel.indicator` 列表槽位）**：会话面板开关上绘制小型状态图标
  （运行中脉动圆点 / 收敛 `✓` / 进行中暗点；`prefers-reduced-motion` 关闭动画），
  使长轮次在面板与输入区仪表盘都隐藏时仍可见；无 iterate 上下文渲染空。
- **键控会话缓存**：`src/client/session-cache.ts` 新增按会话身份键控的 `byId` 映射、
  `primeSession`（同步更新不通知，供同一渲染帧内的链式 `select` 读到）与 `readSessionById`；
  `useSessionById` 经 `useSyncExternalStore` 订阅，保持提示/指示随会话快照刷新。
- **上游 dsh `0.2.3-alpha.1`**：release notes 全文核验——插件面新能力仅 `conversation.input.placeholder`
  （已转化）；破坏性变更（Cordis 同步 `4.0.0-rc.12`、客户端产物样式框架挂载 + CSS Modules 类名变化、
  会话状态迁至 `dsh-client-ui-session-status`、模块导出入口标准化、`fileAddressFor` 相对地址、
  `working_directory` 参数移除、工具失败结构化错误名/码、`list_agents` 改 `agents` 字段、
  `ctx.deepseekAuth`、分支会话 `parentSource`）经 grep 逐条核验本插件均不使用，声明 compatible：
  `dshReleases` 34 → 35、三个 dsh peer 追加 `|| 0.2.3-alpha.1`、cordis peer 追加 `|| ~4.1.0`、
  devDeps 全部对齐 `0.2.3-alpha.1`（cordis `4.1.0`）。

### Added

- `lib/parse.js`：`composerHintState` / `sessionRunIndicator`（纯状态机，无上下文/运行中/停止/收敛/进行中）。
- `src/client/session-cache.ts`：键控 `byId` + `primeSession` + `readSessionById`。
- `src/client/index.ts`：`ComposerHint` / `SessionRunIndicator` 组件 + 两个槽位注册 +
  `useSessionById` 钩子 + `.iterate-composer-hint` / `.iterate-session-indicator` CSS。
- `src/client/i18n.ts`：7 个新双语键（四种提示文案 + 三种指示标题）。

### Compatibility

- `dsh.compatibility.dshReleases` 增加 `0.2.3-alpha.1`（35 个版本）；三个 dsh peer 追加
  `|| 0.2.3-alpha.1`；cordis peer 追加 `|| ~4.1.0`；devDependencies 对齐 `0.2.3-alpha.1`。
  `0.2.3-alpha.1` 经 release notes 全文 + 逐条 grep 核验，插件面新能力仅
  `conversation.input.placeholder`（已转化），其余为宿主级/域外或本插件不使用的破坏性迁移，
  compatible 成立。

### Tests

- `test/parse.test.ts` +10：`composerHintState`（无上下文 / junk / 运行中优先于报告 / 停止原因 /
  收敛 / 进行中 / 未开始）+ `sessionRunIndicator`（running / converged / active / null）。
- `test/client-render.test.ts`：槽位注册计数 6 → 8（新增 `iterate-composer-hint` /
  `iterate-run-indicator`）。
- `test/parse.test.ts`：修正 `serializeObservatoryExport` 测试的 1ms 时间戳竞态（导出比较剥离
  `exportedAt`，此前为偶发 flaky）。
- 全量 `npm run typecheck`（server/test/client）0 错误；`npm test` 全绿（1494 → 1504 例）。

## [3.20.0] - 2026-11-20

审查证据可见（Evidence viewer）：F4 逐行差异 + F6 验证命令输出（F4 inline diff + F6 validation command output）。
把「改了什么只能看 `+N/−M`、验证为什么失败只能看 exit code」两条用户可见缺口补齐——
观测台现在直接渲染可判读、可复制的代码级证据。按语义化版本是一次 minor。

- **F4 逐行差异（fix inline diff）**：每个修复此前只显示 `+N/−M` 行数，想看清改了什么
  必须先复制 `iterate_diff` 指令、等模型回显、再读聊天里的原始 JSON。现在 `iterate_fix`
  在写盘时把统一差异（`@@` 头 + 逐行内容）持久化进 `.iterate/fixes/registry.json`
  （单条上限 6000 字符，超出显式截断而非静默裁切）；`iterate_transcript capture` 按 fix
  id 自动从注册表回填，`TranscriptFix.diff` 随 manifest 落地；F4 提供「查看差异 / 收起差异」
  展开为逐行渲染（`+` 绿色 / `−` 红色 / `@@` 高亮 / `\ No newline` 元信息，全部 dsw token +
  `color-mix`），并可「复制 diff」粘贴进 PR / issue。更早版本记录的修复（无 `diff` 字段）
  提供「拉取差异」一键复制 `iterate_diff` 指令；若模型已在会话里回显过 `iterate_diff`
  （含新 `diffText` 输出字段），客户端直接取会话扫描结果渲染，无需再点。
- **F6 验证输出（validation output）**：运行控制台的验证行此前只有 `exit N`，命令为什么
  失败要回终端重跑。客户端新增会话扫描 `collectSessionValidationOutputs` /
  `mapValidationOutputsByCommand`——把 `iterate_validate` 的 stdout/stderr 按命令就近
  附到验证行（每条保留尾部 4000 字符，失败摘要/堆栈在尾部），「查看输出」展开
  `[stdout]`/`[stderr]` 块（超时/取消/截断/拒绝原因 chips）并「复制输出」；验证块头部
  增加「N 条可查看输出」计数。纯客户端数据路径：`iterate_validate` 无需改动即可回填。
- **上游 dsh**：`dsh-v0.2.2-rc.4`（模型异常响应处理、LiveShare 桌面修复）与
  `dsh-v0.2.2-rc.5`（DeepSeek 模型改用服务端搜索）均**无插件面 API 变更**——对五个
  依赖包 `dsh-tools`/`dsh-session`/`dsh-agent`/`dsh-jobs`/`dsh-util-values` 做了
  rc.3→rc.5 的 d.ts 逐文件比对（`diff -r` 仅 `package.json` 版本号不同），本插件不使用
  任何被触碰的接口，声明 compatible：`dshReleases` 32 → 34，三个 dsh peer 范围追加
  `|| 0.2.2-rc.4 || 0.2.2-rc.5`，devDependencies 对齐 `0.2.2-rc.5`。
- **防御与边界**：注册表读侧对手工编辑的 `diff` 做归一（非字符串 → 缺省、超长 → 截断）；
  `normalizeTranscript` 对 manifest 里敌意 `diff` 做字符串化 + 截断；`iterate_diff` 文件
  模式新增 `diffText` 输出字段（与工具 render 共用 `renderUnifiedDiff`）；空/坏路径的
  `iterate_diff` 指令降级为汇总模式；会话无该命令输出时渲染「无输出」而非空白。

### Added

- `src/tools/fix.ts`：`renderUnifiedDiff` / `capDiffText` / `MAX_FIX_DIFF_CHARS`；
  `FixRecord.diff`；`iterate_diff` 的 `diffText`；注册表读侧 diff 归一。
- `src/transcript.ts`：`capTranscriptDiff` / `MAX_FIX_DIFF_CHARS`；`TranscriptFix.diff`。
- `src/tools/transcript.ts`：`readRegistryDiffs`（capture 按 id 回填 diff，直读注册表避免
  import 环）；capture `fixes` schema 描述更新。
- `lib/parse.js`：`capEvidenceText` / `capOutputTail` / `renderHunksText` / `parseDiffLines` /
  `isValidationOutput` / `normalizeValidationOutput` / `collectSessionValidationOutputs` /
  `mapValidationOutputsByCommand` / `isDiffResult` / `collectSessionDiffs` / `buildDiffInstruction`。
- `src/client/index.ts`：F4 diff 展开/复制/拉取 + F6 输出展开/复制 + 会话扫描（useMemo）；
  CSS `.iterate-diff*` / `.iterate-val-item` / `.iterate-obs-output`（dsw token、
  `prefers-reduced-motion` 无关、窄屏 480px 收紧）。
- `src/client/i18n.ts`：22 个新双语键（查看差异 / 拉取差异 / 查看输出 / 无输出 / 复制输出…）。

### Compatibility

- `dsh.compatibility.dshReleases` 增加 `0.2.2-rc.4` / `0.2.2-rc.5`（34 个版本）；
  三个 dsh peer 范围追加 `|| 0.2.2-rc.4 || 0.2.2-rc.5`；devDependencies 对齐 `0.2.2-rc.5`。
  rc.4/rc.5 经 release notes 全文 + 五包 d.ts `diff -r` 核验无插件面能力、无破坏性变更，
  compatible 成立。

### Tests

- `test/fix.test.ts` +4：`renderUnifiedDiff` 头/内容、`capDiffText` 短保真 + 长截断标记 +
  空/非字符串降级、`iterate_fix` 持久化 bounded diff + `iterate_diff` 的 `diffText`、
  手工编辑注册表 diff 归一（非字符串 → 缺省、超长 → 截断）。
- `test/transcript.test.ts` +4：`capTranscriptDiff` 边界、builder `fix(diff)` 经
  serialize 往返 + 读侧重截断、capture 从注册表按 id 回填 diff、注册表无匹配时 diff 缺省。
- `test/parse.test.ts` +4：`capEvidenceText`/`capOutputTail` 边界、`renderHunksText`、
  `parseDiffLines` 五类行、`collectSessionValidationOutputs`/`mapValidationOutputsByCommand`
  去重 + rejectReason、`collectSessionDiffs` 最新每文件 + hunks 回退、`buildDiffInstruction`。
- `test/client-render.test.ts` +3：F4 持久化 diff 展开渲染（add/del 行分类 + 收起）、
  F4 旧修复拉取差异回退、F6 验证输出展开/复制 + 「N 条可查看输出」计数。
- 全量 `npm run typecheck`（server/test/client）0 错误；`npm test` 全绿
  （1476 → 1494 例）。

## [3.19.0] - 2026-11-16

聊天报告卡片 + dsh 0.2.2-rc.3 兼容（Chat report card + dsh 0.2.2-rc.3 compat）。
把 dsh `0.2.2-rc.2` 的「插件按语言扩展聊天代码块渲染」新能力转成插件的**净新增交互面**——
助手回复里的 ```iterate-report 围栏从「一堵原始 JSON」变成「可交互运行卡片」——
并按语义化版本是一次 minor。

- **聊天报告卡片（dsh 0.2.2-rc.2 `conversation.chat.markdown.fence` 键控槽位）**：
  此前运行报告的 JSON 只能在 PR / CI / 剪贴板里流动，聊天里永远是一段没人读的
  代码块。现在插件为 `iterate-report` 语言注册一个层：助手回复以该围栏结尾时，
  Chat 把它渲染成紧凑卡片——结论徽章（已收敛 / 运行中 / 达到轮次上限 / 验证中止）、
  轮次、发现数与严重度分布、已修复、验证通过、质量闸门（状态/总分/通过率/分维度）、
  前三项发现（严重度徽章 + file:line + 摘要，更多折叠为 `+N 更多`），并就地提供
  **复制 Markdown**（可粘贴进 PR 的报告表）/ **复制 JSON** / **打开指挥中心**。
  防御性设计：消息流式传输时原样让出内层代码块（半截 JSON 不闪错）；无法解析或
  未识别的载荷回退到代码块并带一行警告（数据永不丢失）；`meta="compact"` 隐藏发现
  列表以适配窄/短卡片；全部文案走 `t()`/`tf()` 双语，跟随语言切换即时重绘；
  无 XSS 面（全部以 React 文本渲染，无 `dangerouslySetInnerHTML`）。
- **观测台「复制聊天卡片」**：一键把当前运行序列化为与卡片完全一致的围栏
  （同一份归一化 JSON），粘贴进回复即渲染——无需手写 JSON。
- **`iterate_report { format: "fence" }`**：工具直接输出同款围栏（`write:true` 时
  落盘 `.iterate/report.md`），让 agent 无需知道卡片存在也能产出它。

### Added

- `src/client/fence.ts` —— 纯解析/汇总层（`parseIterateFence` / `normalizeFenceRunReport` /
  `normalizeFenceGate` / `severityMix` / `fenceVerdict` / `buildFenceMarkdown` /
  `toIterateFence`）与 React 层（`createReportFenceLayer` / `registerReportFence`）。
- `src/client/lang.ts` —— 语言钩子抽取（`useLang`），供槽位组件与围栏卡片共用。
- 观测台工具栏「复制聊天卡片」按钮（`copyChatCard`，经 `toIterateFence`）。
- `report-render.ts`：`renderRunReportFence` + `CHAT_FENCE_LANG`；`REPORT_FORMATS`
  增加 `'fence'`。
- 围栏卡片 CSS（`.iterate-fence*`，全部 dsw token + `color-mix`，含窄屏 `@media`）。

### Compatibility

- `dsh.compatibility.dshReleases` 增加 `0.2.2-rc.2` / `0.2.2-rc.3`（32 个版本）；
  peer 范围追加 `|| 0.2.2-rc.2 || 0.2.2-rc.3`；devDependencies 对齐 `0.2.2-rc.3`。
  与 `0.2.2-rc.2/rc.3` 无破坏性变更：本次仅新增（键控围栏槽位、`format:"fence"`），
  既有工具/面板 API 未动，类型检查与全量测试在 rc.3 上通过。

### Tests

- `test/fence.test.ts` 新增 31 例：检测（tagged/untagged/gate/invalid/unknown/empty）、
  归一化（严重度排序、计数回退、行号守卫、防御分组）、Markdown 导出（管道转义、
  截断提示、空载荷）、渲染（流式→内层、无效→回退+警告、紧凑 meta、复制
  Markdown/JSON、打开指挥中心、剪贴板失败态、语言切换重绘）、防御式注册
  （未知槽位不抛）。
- `test/report.test.ts` 新增 `renderRunReportFence` 与 `iterate_report` fence
  格式（含 `write:true` 落盘与空转录本容错）用例；`REPORT_FORMATS` 断言更新。
- `test/client-i18n.test.ts` 扫描面扩展至 `src/client/fence.ts`（新字典无死项/
  无缺译）；`test/client-render.test.ts` 注册断言更新为六条目并让 `boot()` 以
  组件方式挂载注册渲染（围栏层可使用 hooks）。
- 全量 `npm run typecheck`（server/test/client）0 错误；`npm test` 全绿
  （1440 → 1476 例）。

## [3.18.0] - 2026-11-10

设置页导航图标 + 移动端合规响应式（Settings-page navigation icon + dsh-responsive-ui compliance）。
把 dsh `0.2.2-rc.1` 的「插件为设置页提供导航图标」新能力转成插件的净新增交互面，并把官方
`dsh-responsive-ui` 的移动/触屏硬性要求补齐——按语义化版本是一次 minor。

- **设置页导航图标（dsh 0.2.2-rc.1 `settings.section.icon` 能力）**：此前 iterate 的
  设置面板在 dsh 设置页导航里只有默认图标；现在注册与 `settings.section` 同 id 的
  `settings.section.icon` 贡献，壳层以 iterate 专属循环箭头替换默认字形（`size`/`active`
  由壳层传入，卸载自动恢复默认图标）。宿主未声明该槽位时优雅降级为默认字形，绝不拖垮。
- **移动端合规响应式（官方 `dsh-responsive-ui`）**：面板此前无任何 `@media` 分支，
  在手机上会触发 iOS 聚焦缩放 / 横向溢出。本轮补齐官方硬性要求——
  `@media (hover: hover)` 门控全部 5 条 hover 效果（触屏点击不再残留 hover 痕迹）、
  `@media (pointer: coarse)` 下文本输入与文本域 16px 地板（防 iOS Safari 聚焦放大）、
  `overflow-wrap: anywhere` 兜底超长 mono JSON 载荷、`@media (max-width: 480px)` 下
  放宽进度条/搜索框最小宽度并按窄屏收紧内边距（满足 390px 最小视口不溢出）。

### Added

- **设置页导航图标** —— `IterateSettingsIcon`（纯 SVG 组件，`size`/`active` 由壳层注入，
  模块级定义保持身份稳定）+ `settings.section.icon` 注册（`id: 'iterate-settings'`，
  与设置面板同 id）。dsh 0.2.2-rc.1 插件面新能力转化。
- **移动端合规 CSS** —— 注入样式尾部新增响应式块：hover 门控（5 条 `:hover` 规则包进
  `@media (hover: hover)`）、`(pointer: coarse)` 16px 输入地板（`.iterate-filter-search` /
  `.iterate-filter-select` / `.iterate-obs-input`）、`overflow-wrap: anywhere`、
  `(max-width: 480px)` 窄屏松弛。全部随 `ITERATE_CSS` 注入，无需额外样式文件。

### Tests

- `test/client-render.test.ts` 新增 4 例：图标注册存在且 id 匹配设置面板 / 图标渲染
  svg 且 size 生效；hover 门控媒体查询存在 / 16px 粗指针地板与载荷换行存在。
- 测试台 `boot()` 改为同 id 保首个注册（设置面板先注册，图标不覆盖它，图标直接经
  `registrations` 断言）。
- 全量 `npm run typecheck`（server/test/client）0 错误；`npm test` 全绿（详见
  RELEASE.md 3.18.0 记录）。

## [3.17.0] - 2026-11-09

一键重算门禁 + 对比表复制（One-click gate recompute + comparison-table copy）。
把两条此前「只能手写 / 只能看不能带走」的路径改成**一等交互**，按语义化版本是一次 minor。

- **F8 一键重算门禁**：`iterate_quality_gate` 的 `compute` 载荷里有一串
  **手写极易出错**的 `findingsByRound`（每个维度每轮的收敛序列）。此前要重算
  门禁证书只能手工拼这个 JSON；现在 F8 的「重算门禁」按钮从当前会话的
  transcript 推导出**完整 compute 载荷**（维度 = 各轮线程维度并集，回退到已
  持久化门禁的维度集；findings / validationResults 直接取自会话；
  findingsByRound 按「每维度 × 每轮」补齐（缺维度的轮记 0，保证收敛率真实）；
  fixedByDimension 按「成功的 fix 命中同文件（同 line 时更严格）的 finding」
  归因），一键复制粘贴给模型即重算并持久化证书。无审查/验证数据时按钮禁用并
  给出明确提示，而非复制一个空载荷。纯构建器
  `buildQualityGateComputeInstruction` 与纯归约器 `deriveQualityGateComputeInput`
  落进 `lib/parse.js`，无 React / DOM / 中文依赖，可单测。
- **F2 复制对比表**：跨会话对比表（v3.16）此前只能在面板里看，无法带走。新增
  「复制对比表」把逐指标并排表（基准 | 当前 | 变化）渲染成 **Markdown 表格**
  复制进剪贴板，可直接粘贴进 PR / issue / CI 注释；复制失败时按既有模式
  揭示原文供手动复制，绝不静默丢动作。纯渲染器 `buildRunCompareMarkdown`
  落进 `src/client/run-compare.ts`（标签由调用方按当前语言注入）。

### Added

- **F8「重算门禁」按钮** —— `buildQualityGateComputeInstruction`（纯，产出
  `iterate_quality_gate` `compute` 指令，含完整推导载荷；空/坏输入容错为
  `{operation:"compute"}`，绝不抛错）+ `deriveQualityGateComputeInput`
  （纯，transcript + 会话内门禁快照 → compute 输入；坏 manifest 恒返回空形状）。
  双语标签与禁用态文案已入 i18n。
- **F2「复制对比表」按钮** —— `buildRunCompareMarkdown`（纯，逐指标一行
  `| 指标 | 基准 | 当前 | 变化 |`，`null` 渲染为 `—`，标签注入）。双语标签已入
  i18n。

### Fixed

- **dist 与 src 漂移（预存缺陷）**：`dist/tools/decision-log.js` 未随
  `fix(consumers)` 的「plugin 校验丢内部空行」重建——`verifyDecisionLedger`
  曾按 `decodedLines`（丢弃内部空行）重排账本文本，掩盖真实断裂；现重建
  `dist/`，`verifyDecisionLedger` 改走 `ledgerTextForVerify`（只剥尾部换行，
  保留内部空行供内核裁决）。重建后 `dist/` 与 `src/` 逐字节齐步。
- **文档计数**：`src/index.ts` 顶部与 README 的工具计数统一为 19（原 18/17
  与注册表不符）。

### Tests

- `test/parse.test.ts` 新增 9 例（compute 构建器全字段 / 空字段省略 /
  null 与 junk 容错 / 畸形字段清洗；派生器维度并集与门禁回退 / 逐轮补齐 0 /
  成功修复按文件+行归因 / 坏 manifest 恒空）。
- `test/run-compare.test.ts` 新增 3 例（Markdown 表头 + 逐指标行 + 差值方向 /
  null 单元格 / 空行集与空标签回退）。
- `test/client-render.test.ts` 新增 4 例（F8 重算按钮渲染与派生载荷 / 无数据
  禁用 / F2 复制对比表出现并揭示 Markdown）。
- 全量 `npm run typecheck`（server/test/client）0 错误；`npm test` 全绿（详见
  RELEASE.md 3.17.0 记录）。

## [3.16.0] - 2026-11-08

跨会话运行对比（Cross-session run comparison）。
观测台的 **F2 收敛趋势**此前只能对比**同一会话内**的各个轮次；跨两次**迭代**
（重构前 / 重构后）的对比要靠「导出 JSON」再并排手工对齐两个文件。本次把跨会话
对比做成**一等交互**：在 F2 把当前运行一键**存为对比基准**（轮次 / 发现 /
critical+high / 修复成功 / 修复失败 / 验证通过率 / 门禁得分，持久化到
localStorage），下次运行再一键**与基准对比**，得到逐项并排表 + 带方向的
「更好 / 更差」着色差值。按语义化版本是一次 minor。

### Added

- **跨会话对比（F2 收敛趋势）** —— 新增「跨会话对比」块：**存为对比基准**
  （把当前运行摘要写入 localStorage `iterate.run-baseline`，含项目 / 模式 /
  轮次 / 发现 / 严重发现 / 修复 / 验证 / 门禁 / 停止原因 / 收敛序列）、
  **与基准对比**（逐指标并排表：基准 | 当前 | 变化，差值按「越高越好 /
  越低越好」方向着色）、**清除基准**、**收起对比**。空态与禁用态明确
  （无运行数据时禁用保存；无基准时提示先保存；损坏的存储读作「无基准」而
  不是幽灵运行）。纯构建器 `buildRunBaseline` / `compareRuns` 与解析器
  `parseRunBaseline` 独立成 `src/client/run-compare.ts`（无 React / DOM /
  中文文案依赖，可单测），带版本号 schema，坏载荷安全拒绝而不抛错。
- **双语标签** —— 新增 `跨会话对比 / 基准 / 当前 / 变化 / 指标`、动作
  `存为对比基准 / 已存为基准 / 与基准对比 / 收起对比 / 清除基准` 及空态
  文案的 en 译名；更新 F2 旧的「跨会话对比靠导出 JSON 并排比较」提示为
  指向新的一键对比路径。

### Changed

- 更新 F2「跨轮对比（本会话）」的副标题文案：跨会话对比不再需要手工导出
  JSON 并排，改为「用下方「存为对比基准」保存本次运行，再与下一次迭代对比」。

### Tests

- `test/run-compare.test.ts` 新增（纯模块 12 例：buildRunBaseline 聚合 /
  缺失与畸形输入的 0 与 null / 非对象条目防御 / 通过率取整 / 可选字段省略 /
  parseRunBaseline 往返与拒绝损坏 / 版本不符 / 非数组收敛 / 缺 savedAt /
  compareRuns 方向与 null 语义 / 存储键）。
- `test/client-render.test.ts` 新增 5 例（jsdom 渲染：存基准并持久化到
  localStorage / 与基准并排对比 / 清除基准与收起对比 / 损坏存储读作无基准）。
- 全量 `npm test` 1421 通过（较 3.15.0 增 17），`npm run typecheck` 全绿。

## [3.15.0] - 2026-11-05

键盘快捷键 + 上游 dsh 0.2.2-rc.1 兼容（Keyboard shortcut + dsh 0.2.2-rc.1 compatibility）。
把 dsh 0.2.2-rc.1 的**统一键盘命令**新能力转成插件的**新交互面**：iterate 指挥中心
此前只能通过停靠观测台、空态 CTA 或右键菜单触达；现在任意会话内按 **Cmd/Ctrl+Shift+O**
即可打开。同时修复 3.14.0 引入的「文件/目录右键 → 打开指挥中心」菜单项为空操作
（缺 `openTab`）的回归，并升级到 dsh 0.2.2-rc.1。按语义化版本是一次 minor。

### Added

- **键盘命令贡献（dsh 0.2.2-rc.1 `shortcuts` 服务）** —— 注册
  `iterate.open-observatory` 命令，默认绑定 **Cmd/Ctrl+Shift+O**（O = Open，
  六种 runtime/platform 档位一致），任意输入区域（page / editable / terminal）
  触发，`resolve` 恒返回 `handled` 并调用观测台 open 事件桥。纯构建器
  `buildObservatoryShortcutCommand`（可单测，无 ctx/DOM 副作用）+ 命令式接线
  `registerIterateShortcuts`（`openObservatory`/`lang` 注入，disposer 幂等、
  注册抛错降级为无命令，绝不拖垮插件）。服务缺失的宿主（早于 0.2.2-rc.1）
  优雅降级为「无键盘命令」，观测台仍是入口。
- **右键菜单键帽提示（dsh 0.2.2-rc.1 `commandId`）** —— 会话/文件/目录右键的
  「打开 iterate 质量指挥中心」动作携带同一命令 id `iterate.open-observatory`，
  因此原生菜单实时显示键帽，dsh 快捷键设置页将其列为可编辑绑定；选择仍执行
  动作自身的 `run`（显示与执行解耦，与上游契约一致）。

### Fixed

- **3.14.0 回归**：文件/目录右键的「打开指挥中心」因 `MenuEntry` 缺 `openTab`
  被 `toAction` 判为无指令 → 返回一个**无 `run` 回调**的动作，点击为空操作。
  现为 file/dir 的 open-panel 条目补 `openTab: 'live'`，点击真正展开观测台并
  切到实时流（带回归测试）。
- **依赖安全（Dependabot）**：`npm audit` 由 15 high（`zod <4.6.6` 的
  GHSA-mrhx-c7xc-m3w5 经 `@deepseek-ai/*` 与 `iterate-kernel` 传递）降至
  **0 漏洞**。`iterate-kernel` `0.1.9 → 0.1.10`（其 `zod` 升到已修复的
  `4.6.7`），并加 `overrides: { "zod": "4.6.7" }` 把 `@deepseek-ai/dsh-llm` /
  `dsh-agent` 钉死的 `4.4.3` 一致覆盖到修复版；typecheck + 全部测试证实
  v4 patch 级升版无破坏性影响。

### Changed

- 上游 dsh 新版本 `dsh-v0.2.2-rc.1`（2026-11-04 发布）→ 声明 `compatible`：
  `dshReleases` 29 → 30；三个 dsh peer 范围加 `|| 0.2.2-rc.1`；devDeps 全部
  `@deepseek-ai/*` 钉到 `0.2.2-rc.1`、`cordis` 到 `4.1.0`。rc.1 含**插件面新能力**
  （统一键盘命令 `shortcuts`、右键菜单 `commandId` 键帽、Session 事件日志/投影订阅、
  Session Projection 注册 API 异步化、`tools.resolve` 迁移、Cordis Core 4.1.0 等）。
  本插件仅新消费 `shortcuts` + `commandId`（见 Added/Fixed）；其余改动（
  `tools.resolve` 迁移、Session Projection 异步化）未触碰任何被迁移接口——
  typecheck 全绿、1391 既有测试全过，证实 rc.1 无破坏性影响。

### Tests

- `test/shortcuts.test.ts` 新增（纯构建器 en/zh 标签、六档默认绑定、regions/modals/
  aliases、resolve→run、不阻塞任意 region、注册恰好一次、disposer 幂等、注册抛错降级、
  dispose 抛错不传播、菜单 open 动作携带 commandId 的三 target 契约）。
- `test/context-menu.test.ts` 新增 file/dir open-panel 回归 1 例（点击真正打开并
  切到 live 页签）。
- 客户端 stale 注释修正（8-tab→12-tab、F1–F7→F1–F11）。
- `npm run typecheck` 0 错误；`npm test` **1395 passed / 0 failed**（此前 1391，+4）；
  `npm run build:client` 干净，`lib/client.js` 与 `src/` 齐步（`package-contract` 强制）。

## [3.14.0] - 2026-11-03

右键菜单集成（Right-click menu integration）。把 dsh 0.2.2-alpha.3 的**统一右键
菜单**新能力转成插件的**新交互面**：iterate 的入口此前只有停靠在 composer 上的观测台
和空态 CTA，用户必须找到面板才能开始；现在任意会话 / 文件 / 目录上右键即可打开
质量指挥中心、复制预检 / dry-run / 断点恢复 / 拉取快照指令，或发起「仅审查此文件 /
目录」的定向 dry-run。按语义化版本是一次 minor（净新增用户可感知功能）。

### Added

- **右键菜单贡献（dsh 0.2.2-alpha.3 `contextMenus` 服务）** —— 在 **Session** 上提供
  5 项操作：`打开 iterate 质量指挥中心`（展开观测台并切到实时流）、`复制开跑预检指令`、
  `复制 dry-run 审查指令`、`复制断点恢复指令`、`复制拉取磁盘快照指令`（后四项直接复用
  观测台同一套指令构建器，保证两条路径永不漂移）；在 **File** 上提供 `仅审查此文件`
  （携带行号的定向 dry-run）与`打开指挥中心`；在 **Directory** 上提供 `仅审查此目录`、
  `复制开跑预检指令`、`打开指挥中心`。所有操作双语（zh/en）标签，失败时给出可执行的
  复制失败指引（剪贴板被拒时提示改用观测台复制按钮），成功时通过共享 toast 反馈。
- **观测台 open-event 桥** —— 「打开指挥中心」通过 window 自定义事件
  （`iterate-plugin:open-observatory`）通知对应观测台面板：面板携带 `sessionId` 时
  只响应匹配会话的事件（右键侧边栏的某个会话不会误开另一个会话的面板），无 `sessionId`
  时按单面板回退响应；目标页签可指定（`live`/`f11` 等），非法页签回退 `live`。
- **`buildScopedReviewInstruction`（新指令构建器，lib/parse.js）** —— 「仅审查此文件 /
  目录」的 dry-run 指令：`iterate_review plan` 没有逐次 `scope` 参数，因此用自然语言
  指令把审查范围限定到被右键的路径（含可选行号），其余文件仅作上下文、不得给出修复；
  空范围防御性返回空串，绝不产出半截指令。
- **`src/client/context-menu.ts`（新客户端模块）** —— 纯构建器（可单测，无 DOM/剪贴板
  副作用）+ 命令式接线（`copy`/`openPanel`/`notify` 注入）。服务缺失的宿主（早于
  0.2.2-alpha.3）优雅降级为「无菜单项」，观测台仍是入口；重复贡献 id / 不支持的 target
  家族只记录并继续，绝不拖垮插件。

### Changed

- 上游 dsh 新版本 `dsh-v0.2.2-alpha.3`（2026-11-03 发布）→ 声明 `compatible`：
  `dshReleases` 28 → 29；三个 dsh peer 范围加 `|| 0.2.2-alpha.3`；`@deepseek-ai/cordis`
  peer 扩为 `^4.0.5-alpha.2 || ~4.0.6-alpha.1 || ~4.0.6-alpha.2`；devDeps 全部
  `@deepseek-ai/*` 钉到 `0.2.2-alpha.3`、`cordis` 到 `4.0.6-alpha.2`。alpha.3 含
  **插件面新能力**（统一右键菜单 `contextMenus`、设置页导航图标、SDK 原生命令等）与
  Cordis Core 同步；本插件仅新消费 `contextMenus`（见 Added），其余改动（`tools.resolve`
  迁移等）未触碰任何被迁移接口。工具总数仍 19；观测台仍 12 页签。

### Tests

- `test/context-menu.test.ts` 新增（纯构建器 zh/en、断点禁用、file/dir 指令键、
  注册三大 target、复制成功/失败、open-panel 通知、unregister 恰好一次、注册抛错
  不拖垮、open-observatory 事件派发与无 window 降级）。
- `test/parse.test.ts` 新增 `buildScopedReviewInstruction` 5 例（file+行号、dir、空
  范围、file 优先、非正行号省略）。
- `test/client-render.test.ts` 新增观测台 open-event 3 例（匹配会话展开并切页签、
  异会话忽略、无 sessionId 单面板回退）。
- `npm run typecheck` 0 错误；`npm test` **1391 passed / 0 failed**（此前 1374，+17）；
  `npm run build:client` 干净，`lib/client.js` 与 `src/` 齐步（`package-contract` 强制）。

## [3.13.0] - 2026-10-31

验证命令自动检测（Validation-command auto-detection）。开跑预检的阻断项此前只能手写
YAML——错误嵌套、错误模块键、写了项目根本不存在的命令；现在可自动识别项目
（package.json 脚本 / pytest / Cargo / Go / Make）并一键应用。按语义化版本是一次 minor。

### Added

- **`iterate_config` 新增 `operation:"detect"`** —— 读取项目 manifest，自动提出一个
  按序去重的 `validation.commands.default` 命令集（node：`test`/`typecheck`/`lint`/`build`
  四个脚本；python：`pytest -q` + 配置过的 `ruff check .`/`mypy .`；rust：`cargo test`
  + 配置过的 `cargo clippy`/`cargo fmt --check`；go：`go test ./...` + `go vet ./...`；
  make：`make test`/`make check` 兜底，仅当无任何生态专属命令时）。只提出 manifest
  真实公告的命令，绝不发明、绝不执行；上限 6 条；坏 JSON / 不可读 manifest 一律降级为
  "未检测到"而非抛错。返回 `ecosystem`/`commands`/`sources`/`updates`（可直接深合并的
  部分配置）。
- **`operation:"detect"` + `apply:true`** —— 一键把检测到的命令写入
  `validation.commands.default`，走与 `write` 相同的备份 + 校验 + 回滚 + 项目锁路径；
  已配置命令集时拒绝（除非 `force:true`），绝不静默覆盖手工调好的命令。
- **`iterate_preflight` 阻断项携带检测建议** —— `validation.commands` 为空时，工具自动
  检测项目并把 `suggestedCommands`/`ecosystem`/`detectedFrom` 附到阻断项 `detail`，
  `render` 输出「检测到 {ecosystem} 项目，建议：…」。
- **观测台 F11「应用建议」按钮** —— 阻断的验证命令行在检测到建议时显示
  「应用建议」（复制 `iterate_config` 的 `operation:"write"` 指令，携带完整
  `validation.commands.default` 载荷），否则保留原「配置验证命令」。

### Changed

- 上游 dsh 新版本 `dsh-v0.2.1-rc.5`（2026-10-30 发布，仅「优化对话中思考内容展示」，
  无插件面 API 变动）→ 声明 compatible：`dshReleases` 27 → 28，三个 peer 范围加
  `|| 0.2.1-rc.5`，devDeps 保持更高线 `0.2.2-alpha.2` 作为构建目标。工具总数仍 19；
  观测台仍 12 页签。

### Tests

- `test/validation-detect.test.ts` 新增（detect 模块：node/python/rust/go/make、空项目、
  坏 JSON 容错、非对象 manifest、去重、上限 6、`buildValidationUpdates` 深合并形状与
  防御拷贝）；`test/config-tool.test.ts` 新增 detect 用例（只读提出、空项目 `ok:false`、
  apply 写入并回读、无配置文件时创建、已配置拒绝、force 覆盖）；`test/preflight.test.ts`
  新增建议用例（纯函数 detail 附着/省略/过滤 + execute 真实检测与「已配置不检测」）；
  `test/parse.test.ts` 新增 `buildValidationApplyInstruction` 用例；`test/client-render.test.ts`
  新增 F11 建议渲染 + 「应用建议」按钮用例。`npm run typecheck` 0 错误、`npm test`
  **1374 passed / 0 failed**（此前 1340，+34）；`npm run build && npm run build:client`
  干净，`dist/` 与 `lib/client.js` 与 `src/` 齐步（`package-contract` 强制）。

## [3.12.0] - 2026-10-29

开跑预检（Preflight）。新增一个用户可感知的净功能：开始一轮迭代**之前**就把环境
问题摆到桌面上并给出精确修复指令，而不是让模型花掉一轮才发现。按语义化版本是一次 minor。

### Added

- **`iterate_preflight`（新工具，第 19 个）** —— 只读开跑前预检。返回结构化清单：
  - `validation`（**阻断项**）—— `validation.commands` 为空意味着本轮无法证明修复，
    与产品 fail-closed 哲学一致，是唯一会 `blocking` 的检查；
  - `git` —— 是否 Git 仓库（changed-only 范围与 `iterate_diff` 需要它）；
  - `dirty-tree` —— 未提交/未跟踪文件数（git 不可用时降级为"未知"而非误报警告）；
  - `stale-gate` —— 磁盘上残留 FAIL 质量门禁（开新轮前先清除）；
  - `interrupted-checkpoint` —— 存在中断断点（恢复或清除后再开跑）。
  每项都携带结构化事实（`{ id, status: pass|warn|fail, detail }`），`render` 只产出
  model 面向的英文文本；绝不修改配置、文件或产物。
- **观测台新增 F11「开跑预检」页签**（第 12 页，仅点击进入，数字键 1-9/0/- 映射不变）
  —— 扫描会话流中最近一次 `iterate_preflight` 结果并渲染真实数据：就绪/未就绪徽章 +
  阻断/警告计数 + 每项 PASS/WARN/FAIL 芯片。每个 warn/fail 行都给出**精确修复指令**
  （配置 `validation.commands`、清除陈旧门禁、恢复断点），复制即用。空态区分
  "尚未拉取"与"已拉取为空"；`ok:false` 渲染失败信息而非误导性的"就绪"摘要。
  F8/F9/F10 已有的「拉取磁盘快照」模式保持一致，但预检是独立工具调用，不走快照。
- **完成摘要修正** —— `buildCompletionSummary` 此前把一切未收敛的运行都描述为
  "已达最大轮数"；现在读取真实的 `stoppedReason`（验证失败回滚 / 验证命令未白名单 /
  轮次结论不明 / schema 失败 / 无可用审查输出分别给出准确措辞），未知原因降级为原值。

### Changed

- 工具总数 18 → 19；观测台 11 → 12 页签（README 中英双语文档同步）。
- 无上游 dsh 新版本（最新仍为 `0.2.2-alpha.2`，已声明 compatible），本轮为插件自有
  能力，未转化新 dsh 能力。

### Tests

- 新增 `test/preflight.test.ts`（12 例：纯函数决策 + 工具注册 + 真实临时目录的
  execute，含 git init / 脏工作区 / 陈旧门禁 / 中断断点 / git 不可用降级）。
- `test/parse.test.ts` 新增 `scanSessionForPreflight` / `normalizePreflightReport` /
  `isPreflightReport` 共 5 例 + `buildCompletionSummary` stoppedReason 修正 1 例。
- `test/client-render.test.ts` 新增 F11 渲染 3 例（真实清单、空态指令、失败态）。
- `test/index.test.ts` / `test/package-contract.test.ts` 工具计数 18 → 19。
- 全套 `npm run typecheck`（tsc ×3 程序）0 错误；`npm test` 1340 passed / 0 failed
  （基线 1319 → 1340，+21）。

## [3.11.0] - 2026-10-28

无损报告 JSON + 上游兼容追到 `0.2.2-alpha.2`。新增一个用户可感知的导出格式
（v3.9 的 Markdown / SARIF 之外补上**机器可读的完整归一化模型**），按语义化版本是一次 minor。

### Added

- **`iterate_report` 新增 `format:"json"`** —— 产出**完整归一化运行模型**（`RunReportJson`，
  `$schema: "iterate-run-report/1"`）：项目、目标、模式、轮次、收敛率、严重度分布、发现、
  修复、验证、质量门禁、经验银行、防御事件，全部是结构化数据。这是**唯一无损格式**：
  Markdown 是给人看的投影，SARIF 只携带发现（作为 code-scanning 结果），JSON 把人类报告
  展示的每一条事实原样交给 CI 仪表盘 / PR 机器人，无需反解析人类报告。缺失或中断的运行
  依然产出合法文档（空数组、null 存储）——导出永不因运行中断而失败。
- **观测台新增「导出 JSON 报告」按钮**（F8 报告区，与导出报告 / 导出 SARIF 并列），
  与 `iterate_report` 工具共用同一份数据模型，优先下载、失败回退复制。
- **peer 兼容性追到 `@deepseek-ai/*@0.2.1-rc.4` 与 `@deepseek-ai/*@0.2.2-alpha.2`**。
  rc.4（上游 10-28 发布）只修 ACP 模式下诊断输出混入 stdout，无插件面 API 变动；
  0.2.2-alpha.2（同日发布）是 0.2.2 系列首个 alpha，含若干**插件面破坏性变更**
  （`tools.resolve/executable` 与提示词组装接口迁移、会话投影句柄改异步、`agent/request`
  不再允许改路由、Cordis Timer 返回值适配、DSH 最低 Node 提升至 24.9），但本插件只从
  `dsh-tools` 导入 `defineTool`、从 `dsh-jobs` 导入类型，**不触及其任何被迁移的接口**，
  因此按现状声明 `compatible` 并在 `devDependencies` 钉到 `0.2.2-alpha.2` 实测
  （typecheck + 1314 测试全绿，仅 package-contract 表因 dshReleases 登记而先行更新）。
  `dshReleases` 表 25 → 27 个版本；`@deepseek-ai/cordis` peer 扩为
  `^4.0.5-alpha.2 || ~4.0.6-alpha.1`（0.2.2-alpha.2 要求 `~4.0.6-alpha.1`）。

### Fixed

- （无；本批为纯新增 + 兼容性维护。）

测试：套件 **1314 passed / 0 failed / 0 skipped**（`npm test`，`tsx --test`）；
`test/report.test.ts` 新增 5 条 JSON 用例（完整模型、发现证据字段、junk 输入容错、
工具层 `json` 渲染、`.iterate/report.json` 持久化）；`npx tsc --noEmit` 与
`npm run typecheck` 干净；`npm run build` / `build:client` 同步重建 `dist/` 与 `lib/client.js`。

## [3.10.0] - 2026-10-25

写侧翻转（双向集成场景③的 TS 半边）。这一批改了**落盘格式**并新增一个运行时依赖，
按语义化版本是一次 minor，不是补丁。

### Changed

- **`.iterate/decision-log.jsonl` 写出去的就是内核的哈希链条目**，不再是本插件的私有形状。
  行的字节即条目的规范形式，`prevEntryHash = sha256(上一行)`，创世为空串；可选字段**缺席而不是
  null**（一个 `"dimension": null` 会改字节、改摘要，两个生态就会把同一段历史迁成两条不同的链）。
- **kind 的合法性改成内核的语法**（`DECISION_KIND_PATTERN` 从 `iterate-kernel/decision-log-entry`
  **导入**而不是重述）。本插件原来的 10 项固定清单与 Python 侧的 8 项清单之争到此结束：
  `KNOWN_DECISION_KINDS` 现在只出现在说明文字里，不再裁决任何一次写入。
- **`prune` 不再重编号。** 一条哈希链不能"整理"：删一行或改 `sequence` 会作废其后每一行的
  `prevEntryHash`。旧的改写路径被移除，并点名两条合法动作；链开始之后混进 legacy 行＝
  **contested**，由 `archive` 走人工选择的归档重启（重命名为 `…contested-<stamp>.jsonl`，0600）。
- 新增运行时依赖 `iterate-kernel@0.1.9`（精确版本，与 `js-yaml` 同一条纪律），`package-lock.json`
  随之；`dist/` 与 `src/` 同步重建。
- **peer 兼容性追到 `@deepseek-ai/*@0.2.1-rc.3`**（上游 10-23 发布：新增左/右栏「更多」菜单、
  会话切换不再丢未发送草稿、DeepSeek API Key 适配器对齐账号登录的模型列表更新方式）。
  全部是宿主侧 UI 与流程修正，无插件面 API 变动；`dshReleases` 表同步登记 rc.3。

### Fixed

- **一条原本不可能失败的对照**：`archive-and-restart … at 0600` 断的是归档文件的模式，而被重命名
  的那份台账本来就是 0600——那句 `chmodSync(archive, 0o600)` 没有任何测试驱动它。测试里先把台账
  建成 0644 再归档；主代理独立复算过因果：摘掉那句 chmod，**这条具名用例变红**，装回后 86/86。
- 补上"可选字段缺席而不是 null"此前**零覆盖**的一条，同时钉住 payload 里那个非法 dimension id
  不会被升级成条目级字段。

测试：套件 **1314 passed / 0 failed / 0 skipped**（`npm test`，`tsx --test`；此前 1281），
`test/decision-log.test.ts` 45 条，`npx tsc --noEmit` 与 `npm run typecheck` 干净。
变异电池（每条都必须让**具名**用例变红，之后按 sha256 核回源文件）：创世 prevHash 改成常量、
contested 判定恒 null、kind 截到 32、pattern 本地重述成 `{0,63}`、归档不 chmod、备份写成 0644、
`.iterate` 建成 0755、draft 带显式 null。

## [3.9.2] - 2026-10-18

Patch release: completing the unlocked read-modify-write sweep. Tests: 1280 → **1281**.

### Fixed

- **`markFixRolledBackInTranscript` performed an unlocked read-modify-write.**
  A rollback re-read `.iterate/transcript.json`, rehydrated it and wrote it back
  with no cross-process lock — the same class of lost update fixed for
  `iterate_transcript nudge` in 3.9.1 (two concurrent rollbacks each read the
  same base and the second write silently discarded the first's flag). It now
  takes the shared `transcript` lock, held across the awaits. `appendLive`'s
  byte-capped activity feed remains deliberately lock-free: it is an
  append-only, self-healing projection where a per-event cross-process lock
  would risk a bounded-wait stall on the tool-call hot path.

## [3.9.1] - 2026-10-18

Patch release: a full implementation audit of the plugin surfaced 11 concrete
defects (concurrency, silent data loss, boundary handling, report correctness),
all fixed here with a regression test each. No new user-facing feature.
Tests: 1262 → **1280**.

### Fixed

- **The cross-process transcript lock was released before the read-modify-write
  finished.** `iterate_transcript nudge` passed an `async` callback to the
  *synchronous* `withProjectLock`, whose `finally` released the lock the moment
  the callback returned its pending promise — i.e. at the first `await` — so two
  processes could still overwrite each other's steering text. `withProjectLock`
  now holds the lock until a promise-returning callback settles (sync callers
  are unchanged).
- **`nudge` / rollback re-persist silently erased the run's top-level findings,
  phase breadcrumbs and round marker.** `rehydrateBuilder` rebuilt the per-round
  threads but never the global findings list, `phases`, or a `round` that
  outran the captured rows — so one nudge blanked the observatory findings tab
  and the stage tracker. It now replays `phases`, refills the global findings
  (new `ReviewTranscriptBuilder.restoreFindings`) and advances the round marker;
  a `null` round/thread row is skipped instead of discarding the whole manifest.
- **A freshly created lock could be stolen from its live holder.** The
  create→stamp window left the lock file empty, and `Number('') === 0` read as a
  dead owner, letting a contender unlink a live lock and enter the same critical
  section. An unparseable pid stamp now falls back to the mtime staleness test
  instead of an immediate steal.
- **`runGit` rejected instead of degrading** when `execFile` threw
  synchronously (e.g. a NUL byte in a config-supplied branch name); it now
  resolves a structured failure so `iterate_review` cannot crash on it.
- **Session-record hardening:** a future fractional record version (`1.9`) is no
  longer floored down to the accepted current version, a failed/absent
  `@deepseek-ai/dsh-session` import is no longer memoized for the whole process
  (the next call retries), and the record's `qualityStatus` is now actually
  populated from the current quality gate.
- **Report correctness:** SARIF `executionSuccessful` no longer counts an
  unknown (`null`) validation exit code as a failure; the Markdown report now
  emits the location for line 1 and floors a fractional line (a valid SARIF
  `startLine` instead of `1.5`); and a missing/empty transcript no longer renders
  as a live "running" run.

### Changed

- Internal only: `withProjectLock` gained a promise-returning overload,
  `ReviewTranscriptBuilder` gained `restoreFindings`, and `session-record.ts`
  gained a test-only module-loader seam. Public tool surfaces are unchanged.

## [3.9.0] - 2026-10-18

### Added

- **Session-linked run records** (`iterate_transcript` `recall`). Adopted the
  dsh `0.2.1-rc.1` **Session state-record API** (`appendPluginRecord` /
  `pluginRecordOf` from `@deepseek-ai/dsh-session`):
  - `capture` appends a compact, ignorable `plugin:iterate/run` record to the
    dsh session log and returns `sessionRecord` (the session-linked copy of the
    run's converged state);
  - `recall` lists this session's run records (newest first) so a run stays
    traceable after `.iterate/` is wiped;
  - `read` **recovers a summary manifest** (`recovered:true`) from the newest
    run record when `.iterate/transcript.json` is missing or malformed.
  - Fail-safe by construction: lazy dynamic `import()`, structural typing, and
    a `supported:false` degradation on hosts without the API; a best-effort
    record write never fails a capture.
- **`iterate_report` tool + observatory report export.** One shared,
  dependency-free data model (`src/report-render.ts`, imported by both the tool
  and the client bundle so they can never drift) renders:
  - `format:"markdown"` — a PR-pasteable run report (header, quality gate,
    findings, fixes, validations, defense events, experience bank);
  - `format:"sarif"` — a SARIF 2.1.0 log for CI / GitHub Code Scanning (one
    rule per review dimension, severity → error/warning/note, file+line
    locations, suggested fix attached).
  New observatory buttons **导出报告** (Markdown) and **导出 SARIF**
  (download-first, copy fallback) render the same model.

### Changed

- **Upgraded upstream dsh to `0.2.1-rc.2`** — devDependencies pinned to
  `0.2.1-rc.2` and `@deepseek-ai/cordis` to the stable `4.0.5` (the `~4.0.5`
  peer required by every `0.2.1-rc.2` package). `dsh.compatibility.dshReleases`
  now also declares `0.2.1-alpha.5`, `0.2.1-rc.1`, `0.2.1-rc.2`
  (24 releases, mirrored verbatim in both READMEs). `engines.dsh` is unchanged
  (`>=0.1.1-rc.1`).
- Added `@deepseek-ai/dsh-session` as an **optional** peer dependency (the
  session-record API), so installs on older hosts are unaffected.

## [3.8.0] - 2026-10-16

### Changed

- **Upgraded upstream dsh to `v0.2.1-alpha.4`** (released 2026-10-15) — all
  five `@deepseek-ai/*` packages pinned to the exact `0.2.1-alpha.4`, and
  `@deepseek-ai/cordis` moved to `4.0.5-alpha.2` (the `~4.0.5-alpha.2` peer
  required by every dsh package at alpha.4). `dsh.compatibility.dshReleases`
  now declares `0.2.1-alpha.3: compatible` and `0.2.1-alpha.4: compatible`
  (21 releases, mirrored verbatim in both READMEs).
  - **Adopted: the `engines.dsh` compatibility contract.** As of
    `0.2.1-alpha.4` the dsh runtime decides a third-party plugin's
    compatibility from `engines.dsh` when it is declared, ignoring
    `peerDependencies`; when it is absent the runtime falls back to checking
    the exact `@deepseek-ai/dsh-*` peer versions. The plugin now declares
    `engines.dsh: ">=0.1.1-rc.1"` (the same lower bound as the oldest
    `dshReleases` entry), so a current runtime loads the plugin without
    flagging the exact-pinned peer list; every host capability stays
    feature-detected. The peer versions are extended through `0.2.1-alpha.4`
    for earlier runtimes that still use the peer fallback.
  - **`0.2.1-alpha.3` / `0.2.1-alpha.4` are otherwise host-level releases** —
    Web sign-in, secret/token masking, minimal-mode image reading, `/compact`,
    plugin hot-reload, custom plugin index sources, and per-model
    reasoning-level UI. None expose a tool/agent/session API this plugin
    consumes (`defineTool`, `JsonValue`, `exec.*`, `tools/pre-execute`,
    `presentCall`), so no further adoption is required this cycle.

### Fixed

- **`iterate_config write` and `iterate_triage apply` were unlocked read-
  modify-write cycles.** Both wrote `iterate.config.yaml` by reading a base,
  merging, and writing back with no mutex — two sessions on the same project
  each read a stale base and the second merge silently discarded the first's
  update (lost update), and the backup/rollback chain only reflected the
  version each process had read. Both cycles now run inside the shared
  `withProjectLock(projectRoot, 'config-write', …)`, so the two writers are
  mutually exclusive and the lock spans read → merge → validate → backup →
  write → backup-prune.
- **`stoppedReasonLabel` could return an object instead of a string and crash
  the client.** The badge keyed off the manifest's `stoppedReason` with a
  plain object index (`zh[reason]`); a value of `__proto__` / `constructor` /
  `toString` resolves through the prototype chain to `Object.prototype` or a
  function — and the client rendered that return value as a React child,
  throwing `Objects are not valid as a React child` and taking down the whole
  observatory/dashboard. The label now requires an own-key hit
  (`Object.hasOwn`) before returning a table value, degrades any other value
  to a plain text label, and coerces non-strings; `iterate_transcript
  capture` also gained an `enum` guard on `stoppedReason` (defense for the
  seven documented values — the `Object.hasOwn` fix is the one that protects
  hand-edited manifests).
- **The cross-round comparison table's "已修复" column was always 0.**
  `buildRoundComparison` read `finding.status === 'fixed'`, but the review
  findings schema carries no `status` field, so the column never reflected
  anything. `fixed` is now counted from the transcript's applied fixes
  (`{ round, success }`, successful only) and the client passes the manifest's
  `fixes` — the column shows real data.
- **Stale config-edit copy contradicted the fail-closed contract.** The
  settings guide still told users that an empty validation result is treated as
  a pass; the actual contract aborts the run (`converged_unverified` /
  `aborted_by_config`, never a plain `converged`). The text now matches.
- **Triage-panel keyboard shortcuts silently died on the 2nd+ panel.** Every
  turn with a report mounts its own triage panel, but the keydown handler
  resolved `document.querySelector('[data-iterate="triage"]')` — only the
  first one — so y/n/a and ↑/↓ did nothing whenever focus sat in a later
  panel, with no indication. The handler now uses a per-instance ref.
- **Opening a session popped a stale "Round X 完成" pulse.** The dashboard
  effect keyed on the report hash fires on mount, so opening a session that
  already had a report emitted a completion pulse for work that did not just
  complete. The first report an instance sees is now recorded without a pulse;
  only a subsequent round progression pulses.
- **Review-prompt builder used a guarded `meta` and then dereferenced it
  unguarded.** `agent(base, { schema: meta.findingsSchema })` would have thrown
  on an undefined `meta` while the line above handled it gracefully; both sites
  now use `meta?.findingsSchema`.
- **A nudge with no manifest yet recorded `mode: 'normal'`.** Recording a
  concrete mode before `capture` would rewrite a dry-run run into a `normal`
  one in the status/badge until capture landed. The fallback now records
  `null` ("not captured yet"), matching the manifest-level rule. Checkpoint
  `mode` is also nullable now, so a hand-corrupted checkpoint is reported as
  unknown instead of silently labelled `normal`.
- **Lock release had a read-then-unlink TOCTOU, and the wait budget blocked the
  event loop for up to 5 s.** The release re-read the pid stamp and unlinked by
  path; a lock stolen from a live owner between the read and the unlink could
  be reassigned, turning our release into a double-release that admitted a third
  process into a "held" critical section. The acquisition now captures the
  created inode and the release verifies the inode is still the one at the
  path before unlinking. The bounded wait is 1000 ms instead of 5000 ms
  (healthy holders release in microseconds; the degrade-to-unlocked fallback is
  unchanged).
- **`decision-log.ts` hand-rolled a second copy of the project lock.** Its
  acquire/steal/wait/pid-alive/sleep logic duplicated `file-lock.ts` with a
  separate stale/wait parameter set that could drift. `acquireLogLockChecked`
  is now a thin wrapper over the shared `acquireProjectLockChecked` with lock
  name `decision-log` (`.iterate/.decision-log.lock`), keeping the
  `acquired` flag the prune rewrite needs.
- **The `changed-only` review scope admitted out-of-bounds symlinks.**
  `filterExistingFiles` used `existsSync`/`statSync`, which follow symlinks, so
  a git entry that is a link to a file OUTSIDE the project passed the path-only
  containment check and entered the scope. Every finding on it then failed the
  evidence gate (`file_not_found`) and was permanently `EVIDENCE_VIOLATION` —
  an unresolvable false positive for repos with dotfile or shared-config links.
  The scope now uses `lstatSync`/`realpathSync` and drops links whose real
  target escapes the project root.
- **`iterate_transcript nudge` and `iterate_checkpoint resume` were unlocked
  read-modify-writes.** A concurrent call in a sibling process could drop the
  other's steering text or lose the other's `resumeCount` increment. Both now
  serialize on the shared advisory lock (`transcript` / `checkpoint`).

### Tests

- 1219 tests (from 1216): `engines.dsh` contract (range + lower bound), the
  `fixed`-count wiring from transcript fixes, the `stoppedReasonLabel`
  prototype-key guard, and the nudge/checkpoint mode fallback. Typecheck clean
  across all three programs (server + tests + client), `dist/` and
  `lib/client.js` rebuilt in step with `src/`.

## [3.7.1] - 2026-10-15

### Fixed

- **DSH host modules moved out of `dependencies` into optional
  `peerDependencies`.** `@deepseek-ai/cordis`, `@deepseek-ai/dsh-tools` and
  `@deepseek-ai/dsh-util-values` are now declared as optional peers, so the
  `dsh` host's own copies are used instead of a second one installed alongside
  the plugin (a plugin-local copy makes `dsh` boot two module instances of
  Cordis / `dsh-tools` and fails the host preflight). The three stay pinned in
  `devDependencies` for local builds and tests, in lockstep with the newest
  `dsh.compatibility.dshReleases` entry; `js-yaml` remains the only runtime
  `dependency`.
- **`repository` / `homepage` / `bugs` repointed at the standalone plugin repo
  `jingzhao-l/iterate-plugin`** (no `directory` subpath), reversing the
  monorepo form adopted in `v3.3.1`. `npm-publish.yml` documents that
  `npm publish --provenance` requires the package's `repository` to match the
  Trusted Publisher repo (`jingzhao-l/iterate-plugin`), and npm-download
  registries link an npm package to a GitHub listing through that same field —
  pointing at `iterate-skill` with a `directory` path dropped both the
  provenance origin and the registry's npm-download link.

## [3.7.0] - 2026-10-13

### Changed

- **Upgraded upstream dsh to `v0.2.1-alpha.2`** (released 2026-10-09) — all
  five `@deepseek-ai/*` packages pinned to the exact `0.2.1-alpha.2`
  (`dsh-tools` / `dsh-util-values` runtime, `dsh-agent` / `dsh-jobs` /
  `dsh-session` dev); `@deepseek-ai/cordis` stays `4.0.5-alpha.1`.
  `dsh.compatibility.dshReleases` now declares `0.2.1-alpha.2: compatible`
  (19 releases, mirrored verbatim in both READMEs).
  - **Adopted: the mutable session working directory.** New
    `src/working-directory.ts` feature-detects `ctx.get('workingDirectory')`
    and resolves the project root from the *current* session directory — as of
    alpha.2 the immutable `Session.header.cwd` keeps the ORIGINAL project by
    design, so reading it after a directory switch would anchor reviews, fixes
    and the approval policy to the wrong checkout. Every failure mode (no
    service, throwing service, hostile getters, non-string result) falls back
    to `header.cwd`. Wired into `index.ts`, `config-loader.ts`,
    `session-hooks.ts` and `live.ts` (+14 unit tests, incl. a security case).
  - **Evaluated, not adopted**: the session state-record APIs (fragile
    private-field access to shell-owned records), the shared `AGENTS.md`
    agents directory (`DSH_AGENTS_HOME`, a host-level instruction concern), the
    experimental Git Worktrees plugin (unrelated to the plugin's own
    `git.use_worktree` config), the removed `both` tool-presentation mode (the
    plugin never set one — it renders `presentCall` cards), and installing the
    dsh CLI globally (disk cost for a plugin that never shells out).
- **Type-check split into three programs.** The root `tsconfig.json` stays
  server-only with a DOM-free `lib` (so a stray `window` in server code remains
  a type error), new `tsconfig.test.json` covers the test program with DOM
  (the render tests legitimately mount browser components), and
  `npm run typecheck` now runs server + tests + client.

### Added

- **Bilingual UI (简体中文 / English)** — new `src/client/i18n.ts` dictionary
  (≈290 keys) with `t()` / `tf()`; every piece of UI chrome in
  `src/client/index.ts` is localized (panels, empty states, observatory tabs,
  badges, severity/stop-reason/completion labels, settings). A
  **界面语言 / Interface language** card in Settings switches the language and
  persists it in `localStorage` (`iterate-ui-lang`); with no stored choice the
  language is detected from `navigator.language` (a stored choice always wins,
  and detection never writes a preference). Slot components are wrapped once
  at module scope (`withLang`) so a switch repaints without remounting and
  keeps panel state. **Model-facing copy stays Chinese by design** — the
  `build*Instruction` payloads and copy-paste guides are contract text mirroring
  `SKILL.md`; the two expanded guides now carry a
  「中文（粘贴给模型的契约文案）」 chip so an English reader is told why.
  - `lib/parse.js` UI labels gained an optional `lang` param (`zh` default):
    `stoppedReasonLabel`, `diskEmptyStateText`, `buildCompletionSummary`, and
    `CONFIG_EDIT_FIELDS` label/hint became `{ zh, en }` pairs (guide and
    instruction builders keep reading `.zh`).
  - Enforced by `test/client-i18n.test.ts` (12 tests): every Chinese literal in
    the client needs an English entry or an inline `{zh,en}` pair, no dead
    entries, `{aN}` placeholder parity between languages, and the
    detect/switch/persist behavior itself.
- **Config read-back loop (settings)** — the write instruction had no
  counterpart: new `buildConfigReadInstruction()` + `scanSessionForConfigRead()`
  + `configValueByPath()` in `lib/parse.js`, and the settings card now shows
  the **current value of the selected field** once the model echoes an
  `iterate_config` read (write results carry the post-write config too). Three
  states are told apart: not read back yet / the value / read back but the
  field is absent. New `src/client/session-cache.ts` carries the session from
  the session-scoped slots to the ROOT-scoped settings slot
  (`useSyncExternalStore`), because `settings.section` gets no session prop.
  A refused clipboard reveals the instruction for manual copy — the button is
  never a dead end.
- **Browser-half render coverage** (previously untestable — the client's
  `react` arrives through an injected `require`): `test/client-render.test.ts`
  boots `apply()` with a fake `ClientContext` inside jsdom and mounts every
  registered slot — bootstrap contract, degraded services, dashboard
  empty/running/report/converged states, triage panel, observatory
  compact→expanded tabs + F8 hotkey, settings cards incl. the destructive
  confirm, the config read-back states, and both languages (24 tests).
  devDeps added: `react` / `react-dom` `19.2.2`, `jsdom` `26.1.0`.
- **Bundle-integrity coverage** — `test/package-contract.test.ts` (16 tests)
  plus a recursive `scripts/client-digest.mjs` over `src/client/**` and
  `lib/parse.js`, so a stale committed `lib/client.js` / `dist/` fails the
  suite instead of shipping; `test/present-helpers.test.ts` (22 tests) covers
  the previously untested `present` helpers.

### Fixed

- **`isReviewReport` accepted a transcript manifest** (`typeof [] === 'object'`
  is `true`), so a running iteration rendered a bogus "Round 0 / 0" report
  strip instead of the running state — convergence must now be a non-array
  record (regression test in `test/parse.test.ts`).
- **Session scanners only read tool-call envelopes** — `scanSessionForTranscript`
  / `scanSessionForQualityGate` / `scanSessionForExperienceBank` /
  `scanSessionForDefenseEvents` now fall back to a deep scan
  (`findFirstInObject`) over the whole tree, so a restored transcript or a host
  that surfaces artifacts directly still fills the panels instead of claiming
  "not pulled yet".
- **Decision-log lock ownership** — `makeLockRelease` in `src/file-lock.ts`
  (used by `src/tools/decision-log.ts`) never removes a lock another process
  owns (+6 tests).

## [3.6.0] - 2026-10-06

### Changed

- **Upgraded upstream dsh to `v0.2.1-alpha.1`** (released 2026-10-03) — the
  four dsh packages `@deepseek-ai/dsh-tools` / `@deepseek-ai/dsh-util-values`
  (runtime deps) and `@deepseek-ai/dsh-agent` / `@deepseek-ai/dsh-jobs`
  (devDeps, plus `@deepseek-ai/dsh-session`) are all aligned on
  `0.2.1-alpha.1`, with `@deepseek-ai/cordis` at `4.0.5-alpha.1`.
  `dsh.compatibility.dshReleases` expanded to declare `0.2.0-rc.1` /
  `0.2.0-rc.2` / `0.2.1-alpha.1: compatible`. The `dshReleases` field in
  `package.json` is the single source of truth for release compatibility, and
  both READMEs now mirror it verbatim.

### Added

- **All 15 UX gaps implemented** (P0 / P1 / P2 from the read-only UX review):
  - **P0**: registered startup instructions — the empty dashboard's
    "复制启动指令" buttons now copy natural-language instructions
    (`START_INSTRUCTIONS`, test-locked) instead of a never-registered `/iterate`
    slash command; zero-verification preflight is fail-closed — empty
    `validation.commands` aborts before the loop (or runs an explicit
    `args.unverified` opt-in) and zero validate results are never treated as a
    pass (`validationUnavailable`; runs end `converged_unverified` /
    `max_rounds_unverified`, never a plain `converged`); F8 / F9 / F10 are
    wired into the workflow close-out (quality-gate `compute` after the
    report, `iterate_experience add` for verified fixes,
    `iterate_defense_events record` for rollbacks / defenses).
  - **P1**: disk-snapshot pull instruction — the read-side tools echo
    `.iterate/` artifacts into the session stream so the panels fill in a
    fresh session, and empty states distinguish "no data on disk" from "not
    pulled yet"; running-iteration dashboard state (round + phase chips while
    `active`, start buttons hidden); per-round `validations` captured into
    `iterate_transcript` and rendered in the UI; triage write-back closed loop
    (schema-aligned `iterate_triage apply` instruction is the primary button,
    plus an `iterate_triage list` readback); config-edit guide now covers
    `validation.commands` / `language` / `personalization.known_intentional`
    with an explicit "empty validation.commands = unprotected" warning, and a
    field picker generates the matching `iterate_config write` instruction;
    bilingual approval reasons; copy payloads aligned to the target tools'
    schemas (`iterate_fix` naming `content`/`round`, checkpoint resume without
    junk `maxRounds: null`, JSON-shaped F8 query).
  - **P2**: observatory export now includes `qualityGate` / `experienceBank` /
    `defenseEvents` / `report` alongside manifest + live; F2 cross-round
    comparison table (per-round findings / fixed / severity mix / validation
    outcomes); F1–F10 tab labels plus number-key shortcuts (`1-9` / `0` / `-`);
    README (EN + zh) and DESIGN doc sync (compatibility list, tab count, new
    "Using the UI in dsh" section, `iterate_history` filter surface).
- **`ask.displayReason` adoption** — the approval gate now returns dsh 0.2.x's
  `displayReason` (localized `en` / `zh` prompt text) alongside the structured
  machine-readable `reason`; human-facing text follows `language`, structured
  fields stay English.
- **`presentResult` / `presentCall` card completion** — review
  (plan / aggregate / meta-review), checkpoint, quality-gate, experience-bank
  and defense-events results render as dsh cards instead of raw JSON, sharing
  a new `src/tools/present.ts` helper (long lines clamped, no new card
  protocols).

### Fixed

- **~120 findings from a full code review (critical / major / minor)** —
  including: evidence-gate integer line-number handling; meta-review
  `ROUND_GAP` denial-of-service; strict `iterate.config.yaml` validation plus
  approval gating for `iterate_config write`; symlink-aware
  `resolveProjectRoot` folding (macOS `/etc` → `/private/etc`, symlinked
  session cwd); `iterate_prune` / checkpoint data preservation (no destruction
  of live data, `readdirSync` guards); transcript normalization and `validations`
  capture; atomic-write hardening and resource-release leaks. The unit suite
  grew from ~677 to **1100+ unit tests, all green** (typecheck clean).

## [3.5.7] - 2026-09-25

### Changed

- **Upgraded DSH runtime deps to `0.1.7-rc.2`** — `@deepseek-ai/dsh-tools` /
  `@deepseek-ai/dsh-util-values` (deps) and `@deepseek-ai/dsh-agent` /
  `@deepseek-ai/dsh-session` / `@deepseek-ai/dsh-jobs` (devDeps) moved from
  `0.1.7-rc.1` to `0.1.7-rc.2` (clean reinstall after removing the old
  lockfile + node_modules, which otherwise hit ERESOLVE on the stale rc.1 pin).
  `dsh.compatibility.dshReleases` now declares `0.1.7-rc.2: compatible`.
  **0.1.7-rc.2 assessment**: the rc.1→rc.2 diff is purely additive and
  non-breaking for the plugin — `dsh-tools` adds approval `ask.displayReason`
  localization; `dsh-session` adds a `toolHistory()` method + tool-history
  types. Neither surface is on the plugin's integration path (the approval gate
  returns plain-string reasons and never calls `toolHistory`), so no adoption
  is required.

### Fixed

- **Critical: both canonical workflow scripts crashed with a `ReferenceError`**
  — the dry-run and normal-mode scripts in `src/skill-prompt.ts` declared
  `const reviewersOk` INSIDE the `do { … }` block but read it after the retry
  loop exited, so every run (dry-run AND normal) threw
  `ReferenceError: reviewersOk is not defined` immediately after the first
  review round. Verified by executing the extracted scripts in a `node:vm`
  sandbox (both threw, the dry-run one at `const roundUnusable =
  schemaInvalid || !reviewersOk`). The variable is now hoisted (`let
  reviewersOk`) so the round-usable gate actually runs.
- **Normal-mode resume round accounting** — the canonical script indexed
  `rounds` with `rounds.length >= r` (fine from round 1, but wrong when
  resuming a checkpoint at `startRound > 1`: a schema-retried round would be
  pushed twice instead of replacing its slot, and `roundsExecuted` /
  `obsCheckpoint.round` / the `report` round under-reported the true last
  round). Replaced with a `roundSlot` cursor plus a `lastRound` counter so a
  resumed run reports its real round number (e.g. resuming at round 4 that
  converges immediately reports `roundsExecuted: 4`, not `1`).
- **Decision-log entry-count cache staleness** — the append-side
  `entryCountCache` (keyed by log path, assuming "same byte size ⇒ same entry
  count") was never invalidated when `iterate_prune` rewrote the log via
  temp+atomic-rename, so a rewrite landing on the same byte size would make the
  next `append` report a wrong `entryCount`. Added
  `invalidateLogCountCache()` and call it from the prune rewrite loop.
- **New unit tests** (677 total, +6): runtime execution of both canonical
  workflow scripts under a `node:vm` sandbox with stubbed `agent`/`parallel`
  globals — dry-run converges, normal fresh run converges + clears the
  checkpoint, a resumED run reports the true last round (the regression guard
  for the accounting fix), and a schema-retry path re-runs without corrupting
  round bookkeeping; plus a deterministic same-byte-size decision-log rewrite
  cache regression test.

## [3.5.6] - 2026-09-25

### Changed

- **Upgraded DSH runtime deps to `0.1.7-rc.1`** — `@deepseek-ai/dsh-tools` /
  `@deepseek-ai/dsh-util-values` (devDep sources) and `@deepseek-ai/cordis`
  pinned to `4.0.4`; devDependencies `@deepseek-ai/dsh-agent` /
  `@deepseek-ai/dsh-session` / `@deepseek-ai/dsh-jobs` moved to `0.1.7-rc.1`
  (clean reinstall; `dshReleases` already declared
  `0.1.7-alpha.1/alpha.2/rc.1: compatible`). **0.1.7 assessment**: the surfaces
  the plugin consumes (defineTool schema, `tools/pre-execute` cancel + deny.info,
  `tools/result`, `isConcurrencySafe`) are unchanged; the new 0.1.7 exports
  (scope-filtered dispatch, `tools/around`/`guard`/`post`, PTC mode, JSON-schema
  helpers, tools invariants) have no applicable plugin need this cycle — no
  adoption required.

### Added

- **reasoning_effort reaches the review plan** — `buildReviewPlan` now carries
  `reasoningEffort` (`'low' | 'medium' | 'high' | null`) derived from
  `config.reasoning_effort`, and injects an effort directive
  ("Reasoning effort for this review pass: …") into every dimension's reviewer
  prompt so the orchestrator can honor it per reviewer subagent. The
  configuration guide (`CONFIG_EDIT_FIELDS`) surfaces the key with a
  `low/medium/high` hint, and `iterate_config` write validation already
  accepted only those values. The plugin never touches the provider request
  body directly.
- **Chinese badges for the schema-retry stop reasons** — `stoppedReasonLabel`
  moved to `lib/parse.js` (shared single source of truth between the client
  observatory badge and Node tests) with labels for `inconclusive` /
  `schema_invalid` / `no_usable_reviewer_output`; previously these rendered as
  raw English in the badge.
- **New unit tests**: `MAX_FIX_CONTENT_CHARS` guard (oversized content rejected
  before any disk write), `registerLiveCapture` tools/result wiring, lock
  release for the decision-log advisory lock, `iterate_decision_log` append/read
  e2e, `resolveProjectRootForExec` tri-path, `runGit` success/failure, runCommand
  spawn-failure non-throw, `stoppedReasonLabel` mappings,
  `buildReviewPlan.reasoningEffort` carry-through + defensive out-of-range
  value.

### Fixed

- **Step-3 review round-up (8 items)**: review fold of over-cap rounds into the
  last slot; meta-review clamp for fold-round indexes; integer line normalization
  in the transcript; `'other'` overflow thread for reviewer-start caps; restore
  of dropped transcript threads on rehydrate; evidence line-number integer gate;
  config-loader project-root realpath collapse (+ symlink-safe `resolveProjectRoot`
  contract); prune checkpoint age gate — a FRESH checkpoint is a resume point and
  is now kept (`checkpointStale`), stale ones are swept and reported
  "yes (stale)"; checkpoint `interrupted` freshness semantics (exists but nothing
  new in the decision log); decision-log/history order fix (doc corrected to
  "newest window in chronological order", code unchanged); `iterate_config` write
  validation branches for `reviewer` and `reasoning_effort`; schema-retry loop
  fixes in the skill prompt (dry-run convergence gate, normal-mode
  `schema_invalid` stop reason, bounded `maxRounds` pass-through).
- **Theme listener cleanup (client)** — `registerThemeListener` tolerates a
  `ctx.on` that returns no unsubscribe handle (`void | (() => void)`) instead of
  misassigning a `void`; duplicate-definition removal ensured a single
  `stoppedReasonLabel` source in the client source.
- **Transcript/status docs now list the extended stop reasons** —
  `iterate_transcript` `stoppedReason` description includes
  `schema_invalid` / `no_usable_reviewer_output` / `inconclusive` /
  `aborted_by_config`, matching what the skill prompt can emit.

## [3.5.5] - 2026-09-22

### Changed

- **Upgraded DSH runtime deps to `0.1.6-alpha.2`** — `@deepseek-ai/dsh-tools` /
  `@deepseek-ai/dsh-util-values` (deps) and `@deepseek-ai/dsh-jobs`
  (devDep, `^0.1.6-alpha.2`) plus `@deepseek-ai/dsh-agent` /
  `@deepseek-ai/dsh-session` (devDeps) moved from `0.1.6-alpha.1` to
  `0.1.6-alpha.2`. Diff vs alpha.1 is non-breaking for the plugin (tool/agent/
  jobs types untouched; dsh-util-values only adds `WeakMapWithValues`;
  dsh-session only adds a `workspace/changes` event type this plugin does not
  consume). `dsh.compatibility.dshReleases` now declares
  `0.1.6-alpha.2: compatible`.

### Fixed

- **Decision-log cross-process rewrite race (F19)** — the prune rewrite
  (temp + atomic rename) could silently discard an audit line appended by a
  concurrent process whose fd was bound to the pre-rename inode. `append` and
  the prune rewrite now serialize on a tiny advisory lock file
  (`.iterate/.decision-log.lock`, exclusive-create + pid stamp + stale steal
  with `process.kill(pid,0)` liveness and mtime timeout, `Atomics.wait`
  backoff). Contention timeouts degrade to "proceed unlocked" — never a crash —
  and the lock file is not swept by `iterate_prune` (guards a live append).
- **Decision-log append count no longer re-reads the whole file per append
  (F10)** — a size/count cache keyed by log path collapses the count to a +1
  when the file is byte-identical to our last append; falls back to a full
  re-count only when stale. Large sessions no longer pay an O(n) re-read per
  audit write.
- **Audit-trail write failures are surfaced, not dropped (F2)** — `iterate_fix`
  and `iterate_rollback` now return a `warning` field carrying a decision-log
  append failure (the mutation still succeeds); `iterate_prune` pushes it into
  `result.errors`. A silent audit miss can no longer masquerade as recorded.
- **Content-identical no-op fixes are rejected (F1)** — a fixer that re-sends
  the file unchanged (same `added===0 && removed===0`) now fails with
  "no changes … apply a real edit" instead of burning a backup, a write, and a
  registry/success record; `force:true` does NOT bypass the guard, and the check
  sits after the "already fixed this run" registry check so duplicate resends
  keep their existing message.
- **Hostile-input hardening (F12 and friends)** — YAML **array roots** are
  rejected everywhere a mapping is expected (`loadConfig` /
  `validateConfig` returns `['root']`, `config-write readRawConfig`, triage
  `readConfigFile`) so a `- foo` list never masquerades as a config object;
  `resolveProjectRoot` treats a non-string `path` input as "no explicit path"
  (no crash on `.trim()`); `verifyFinding` fails closed as `file_not_found` for
  null/non-object findings and non-string `file` (no ERR_INVALID_ARG_TYPE, and
  an empty '' resolves to the root so it is reported as not-found rather than
  line_out_of_range); `sortFindings`, `meta-review` dimension scan and final
  report all tolerate null list elements.
- **`normalizePath` no longer folds a leading `../..` traversal into a bare
  filename** — consecutive leading `..` segments are preserved (mirrors Python
  `os.path.normpath`), so `../../evil.ts` stays scoped OUT of a changed-only
  review inventory instead of leaking in as `evil.ts`.
- **NUL-mode git scope no longer corrupts whitespace filenames** — `git diff
  --name-only -z` emits exact names, so `parseChangedFiles` drops the `.trim()`
  in NUL mode; a name that legitimately starts/ends with a space survives.
  `runGit`/`resolveChangedFiles` also accept an optional `AbortSignal`.
- **Atomic writes clean up temp files on write failure too** — `writeTextAtomic`
  / `writeTextAtomicAsync` previously only cleaned the temp when the *rename*
  failed; a failing `writeFileSync`/`writeFile` now also removes the partial
  temp before propagating.
- **Config numeric bounds + backup accumulation bound** — `iterate_config`
  rejects absurd `max_rounds` (>100), `atomic.max_lines` (>10000) and
  `atomic.max_adjacent_methods` (>200) as a config-bomb guard; each successful
  demonstrated write prunes to the newest 5 `iterate.config.yaml.bak-*`
  snapshots so a long-lived project never collects an unbounded backup pile.
- **Live feed appends are serialized in-process** — the byte-cap trim
  (read+rewrite+append) is a read-modify-write; concurrent `tools/result`
  captures could interleave and one rewrite would drop the other's fresh line.
  Appends now chain on one module-level promise queue.
- **Transcript finding caps are enforced with newest-wins eviction** — per-thread
  findings cap at `MAX_FINDINGS_PER_THREAD` (100) and the global list at
  `MAX_FINDINGS_TOTAL` (2000), both dropping the OLDEST entries, matching the
  documented "newest wins" contract instead of the previous rebuild that could
  keep stale oldest findings. Decision-timeline payloads are deep-cloned on
  ingest so a caller mutating its own object can never alias into the manifest.
- **`ctx.jobs` reads are Proxy-safe** — the dsh plugin context can be a Proxy
  whose `jobs` getter throws when no registry is present; `runWithJob` now
  degrades to plain execution instead of crashing the tool call.
- **Named-file injection in the fixer prompt** — file paths interpolated into
  the built `iterate_fix` / `iterate_diff` instructions are now
  `JSON.stringify`-quoted instead of hard-quoted, so a path containing a quote
  or backslash can no longer break out of the instruction text.

### Fixed (UX parity)

- **Observatory `stoppedReason` badge now renders the stop reason** —
  `lib/parse.js normalizeTranscript` dropped `stoppedReason` on the floor, so a
  run that converged / hit the round cap / aborted showed a bare "已结束". It is
  now carried through to the client badge label (converged / max_rounds_reached
  / aborted_by_validation / aborted_by_config), matching the 3.5.4
  stopped-reason feature's intent.

## [3.5.4] - 2026-09-18

### Changed

- **Upgraded DSH runtime deps to `0.1.6-alpha.1`** — `@deepseek-ai/dsh-tools` /
  `@deepseek-ai/dsh-util-values` (deps) and `@deepseek-ai/dsh-jobs` /
  `@deepseek-ai/dsh-session` / `@deepseek-ai/dsh-agent` (devDeps) moved from
  `0.1.5-rc.2` to `0.1.6-alpha.1` (dsh-jobs peer requires dsh-agent, so the
  agent runtime is now a declared devDependency), with a clean reinstall.
  `dsh.compatibility.dshReleases` now declares `0.1.6-alpha.1: compatible`.
- **Adopted `0.1.6-alpha.1` `PreToolDecision.cancel` + `deny.info`** in the
  approval gate (`src/session-hooks.ts`) — a destructive iterate call whose
  caller already aborted before dispatch now resolves to the canonical
  `{kind:'cancel'}` (never prompting for consent or running `next()`'s allow on
  a dead request), and every policy denial now carries structured
  `ToolErrorInfo` (`name: iterate-approval-gate`, `code: APPROVAL_DENIED`, plus
  the human-readable `reason`) so durable projections can route it distinctly
  from a normal tool failure.
- **Schema-validation retry is now bounded (skill-prompt)** — the two `do…while`
  reviewer-retry loops (dry-run and normal modes) incremented a `retries`
  counter only while `< 2` but looped while `<= 2`, so the 3rd pass stayed true
  forever: a persistently schema-invalid reviewer output caused an INFINITE
  loop. Both loops now use an unconditional attempt counter and exit after 3
  attempts, logging a visible "still schema-invalid — round inconclusive" line
  (never reporting a broken round as a clean convergence).

### Added

- **`stoppedReason` in the observatory manifest** — `iterate_transcript
  capture` accepts an explicit `stoppedReason` (`converged` /
  `max_rounds_reached` / `aborted_by_validation` / `aborted_by_config`), and
  derives `converged` / `max_rounds_reached` when omitted; the builder/finish
  persist and rehydrate it; the client observatory badge now renders the reason
  (`已收敛（无新发现）` / `达到轮数上限` / `验证失败后回滚停止` /
  `验证命令不在白名单（配置需修复）`) instead of a bare "运行中" for dead runs.
- **Checkpoint/transcript consistency on validation abort** — the normal-mode
  final transcript no longer records `checkpoint: null` for an aborted run;
  since the checkpoint is intentionally left on disk for resumption (F5), the
  transcript now mirrors the on-disk checkpoint so the panel and the resume
  affordance agree.
- **Config-gap validation abort (UX-5)** — the normal-mode validator schema now
  carries `allowed` + `rejectReason` from `iterate_validate`. A command NOT in
  `validation.commands` (`allowed:false`) is a config gap, NOT broken code: the
  run aborts WITHOUT rolling back the round's fixes and reports
  `configErrors` + `aborted_by_config` so the user can fix the trust list.
  Real command failures still roll back via `iterate_rollback` as before.

### Fixed

- **Normal-mode round counter stuck at 1 in the client** (lib/parse.js) —
  `getCurrentRound` / `computeConvergenceProgress` used `report.rounds.length`,
  but normal-mode aggregates ship ONLY the live round (one element), so a run
  on round 3 displayed "Round 1". Both now use the highest per-round `round`
  number (correct for both normal single-round and dry-run cumulative reports),
  with array-length fallback for missing round fields.
- **Defense/experience concurrency + store semantics** — `captureTool` writers
  now declare `isConcurrencySafe` on the store mutation paths; the
  experience/defense stores apply field spreads AFTER the defaults/normalizers
  so hand-edited values cannot clobber invariants; adding an entry with an
  explicit `id` updates that entry (documentation contract "update a specific
  entry via add") while hitCount/timestamp/lastHitAt always stay store-owned;
  deterministic ids are derived for `iterate_defense_events newest-first`
  sorting and hand-edited malformed entries.
- **Meta-review changed-only coverage** mirrors the plan fallback — when
  `review.scope: changed-only` yields an empty diff, `meta-review`'s
  coverage-gate now falls back to a full review inventory exactly like the plan
  phase does (integration-tested against a real git repo, including a
  git-unavailable fallback).
- **Transcript nudge fallback preserves run identity** — a malformed persisted
  manifest no longer loses `mode`/`taskMode`/`goal`/`maxRounds`; a missing
  manifest still defaults to a fresh normal-mode run.
- **`iterate_triage` backup cap** — `pruneOldConfigBackups` keeps only the
  newest `MAX_TRIAGE_BACKUPS` config backups (documented behavior) instead of
  never removing the timestamps.
- **Prune sweeps** — `sweepExperienceBank` / `sweepDefenseEvents` keep the
  newest `MAX_EXPERIENCE_ENTRIES` / drop old defense events and recompute
  counts, wired into the inspect/execute/render paths.
- **Decision-log rewrite TOCTOU** — pruning the decision log now re-reads and
  compare-and-appends for any concurrent fresh entries, with a bounded retry
  (`MAX_LOG_REWRITE_RETRIES = 3`); a rewrite that races a new entry no longer
  silently drops it.

### Tests

- Added 34 tests: bounded schema-retry termination is prompt-level; parse round
  counter (single-round normal, gapped cumulative, missing-round fallback);
  transcript `stoppedReason` (explicit/derived/empty, rehydrate preservation,
  capture tool round-trips); session-hooks `cancel` (pre-dispatch abort
  short-circuits, live calls unaffected) + `deny.info` structure; meta-review
  changed-only coverage with a real git repo; defense/experience concurrency +
  deterministic ids + explicit-id update + forged metadata; triage backup cap;
  prune sweeps + decision-log rewrite; nudge identity fallback; context
  `skillDir` realpath resolution (environment-independent assertions). 610 tests
  total, typecheck + typecheck:client + build + build:client clean, full suite
  green.

## [3.5.3] - 2026-09-16

### Added

- **`iterate_defense_events` `clear` operation** — reset the persisted
  `.iterate/defense-events.json` stream so a fresh iteration does not carry
  stale defensive data (mirrors `iterate_quality_gate clear` /
  `clearQualityGate`). The store helper `clearDefenseEvents` reports `existed`
  and is idempotent; the tool returns the fresh empty counts and renders a
  clear-summary card.
- **Observatory client actions for the previously-unreachable reset ops** —
  F5 checkpoint now offers a danger-styled **清除断点** copy-to-command button
  (`iterate_checkpoint {operation:"clear"}`), F8 quality gate a **清除门禁**
  button (`iterate_quality_gate {operation:"clear"}`), and F10 defense events a
  **清除事件** button (`iterate_defense_events {operation:"clear"}`). Settings
  status guide (`buildRuntimeStatusGuide`) now documents all three reset ops
  alongside `iterate_prune`.

### Fixed

- **Transcript builder unbounded-array OOM** (src/transcript.ts) —
  `roundStart(1e9)` / `snapshotConvergence(1e9)` preallocated arrays of that
  size from model-authored JSON (a resumed/malformed round number); both are
  now clamped to `MAX_ROUNDS` (1000) so a single hostile value cannot OOM the
  host. `fix()`/`decision()` also reject NaN round numbers.
- **Transcript tool round/NaN guards** (src/tools/transcript.ts) —
  `captureRound`/`normalizeCheckpoint`/`normalizeFix` used `round <= 0` gates
  that NaN values (for which both comparisons are false) slipped through to
  collapse a malformed round into round 1. All now use `Number.isFinite`.
- **Transcript nudge/capture disk-failure handling** — `nudge` and `capture`
  awaited `persist(...)` unguarded, so a permission/disk-full failure rejected
  the whole tool call. Both now go through `persistChecked` and return the
  structured `{ok:false, error}` contract like every other write op; `nudge`
  also degrades to a fresh builder when a parsed-but-malformed manifest would
  make `rehydrateBuilder` throw.
- **Store-level normalization for hand-edited files** — `readDefenseEvents`
  now shape-normalizes every event (string timestamp / finite round / valid
  severity) so the list's `b.timestamp.localeCompare(...)` sort can never throw
  on a missing timestamp; `readExperienceBank` normalizes entries (arrays for
  `files`/`tags`, finite `hitCount`, valid severity, `totalHits` coerced) so the
  render's `.join(', ')` and the search spread can never throw; `readRegistry`
  now drops records lacking `id`/`finding` so `findFixRecord` /
  `recordsForFile` / `iterate_diff` can never crash or sum NaN.
- **Numeral hardening in summaries** — `computeStatus` /
  `summarizeFixRegistry` / the `iterate_diff` accumulation coerce registry
  counts so a hand-edited round missing `fixedCount`/`failedCount` stays finite
  instead of emitting NaN.
- **`iterate_config` write on a fresh project** (src/tools/config.ts) — a
  partial update like `{max_rounds: 5}` previously failed schema validation
  with a misleading "missing goal" because the merge base was `{}`. It now
  merges against the built-in defaults when no `iterate.config.yaml` exists, so
  the documented partial-update contract works out of the box (and materializes
  a complete, default-merged config file).
- **`validateCheckpoint` round cap** (src/tools/checkpoint.ts) — a save with
  `round > maxRounds` is rejected instead of persisting an inconsistent
  `Round X / Y` state; `readCheckpoint` also normalizes hand-edited numeric
  fields (string `maxRounds`, missing counts) and caps the persisted `findings`
  payload; `prune` no longer throws when `.iterate/fixes` or `.iterate` exists
  as a non-listable entry (`readdirSync` guarded); the quality gate now reports
  `pending` (not FAIL) for an empty review with nothing to gate, and
  `iterate_quality_gate`/`iterate_defense_events` list language falls back to
  `en` for a non-zh/en config `language`.

### Tests

- Added 23 tests: transcript round-cap OOM guard + NaN round handling; nudge
  malformed-manifest survival + structured persist failure; defense-store
  clear + normalized hand-edited streams + clear tool round-trips; experience
  store normalization/search guards; registry malformed-round normalization;
  checkpoint round(>max) rejection + hand-edited normalization + findings cap +
  NaN registry coercion; history count coercion; prune non-listable paths;
  quality-gate empty-review `pending`; config-write partial update on a fresh
  project. 576 tests total, typecheck + typecheck:client + build + build:client
  clean.

## [3.5.2] - 2026-09-13

### Changed

- **Upgraded DSH runtime deps to `0.1.5-rc.2`** — `@deepseek-ai/dsh-tools`,
  `@deepseek-ai/dsh-util-values` (deps) and `@deepseek-ai/dsh-jobs`,
  `@deepseek-ai/dsh-session` (devDeps) moved from `0.1.2-rc.1` to `0.1.5-rc.2`
  so the plugin aligns with the current harness release. Verified in a clean
  sandbox: typecheck against the rc.2 type declarations passes unchanged and
  the full test suite passes; the plugin does not reference the renamed
  `tool/ptc-dispatch-*` events. `dsh.compatibility.dshReleases` now declares
  `0.1.5-rc.2: compatible`.

### Fixed

- **`resolveProjectFile` symlink escape via nonexistent target** (fix.ts) —
  symlink containment only ran when the target file existed, so a fix creating
  a NEW file under a symlinked parent directory could write outside the
  project root. The containment check now walks up to the nearest existing
  ancestor (stopping at the harness-provided project root) and validates its
  real path.
- **Non-atomic restore in `iterate_rollback` and fix compensating-restore**
  (fix.ts) — rollback and the registry-write-failure rollback used raw
  `copyFileSync`, which could leave a truncated source file on crash. Both now
  restore via `writeTextAtomic`, matching the atomic-write guarantee used
  everywhere else.
- **`skillDir` arbitrary-path content injection** (context.ts) — the
  model-controlled `skillDir` argument was honored for ANY existing directory,
  letting e.g. `/etc` contents be injected wholesale into the review context.
  New exported helper `isAllowedSkillDir` only honors it when its real path
  (symlinks resolved) sits inside the project root or the plugin directory.
- **Decision-log structural validation** (decision-log.ts) —
  `readDecisionLogDetailed` now rejects parsed-but-malformed lines (non-object
  JSON or entries missing `timestamp`/`type`) as `invalidLines` instead of
  letting them flow into entries, where a missing `timestamp` previously made
  prune retention comparisons never fire (bad entries could never be pruned).

### Tests

- Added 12 tests: symlink-escape rejection (existing target, new-file parent),
  plain nonexistent in-project paths accepted, atomic registry-failure restore,
  decision-log structural validation (malformed shapes counted, legacy entries
  kept), and `isAllowedSkillDir` acceptance/rejection incl. symlinked dirs.

## [3.5.1] - 2026-09-12

### Added

- **`iterate_experience` `remove` operation** — delete a stale or incorrect
  entry by `id` so a corrupted experience never keeps resurfacing. The store
  helper `removeExperience` returns `{ removed }` and never mutates its input;
  the tool reports `ok:false` for an unknown id (nothing touched) or a missing
  `id` argument, and surfaces persist failures like the other write ops.
- **`iterate_quality_gate` `clear` operation** — `clearQualityGate` removes the
  persisted `.iterate/quality-gate.json` certificate so a stale FAIL gate can be
  reset before a fresh iteration. Reads after clearing fall back to the empty
  `pending` snapshot; fail-safe in tool render.
- **Live activity feed now classifies the v3.0 command-center tools**
  (`iterate_experience` / `iterate_quality_gate` / `iterate_defense_events`) —
  previously their activity never produced a live-feed entry; they now surface
  as `info` activities so the F1 activity stream tells the full story.

### Changed

- **`iterate_rollback` now mirrors the reversal into the persisted observatory
  transcript**: the removed dead code `markFixRolledBack` (only reachable in
  tests) is now wired end-to-end via a fail-safe
  `markFixRolledBackInTranscript` helper — rolling back a fix flags its
  `success:false` in `.iterate/transcript.json` so the client F4 fix/rollback
  panel no longer shows a rolled-back fix as "成功". Best-effort: a missing or
  corrupt transcript is ignored and never breaks the rollback flow.
- **`iterate_status` text render now includes the quality command-center
  summaries** it already returned as JSON: quality-gate status/score/verification
  pass-rate, experience-bank entry/hit totals, and defense-event type counts —
  a single status read reports the whole run state in text too.
- **DSH STORE compatibility widened to the 0.1.5 window**: `dsh.compatibility.
  dshReleases` now also declares `0.1.5-alpha.1`, `0.1.5-alpha.2`, and
  `0.1.5-rc.1` as `compatible` (verified in a disposable profile against the
  0.1.5-rc.1 npm packages; typecheck + full suite green). Build-time dependency
  pins stay at `0.1.2-rc.1` because a clean `npm install` of the 0.1.5 pins
  fails with ERESOLVE (peer `dsh-agent`), and the harness dedupes the
  `@deepseek-ai/dsh-*` packages at install time anyway.

### Tests

- 11 new unit tests covering `removeExperience` (remove/unknown-id/mutate-free),
  `clearQualityGate` (existing + missing certificate), the three new live
  classifier cases, `markFixRolledBackInTranscript` (toggle, missing file,
  corrupt manifest), and tool-level `remove`/`clear` end-to-end flows (persist +
  render).

## [3.5.0] - 2026-09-09

### Added

- **Shared atomic-write layer (`src/atomic-fs.ts`)**: `writeTextAtomic` /
  `writeJsonAtomic` / `writeTextAtomicAsync` — every write goes to a unique
  temp file (`.<name>.tmp-<pid>-<rand>`, same directory as the target) that is
  renamed into place, with a single self-cleanup. A crash mid-write can never
  again leave a truncated state file. Migrated onto it: `quality-gate.json`,
  `defense-events.json`, `experience.json`, `fix-registry.json`,
  `checkpoint.json`, the `decision-log.jsonl` rewrite in `iterate_prune`,
  `iterate.config.yaml`, the live activity-feed trim (`live.ts`), and
  `transcript.json` (async path).
- **`iterate_prune` temp-file sweep**: crashed atomic writes left orphan
  temp files behind forever. `inspectPrune` now reports `staleTemps`
  (recognized by `isPrunableTemp`: current `.<name>.tmp-<pid>-<rand>` plus the
  legacy `.tmp-<pid>-<rand>` / `<name>.tmp` conventions) and `executePrune`
  deletes them; dry-run render shows the count. Tool description and the
  README tool tables (EN + ZH) updated accordingly.
- **Silent audit-trail loss is now visible**: `iterate_decision_log` read
  returns `invalidLines` — corrupt JSONL lines were always skipped, but the
  count was invisible; `readDecisionLogDetailed` exposes it so callers can
  surface a degrading decision log instead of silently reading a shorter one.
- **Cancellation semantics for `iterate_validate`** (`canceled` field on
  `ValidationResult`): `runCommand` now observes the harness signal
  (`exec.signal`). An aborted validation kills the child and reports
  `canceled: true` (exit code 1, duration preserved) instead of the old
  misreported `timedOut: true`; the deadline path still reports `timedOut`
  and never conflates the two. Render shows a "Cancelled" warning line.
- **DSH presentation contract (`presentCall`)** — pending-call cards so the
  client shows what a running call will do before its result exists:
  `iterate_fix` renders a diff card (`+added/-removed · round N · file`,
  `force` marker, forbidden/protected veto reasons), `iterate_validate`
  renders a terminal card titled with the exact whitelisted command, and
  `iterate_config` renders a read/edit card. All presenters are pure
  (args-only, per DSH: no IO, no `cwd`), return `undefined` for malformed
  args, and are unit-tested.
- **DSH concurrency contract (`isConcurrencySafe`)** — per-args metadata on
  every tool: read-only shapes (`iterate_history`, `iterate_context`,
  `iterate_status`, `iterate_diff`, experience list/search/get,
  decision-log `read`, defense-events list/counts, transcript `read`,
  config read) join parallel dispatch groups; mutating shapes (fix, rollback,
  validate, prune, config write, experience `add`, decision-log `append`,
  defense-events `record`, transcript `capture`/`nudge`, quality-gate
  `compute`, triage `apply`) remain exclusive.

### Changed

- Store modules (`quality-store` / `defense-store` / `experience-store`)
  resolve `.iterate/` through the shared `iterateDir()` helper instead of
  hand-rolled path joins (one source of truth for the runtime directory).

### Verified

- Upstream harness review (2026-09-09): latest published `@deepseek-ai/dsh-*`
  on npm remains `0.1.2-rc.1` (the GitHub `v0.1.3-alpha.1` tag has no npm
  release); forward-compatibility was proven by installing the later
  `0.1.5-alpha.1` packages in a sandbox — `npm run typecheck` and the full
  test suite pass against them unchanged, and the release's plugin-visible
  breaking changes (removal of `ctx.agent`, typed Inbox, Session format v3)
  touch no API this plugin uses. Dependency pins therefore stay at
  `0.1.2-rc.1`.

### Tests

- 8 new tests (523 total): temp-file sweep (matcher table, dry-run report,
  execute deletes legacy + current conventions), `runCommand` cancellation
  semantics (caller-signal kill → `canceled` not `timedOut`; deadline →
  `timedOut` not `canceled`), atomic-write temp naming.

## [3.4.1] - 2026-09-07

### Fixed

- **Robustness batch (co-authored tree state)**: 
  - `git-scope.ts` `filterExistingFiles` derives the containment prefix from
    `path.sep` instead of a hardcoded `/` — Windows paths no longer leak outside
    the project root inventory.
  - `skill-prompt.ts` (injected workflow script) convergence guard: a round only
    counts as "converged" when the aggregate accepted it (schema-valid) AND it
    genuinely found zero NEW findings; a schema-invalid/failed round is now
    INCONCLUSIVE and fails the run instead of masquerading as a clean pass (both
    dry-run and normal loops). Also reads the full config with `iterate_config({})`.
  - `lib/parse.js` `countSessionImages` no longer double-counts an image whose
    reference node is already counted, and `extractTranscript` gained `seen`/`depth`
    guards so a cyclic session object can never recurse without bound.
  - `lib/parse.js` `filterTimelineEntries` guards `JSON.stringify` on cyclic/non-
    primitive timeline `data` (search degrades to `String()` instead of throwing);
    `computeSummaryFromFindings` / `severityStats` / `groupByDimension` /
    `buildRoundHistory` / `findingMatches` skip null / non-object elements instead
    of dereferencing them.
  - `lib/parse.js` `latestToolResultNode` now scans `message.tool_calls` for a
    matching tool's `result`/`response`/`message` before falling back to raw content —
    the F8/F9/F10 quality command-center scanners can read sessions whose tool
    results live on assistant tool-call objects (not `session.toolCalls`), fixing
    false-empty panels for that session shape.
  - `src/client/index.ts` command buttons: "批准架构修复" copies an
    `iterate_fix` instruction using the real `force:true` param (the previous
    `is_architectural` param does not exist on the tool), and "回滚检查点" now
    points to `iterate_history` + `iterate_rollback` instead of the nonexistent
    `iterate_checkpoint` rollback operation; removed a dead `buildFindingTrend`
    import and guarded the F7 timeline render against cyclic `data`.
- **DSH STORE contract alignment (AI-Scarlett/DSH-Store#504)**: the manifest and docs
  now satisfy the store's deterministic checks that CAN pass, so the automation can
  re-pin and re-classify instead of blocking on the previously shown reasons:
  - `dsh.compatibility.dshReleases` now declares precise `compatible` for
    `0.1.1-rc.1`, `0.1.2-alpha.4`, `0.1.2-alpha.5`, `0.1.2-rc.1`, and
    `0.1.3-alpha.1` — covering the store's current latest-three window
    (alpha.5 / rc.1 / 0.1.3-alpha.1) so the entry is not culled for compatibility
    coverage. `0.1.1-rc.1` is backed by real disposable-Profile evidence below;
    `0.1.3-alpha.1` is a source declaration (matches the current release window;
    the plugin uses no API changed by that release).
  - README permission disclosure (EN + ZH) fixed an inaccuracy: the plugin's own
    `iterate_validate` tool DOES execute the user's exact-match-whitelisted
    validation commands (`node:child_process`, timeout ≤600 s) and `iterate_review`
    runs `git diff --name-only -z` for changed-only scope. The disclosure now says
    exactly that instead of "shell is run by the host, not this plugin".
- **Disposable-Profile evidence recorded (real, dsh CLI `0.1.1-rc.1`, temp `$DSH_HOME`)**
  — used to satisfy the store's install/start/uninstall evidence request:
  - install: `dsh plugin --profile <p> add <this-repo>` → `+ iterate-plugin
    link:...` in ~449 ms (pnpm 11.23.0);
  - compose: `dsh --profile <p> --dump-config` emits `# == iterate-plugin` /
    `- id: iterate-plugin / name: iterate-plugin`;
  - uninstall: `dsh plugin --profile <p> remove iterate-plugin` → `- iterate-plugin
    link:...` in ~602 ms; the composed config afterwards has zero `iterate` refs.
  - full runtime boot was NOT exercised (no model provider in the disposable
    profile), so `dshOperations` start/rollback remain honestly `unknown`/`partial`.

### Tests

- 12 new cases from the robustness batch: `parse.test.ts` covers the image
  reference node-consumption fix (no double count via a shared ref object), the
  transcript `seen`/`depth` cycle guards, cyclic/non-primitive timeline `data`
  (no crash on search), null/non-object finding + round element tolerance, and
  the `message.tool_calls` variant surfacing for the quality-gate / defense-events
  scanners; `git-scope.test.ts` covers the `sep`-based containment prefix on the
  changed-file filter; `skill-prompt.test.ts` covers the convergence-vs-schema-invalid
  distinction and the plain `iterate_config({})` read. Full suite: **515 pass**.

### Notes

- The store's automation rechecks every eight hours from the new fixed Commit; the
  remaining deterministic gate failures (`runtime source contains the
  files/commands/credentials permission signal`, runtime deps requiring a separate
  supply-chain review) are INHERENT — this plugin genuinely reads/writes files,
  executes a bounded whitelist of commands, and depends on `@deepseek-ai/*` runtime
  packages. Per the DSH-Store contract those capabilities keep the entry
  `user-reviewed`/guarded (browsable with a manual GitHub-install path) rather than
  `source-verified` auto-approved; that is by design and can only change via the
  store's user-review flow, not by manifest edits.

## [3.4.0] - 2026-09-06

### Added

- **`iterate_checkpoint` `resume` operation**: loads an existing checkpoint, bumps `resumeCount`, and persists it back atomically — the observatory F5 panel's resume instruction now works instead of copying an operation the tool rejected (`unknown operation`). The skill's own resume flow (load + manual `resumeCount` bump) is unaffected.
- **`iterate_status` now surfaces the quality command center**: the output carries the persisted quality-gate snapshot, experience-bank summary, and defense-events summary (`qualityGate` / `experienceBank` / `defenseEvents`) — the fields the `IterationStatus` type always declared but never populated. Absent snapshots degrade to `null`, never fabricated.
- **Empty-dashboard launcher**: when no report exists yet, the convergence dashboard offers one-click copy buttons for `/iterate` (full loop) and `/iterate review-only` (dry-run), replacing the passive hint text.

### Fixed

- **Config write prototype-pollution guard**: `applyConfigUpdates` now refuses `__proto__` / `constructor` / `prototype` update keys (mirroring `mergeConfig`) — a model-supplied `{"__proto__": …}` JSON update previously plain-assigned onto the merged config object and changed its prototype.
- **Approval gate no longer bypassable via `iterate_config`**: `validateConfigUpdates` now rejects `updates.observatory.approval` fail-closed (edit the config file directly instead) and validates the `observatory` block's shape (`capture` boolean). The approval policy is the authoritative human-consent seam for destructive tools, so a model-driven flip to `allow` would have disabled the gate.
- **Defense-event counts can never NaN**: `readDefenseEvents` now normalizes persisted streams — `counts` is always recomputed from the events array (a hand-edited file with a missing/stale counts object previously produced `undefined++` → NaN on the next `record`), malformed event entries are dropped, and `addDefenseEvent` always recomputes counts.
- **Quality-gate read never crashes the render**: `readQualityGate` normalizes a hand-edited snapshot (missing `dimensions`, non-numeric fields) so the tool's `render` and the client never throw on `snapshot.dimensions.map`.
- **Review-report convergence is order-independent**: `buildReviewReport` now sorts rounds by round number and computes the last round from the highest reported number — an unsorted round set (parallel/resumed runs) previously read the last ARRAY element, reporting the wrong round's new-finding count and a wrong `converged` flag.
- **Full-scope inventory is Windows-safe**: `collectScopeFiles` derives relative paths via `path.relative` (separator-agnostic) instead of a `root + '/'` string prefix that failed on Windows and leaked absolute paths into the scope/coverage inventory.
- **Defense-event `record` line validation**: a negative `line` (which passes the integer argument schema) is now rejected with a structured error instead of being persisted.
- **Transcript fixes are bounded**: the manifest's `fixes` array is capped (newest 200 win), matching the builder's documented growth-bounding for long runs.
- **History render guard**: decision-log entries without a `round` no longer print `rundefined`.
- **F5 resume instruction title typo** fixed.

### Tests

- 20 new cases: config-write pollution guard + observatory approval fail-closed + shape validation; checkpoint `resume` round-trip (persist + double-resume + no-checkpoint error) and `iterate_status` quality snapshots (seed three store files, verify surfaced); defense-store read normalization (missing counts / malformed events, no NaN); quality-store read normalization (incl. per-dimension fields); transcript fixes cap; review-report unsorted-round convergence; full-scope root-level file.

### Notes

- **Upstream dsh check (2026-09-06)**: DeepSeek Harness released tag `dsh-v0.1.3-alpha.1` (2026-09-04). The corresponding npm packages (`@deepseek-ai/dsh-tools` / `dsh-jobs` / `dsh-session` / `dsh-util-values` / `dsh-client-connection`) are **not yet published** (highest published stays `0.1.2-rc.1`), so the dependency declarations are unchanged this release. Compatibility analysis: v0.1.3-alpha.1's breaking change (Session persistence → lifecycle-scoped `SessionHandle`, async `agentLoop.create()`, per-session lock) and Session-format v2 migration do **not** touch any API this plugin uses (the plugin only reads `exec.agent.session.header.cwd` and never calls `agentLoop.create()`/`Session.events`), and the release carries a known performance regression. Declaring `0.1.3-alpha.1` compatible in `dsh.compatibility.dshReleases` is deferred until the npm packages publish and the regression is addressed.
- `dist/` was rebuilt from source; the committed `dist/` had silently drifted from `src/` since 3.2.2 (dead `toolGate` export and the store write-failure surfacing were in `src/` but not the shipped bundle). The tarball now matches `src/` exactly.

## [3.3.1] - 2026-09-06

### Fixed

- **DSH STORE manifest compliance**: `package.json` `repository` now points at the canonical monorepo `jingzhao-l/iterate-skill` (with `directory: harness/iterate-plugin`) instead of the independent plugin repo, matching the store's catalog entry; `homepage`/`bugs` updated to match. Declared `dsh.compatibility.dshReleases` (`0.1.2-alpha.4` / `0.1.2-alpha.5` / `0.1.2-rc.1` = `compatible`) so DSH compatibility is explicitly stated. Documented runtime permissions (files / commands / credentials / network), pinned dependencies, the absence of install-time lifecycle scripts, and failure bounds in README (`🔐 权限、依赖与兼容性` section, EN + ZH) per the DSH-Store submission contract.

### Notes

- Metadata- and documentation-only release (no runtime code changed). Fixes the catalog-blocked / update-deferred findings from DSH-Store automation (AI-Scarlett/DSH-Store#504).

## [3.3.0] - 2026-09-06

### Added

- **Quality command center session scans** (`lib/parse.js`): `scanSessionForQualityGate` / `scanSessionForExperienceBank` / `scanSessionForDefenseEvents` deep-scan the in-memory session stream (reverse-chronological, proxy-safe, depth/circular guarded) for the latest `iterate_quality_gate` / `iterate_experience` / `iterate_defense_events` result and normalize it into a JSON-safe shape — `get`/`add` single `entry` collapses into the same list shape the F9 tab renders, and `record`/`counts` fold into the F10 counts+events stream
- **F8 Quality Gate tab now live**: renders the overall PASS/FAIL chip (score, verification pass rate, failed count), per-dimension convergence chips and score bars from the session-scanned snapshot; falls back to the copy-able query instruction only when the session has none
- **F9 Experience Bank tab now live**: renders session-scanned entries (dimension, pattern, hit count, description) with a client-side keyword filter over pattern/description/severity/tags, per-entry 采纳 (adopt) copy instruction when a `verifiedFix` exists, and a live count of in-session entries
- **F10 Defense Events tab now live**: renders type-count chips (前置校验失败 / 回滚 / 不变量违反 / 假设被证伪), the per-type filtered event stream with Round + location + defense narration, and the current filter
- **§8 指派修复 (assign) button** (findings triage): copies one `iterate_fix` instruction carrying every in-scope finding's `file`/`line`/`dimension`/`severity`/`summary` (`suggested_fix` when present); scope follows the batch toggle (`selectAll` = all findings, otherwise the visible filter set)
- **task_mode indicator wiring**: `iterate_transcript capture` accepts an explicit `taskMode` (`"code" | "iterate"`) and the `ReviewTranscriptBuilder` persists it into the manifest (deriving `iterate` for review-loop runs when not supplied, `null` otherwise); `rehydrateBuilder` preserves it across nudge writes; `iterate_status` reads the persisted transcript's `taskMode` (`readTranscriptTaskMode`) and reports it in the status output and render; the client chip (`iterate-chip-taskmode`) now has a real data source via `normalizeTranscript`'s `taskMode` passthrough

### Tests

- parse: 7 new cases — taskMode passthrough (code/iterate/absent/junk), latest-wins quality-gate scan (non-mutating), quality-gate/experience/defense null-on-absence, single-entry fold for `get`/`add`, and deep-find of nested result shapes
- checkpoint: 4 new cases — computeStatus taskMode passthrough/default-null, `readTranscriptTaskMode` missing/corrupt → null, reads `iterate`/`code` from a persisted transcript, and degrades unknown values to null
- transcript: 1 new case — serialize emits `taskMode` (explicit wins, mode-derived default, null when mode absent, invalid value ignored)

## [3.2.2] - 2026-09-06

### Fixed

- **No more silent persist failures**: `writeQualityGate`, `writeExperienceBank`, and `writeDefenseEvents` previously swallowed every I/O error and reported success even when nothing was written — the tools (`iterate_quality_gate compute`, `iterate_experience add`, `iterate_defense_events record`) now return `ok: false` with the failing path/message, matching the structured-result pattern used by `writeConfigFile`/`appendDecisionEntry`/checkpoint/prune
- **Removed dead `toolGate`**: the exported but unused tool-facing gate in `approval-gate.ts` contradicted the documented single-gate architecture (`tools/pre-execute` is the only approval seam; a tool-internal second gate would double-ask). The dead export and its tests were removed

### Tests

- Added 6 regression tests: three store-level write-failure tests (`.iterate` occupied by a plain file) and three tool-level tests proving each write operation surfaces the persistence error instead of `ok: true`

## [3.2.1] - 2026-09-05

### Fixed

- **Approval-gate fail-open fix**: the `tools/pre-execute` gate now degrades to `ask` (require consent) instead of `allow` when the gate itself throws — a hostile or malformed call (e.g. a NUL-byte project path that makes `resolve()` throw inside the gate) previously fell through `next()` and auto-approved destructive `iterate_fix` calls
- **Defensive reads**: `gateDecision` / `decideApproval` read `exec.name` and `exec.arguments` through guarded accessors so proxied or unreadable executions classify as `allow`/`ask` instead of throwing
- **NUL-byte path guard**: `resolveProjectRoot` refuses project roots containing NUL bytes instead of passing them to the filesystem
- **A11y**: the round-completion capsule is now announced to assistive tech (`role="status"` / `aria-live="polite"`)

### Security

- Removed a fail-open path for destructive iterate tool calls. `registerSessionHooks` now returns an explicit `ask` decision with reason `iterate approval gate unavailable — require consent` when the gate cannot run, rather than delegating to the next hook.

### Tests

- Added 6 regression tests covering the fail-open path (NUL-byte path → ask, unreadable/proxied executions, and the gate's waterfall behavior: `ask`/`deny` short-circuit without calling `next()`, `allow` delegates)

## [3.2.0] - 2026-09-05

### Added

- **Writable experience bank**: `iterate_experience` gains an `add` operation that persists a verified fix to `.iterate/experience.json` — re-adding the same `pattern`+`dimension` increments its hit count instead of duplicating it
- **Writable quality gate**: `iterate_quality_gate` gains a `compute` operation that recomputes a fresh certificate from the round's findings, validation results, `findingsByRound`, and `fixedByDimension`, then persists it to `.iterate/quality-gate.json`
- **Writable defense events**: `iterate_defense_events` gains a `record` operation that logs a new defense event to `.iterate/defense-events.json` and updates the by-type counts
- **Real convergence math**: `computeQualityGate` now derives per-dimension convergence rates from the per-round new-finding series (`findingsByRound`) instead of the tautological always-zero formula; exported `convergenceRateFor` helper
- **Bilingual defense labels**: defense event type labels follow the project `language` (en/zh), selectable per-call via the `language` parameter
- **Robustness**: `upsertExperience` is non-mutating, dedupes by pattern+dimension, stamps `timestamp` on new entries, and guards malformed totals; `addDefenseEvent`/`computeCounts` ignore unknown event types instead of crashing; `appendDecisionEntry` reports `count: 0` (not `-1`) and `iterate_decision_log` surfaces append failures via `success: false`
- **Tests**: new coverage for the quality store, experience store, defense store, and all three write operations (34 new tests)

### Changed

- Updated tool descriptions in the injected skill prompt to document the new write operations
- Updated version from 3.1.0 to 3.2.0

## [3.1.0] - 2026-09-04

### Added

- **Quality Gate View (§5)**: New `QualityGatePanel` UI component showing dimension convergence rates, verification pass rates, and overall PASS/FAIL status
- **Experience Bank (§6)**: New `ExperienceBankPanel` UI component for browsing/searching historical fixes and patterns with hit highlighting
- **Defense Events Stream (§7)**: New defense events tab in ObservatoryPanel showing precondition failures, rollbacks, invariant violations, and assumption falsifications
- **Native Command Buttons (§8)**: Added approve architectural fix, trigger new round, and rollback to checkpoint buttons in TriagePanel
- **task_mode Indicator (§10)**: Added task_mode indicator (code/iterate) in ConvergenceDashboard
- **3 new tools**:
  - `iterate_experience`: Query experience bank for historical fixes and patterns
  - `iterate_quality_gate`: Query quality gate status with dimension convergence rates
  - `iterate_defense_events`: Query defense events stream
- **3 new storage layers**:
  - `experience-store.ts`: Read/write experience bank to `.iterate/experience.json`
  - `quality-store.ts`: Read/write quality gate snapshot to `.iterate/quality-gate.json`
  - `defense-store.ts`: Read/write defense events to `.iterate/defense-events.json`
- **Extended types**: Added `QualityGateSnapshot`, `QualityGateDimension`, `ExperienceEntry`, `ExperienceBank`, `DefenseEvent`, `DefenseEventStream`, `DefenseEventType` types
- **Extended IterationStatus**: Added quality gate, experience bank, defense events, and task_mode fields

### Changed

- Updated tool count from 13 to 17 (14 original + 3 v3.1 quality command center tools)
- Updated ObservatoryPanel from 7 tabs to 10 tabs (added F8 Quality Gate, F9 Experience Bank, F10 Defense Events)
- Updated version from 2.12.3 to 3.1.0
- Updated README.md to reflect v3.1 features

### Fixed

- Fixed TypeScript type errors in client code
- Fixed type compatibility issues with `ObsFinding` and `Record<string, unknown>[]`

## [3.0.1] - 2026-09-03

- Previous release (skill-level sync)

## [3.0.0] - 2026-09-03

- Previous release (skill-level sync)

## [2.12.3] - Previous Release

- Initial stable release of v2 series
- 13 registered tools
- 7-tab ObservatoryPanel
- Defensive UI design with graceful degradation
- Build-free Web UI layer