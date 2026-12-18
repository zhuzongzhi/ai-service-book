# 配图

存放全书配图，源文件与导出图放在一起。

- 命名：`chNN-MM-<英文短名>.<drawio|svg|png>`，例如 `ch01-01-request-lifecycle.drawio`。
- 推荐同时保留可编辑源文件与导出的 PNG。
- 每章至少 1 张链路 / 时序图，优先用时序图、状态机、分层链路图。
- 配图由 ImageGen 生成，分两种手绘风：插画风（米白纸张 + 针管笔线条）和 Excalidraw 白板草图风（粗糙线条 + 淡色填充 + 手写体），均导出 PNG。

## 现有手绘配图

| 文件 | 章节 | 内容 |
| --- | --- | --- |
| `ch01-01-doc-pipeline.png` | 第 1 章 1.1 | 离线备书流水线：PDF → 解析 → 切块 → Embedding → 向量库（插画风） |
| `ch02-01-envelope-letter.png` | 第 2 章 2.1 | 请求的两层皮：网关看信封，模型读信纸（插画风） |
| `ch03-01-gen-states.png` | 第 3 章 3.7 | 流式响应状态图：生成中 → 已完成 / 已中断 / 已取消 / 出错（Excalidraw 风） |
| `ch04-01-multiturn-loop.png` | 第 4 章 4.2 | 多轮会话循环 + 会话存储（Excalidraw 风） |
| `ch05-01-gateway-hub.png` | 第 5 章 5.1 | AI 网关站岗，所有请求必经（插画风） |
| `ch05-02-precharge-settle.png` | 第 5 章 5.3 | 先预扣、后按 usage 多退少补（Excalidraw 风） |
| `ch06-01-memory-kitchen.png` | 第 6 章 6.4 | 显存预算：权重 / KV Cache / 临时工作区（插画风） |
| `ch07-01-library-rag.png` | 第 7 章 7.1 | 离线备书 + 管理员取片段（插画风） |
| `ch08-01-agent-loop.png` | 第 8 章 8.5 | Agent 循环：思考 → 调工具 → 结果回上下文（Excalidraw 风） |
| `ch09-01-retry-loop.png` | 第 9 章 9.2 | 重试决策：retryable → 次数 → 退避重试（Excalidraw 风） |
| `ch10-01-trust-boundaries.png` | 第 10 章 10.1 | 六个信任边界（插画风） |
| `ch11-01-quality-gate.png` | 第 11 章 11.7 | 质量门禁：离线评估 → 灰度 → 全量 / 回滚（Excalidraw 风） |
