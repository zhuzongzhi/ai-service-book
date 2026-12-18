# 配图

存放全书配图，源文件与导出图放在一起。

- 命名：`chNN-MM-<英文短名>.<drawio|svg|png>`，例如 `ch01-01-request-lifecycle.drawio`。
- 推荐同时保留可编辑源文件与导出的 PNG。
- 每章至少 1 张链路 / 时序图，优先用时序图、状态机、分层链路图。
- 配图由 ImageGen 生成，分两种手绘风：插画风（米白纸张 + 针管笔线条）和 Excalidraw 白板草图风（粗糙线条 + 淡色填充 + 手写体），均导出 PNG。

## 插画风配图

| 文件 | 章节 | 内容 |
| --- | --- | --- |
| `ch01-01-doc-pipeline.png` | 第 1 章 1.1 | 离线备书流水线：PDF → 解析 → 切块 → Embedding → 向量库 |
| `ch02-01-envelope-letter.png` | 第 2 章 2.1 | 请求的两层皮：网关看信封，模型读信纸 |
| `ch03-04-reply-window.png` | 第 3 章 导读 | 模型回话窗口：choices / finish_reason / usage 三件套，HTTP 200 ≠ 说完了 |
| `ch04-04-model-restaurant.png` | 第 4 章 导读 | 模型餐厅六种点法：同步、多轮、异步、批量、缓存、路由 |
| `ch05-01-gateway-hub.png` | 第 5 章 5.1 | AI 网关站岗，所有请求必经 |
| `ch06-01-memory-kitchen.png` | 第 6 章 6.4 | 显存预算：权重 / KV Cache / 临时工作区 |
| `ch07-01-library-rag.png` | 第 7 章 7.1 | 离线备书 + 管理员取片段 |
| `ch08-03-tool-runner.png` | 第 8 章 导读 | 模型动嘴递纸条、跑腿小哥动手执行；MCP 与 Agent 循环 |
| `ch09-04-error-triage.png` | 第 9 章 导读 | AI 急诊分诊台：先分清是谁的错，再决定处理动作 |
| `ch10-01-trust-boundaries.png` | 第 10 章 10.1 | 六个信任边界 |
| `ch11-03-observability-pipeline.png` | 第 11 章 导读 | 每站装秒表和记录仪；usage 与平台账单逐条对账 |
| `ch12-03-road-signs.png` | 第 12 章 导读 | 路牌指南：新协议路标 + 稳定抽象地图 |

## Excalidraw 手绘风流程图

| 文件 | 章节 | 内容 |
| --- | --- | --- |
| `ch01-02-suspects.png` | 第 1 章 1.1 | 没等到好回答？按症状锁定嫌疑人 |
| `ch01-03-role-map.png` | 第 1 章 1.2 | 链路角色地图 |
| `ch01-04-two-layers.png` | 第 1 章 1.4 | 协议层 vs 内容层 |
| `ch02-02-context-trim.png` | 第 2 章 2.4 | 上下文超窗裁剪顺序 |
| `ch02-03-doc-feed.png` | 第 2 章 2.5 | 长文档两条路：直接塞 / RAG |
| `ch02-04-translator.png` | 第 2 章 2.6 | 兼容层翻译官 |
| `ch02-05-who-rejected.png` | 第 2 章 2.7 | 请求没成功，先看谁拒绝的 |
| `ch03-01-gen-states.png` | 第 3 章 3.7 | 流式响应状态：生成中 / 已完成 / 已中断 / 已取消 / 出错 |
| `ch03-02-response-anatomy.png` | 第 3 章 3.1 | 一个响应拆三块：choices / usage / id 等 |
| `ch03-03-transport-choices.png` | 第 3 章 3.3 | 三种返回方式：JSON / SSE / chunked |
| `ch04-01-multiturn-loop.png` | 第 4 章 4.2 | 多轮会话循环 + 会话存储 |
| `ch04-02-sync-call.png` | 第 4 章 4.1 | 同步单次调用 |
| `ch04-03-routing.png` | 第 4 章 4.6 | 路由分流 |
| `ch05-02-precharge-settle.png` | 第 5 章 5.3 | 先预扣、后按 usage 多退少补 |
| `ch05-03-auth-chain.png` | 第 5 章 5.2 | 鉴权三连问：令牌 → 租户 → 模型权限 |
| `ch05-04-route-rules.png` | 第 5 章 5.4 | 网关路由规则 |
| `ch05-05-protocol-adapter.png` | 第 5 章 5.5 | 协议适配与响应回译 |
| `ch06-02-request-lifecycle.png` | 第 6 章 6.1 | 请求的一生：排队 → 组批 → 预填充 → 解码 → 流式返回 |
| `ch06-03-replica-schedule.png` | 第 6 章 6.5 | 副本调度 |
| `ch07-02-retriever.png` | 第 7 章 7.3 | 检索链路：改写 → 过滤 → 双路召回 → 重排 |
| `ch08-01-agent-loop.png` | 第 8 章 8.5 | Agent 循环：思考 → 调工具 → 结果回上下文 |
| `ch08-02-mcp-roles.png` | 第 8 章 8.3 | MCP 三角色与能力 |
| `ch09-01-retry-loop.png` | 第 9 章 9.2 | 重试决策：retryable → 次数 → 退避重试 |
| `ch09-02-stream-recovery.png` | 第 9 章 9.6 | 流断了怎么办 |
| `ch09-03-error-mapping.png` | 第 9 章 9.8 | 错误映射：内部要全，用户要人话 |
| `ch10-02-injection-chain.png` | 第 10 章 10.2 | 提示注入五步事故链 |
| `ch10-03-defense-line.png` | 第 10 章 10.2 | 四道防线 |
| `ch10-04-moderation.png` | 第 10 章 10.4 | 内容安全闸门 |
| `ch11-01-quality-gate.png` | 第 11 章 11.7 | 质量门禁：离线评估 → 灰度 → 全量 / 回滚 |
| `ch11-02-reconciliation.png` | 第 11 章 11.4 | Token 对账流程 |
| `ch12-01-hybrid-routing.png` | 第 12 章 12.5 | 本地 / 云端 / 缓存分流 |
| `ch12-02-closing-map.png` | 第 12 章 12.7 | 全书链路全景 |
