# 第 3 章 响应报文：模型如何回话

> 状态：初稿 v3（图多字少·轻松版）｜大纲：[docs/outline.md](../../docs/outline.md)

## 本章导读

小王盯着屏幕等回答：两秒后字开始蹦。他以为这就是「模型回了一句话」，其实这份回话可能是憋一大坨送来的，也可能是一路滴滴答答送来的；更坑的是，HTTP 200 不代表说完了——可能只说了半句就断了。

本章拆三件事：**响应长啥样、怎么流回来、怎么才算真说完**。

## 3.1 响应长啥样：choices 三件套

```json
{
  "id": "chatcmpl_01J9Z3K7",
  "model": "chat-large",
  "choices": [{
    "index": 0,
    "message": {"role": "assistant", "content": "这份文档主要有三处改动：..."},
    "finish_reason": "stop"
  }],
  "usage": {"prompt_tokens": 1832, "completion_tokens": 126, "total_tokens": 1958}
}
```

```mermaid
flowchart LR
    RESP["一个响应"] --> CH["choices：它说了啥<br/>message/delta + finish_reason"]
    RESP --> US["usage：这顿吃了多少 Token"]
    RESP --> EX["id / model / 扩展字段<br/>排错对账的线索"]
```

三条提醒：`choices` 可能有多个（`n>1`），别只看第 0 个；同步用 `message`，流式用 `delta`；**HTTP 200 ≠ 生成成功**——内容可能被截断、被审核拦、或者压根是空的。

## 3.2 同步 vs 流式：等上齐 vs 边做边上

| 视角 | 同步（JSON） | 流式（SSE） |
| --- | --- | --- |
| 首字节 | 等全部生成完 | 首个增量就到（TTFT 短） |
| 体验 | 转圈圈后突然出现全文 | 字一个个蹦出来 |
| 出错 | 拿到完整错误体 | 可能收到一半突然断 |
| 解析 | 一个 JSON 完事 | 要处理空增量、`[DONE]`、拼接 |
| 适用 | 短结果、后台任务 | 聊天界面、长回答 |

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream

data: {"choices":[{"delta":{"role":"assistant","content":""}}]}
data: {"choices":[{"delta":{"content":"这份文档"}}]}
data: {"choices":[{"delta":{"content":"主要讲了三处改动"}}]}
data: {"choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":1832,"completion_tokens":126,"total_tokens":1958}}
data: [DONE]
```

实习生小张第一次解析流式的三个翻车点：把首块空 `content` 当正文渲染；忘了开 `stream_options.include_usage` 导致末尾没用量；断流时没看有没有 `[DONE]`，把半截回答当完整答案存了库。

## 3.3 分块 ≠ 流式

HTTP 的 `chunked` 是传输层在「分块寄快递」，里面可以装普通 JSON、NDJSON 或 SSE。别把「分块」当「模型在流式输出」。

```mermaid
flowchart LR
    NEED["要返回结果"] --> A["普通 JSON：全生成完再回<br/>简单，首字慢"]
    NEED --> B["SSE：边生成边发事件<br/>体验好，要处理断流"]
    NEED --> C["chunked / NDJSON：按块传<br/>每块内容含义自己定"]
```

两个坑：中间代理缓冲会让 SSE 变「憋大招」；HTTP 流式没有标准的断线续传，重连后要不要重生成得自己定。兜底思路：记录已收内容 + 标记完整性 + 失败可降级重试。

## 3.4 finish_reason：它到底说完了没

| finish_reason | 说人话 | 你该干嘛 |
| --- | --- | --- |
| `stop` | 正常收尾（或撞到 `stop` 刹车词） | 正常用；分段场景别当完结 |
| `length` | 撞到 `max_tokens` 被截了 | 调大上限、分段续写（防重复） |
| `tool_calls` | 不聊了，喊跑腿的干活 | 执行工具后把结果回传（第 8 章） |
| `content_filter` | 被内容审核拦了 | 看审核原因，别重试到天荒地老 |
| `null` / 无 | 还在生成，或者断了 | 流式里没等到结束事件就不算完 |

两个小坑：`stop` 也可能是 `stop` 参数触发的；`length` 时已输出内容不一定没用，但续写要小心重复。

## 3.5 usage 与 Token 计量

`usage` 就是这顿饭的账单：`prompt_tokens` 是菜量，`completion_tokens` 是吃掉的，`total_tokens` 是总账。流式调用里它常常只在最后一块出现，有些厂商还得手动开 `include_usage`；有些推理模型会多出 `reasoning_tokens` 之类的字段，命名各家不一。

**估算器用来控窗口，账单以实际 `usage` 为准**；对账方法放第 11 章。如果末尾没拿到 usage，又需要计费，就得靠日志里的估算或平台账单补。

## 3.6 TTFT 与生成速率：慢在哪一段

```text
请求发出 ──排队/预填充──▶ 首 token 到达 ──逐 token──▶ 最后一块
|<--------- TTFT --------->|<------ 生成阶段 ------>|

TTFT ≈ 网络 + 排队 + 预填充
生成速率 ≈ (completion_tokens - 1) / (总耗时 - TTFT)
```

三句诊断：

- **TTFT 长、吐字正常** → 排队久、prompt 太长、缓存没中；
- **TTFT 正常、总时长久** → 输出太长或模型吐字慢；
- **都正常但体感卡** → 代理缓冲、前端渲染、网络抖动。

## 3.7 部分返回与流中断：半句话算不算答案

```mermaid
stateDiagram-v2
    state "生成中" as Gen
    state "已完成" as Done
    state "已中断" as Cut
    state "已取消" as Cancel
    state "出错" as Err
    [*] --> Gen: 收到首个 delta
    Gen --> Done: 收到 finish_reason + [DONE]
    Gen --> Cut: 连接断开
    Gen --> Cancel: 用户取消 / 超时
    Gen --> Err: 错误事件 / 5xx
    Done --> [*]
    Cut --> [*]: 保留已收，标记不完整
    Cancel --> [*]
    Err --> [*]
```

四条处理原则：**没结束事件别当完整**（给话术「回答中途断了，要重试吗」）；**用户取消要发取消信号**，别让后端白算钱；**重试前想清幂等**（可能已计费、工具可能有副作用）；**记录已收内容 + finish_reason**，排查才有据。

## 异常路径速查

| 症状 | 先看 | 下一步 |
| --- | --- | --- |
| 200 但内容为空 | finish_reason、审核字段 | 查审核日志 / 调 prompt / 重试 |
| 回答只说一半 | finish_reason=length | 调大 `max_tokens` 或分段续写 |
| 前端半天不蹦字 | 代理缓冲、TTFT | 查中间件缓冲与排队耗时 |
| 流突然断掉 | 有没有 `[DONE]`、错误事件 | 标记不完整，走重连/重试 |
| 同样的请求计费不一致 | usage 来源、缓存命中 | 以实际 usage 对账，留完整请求 |

## 时效快照

> 核对日期：2026-12。再版前逐条复核。

- 流式 `usage` 常需显式开启（如 `stream_options.include_usage`），各厂支持度不同；
- 推理 Token、缓存命中 Token 等用量字段不断新增，命名和计费口径以厂商文档为准；
- Responses API 等新一代接口的事件模型与传统 SSE `data:` 行不同，但「事件 + 结束标记 + 用量」的思路一致。

## 小结与延伸

1. 响应核心三件套：`choices`（说了啥）、`finish_reason`（说完了没）、`usage`（花了多少）。
2. 同步是等上齐，流式是边做边上；流式解析要盯住首块空增量、末尾结束事件和 `[DONE]`。
3. 200 不等于成功，`finish_reason` 才决定你能不能放心用；半截回答要标记「不完整」。
4. TTFT 和生成速率要分开看，慢在哪一段决定找谁背锅。

下一章聊更上层的「姿势」：同一个模型，同步、多轮、异步、批量、缓存、路由，各适合什么活。

## 本章检查（写完后自检）

- [x] 响应 JSON + 流式 SSE 示例各 1 个
- [x] 状态图 1 张、流程图/表格若干
- [x] 异常路径 1 节 + 时效快照 1 节
- [x] 例子 + 轻松语气
