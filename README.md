# FireOps AI｜工业消防闭环 Agent

[Open the simulated alarm](https://francischi-ark.github.io/fireops-ai-goai-2026/#/monitoring) · [English walkthrough](./README.en.md)

Find the **10:24 PACK** event. All five evidence checks are complete, but a person still needs to verify the alarm. This Chinese-language demo uses synthetic data and cannot control equipment.

FireOps AI 面向工厂、仓库、学校、医院和商业综合体的消防管理场景，把报警、应急处置、设施维保、防火巡查和战评放进一条可追溯的任务链。

## ITC 2027 · P15

[新版平台](https://francischi-ark.github.io/fireops-ai-goai-2026/itc/#/home) · [监测地图](https://francischi-ark.github.io/fireops-ai-goai-2026/#/monitoring) · [九步评委模式](https://francischi-ark.github.io/fireops-ai-goai-2026/itc/?judge=itc#/home)

从班次地图查看风险位置，沿着水压曲线和跨表证据比较排程，再看人工交接、数据验收、模型复算、成果复核和 SDG 指标。页面使用合成样例和预先计算的结果。所有演示操作都在浏览器内完成，不连接现场设备或团队数据库。

## GOAI 2026 原比赛版

[打开原比赛版](https://francischi-ark.github.io/fireops-ai-goai-2026/?legacy=1#/home)

公开版无需后端即可运行。点击右上角“评委模式”，可依次体验：

1. 真实火警：报警接入 → 人工核实 → 调派 → 到场反馈 → 对讲指挥 → 归档与战评。
2. 误报转维保：误报确认 → 故障工单 → 维保处理 → 设施部门验收。
3. 巡查整改：图片与口述 → 隐患草稿 → 人工派发 → 上传整改照片 → 巡查复查。

### 公网演示更新

完整演示保留 15 步、三条链路，本地回归实测约 1 分 18 秒（原约 1 分 53 秒，不含手动暂停）。页面按当前操作滚动；需要讲解时可随时暂停，填写内容和进度都会保留。未完成的操作不能跳过，退出后恢复原工作台。

不开评委模式也能手动走完火警流程：消控室在辅助研判页或应急处置台派巡查 → 右上角切换防火巡查人员并反馈 → 消控室确认火警、派发消防队和通知 ERT → ERT 签收 → 消防队签收、出动、到场、提交反馈 → 消控室复核设施并归档。切换角色会进入对应任务页；研判页和任务终端共用同一个事件，不会另起一个样例。先通知 ERT 或先派消防队均可。

公开版任务保存在当前页面的浏览器内存中，支持同一页面切换角色，不支持不同电脑协同或刷新后恢复任务。它不是已部署的业务后端。手动闭环回归见 `tests/manual-handoff.cjs`，完整演示及暂停回归见 `tests/judge-tour.cjs`。

签收、出动、到场、反馈和归档由实际按钮操作依次产生，不再在换页时预填完成状态。演示中的岗位确认均为合成场景自动操作，不代表真实审批，也不用于计算真实应急响应提效。此次更新仅涉及公网产品，已提交的参赛压缩包未替换。

复赛 Demo 环节为 1 分钟，完整演示超过这一时长，需提前安排截取范围或与陈述时间衔接，不应擅自超时。

## 数据与安全边界

- 页面中的企业、人员、点位、事件和指标均为合成演示数据。
- 真实企业 Excel、原始业务记录、账号、密钥、测试录音和 BIM 源文件未进入公开仓库。
- Agent 负责理解信息、检索证据、识别缺项和生成草稿；确认火情、派单、启动设备、验收和归档仍由授权人员决定。
- 系统不上控，不自动启动消防设备，也不自动拨打 119。

## 复赛材料

公开站提供可运行 Demo，以及页面内的周报和战评 Word 导出。PPT、PDF、77.17 秒演示视频、答辩稿和数据合规说明已在本地整理为经过白名单校验的提交包，由参赛者上传至赛事官方入口，不放入代码仓库。

## 本地查看

```bash
python3 -m http.server 4173
```

浏览器打开 `http://127.0.0.1:4173/#/home`。完整服务版另含 PostgreSQL 与 API 工作流；本仓库保留的是经过公开数据白名单筛选的静态评委版。

代码与合成数据以 [MIT](LICENSE) 发布；第三方库沿用各自许可证。
