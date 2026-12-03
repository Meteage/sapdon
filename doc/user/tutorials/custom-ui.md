# 自己写一份 JSON UI

`sapdon` 里的界面都是「构建期用 TS 描述 → 产出 JSON UI 文件」。`SapdonCustomUI` 就是给这件事用的基类：继承它，你就能用 `Panel` / `Label` / `Button` 这些控件拼出自己的 `ui/*.json`，不用手写 JSON。

读完这一篇你会得到：一份自己的 UI 文件（自动登记进 `_ui_defs`），以及（可选）用 `ActionFormData` 的标题把它打开。

---

## 目录

1. [和 SapdonFormUI 怎么选](#1-和-sapdonformui-怎么选)
2. [最小可用文件](#2-最小可用文件)
3. [命名与产物长什么样](#3-命名与产物长什么样)
4. [引用自己文件里的控件](#4-引用自己文件里的控件)
5. [让它能被打开](#5-让它能被打开)
6. [运行期怎么触发](#6-运行期怎么触发)
7. [不注册成表单页的用法](#7-不注册成表单页的用法)
8. [五个容易踩的点](#8-五个容易踩的点)
9. [完整示例：一个杂货铺面板](#9-完整示例一个杂货铺面板)
10. [校验产物](#10-校验产物)

---

## 1. 和 SapdonFormUI 怎么选

| 你的需求 | 用哪个 |
|---|---|
| 标准服务器表单：内容面板 + 按键面板，`sapdon_ui:` 路由 | `SapdonFormUI`（[UI 教程](./sapdon-ui.md)） |
| 想自己控制根面板、控件层级、元素数量 | **`SapdonCustomUI`** |
| 只是想让 HUD 上多一块常驻面板 | `HudUISystem.mountRootElement` |
| 自定义容器界面（箱子那类槽位） | `ContainerUISystem` |

一句话：`SapdonFormUI` 是「一屏两面板」的成品封装；`SapdonCustomUI` 是「你自己搭，但文件名 / namespace / `_ui_defs` 由框架保证正确」的地基。

---

## 2. 最小可用文件

```ts
// main.ts
import { registry } from '@sapdon/core'
import { SapdonCustomUI, Panel, Layout } from '@sapdon/ui'

class ShopPanel extends SapdonCustomUI {
    constructor() {
        super('mymod:shop')

        this.addElement(
            new Panel('shop_body', undefined)
                .setLayout(new Layout().setSize([220, 120]))
        )
    }
}

new ShopPanel()
registry.submit()
```

`super('mymod:shop')` 里的 `mymod:shop` 是「命名空间:名字」，一条约定贯穿到底（见下一节）。

---

## 3. 命名与产物长什么样

| 你写的 | 产物 |
|---|---|
| `super('mymod:shop')` | 文件 `RP/ui/mymod_shop.json` |
| — | 文件里 `"namespace": "mymod_shop"` |
| 元素 `new Panel('shop_body')` | 文件里的键 `shop_body` |
| — | `RP/ui/_ui_defs.json` 自动多一条 `"ui/mymod_shop.json"` |

**文件名与 namespace 都是 `ns_nm`**，这是框架的硬约定（`SapdonFormUI` 也一样）。这么定是因为 JSON UI 里跨文件引用写的是 `namespace.控件名`，两者一致才不会引用到空气。

产物大致长这样：

```json
{
  "namespace": "mymod_shop",
  "shop_body": {
    "type": "panel",
    "size": [220, 120]
  }
}
```

---

## 4. 引用自己文件里的控件

需要在别的控件里引用本文件的元素时，用 `ref()`，不要手拼字符串：

```ts
const body = new Panel('shop_body', undefined).setLayout(new Layout().setSize([220, 120]))
this.addElement(body)

// 引用写法：control_id@命名空间.元素id
this.addElement(new Panel('shop_frame', undefined).addControl(
    new UIElement('body_ref', undefined, this.ref(body))   // → "mymod_shop.shop_body"
))
```

`ref()` 对元素和字符串都接受：`this.ref('shop_body')` 等价。

---

## 5. 让它能被打开

想让 `ActionFormData().title(...)` 命中你的界面，需要两件东西：

1. **根面板** —— `createRoot()`，元素 id 固定 `root`，上面带着「标题前缀命中才显示」的门控；
2. **注册 factory** —— `registerAsFormPage()`，往 `server_form.json` 里追加一条指向 `@<ns_nm>.root` 的工厂。

```ts
class ShopPanel extends SapdonCustomUI {
    constructor() {
        super('mymod:shop')

        const content = new Panel('shop_content', undefined)
            .setLayout(new Layout().setSize([280, 180]))
            // …往里加控件
        this.addElement(content)

        this.createRoot({ children: [content] })
        this.registerAsFormPage()
    }
}
```

`createRoot({ children })` 的子项一律写成**引用**（`child@ns_nm.<id>`），不会把控件定义内联进 root —— 同一个控件在文件里只有一份定义。

- 传元素实例：若它还没进本文件，会自动 `addElement` 补登记；
- 传字符串：必须是已经 `addElement` 过的元素 id，否则直接抛错（避免引用到不存在的控件）。

生成的 root 关键字段：

```json
"root": {
  "type": "panel",
  "$panel_id": "sapdon_ui:shop",
  "$title_text": "#title_text",
  "bindings": [
    { "binding_name": "#title_text" },
    { "binding_type": "view",
      "source_property_name": "(not( (#title_text - 'sapdon_ui:shop') = #title_text))",
      "target_property_name": "#visible" }
  ],
  "controls": [ { "content@mymod_shop.shop_content": {} } ]
}
```

---

## 6. 运行期怎么触发

标题必须**等于 `panelId`**（`sapdon_ui:<屏名>`，即 `super()` 里的 `nm` 前面加 `sapdon_ui:`）：

```ts
// scripts/index.ts
import { world } from '@minecraft/server'
import { ActionFormData } from '@minecraft/server-ui'

world.afterEvents.itemUse.subscribe((ev) => {
    if (ev.itemStack?.typeId !== 'minecraft:stick') return
    new ActionFormData()
        .title('sapdon_ui:shop')   // ← 与 panelId 一致
        .body('')
        .button('随便点一个关闭')
        .show(ev.source)
})
```

标题命中后，原生表单（`long_form`）会被隐藏，画面上只剩你的 `root`；`#title_text` / `#form_text` 在这个作用域里都能解析。

---

## 7. 不注册成表单页的用法

如果你的文件不需要被 ActionForm 打开，可以完全不调 `createRoot` / `registerAsFormPage`，只当「一份可被引用的 UI 文件」：

```ts
// 别的文件里引用（注意要写完整 namespace）
new UIElement('shop', undefined, 'mymod_shop.shop_body')
```

也可以挂进 HUD：

```ts
import { HudUISystem } from '@sapdon/ui'
HudUISystem.mountRootElement(new Panel('my_hud_panel', undefined).setLayout(new Layout().setSize([100, 20])))
```

---

## 8. 五个容易踩的点

1. **一个文件只有一个根**。`createRoot()` 是幂等的，第二次调用直接返回已有的 `root`；不要在同一个 `SapdonCustomUI` 里建两个。
2. **`registerAsFormPage()` 之前必须 `createRoot()`**，否则直接抛错（避免 factory 指向不存在的控件）。
3. **标题写错 = 一片空白**。`panelId` 是 `sapdon_ui:<nm>`，运行期标题少个前缀或名字打错，自定义屏不亮、原生表单也不隐藏。
4. **别手动改 `_ui_defs.json`**。构造 `SapdonCustomUI` 时就自动登记了；手写一份会覆盖掉框架生成的清单。
5. **`createRoot` 之后再加控件也没问题**：序列化发生在 `registry.submit()`，不是构造那一刻。

---

## 9. 完整示例：一个杂货铺面板

```ts
// main.ts
import { registry } from '@sapdon/core'
import {
    SapdonCustomUI, Panel, StackPanel, Label, Text, Button,
    ButtonMapping, Input, Layout,
} from '@sapdon/ui'

class ShopPanel extends SapdonCustomUI {
    constructor() {
        super('mymod:shop')

        // —— 标题 ——
        const title = new Label('shop_title', undefined)
            .setText(new Text().setText('杂货铺').setColor([255, 255, 255]).setTextAlignment('center'))
            .setLayout(new Layout().setSize(['100%', 18]))

        // —— 商品列表（运行期用 #form_text 之外的绑定自己驱动，这里只放静态行）——
        const list = new StackPanel('shop_list')
            .setOrientation('vertical')
            .setLayout(new Layout().setSize([260, 120]))
        for (const [i, name] of ['苹果', '面包', '火把'].entries()) {
            list.addStack(['100%', 24], new Label(`shop_item_${i}`, undefined)
                .setText(new Text().setText(name).setColor([230, 230, 230])))
        }

        // —— 关闭键（按下 menu_select → menu_exit）——
        const close = new Button('shop_close')
            .setLayout(new Layout().setSize([72, 20]).setAnchorFrom('bottom_right').setAnchorTo('bottom_right'))
            .setInput(new Input().setButtonMappings([
                new ButtonMapping()
                    .setMappingType('pressed')
                    .setFromButtonId('button.menu_select')
                    .setToButtonId('button.menu_exit'),
            ]))
            .addVariable('pressed_button_name', 'button.menu_exit')
            .addControl(new Label('shop_close_text', undefined)
                .setText(new Text().setText('关闭').setColor([255, 255, 255]))
                .setLayout(new Layout().setSize(['100%', '100%'])));

        // —— 内容面板（挂进 root 的那一块）——
        const content = new Panel('shop_content', undefined)
            .setLayout(new Layout().setSize([280, 180]))
            .addControl(title)
            .addControl(list)
            .addControl(close)

        this.addElement(content)
        this.createRoot({ children: [content] })   // 建 root + 标题门控
        this.registerAsFormPage()                  // 注册 gated factory
    }
}

new ShopPanel()
registry.submit()
```

运行期：

```ts
// scripts/index.ts
import { world } from '@minecraft/server'
import { ActionFormData } from '@minecraft/server-ui'

world.afterEvents.itemUse.subscribe((ev) => {
    if (ev.itemStack?.typeId !== 'minecraft:stick') return
    new ActionFormData().title('sapdon_ui:shop').body('').button('打开').show(ev.source)
})
```

---

## 10. 校验产物

构建后看三处：

```bash
# 1. 文件本身
cat dev/mymod_RP/ui/mymod_shop.json

# 2. 自动登记的清单
cat dev/mymod_RP/ui/_ui_defs.json
#   → 应包含 "ui/mymod_shop.json"

# 3. 表单工厂（只有调了 registerAsFormPage 才有）
cat dev/mymod_RP/ui/server_form.json
#   → main_screen_content 的 controls 里应出现 sapdon_form_factory_shop
```

进游戏后：`sapdon_ui:shop` 这个标题的表单会显示你的 `root`，原生列表被隐藏。

---

## 相关

- 控件与属性包：`Panel` / `StackPanel` / `Grid` / `Label` / `Image` / `Button` / `FormButton`，以及 `Layout` / `Text` / `Sprite` / `Input`
- 框架的屏幕类型约定与门控：[`doc/dev/ui-designer.md`](../../dev/ui-designer.md)
- 官方 JSON UI 文档：<https://wiki.bedrock.dev/json-ui/json-ui-documentation>
