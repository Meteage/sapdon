# 更新日志

本文件记录**下游项目可感的变化**：新增能力、行为变化、升级时要动的地方。

- 接口语义（参数 / 默认值 / 抛错条件 / 调用时机）看源码 JSDoc 与 `doc/user/**`；
- 引擎与框架的坑（症状 / 原因 / 规避 / 出处）看 `doc/dev/known-pitfalls.md`；
- 2024–2025 的逐条开发沿革看 [log.md](./log.md)（另一种更老的流水口径，**不再往下续写**）。

---

## 4.0.0

> 迁移步骤见 [doc/user/migrate-v4.md](./doc/user/migrate-v4.md)。

### 破坏性变更：UI 拆到 `@sapdon/ui`

- `@sapdon/core` **不再导出 UI**。`Label` / `Panel` / `Image` / `Button` / `Grid` / `SapdonFormUI` /
  `SapdonGuideBook` / `ContainerUISystem` / `HudUISystem` / `FormButtonGrid` / `UiAPI` 等一律改从
  `@sapdon/ui` 导入。
  迁移：把 `import { ..., Label, Panel } from '@sapdon/core'` 拆成
  `import { ... } from '@sapdon/core'` + `import { Label, Panel } from '@sapdon/ui'`。
- 新增独立发布包：`@sapdon/utils`、`@sapdon/ui`、`@sapdon/core`、`@sapdon/runtime`。
  `sapdon` 包继续提供 CLI 与 `sapdon lib`；`sapdon lib` 现在同步 5 个包。
- `@sapdon/core` 的运行时 bundle 不再内联 UI 与 utils：安装后 core/ui 共享
  `node_modules/@sapdon/{utils,ui}` 的同一份注册表与序列化状态。

### 破坏性变更：构建协议化

- `registry.submit()` / `GRegistry.submit()` 现在提交 `sapdon-build/1` 的 `BuildPacket`：
  core 在子进程里解析出最终文件（贴图图集、自定义组件脚本、注册索引），CLI 只负责落盘。
  两个入口合并为同一管线。
- 协议版本不匹配会直接报错：项目里的 `@sapdon/core` 与 `sapdon` CLI 必须同一版本。

### 可扩展性

- 新增 `addPacketResolver(fn, { priority, id })` 解析器管线：第三方包可以在 core 之前认领自己的注册项、追加文件；`@sapdon/core` 以 -100 兜底；同 `id` 二次登记会替换旧实现。`setBuildPacketBuilder` 已废弃（调用会打警告）。
- 新增 `addPacketValidator(fn, { id })` 与内置 `validateBuildPacket()`：root/path/name/format/json data 非法直接失败，重复文件给 warning；子进程提交前与 CLI 落盘前各校验一次。
- `BuildPacket` 扩展：`files` 支持 `json` / `text` / `base64` 与自定义 `ext`；`sources.overwrite`；`indexBlocks[]`（可合并多个标记块文件）。
- 仓库根 `packages.json` 成为包清单的单一事实来源：构建 bundle/d.ts、`prod/*/package.json`、`sapdon lib`、发布脚本都读它；`tests/packages-manifest.test.mjs` 防止漂移。
- `@sapdon/cli` 增加编程式导出：`writeBuildPacket` / `writeLib` / `planLibCopies` / `packProject`。
- 协议规范独立成文：[`doc/dev/build-protocol.md`](./doc/dev/build-protocol.md)。

### 其他

- `AddonManifest*` 类移到 `@sapdon/utils`（`@sapdon/core` 仍 re-export，兼容）。
- 脚本打包的外部化规则改为 `@sapdon/`、`@minecraft/` 前缀。

---

## 3.8.0

### 新增：多方块结构（`@sapdon/runtime`）

- `Multiblocks.define` / `Is`：图案（`aisles` + `where` + `anchor`），自动试 4 个朝向（可选镜像），可从任意一格反推锚点。
- `Multiblocks.on` + 8 种触发器：`interact`、`useItem`、`place`、`redstone`、`itemInside`、`explosion`（可不绑定结构）、`projectile`、`lightning`；其余时机用 `check` / `find` / `findAll` 手动触发。
- 成形结构：`formed` 生命周期（`onTick` / `onBreak` / `onLoad` / `intact`），存进世界动态属性，被破坏自动解体，只在区块加载时 tick。
- `preview`（粒子投影缺的方块）、`build`（按图案摆出结构）、`describe` / `bill`。
- 示例：`examples/multiblock_showcase`（每种触发方式一个结构，`/scriptevent mbshow:list`）。文档：`doc/user/api/multiblock.md`。

### 修复：1.20 有序配方在真机上不加载（`@sapdon/core`）

- `RecipeAPI.registerShaped` / `registerSimpleShaped` 产出 format_version `1.20`，以前**从不写 `unlock`**，引擎拒绝加载（`1.20+ Recipes require unlock data`）。
  现在 format_version ≥ 1.20 的有序 / 无序配方没有 `unlock` 时，产物里写入 `{ "context": "AlwaysUnlocked" }`；显式设置的原样保留。
- 新增 `recipe.unlock(…)`：`{ context }` 单个对象或 `[{ item } | { tag }]` 数组，形状不对时抛错。
- 产物变化：用 `RecipeAPI` 生成有序配方的项目，每个配方 JSON 多出 `unlock` 一项（之前这些配方本来就加载不了）。

### 同一世界里可以同时启用多个 sapdon 包（`@sapdon/runtime`）

- **`registerBuiltinComponents()` 的六个 `sapdon:*` 组件全部改走兜底通道**（以前只有 `sapdon:block_with_entity`，另外五个直接注册）。两处行为变化：
  - 项目自己注册了其中任何一个 id → 项目实现生效、内置跳过 + 一条 warn（以前启动时因重复注册抛错）；
  - `registerBuiltinComponents()` 调两次 → 幂等（以前同样抛错）。
- **跨包撞 id 不再报错**：自定义组件注册表是世界级的，每个 sapdon 包都会注册同样的内置 id。内置组件已被同一世界里的其他包注册时，沿用那一份实现、打一条 warn，新增诊断 `sharedFallbackComponents()`。项目自己的组件被其他包抢先注册时 → `console.error` 并计为失败（本包实现不会生效）。
- **一项注册失败不再中断其余组件**：每个组件单独提交，全部提交完之后统一抛出（一项 → 引擎原错误对象；多项 → 一条汇总错误）。以前第一项失败后，同一回调里排在后面的组件都不会注册。
- 升级不需要改代码。

### `build.config` 可以声明对另一个行为包的依赖（CLI）

- `buildOptions.dependencies` 的一项现在可以写成 `{ "uuid": "<header uuid>", "version": "1.2.0" }`，写进行为包 manifest 时 `version` 规范成数组。脚本模块依赖（`module_name`）原样写入，产物不变。
- ⚠️ **新增校验**：`dependencies` 里有不合法项（两种写法都有 / 都没有、uuid 非法、版本不是三段整数、依赖自身、重复 uuid）时**构建失败**，报错带下标。以前这些项会原样写进 manifest。
- manifest 只在首次构建时生成；之后配置里新增的依赖不会自动写入，构建时会列出缺的项并提示删除 `dev/<proj>_BP/manifest.json` 重建。

### 构建期提交前钩子（`@sapdon/core`）

- 新增 `registry.beforeSubmit(hook)` / `GRegistry.beforeSubmit(hook)`（同一张表）：`submit()` 序列化之前按登记顺序调用，钩子可以直接改已注册的实例（例如给物品补 `minecraft:tags`），也可以 `GRegistry.register()` 追加文件。钩子抛错 = 构建失败。
- 新导出类型 `BeforeSubmitHook`、`RegistryEntry`（`src/core/index.js` 对 `registry.js` 改为 `export *`）。

### 新增：UI 设计器支持容器屏槽位编辑（`tools/designer`）

- 新增 **Slot 控件**（只在容器屏出现）：槽号 / `kind`（input / output / display）/ `cellSize` / 底图。画布上渲染成虚线格 + 槽号；锚点默认 `top_left`，因为 `pos` 是面板内左上像素坐标。
- 容器屏代码生成从"占位注释"变成真实链路：`new ContainerUISystem(...).setPanel({ size }).addSlot({ slot, pos, kind?, cellSize?, background? })`，`pos` 取元素 `offset`；普通元素仍走 `addControl`。`grid_position` 与格位基座的换算仍由框架 `containerLayout.ts` 负责。
- 新增 5 条诊断：`slot-outside-container`、`slot-number-invalid`、`slot-duplicate`、`slot-pos-missing`、`slot-anchor-not-top-left`。
- 控件箱按屏幕类型过滤，非容器屏拖入 Slot 会被拦下并提示。
- 新增 `tests/designer-container.test.mjs`（11 条）。

### 新增：设计器对象树折叠与一批交互修复（`tools/designer`）

- 对象树：容器行 ▼/▶ 折叠（折叠状态存 localStorage）、全收 / 全展；**只在选中变化时**展开祖先链。
- 控件箱：组合件（`FormButtonGrid` / `FormButton` / `PagePanelManage`）只在 form 屏出现。
- 门控模拟：切工程重置模拟值；「值」面板编辑时保持展开与焦点；`#form_text` 提供 tag 下拉；按引擎字符串减法（包含）语义求值。
- 屏幕类型切换时载入对应示例（form → 手册、容器 → 发电机、hud → 空白），当前工程有内容时先确认。
- 页面管理器：固定根层；页面板 / 容器下拉只列容器并排除自身、祖先、子项与重复；新增 `not-root` / `self` / `duplicate` / `not-container` 诊断与生成、预览守卫。
- JSON 预览：`StackPanel.orientation` 改用 `setOrientation`（`addProp` 会被序列化覆盖）。

### 新增：设计器内置示例「液体燃料发电机」（容器屏）

- 按游戏内截图搭的容器屏示例：标题、左侧液位柱（底 + 液面）、燃料槽 36 / 输出槽 37、物品栏标签；画布 176×166（原版容器规格）。
- 槽号从 36 起，避开原版背包的 0–35；下半部分背包由 `ContainerUISystem` 自动挂原版 `inventory_panel`，示例里不画。

### 修复：设计器离屏渲染与服务边界（`tools/designer`）

- 离屏渲染：Python 的输出改为按 UTF-8 捕获再转发，Windows 控制台不再把中文显示成乱码（`PYTHONIOENCODING` / `PYTHONUTF8`）。
- `--zoom 0` 不再被当成"未传"（`||` 改 `??`）；`--page` 超出页数时给出提示，而不是静默取消门控、把所有页叠在一起。
- 服务端：支持 `--port` / `-p`；Windows 上静态路径越界判断改为大小写不敏感；非法百分号编码返回 400（以前 500）。
- `loadProject` 容忍 UTF-8 BOM，`rasterize` 改走 `loadProject`：Windows 记事本 / PowerShell 导出的 `.sui.json` 不再报 `JSON 解析失败`。

### 修复：模板的自定义组件注册时机（`src/templates`）

- 生成的注册索引从 `world.beforeEvents.worldInitialize` 改为 `system.beforeEvents.startup`：前者时机过晚，方块 JSON 里写了自定义组件会报
  `this component was found in the input, but is not present in the Schema`。
- js 模板 `build.config`：`@minecraft/server` 1.17.0 → 2.0.0，新增 `@minecraft/server-ui` 2.0.0；ts 模板 `@minecraft/server` 1.18.0-beta → 2.0.0。

### 示例：五子棋改为 2×2 多方块 + 交叉点落子（`examples/gomoku`）

- 落子从"16×16 格子中心"改为**交叉点**（16 格 ⇒ 17 条格线 ⇒ 17×17 = 289 个点），胜负判定与 `test/win.test.mjs` 同步。
- 新增手持「五子棋棋盘」道具摆放 **2×2 多方块**：`nw` / `ne` / `sw` / `se` 四个自定义几何方块（逐面 UV，象限贴图拼接无缝），槽位点击走方块自定义组件的 `onPlayerInteract`（普通方块空手右键不会触发 `playerInteractWithBlock`）。
- 棋子以实体同步到棋盘（小立方体 + 方块质感贴图），落子即生成、重开清场、**拆任意一块象限则整盘一起拆并销毁棋子**。
- 表单 UI 重排：标题条（状态文字 + 关闭 + 重开）+ 棋盘，按钮不再压棋盘；尺寸按 GUI 缩放收敛到 168×186，避免被窗口裁掉。
- 棋盘贴图重画：16 格、格线正好落在四分块中线上、含天元与四星位；整体提亮。
- `build.config` 的 `versionType` 切到 `beta`（预览版调试）。
- ⚠️ **示例行为变化**：旧存档里按格子落子的位置与现在 17×17 交叉点不兼容，需重开或重摆棋盘。

### 新增：`SapdonCustomUI` —— 用 TS 写自己的 JSON UI 文件（`@sapdon/ui`）

- 新增 `SapdonCustomUI extends UISystem`：`super('ns:nm')` → 文件 `ui/ns_nm.json`、`namespace: ns_nm`，并自动登记进 `_ui_defs.json`（与 `SapdonFormUI` 同一套命名约定）。
- `ref(el | id)` 生成 `<ns_nm>.<id>` 引用串；`addElement` / `addElements` 链式；`getSystem()` 返回自身。
- `createRoot({ id?, children? })`：建带 `$panel_id` + `#title_text` 前缀门控的根面板（幂等，重复调用返回已有的 root）；字符串子项自动写成 `child@ns_nm.<id>`。
- `registerAsFormPage({ name? })`：向 `server_form.json` 追加 gated factory（`long_form → @<ns_nm>.root`），运行期 `ActionFormData().title(panelId)` 即可打开；未建 root 时抛错。
- 教程新增 `doc/user/tutorials/custom-ui.md`（含完整杂货铺示例与 5 条常见坑）；测试新增 `tests/sapdon-custom-ui.test.mjs`（7 条）。

### 文档

- README 按标准仓库结构重写：定义句 → 五行示例与产物对照 → 特性 → 环境要求 → 安装 → 快速开始 → 构建期/运行期分层 → 能力表 → 文档索引 → 示例 → 贡献 → 从源码构建 → 许可证；新增英文版 `README.en.md` 并与中文版互链。
- 新增 `doc/media`：透明立方体图标、构建输出封面、36 秒介绍片（含动画源文件与逐帧渲染脚本）。
- `package.json` 的 `license` 由 `ISC` 改为 `MIT`，与 `LICENSE` 文件对齐。
- 教程体系扩充并按体裁重组（`doc/user/tutorials`、任务型指南、`doc/en` 结构对齐），新增文档写作规范。

## 3.7.1

- **修复：`BlockComponent.setBlockEntity` 丢弃 `container.title`**。`title`（= 容器 UI 门控键，引擎作为 `$container_title` 交给 `data_driven_container.screen`）之前会被 `normalizeBlockContainer` **静默丢弃**，只能手写 `minecraft:block_entity` Map 绕过；现原样保留（不传 `title` 时产物**逐字节不变**）。
- **修复：自定义组件目录按「构建入口所在目录」解析**。原实现用 `dirname(buildEntry)` ⇒ 构建入口放进子目录（如 `src/index.ts`）时，自定义组件会被写到 `src/scripts/custom_components` 这种错误位置。现改为按**项目根**解析，`buildEntry` 可放子路径、运行期 `scripts/` 仍留在项目根；入口在根的老项目行为与产物不变。

## 3.7.0

> ⚠️ **本次有破坏性变更**：UI 表单入口改名（`SapdonServerUI` → `ServerFormUI`、`SapdonPanel` → `SapdonFormUI`），
> 屏根面板元素名固定为 `root`，UI 文件与 namespace 统一成 `ns_nm`。
> **升级前请先读「破坏性变更」两节**：其中的产物改名会让手工写死的旧引用名失效。

### ⚠️ 破坏性变更一：`SapdonPanel` + `registerPage` 两段，合成一句 `new SapdonFormUI(...)`

| 符号 | 3.6.0 | 3.7.0 |
|---|---|---|
| 表单路由壳 | `SapdonServerUI` | **`ServerFormUI`**（改名，**不留别名**） |
| 单屏入口 | `SapdonPanel` | **`SapdonFormUI`**（`SapdonPanel` 整个类已删除） |
| 一屏多页面 | 无（自己写 `addVariable` + `addDataBinding`） | `PagePanelManage`（新增，构建期） |

迁移对照（旧写法两段 → 新写法一句）：

```ts
// 3.6.0：先建 UI 文件，再单独注册路由
new SapdonPanel('sapdon_ui_machine')
    .setContent(machineContent)
    .setButtons(machineButtons)
    .build()

SapdonServerUI.registerPage({
    panelId: 'sapdon_ui:machine',
    name: 'machine',
    contentPanel: 'sapdon_ui_machine.machine_content_panel',
    buttonsPanel: 'sapdon_ui_machine.machine_buttons_panel',
})
```

```ts
// 3.7.0：构造即建根面板 + 注册路由
new SapdonFormUI('sapdon_ui:machine', machineContent, machineButtons)
```

- 第一个参数必须是 `"ns:nm"`：`ns` 决定 UI 文件与 namespace（`ns_nm`），`nm` 决定路由 `panelId = sapdon_ui:<nm>`；
  两个面板都必填，传 `undefined` 或标识串不合法**构建期抛错**（以前 `.setContent(undefined)` 是静默的）。
- 想手工拼装（低层逃生门）：`UISystem` + `ServerFormUI.createPageRoot({ panelId, contentRef, buttonsRef })`
  + `ServerFormUI.registerPage({ ... })`。注意 **`createPageRoot()` 去掉了 `name` 参数**（根面板名固定 `root`），
  `registerPage()` 的签名与字段不变。
- 一屏多页面**不再靠多个根面板**（同一份 UI 文件里同名元素会互相覆盖）：在内容面板里放多块面板 + 每块一条门控，
  交给 `PagePanelManage`（`.addPage(panel, tag?)`，或构造时传 `{ container, pages, mode }`）。
  默认 `mode: 'prefix'`（与手册产物逐字一致），另有 `'eq'`。

### ⚠️ 破坏性变更二：屏根面板固定叫 `root`，UI 文件名与 namespace 都是 `ns_nm`

| 项 | 3.6.0 | 3.7.0 |
|---|---|---|
| 屏幕根面板的元素名 | 调用方给的名字（手册是 `handbook`） | **固定 `root`** |
| UI 文件 | `ui/<ns>.json`（手册是 `ui/handbook.json`） | `ui/<ns>_<nm>.json`（手册是 `ui/synth_handbook.json`） |
| 文件里的 `namespace` | `<ns>`（`synth`） | `<ns>_<nm>`（`synth_handbook`） |
| 文件内引用 | `content@synth.handbook_content_panel` | `content@synth_handbook.handbook_content_panel` |
| `server_form.json` 的 factory | `long_form: "@synth.handbook"` | `long_form: "@synth_handbook.root"`（factory **id 不变**） |
| `_ui_defs.json` 里的项 | `"ui/handbook.json"` | `"ui/synth_handbook.json"` |
| 运行期路由（表单标题） | `sapdon_ui:handbook` | **不变** |

⇒ **下游要看的是**：

- 框架生成的部分（UI 文件、`server_form.json`、`_ui_defs.json`）自己会对齐，源码里的调用点按上一节改完即可。
- **手工写死旧引用名的地方会失效**：`@synth.handbook`、`ui/handbook.json`、`namespace "synth"` 这类字符串
  如果出现在你自己的工具、自检脚本、文档或外部配置里，要跟着改。
- **旧产物文件会被自动清掉**：构建按 `dev/.sapdon_generated_<项目>.json` 与 `.sapdon_synced_<项目>.json`
  两份清单 prune「上次有、这次没有」的文件（游戏开发包目录里的旧副本同样会清）。
  ⚠️ **清单不在时一个文件都不删** —— 清单丢了就得手工删旧 UI 文件，否则自检类工具会报「磁盘上有、但没登记」。

### 新增

- **构建期方块模型 API**（`@sapdon/core`）：`BlockModel`（`bone` / `cube` / `autoUv` / `editCube` / `removeCube` /
  `setUv` / `toJson` / `register`，另有 `boneNames` / `cubesOf`）与形状助手
  `boxFromPixels` / `post` / `slab` / `pane` / `cross`（像素坐标），配套导出 `MODEL_FACES`、`UvRect` 等类型。
  `autoUv()` 实现 Bedrock 的盒式展开（`up`/`down` 用原版那套负 `uv_size`）；零厚度平板放行并跳过退化面；
  **没铺 UV 的 cube 在 `toJson()` 时构建期抛错**（以前会静默生成一个看不见的模型）。
- **`tree_feature` 接口**：`FeatureAPI.createTreeFeature(identifier, spec)` → `TreeFeature`，
  按引擎实际接受的字段建模（`trunk` / `trunk_height` / `trunk_block`、`fancy_canopy` / `leaf_block`，
  以 `*_trunk` / `*_canopy` 结尾的键一律放行）；缺树干、两个树冠、组件名拼错、方块引用形状不对都在**构建期抛错**。
  用法见 `doc/user/api/feature.md`。
- **地物分布**：`FeatureRule.setAxisMolang(axis, molang)` 与 `FeatureDistribution.setAxisMolang(...)`
  （地表地物的 `y` 要写 `query.heightmap(variable.worldx, variable.worldz)`）；`setScatterChance(numerator, denominator)`
  （每区块散植的整体触发几率，不调用 = 不写该字段）。
- **可视化 UI 编辑器**（框架仓库内，`tools/designer/`）：Qt Designer 范式（控件箱 / 画布 / 对象树 / 属性面板 /
  产物预览 / 编译期诊断），零依赖，产物是 **sapdon TS 代码**。起服务 `node tools/designer/serve.mjs`（默认 5178）。

### 修复

- **`@sapdon/core` 的公开类型面与 3.6.0 持平**：`EntityComponent.setRideable` 的签名与返回类型逐字一致
  （`controlling_seat: number`），`prod/core/index.d.ts` 里不再有悬空引用（下游 IDE 不会无端报红）。
  `RideableComponent` / `RideableComponentDesc` / `RideableSeat` 仍与 3.6.0 一样在公开面里，现在是有意的
  `export type`（以前只是碰巧泄漏出来）。
- **`sapdon lib` 不再整条命令失败**：源与目标同一处、或源目录不存在时，改为「跳过 + 打印说明」，见下面「升级须知」。

### 升级须知

**`sapdon lib` 的语义变了（失败 → 说明并跳过）**，但它**不是**一个更新入口：

| CLI 从哪来 | lib 的源根 | 结果 |
|---|---|---|
| 框架仓库自己的 `prod/cli/start.js` | 同目录的 `prod/` | 三个包（`core` / `cli` / `runtime`）全部同步 |
| 项目的 `node_modules/sapdon/prod/cli/start.js`（`npm i -D sapdon` 的正常布局，`postinstall` 就是这条路） | 该包自带的 `prod/` | 三个包全部同步；**内容与版本号 = 这个 sapdon 包自带的** |
| 项目的 `node_modules/@sapdon/cli/start.js`（直接依赖 scoped 包） | 就是项目自己的 `node_modules/@sapdon` | 三个包**全部跳过** + 说明，退出码 0 |

- 修的是什么：以前后两种布局必炸 —— 源就是目标时 `ERR_FS_CP_EINVAL: src and dest cannot be the same`；
  目标名是发布名 `runtime` 而框架侧源目录叫 `oc`，源不存在时 `ENOENT`。现在两者都只是「跳过该包 + 一行说明」，
  **整条命令 exit 0**；跳过的包不会被覆盖（已装好的 `package.json` 原样保留）。
- **别把它当自动更新**：它只搬「CLI 自己所在的那份框架产物」，没有联网能力。
  要让项目用上 3.7.0，请升级 `sapdon` 包本身（`npm i -D sapdon@3.7.0`，`postinstall` 会把该包自带的产物铺进
  `node_modules/@sapdon/*`），或者用本地框架仓库的 `prod/` 手工同步一次。
- ⚠️ 反过来说：任何 `npm i` / `npm ci` 都会重跑 `postinstall` → `sapdon lib`，
  把 `node_modules/@sapdon/*` **覆盖回那个 sapdon 包自带的版本** —— 手工同步的状态不持久。

**其它**：

- `@sapdon/runtime` 在本版本周期内**逐字节未变**（`index.js` 的 sha256 与 3.6.0 相同）⇒ 运行期脚本（`scripts/**`）不用动。
- 公开面里消失的名字**只有** `SapdonPanel` 与 `SapdonServerUI` 两个；其余导入符号的签名逐字不变。

### 内部（不影响下游用法）

- 新增 `prod/core/index.d.ts` 自洽性护栏 `tests/prod-dts-selfcheck.test.mjs`：用真正的 TS 编译器
  （`skipLibCheck: false`）给公开产物建 Program，落在该文件内的诊断只允许**变少**（棘轮基线 = npm 3.6.0 里就有的那几条）。
- `tests/ui-buttonpanel.test.mjs`（引用了已被删掉的旧模块）换成 `tests/form-button-grid.test.mjs`。
- `AGENTS.md` 里的 CLI 入口改成事实描述（本机没有全局 junction）。

---

## 3.6.0 及更早

未逐版补写。历史沿革见 [log.md](./log.md)；每个发布点的代码内容见对应 git tag（如 `v3.6.0`）。
