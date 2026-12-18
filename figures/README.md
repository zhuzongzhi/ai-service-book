# 配图

存放全书配图，源文件与导出图放在一起。

- 命名：`chNN-MM-<英文短名>.<drawio|svg|png>`，例如 `ch01-01-request-lifecycle.drawio`。
- 推荐同时保留可编辑源文件与导出的 PNG。
- 每章至少 1 张链路 / 时序图，优先用时序图、状态机、分层链路图。
- 手绘风配图由 ImageGen 生成，米白纸张 + 针管笔线条，直接导出 PNG。

## 现有手绘配图

| 文件 | 章节 | 内容 |
| --- | --- | --- |
| `ch01-01-doc-pipeline.png` | 第 1 章 1.1 | 离线备书流水线：PDF → 解析 → 切块 → Embedding → 向量库 |
| `ch02-01-envelope-letter.png` | 第 2 章 2.1 | 请求的两层皮：网关看信封，模型读信纸 |
| `ch05-01-gateway-hub.png` | 第 5 章 5.1 | AI 网关站岗，所有请求必经 |
| `ch06-01-memory-kitchen.png` | 第 6 章 6.4 | 显存预算：权重 / KV Cache / 临时工作区 |
| `ch07-01-library-rag.png` | 第 7 章 7.1 | 离线备书 + 管理员取片段 |
| `ch10-01-trust-boundaries.png` | 第 10 章 10.1 | 六个信任边界 |
