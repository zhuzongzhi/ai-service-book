# 第 2 章 请求报文：一次模型调用带上了什么

> 状态：初稿 v3（图多字少·轻松版）｜大纲：[docs/outline.md](../../docs/outline.md)

## 本章导读

小王按下回车的那一刻，应用服务寄出一份双层快递：外面是快递单（HTTP 请求行、请求头），里面是信纸（JSON 请求体）。

门卫和分拣员（网关）翻的是快递单，但**模型只读信纸**。本章就干一件事：把信纸摊开，看看 `messages` 和参数们到底写了啥。

> 边界提醒：只聊「请求怎么表达」，不聊模型内部怎么消化。

## 2.1 一份请求的两层皮

一份 OpenAI 风格的请求长这样（有删减）：

```http
POST /v1/chat/completions HTTP/1.1
Host: ai-gateway.internal.example.com
Authorization: Bearer <ACCESS_TOKEN>
Content-Type: application/json
Accept: text/event-stream

{
  "model": "chat-large",
  "messages": [
    {"role": "system", "content": "你是企业知识助手，只根据资料回答并标注引用。"},
    {"role": "user", "content": "[片段1] 第3章计费改为按 Token……\n[片段2] 第8章新增审批……"},
    {"role": "user", "content": "帮我总结这份文档的核心改动。"}
  ],
  "stream": true,
  "max_tokens": 800,
  "temperature": 0.2
}
```

![请求的两层皮：网关翻信封，模型读信纸](../../figures/ch02-01-envelope-letter.png)

所以自定义请求头里塞业务数据等于往快递单背面写小情书——模型收不到，仓库还可能记进日志。

## 2.2 messages：一份有序的群聊记录

`messages` 就是一份按时间排好的聊天记录，每条带个角色。把它想成一个剧组群聊：

| 角色 | 谁在写 | 一句话人设 | 坑 |
| --- | --- | --- | --- |
| `system` | 应用方 | 老板立的规矩：你是谁、怎么说话 | 不是安全边界，别放密钥 |
| `user` | 用户或应用代填 | 客户提需求，有时夹带资料 | 外部资料要加分隔和来源 |
| `assistant` | 模型（历史回复） | 实习生之前的答复，回放别改坏 | 别手工改结构 |
| `tool` | 应用 / 工具执行器 | 跑腿小哥带回的结果 | 必须和 `tool_call_id` 对上 |
| `developer` | 应用方 | 部分厂商的「开发者指令」 | 支持情况看时效快照 |

一段带工具调用的对话：

```json
{
  "messages": [
    {"role": "system", "content": "你是订单助手，回答简洁。"},
    {"role": "user", "content": "上周买的鞋想退货。"},
    {"role": "assistant", "content": null, "tool_calls": [
      {"id": "call_1", "type": "function",
       "function": {"name": "query_order", "arguments": "{\"order_id\":\"SO20261212001\"}"}}
    ]},
    {"role": "tool", "tool_call_id": "call_1", "content": "{\"status\":\"已签收\",\"returnable\":true}"}
  ]
}
```

三句保命口诀：

1. **角色是协议语义，不是权限边界。** 写着 `system` 不代表防弹，防注入靠系统设计（第 10 章）。
2. **`tool` 必须紧跟触发它的 `tool_calls`。** 乱序轻则变笨，重则 400。
3. **`content` 不一定是字符串。** 多模态时是内容块数组（2.5 节）；发起工具调用时可以为空。

## 2.3 行为参数：调的是「脾气」

| 参数 | 管什么 | 举个栗子 | 坑点 |
| --- | --- | --- | --- |
| `max_tokens` / `max_completion_tokens` | 输出最长多少 | 总结设 800，防它写论文 | 太小会 `finish_reason=length`；命名各厂不同 |
| `temperature` | 说话多放飞 | 抽字段 0.1，头脑风暴 0.8 | 一般和 `top_p` 二选一调 |
| `stop` | 遇到指定文字刹车 | 分段输出时用 | 刹车原因也显示 `stop`，别当正常完结 |
| `stream` / `stream_options` | 流式及附加项 | `include_usage` 把用量带回来 | 中间代理别缓冲；各厂支持不一 |
| `response_format` | 要求返回 JSON / Schema | 下游要解析结构化结果 | 支持度因厂商而异 |
| `tools` / `tool_choice` | 能喊哪些跑腿的 | Agent、工具调用 | 工具定义也算输入 Token |

三句心法：**参数不是越多越好**（线上 80% 的幺蛾子是 `max_tokens` 太小、`temperature` 太高、历史拼重复）；**参数要随请求留档**（缓存键、评估记录、Bug 复现都要带）；**同名不保证同义**（有的厂商输出上限含推理 Token，有的不含）。

## 2.4 上下文窗口：一张有限预算表

```text
上下文窗口（128K，示意）
├── 固定开销：系统提示 + 工具定义    约 1.5K
├── 动态内容：历史消息               约 6K
│            检索片段 Top-5          约 6K
│            本轮用户输入            约 0.2K
├── 输出预留：max_tokens             约 0.8K
└── 安全余量                         剩余
```

塞不下怎么办？按「先扔不心疼的」顺序来：

![上下文超窗了？按「先扔不心疼的」顺序裁](../../figures/ch02-02-context-trim.png)

四个拼装习惯：**固定前缀放前面**（系统提示 + 工具定义），动态内容放后面，好命中文提示缓存；**输出留额度**（输入 + `max_tokens` 超窗会被拒或截断）；**估算要保守**（不同分词器数同一段中文能差不少）；**超窗常见 400（如 `context_length_exceeded`）**——更阴险的是网关偷偷截掉尾部片段，请求成功但答案缺斤少两。

## 2.5 多模态：图片、文件怎么装进信纸

内容不止文本时，`content` 从字符串变成内容块数组：

```json
{
  "role": "user",
  "content": [
    {"type": "text", "text": "总结这张图里的审批节点。"},
    {"type": "image_url", "image_url": {"url": "https://files.example.com/flow.png", "detail": "high"}}
  ]
}
```

| 传图方式 | 长相 | 好处 | 代价 |
| --- | --- | --- | --- |
| URL 引用 | `url = https://...` | 请求体小 | 服务得能访问；防 SSRF；链接会过期 |
| Base64 内嵌 | `data:image/png;base64,...` | 自包含 | 体积胖三成；撞网关大小限制、日志脱敏、内存 |
| 文件 ID | 先上传换 `file_id` | 可复用、服务端托管 | 厂商专有，换供应商要搬家 |

「总结这份文档」有两条路：

![200 页文档怎么喂？短文档直接塞，长文档走 RAG](../../figures/ch02-03-doc-feed.png)

## 2.6 各家口音与翻译官

OpenAI 风格是行业普通话，但各家口音不同：

| 维度 | OpenAI 风格 | 通义 / 文心 | 自研推理网关 |
| --- | --- | --- | --- |
| 接口 | `/v1/chat/completions` | 兼容模式 + 原生模式 | 多数兼容 OpenAI |
| 鉴权 | `Authorization: Bearer` | 平台 Key / 凭证换访问令牌 | 自建或内网信任 |
| 消息 | `messages` 数组 | 兼容同款；原生字段不同，system 常被拆开 | 看网关实现 |
| 流式 | SSE，增量在 `delta` | 原生开关、事件格式不同 | 看实现 |

于是链路里常驻一位翻译官——兼容层：

![兼容层这个翻译官：请求翻过去，响应译回来](../../figures/ch02-04-translator.png)

它干三件事：**统一入口协议、请求翻译、响应回译**。三个提醒：只适配通用字段会丢掉厂商独门能力（规范字段 + 扩展字段 + 能力声明）；默认值、Token 口径、`finish_reason` 枚举、工具调用增量格式都可能不同（契约测试兜底）；翻译前后报文（脱敏）要能查到，不然分不清是业务拼错还是翻译官翻错。

## 2.7 翻车现场

非报错型翻车：

| 现象 | 常见元凶 | 处理 |
| --- | --- | --- |
| 答非所问 | 系统提示和用户指令打架；片段没边界 | 明确分工、片段编号加分隔 |
| 图片不认 | URL 不可达、base64 超限 | 查白名单和尺寸，压缩图片 |
| 回答截断 | `max_tokens` 太小 | 调大或分段，看 `finish_reason` |
| 结果抖动 | 温度高、模型别名漂移、上下文变了 | 固定版本和参数，记录完整请求 |

报错型翻车，先看是谁拒绝的：

![请求没成功，先看是谁拒绝的](../../figures/ch02-05-who-rejected.png)

## 时效快照

> 核对日期：2026-12。请求侧字段变化最快，再版前逐条核对。

- 输出上限有 `max_tokens`、`max_completion_tokens` 等命名，推理 Token 是否计入因厂商而异；
- 部分厂商新增 `developer` 角色、独立文件上传接口（`file_id`）、JSON Schema 结构化输出；
- 新一代接口（Responses API 风格）用 `input` 取代 `messages`，与 Chat Completions 并存。

## 小结与延伸

1. 模型请求 = HTTP 信封 + JSON 信纸；信封管身份和传输，信纸决定模型看到啥。
2. `messages` 是有序剧组：`system` 立规矩、`user` 提需求、`assistant` 存历史、`tool` 回结果；角色不是安全边界。
3. 参数管的是外在脾气，且要随请求留档；同名不保证同义。
4. 上下文是预算：固定前缀靠前、输出留额度、超窗先裁低价值内容。
5. 长文档「直接塞」还是「走 RAG」是两条不同的路；厂商差异靠兼容层 + 契约测试兜底。

下一章翻到快递的另一面——**响应报文**，看看 `choices`、`finish_reason`、`usage` 和流式事件怎么把一次生成交代清楚。

## 本章检查（写完后自检）

- [x] 请求报文示例 1 个（2.1）
- [x] 流程图 4 张、对比表若干
- [x] 异常路径 1 节 + 时效快照 1 节
- [x] 故事化例子 + 轻松语气 + 信息密度在线
