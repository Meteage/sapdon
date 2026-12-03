import { DataBindingObject } from '../../binding/dataBindingObject.js'
import { Panel } from '../../elements/panel.js'
import { UIElement } from '../../elements/uiElement.js'
import { ServerFormUI } from '../serverForm/serverFormUI.js'
import { UISystem } from '../system.js'

export interface SapdonCustomUIOptions {
    /** UI 文件落盘目录（相对资源包根），默认 `ui/` */
    path?: string
}

export interface SapdonCustomRootOptions {
    /** 根面板的元素 id，默认 `root`（与 `ServerFormUI.ROOT` 一致） */
    id?: string
    /** 要挂进根面板的控件；写字符串时按「本文件内的元素 id」处理，自动补 `ns_nm.` 前缀 */
    children?: Array<UIElement | string>
}

/**
 * 自定义 JSON UI 文件的基类 —— 继承 `UISystem`，让用户用 TS 写自己的 UI 文件。
 *
 * ## 它比你手写 JSON 多做了什么
 *
 * | 事项 | 手写 | 用这个类 |
 * |---|---|---|
 * | 文件路径 | `ui/<名字>.json` 自己定 | `ui/<ns>_<nm>.json`（固定约定） |
 * | `namespace` | 自己保证与文件名一致 | 强制 = `ns_nm`，跨文件引用不会写错前缀 |
 * | `_ui_defs.json` | 手动登记 | 构造时自动登记（`UISystem` 基类） |
 * | 输出 | 手写 JSON 对象 | 控件的 `serialize()` 结果 |
 *
 * ## 命名约定（与 `SapdonFormUI` 一致）
 *
 * `new (子类)('mymod:shop')` → 文件 `ui/mymod_shop.json`、`namespace: "mymod_shop"`；
 * 元素之间的引用写作 `mymod_shop.<元素 id>`，用 `ref()` 生成。
 *
 * ## 两种用法
 *
 * ```ts
 * // 1) 纯 UI 文件：只想产出一份 JSON，被别的文件 @ 引用（或被 HudUISystem 挂到 HUD）
 * class ShopPanel extends SapdonCustomUI {
 *     constructor() {
 *         super('mymod:shop')
 *         this.addElement(new Panel('shop_panel', undefined).setLayout(new Layout().setSize([200, 120])))
 *     }
 * }
 *
 * // 2) 当成表单页：ActionFormData 的 title 用 panelId 时打开本文件
 * class ShopForm extends SapdonCustomUI {
 *     constructor() {
 *         super('mymod:shop_form')
 *         const content = new Panel('shop_content')  // …填内容
 *         this.addElement(content)
 *         this.createRoot({ children: [content] })   // 建 root（$panel_id 门控）
 *         this.registerAsFormPage()                  // 注册 gated factory
 *         // 运行期：new ActionFormData().title('sapdon_ui:shop_form').show(player)
 *     }
 * }
 * ```
 *
 * ⚠️ 一个文件只有一个根：`root` 固定（同名元素会被覆盖），多页面请在**内容面板内部**用门控做
 * （参考 `PagePanelManage`），不要再建第二个根。
 */
export class SapdonCustomUI extends UISystem {
    /** 本文件与 namespace：`ns_nm`（文件名同它） */
    readonly uiNamespace: string
    /** 触发本屏的 ActionForm 标题：`sapdon_ui:<nm>`（`ServerFormUI.MARKER` + 屏名） */
    readonly panelId: string

    /**
     * @param identifier 屏标识 `"ns:nm"`；文件 = `ui/ns_nm.json`，namespace = `ns_nm`
     * @param options `path`：落盘目录，默认 `ui/`
     * @throws 标识串不含 `:`、或 `ns` / `nm` 为空时抛错
     */
    constructor(identifier: string, options: SapdonCustomUIOptions = {}) {
        const [ns, nm] = String(identifier ?? '').split(':')
        if (!ns || !nm) {
            throw new Error(
                `SapdonCustomUI 的标识串必须是 "ns:nm"（UI 文件名 = ns_nm）：收到 ${identifier}`
            )
        }
        const uiNamespace = `${ns}_${nm}`
        // namespace 固定成 ns_nm：文件里的引用前缀就是它，跨文件 @ 引用不会写错
        super(`${uiNamespace}:${nm}`, options.path ?? 'ui/')

        this.uiNamespace = uiNamespace
        this.panelId = `${ServerFormUI.MARKER}${nm}`
    }

    /** 往本文件加一个控件（链式） */
    addElement(element: UIElement): this {
        super.addElement(element)
        return this
    }

    /** 批量加控件（链式） */
    addElements(elements: UIElement[]): this {
        for (const element of elements) super.addElement(element)
        return this
    }

    /**
     * 生成「本文件内某个控件」的引用串：`<ns_nm>.<元素 id>`。
     * 用于 `new UIElement('content', undefined, ui.ref('shop_content'))` 这类跨控件引用。
     */
    ref(element: UIElement | string): string {
        const id = typeof element === 'string' ? element : element.id
        return `${this.uiNamespace}.${id}`
    }

    /**
     * 建根面板：元素 id 默认 `root`，带 `$panel_id` + `#title_text` 前缀门控。
     *
     * 门控表达式与 `ServerFormUI.createPageRoot` 完全一致 —— 标题包含 `panelId` 时显示，
     * 所以它能直接作为 `registerAsFormPage()` 的落点。已经建过 `root` 时**直接返回已有的那个**，
     * 避免同名元素互相覆盖。
     */
    createRoot(options: SapdonCustomRootOptions = {}): UIElement {
        const id = options.id ?? ServerFormUI.ROOT
        const existing = this.getElement(id)
        if (existing) return existing

        const root = new Panel(id)
            .addVariable('panel_id', this.panelId)
            .addVariable('title_text', '#title_text')
            .addVariable('form_text', '#form_text')

        for (const child of options.children ?? []) {
            // 一律写成「引用」而不是内联：`child@ns_nm.<id>`。
            // 传元素实例时若还没进本文件，先补登记，保证引用指向的控件在产物里存在。
            const id = typeof child === 'string' ? child : child.id
            if (!this.elements.has(id)) {
                if (!(child instanceof UIElement)) {
                    throw new Error(
                        `SapdonCustomUI("${this.identifier}") 的 createRoot() 引用了不存在的元素 "${id}"：` +
                            `先把该元素 addElement() 进本文件，或直接传元素实例`
                    )
                }
                this.addElement(child)
            }
            root.addControl(new UIElement(id, undefined, this.ref(id)))
        }

        root.dataBinding.addDataBinding(new DataBindingObject().setBindingName('#title_text'))
        root.dataBinding.addDataBinding(
            new DataBindingObject()
                .setBindingType('view')
                .setSourcePropertyName(`(not( (#title_text - '${this.panelId}') = #title_text))`)
                .setTargetPropertyName('#visible')
        )

        this.addElement(root)
        return root
    }

    /**
     * 把本文件注册成一屏：`ActionFormData().title(panelId)` 时导航到 `@<ns_nm>.root`。
     *
     * 前提：已经 `createRoot()`（否则 `server_form.json` 里的 factory 指向不存在的控件）。
     * 注册后原生 `long_form` 会被隐藏（`ServerFormUI.MARKER` 前缀），画面上只剩你的根面板。
     *
     * @param options.name gated factory 的 id 后缀，默认取 `nm`
     */
    registerAsFormPage(options: { name?: string } = {}): this {
        if (!this.getElement(ServerFormUI.ROOT)) {
            throw new Error(
                `SapdonCustomUI("${this.identifier}") 还没有根面板：先调用 createRoot() 再 registerAsFormPage()`
            )
        }
        ServerFormUI.registerPage({
            panelId: this.panelId,
            name: options.name ?? this.name,
            contentPanel: this.ref(ServerFormUI.ROOT),
        })
        return this
    }

    /** 与 `SapdonFormUI.getSystem()` 对称：这里返回的就是它自己（本身就是 UISystem） */
    getSystem(): UISystem {
        return this
    }
}
