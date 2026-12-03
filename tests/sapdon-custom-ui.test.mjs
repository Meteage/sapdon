// SapdonCustomUI 的产物契约（先 `npx tsc && npx tsc-alias`，再 `node tests/sapdon-custom-ui.test.mjs`）
//
// 钉住四件事：
//   1. 文件/namespace 的命名约定：`ns:nm` → 文件 `ns_nm`、namespace `ns_nm`
//   2. `ref()` 生成的引用串前缀与文件 namespace 一致
//   3. `createRoot()` 的 root 带 `$panel_id` + `#title_text` 门控，且重复调用不会产生第二个 root
//   4. `registerAsFormPage()` 真的往 server_form 里追加了 gated factory；没 root 时抛错
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'

import { SapdonCustomUI } from '../dist/ui/systems/custom/sapdonCustomUI.js'
import { ServerFormUI } from '../dist/ui/systems/serverForm/serverFormUI.js'
import { Panel } from '../dist/ui/elements/panel.js'

const OK = existsSync(new URL('../dist/ui/systems/custom/sapdonCustomUI.js', import.meta.url))
const skip = OK ? false : '缺少 dist（先跑 npx tsc && npx tsc-alias）'

test('命名约定：ns:nm → 文件与 namespace 都是 ns_nm', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:shop')
  assert.equal(ui.name, 'shop')
  assert.equal(ui.namespace, 'mymod_shop')
  assert.equal(ui.uiNamespace, 'mymod_shop')
  assert.equal(ui.path, 'ui/')
  assert.equal(ui.panelId, 'sapdon_ui:shop', '表单标题 = MARKER + 屏名')
  assert.equal(ui.toObject().namespace, 'mymod_shop', '产物 namespace 必须是 ns_nm')
})

test('标识串不合法时抛错', { skip }, () => {
  assert.throws(() => new SapdonCustomUI('mymod'), /必须是 "ns:nm"/)
  assert.throws(() => new SapdonCustomUI(':shop'), /必须是 "ns:nm"/)
})

test('ref()：字符串与元素都生成 <ns_nm>.<id>', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:shop')
  assert.equal(ui.ref('title'), 'mymod_shop.title')
  const panel = new Panel('body')
  assert.equal(ui.ref(panel), 'mymod_shop.body')
})

test('addElement / addElements 链式返回自身', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:chain')
  const a = new Panel('a')
  const b = new Panel('b')
  assert.equal(ui.addElement(a), ui)
  assert.equal(ui.addElements([b]), ui)
  assert.equal(ui.getElement('a'), a)
  assert.equal(ui.getElement('b'), b)
})

test('createRoot()：root 带 $panel_id + 标题门控，子项写成引用而非内联', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:rooted')
  const body = new Panel('body')
  ui.addElement(body)

  const root = ui.createRoot({ children: [body] })
  assert.equal(root.id, 'root')
  assert.equal(ui.getElement('root'), root)

  const json = root.serialize().root
  assert.equal(json.$panel_id, 'sapdon_ui:rooted')
  assert.equal(json.$title_text, '#title_text')
  assert.deepEqual(json.bindings[1].target_property_name, '#visible')
  assert.match(json.bindings[1].source_property_name, /sapdon_ui:rooted/)

  // 引用形式：body@mymod_rooted.body（不是把 body 的定义抄进 root）
  const ids = json.controls.map((c) => Object.keys(c)[0])
  assert.deepEqual(ids, ['body@mymod_rooted.body'])
  assert.equal(json.controls[0]['body@mymod_rooted.body'].type, undefined, '引用不内联原定义')
})

test('createRoot()：传未登记的元素实例会自动补登记；字符串指向不存在元素时抛错', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:auto')
  const fresh = new Panel('fresh')
  ui.createRoot({ children: [fresh] })
  assert.equal(ui.getElement('fresh'), fresh, '实例应被自动 addElement')

  assert.throws(() => ui.createRoot({ id: 'root2', children: ['missing'] }), /不存在的元素 "missing"/)
})

test('createRoot() 幂等：第二次返回同一个 root，不产生重复定义', { skip }, () => {
  const ui = new SapdonCustomUI('mymod:idem')
  const first = ui.createRoot()
  const second = ui.createRoot()
  assert.equal(first, second)
  assert.equal(ui.elements.size, 1)
})

test('registerAsFormPage()：没有 root 时抛错，有 root 时向 server_form 追加 factory', { skip }, () => {
  const empty = new SapdonCustomUI('mymod:no_root')
  assert.throws(() => empty.registerAsFormPage(), /先调用 createRoot/)

  const ui = new SapdonCustomUI('mymod:with_root')
  ui.createRoot()
  assert.equal(ui.registerAsFormPage(), ui)

  // factory 挂在 main_screen_content 的 controls 注入里（insert_back），不是独立元素
  const json = ServerFormUI.getSystem().getElement('main_screen_content').serialize()
  const injected = json.main_screen_content.modifications[0].value
  const factory = injected.find((c) => c.sapdon_form_factory_with_root).sapdon_form_factory_with_root
  assert.equal(factory.factory.name, 'server_form_factory')
  assert.equal(
    factory.factory.control_ids.long_form,
    '@mymod_with_root.root',
    'long_form 必须指向本文件的 root'
  )
})
