# AI 服务通信与运行时链路

> 暂定名｜对标《图解 HTTP》的工程师小册子

不解释模型怎么学、怎么算；只解释模型服务怎么被调用、怎么和链路里的其他组件对话。

## 适合谁读

- 需要看懂 AI 链路方案框图的后端、测试、产品、架构同学
- 需要排查模型调用问题、评估链路设计与成本的人

## 文档导航

| 文档 | 内容 |
| --- | --- |
| [docs/positioning.md](docs/positioning.md) | 定位、读者、主线与边界 |
| [docs/redlines.md](docs/redlines.md) | 必须写 / 尽量不写的内容红线 |
| [docs/outline.md](docs/outline.md) | 12 章正式目录 |
| [docs/style-guide.md](docs/style-guide.md) | 类比、图例、时效标注与章节模板 |
| [docs/glossary.md](docs/glossary.md) | 全书统一术语表 |

## 工作区结构

```text
docs/      定位、红线、目录、写作规范、术语表
chapters/  12 章章节文件夹，各含 draft.md 草稿
drafts/    散稿与试写片段
figures/   架构图、时序图等配图源文件与导出图
notes/     资料索引、案例、待核实清单
```

## 当前状态

- 定位、红线清单与 12 章正式目录已完成
- 第 1–12 章初稿 v3 已全部完成（图多字少·轻松版，约 5 万字符、6 张 Mermaid 时序图 + 44 张手绘配图，每章至少 1 张插画漫画），待审阅与校对
