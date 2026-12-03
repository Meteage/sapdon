# 自定义表单页

做完这一篇，你会得到一个走 `sapdon_ui:` 路由的 Server Form 页面：内容面板铺底，按键面板盖在上面，左下右下各一个表单按钮，右上角是退出键。完整可运行示例在 `examples/test_ui`。

页面壳的构造顺序是固定的：建两个面板、用 `SapdonFormUI` 合成一个屏、注册 factory。下面按这个顺序走一遍。

---

## 目录

1. [准备工作](#1-准备工作)
2. [创建构建入口](#2-创建构建入口)
3. [定义内容面板](#3-定义内容面板)
4. [定义按键面板](#4-定义按键面板)
5. [组装页面并注册](#5-组装页面并注册)
6. [编写运行时脚本](#6-编写运行时脚本)
7. [构建与部署](#7-构建与部署)
8. [完整示例](#8-完整示例)

---

## 1. 准备工作

初始化一个 TS 项目并安装依赖：

```bash
npm init -y
npm install @minecraft/server@2.8.0 @minecraft/server-ui@2.1.0
npm install -D sapdon@^4.0.0
# sapdon 会带上 @sapdon/core / @sapdon/ui / @sapdon/runtime，不再需要 sapdon lib
```

项目结构：

```
test_ui/
├── main.ts               # 构建入口（声明式定义 UI）
├── scripts/
│   └── index.ts          # 运行时入口（触发表单）
├── build.config          # 构建配置
├── mod.info              # 模块信息（含 min_engine_version）
├── tsconfig.json
├── package.json
├── pack_icon.png
└── res/                  # 资源目录
```

`build.config` 关键项（参考 `examples/test_ui/build.config`）：

```json
{
  "formatVersion": 2,
  "buildOptions": {
    "buildMode": "dev",
    "buildEntry": "main.ts",
    "scriptEntry": "scripts/index.ts",
    "scriptOutput": "scripts/index.js",
    "useJs": false,
    "buildDir": "dev/",
    "dependencies": [
      { "module_name": "@minecraft/server-ui", "version": "2.1.0" },
      { "module_name": "@minecraft/server", "version": "2.8.0" }
    ]
  }
}
```

---

## 2. 创建构建入口

`main.ts` 是构建时脚本：声明 UI → 注册页面 → `registry.submit()` 生成所有 UI JSON。

```typescript
import { registry } from '@sapdon/core'
import {
    Button, FormButton, FormButtonGrid, Label, Layout, Panel, SapdonFormUI,
    StackPanel, Text
} from '@sapdon/ui'
```

---

## 3. 定义内容面板

内容面板是页面的主体（背景 + 标题/正文），最后会被画在按键面板**下面**。

```typescript
const apple_content_panel = new Panel("apple_content_panel")
    .setLayout(new Layout().setSize(["40%", "40%"]))
    .enableDebug();
apple_content_panel.addControl(
    new StackPanel("main", undefined)
        .addStack(["100%", "30%"],
            new Label("title", undefined).enableDebug().setText(new Text().setText("苹果界面")))
        .addStack(["100%", "70%"],
            new Label("body", undefined).enableDebug().setText(new Text().setText("内容面板")))
);
```

> 面板 id（`apple_content_panel`）稍后会作为注册引用 `sapdon_ui_apple.apple_content_panel`。

---

## 4. 定义按键面板

按键面板画在内容面板**上层**。两个表单按钮用 `FormButtonGrid`(grid 2×1) 摆到左右下角；右上角放一个普通退出键（不占表单集合）。

```typescript
import { Button, FormButton, FormButtonGrid } from '@sapdon/ui'

const apple_buttons_panel = new Panel("apple_buttons_panel")
    .setLayout(new Layout().setSize(["40%", "40%"]))
    .addControl(
        new FormButtonGrid("apple_buttons_grid", { dimensions: [2, 1], size: ["100%", "100%"] })
            .addButton(0, new FormButton("bt0").setAnchor("bottom_left"))   // 左边一枚
            .addButton(1, new FormButton("bt1").setAnchor("bottom_right"))  // 右边一枚
            .build()
    )
    .addControl(
        new Button("exit", "common.button")               // 右上：普通退出键
            .addVariable("pressed_button_name", "button.menu_exit")
            .setLayout(new Layout().setSize([48, 24]).setAnchorFrom("top_right").setAnchorTo("top_right"))
            .addControl(new Label("exit_text", undefined).setText(new Text().setText("退出")))
    );
```

要点：
- `FormButtonGrid` 的 `dimensions [2,1]` 把按键面板切成左右两半；`addButton(index, btn)` 逐枚注入集合/门控绑定并定位，按钮自身用 `setAnchor("bottom_left")` / `("bottom_right")` 落到两个下角。
- 表单按钮走 `FormButton`（基底 `@common.button` 无文字，纹理用 `setTexture`，门控用 `setBinding`；绑定由格盘注入）。
- 退出键用 `common.button` + `button.menu_exit`，点击关闭表单。

---

## 5. 组装页面并注册

`new SapdonFormUI("ns:nm", 内容根面板, 按钮根面板)` **一个 UI 文件 = 一条路由**：挂两个根面板 + 建页面根壳 + 注册路由一次办齐。

```typescript
import { SapdonFormUI } from '@sapdon/ui'

new SapdonFormUI("sapdon_ui:apple", apple_content_panel, apple_buttons_panel)  // 生成 ui/sapdon_ui_apple.json

registry.submit()                            // 输出 server_form.json + ui/sapdon_ui_apple.json + _ui_defs.json
```

- 标识串 `ns:nm` → **UI 文件名与 namespace 都取 `ns_nm`**（这里 `sapdon_ui_apple`）：文件 `ui/sapdon_ui_apple.json`、引用前缀 `sapdon_ui_apple.xxx`。
- `nm`（这里 `apple`）还决定路由面板 `panelId = sapdon_ui:apple` —— 也就是运行期 `.title(...)` 要写的串 —— 以及 factory id 后缀。
- `ns`（这里 `sapdon_ui_apple`）是文件的 namespace，也是面板引用前缀 `sapdon_ui_apple.apple_content_panel`。
- 两个根面板**都要给**（纯内容页也给一个空 `Panel`）：页面壳固定渲染 content+buttons 两块，缺一块引擎会报引用缺失。
- 要多个界面就各 `new` 一个（`nm` 不同）；**`nm` 相同会互相覆盖**（同名文件 + `_ui_defs` 重复）。

---

## 6. 编写运行时脚本

`scripts/index.ts`：使用物品触发带 `sapdon_ui:` 前缀 title 的 ActionForm。

```typescript
import { world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

world.afterEvents.itemUse.subscribe((event) => {
    if (event.itemStack.typeId != "minecraft:apple") return;
    new ActionFormData()
        .title("sapdon_ui:apple")            // 前缀路由 → 自定义页
        .body("触发苹果页")
        .button("test1")                     // 喂给集合 form_buttons
        .button("test2")
        .show(event.source)
        .then((r) => world.sendMessage("selection: " + r.selection));
});
```

- title 含 `sapdon_ui:` → 显示自定义全屏 UI；否则走原版原生表单。
- 按钮点击返回 `response.selection`（对应集合下标）。

---

## 7. 构建与部署

```bash
npm i          # 安装 devDependencies（含 sapdon → @sapdon/core / @sapdon/ui）
npm run build  # 构建并复制到开发包目录
```

构建产物（`dev/test_ui_RP/ui/`）：

```
server_form.json        # 路由壳（third_party_server_screen / main_screen_content / long_form + 每屏一个 gated factory）
sapdon_ui_apple.json    # 本屏：内容面板 + 按键面板（含 FormButtonGrid）+ 根面板 root；文件名/namespace = 标识串的 ns_nm
_ui_defs.json           # 自动登记
```

进入游戏用苹果触发，验证：
1. 内容面板在底层、按键面板覆盖在上层。
2. 左下/右下各一个表单按钮（数据对应 test1/test2）。
3. 右上「退出」点击关闭表单。

---

## 8. 完整示例

完整可运行代码见仓库 `examples/test_ui`（含页面 A 内容+按键、页面 B 纯内容两个页面）。API 细节见《Sapdon UI 页面壳系统 API 参考》（`doc/user/api/sapdon-ui.md`）。

`SapdonFormUI`、`FormButtonGrid` 的槽位规则在 [UI API](../api/sapdon-ui.md)。表单怎么被事件触发见[让脚本在游戏里跑起来](../guides/scripts.md)。要做带分类和分页的游戏内手册，见[手册专题](../../guidebook.md)。

想自己搭根面板、自己控制控件层级（而不是用「内容面板 + 按键面板」这套成品封装），见[自己写一份 JSON UI](./custom-ui.md)。
