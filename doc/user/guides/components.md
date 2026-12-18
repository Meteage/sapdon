# 用自己的一套组件替换默认组件（例如兼容网易组件）

做完这一步，你的 `main.ts` 里创建方块/物品时，`BlockComponent.setGeometry(...)` 这类调用（包括框架自己加的默认组件）会走你注册的实现，产物里写出的是你要的组件 JSON。

适用场景：目标引擎不支持某些原版 `minecraft:*` 组件，或者你要改用 `netease:*` 这类扩展组件。组件工厂本身只返回 `Map<组件 id, 值>`，替换单位是方法：

| 组件族 | 方法所在的类 | 对应引擎对象 |
|---|---|---|
| `block` | `BlockComponent` | 方块 `components` / 变体 `components` / `traits` |
| `item` | `ItemComponent` | 物品 `components` |
| `entity` | `EntityComponent` | 实体 `components` / 组件组 |
| `biome` | `BiomeComponent` | 生物群系 `components` |

## 1. 只换一个方法

在 `main.ts` 顶部（创建任何方块/物品之前）调用 `overrideComponent`：

```ts
import { overrideComponent } from '@sapdon/core'

overrideComponent('block', 'setGeometry', (identifier) => {
  return new Map([['netease:geometry', { identifier }]])
})
```

之后 `BlockComponent.setGeometry('minecraft:geometry.full_block')` 返回 `netease:geometry`；`BasicBlock` 构造函数自动加的那个 geometry 也会变。没覆盖的方法继续走原版实现。

确认方式：构建后打开 `dev/<项目名>_BP/blocks/<方块>.json`，`components` 里出现 `netease:geometry`、没有 `minecraft:geometry`。

## 2. 换一整套：写一个自己的组件包

把差异方法放进一个独立的 npm 包（比如 `your-netease-components`），组件层只依赖 `@sapdon/components`；如果还要改文件路径或格式（见下一节），再依赖 `@sapdon/core` 的 `addPacketResolver`：

```ts
// your-netease-components/src/index.ts
import {
  defineComponentProvider,
  setComponentProviders,
  registerComponentTransform,
} from '@sapdon/components'

export const NeteaseBlockComponent = defineComponentProvider('block', {
  setGeometry: (identifier) => new Map([['netease:geometry', { identifier }]]),
  setCollisionBoxCustom: (origin, size) => new Map([['netease:aabb', { origin, size }]]),
  // 其余方法（material_instances、light_emission 等）自动回落到原生实现
})

export function installNeteaseComponents() {
  setComponentProviders({ block: NeteaseBlockComponent })
  // 不走组件工厂的硬编码组件用 transform 钩子统一改写/丢弃
  registerComponentTransform('block', (map, ctx) => {
    if (ctx.kind !== 'components' && ctx.kind !== 'permutation') return null
    const out = new Map()
    for (const [key, value] of map) {
      if (key === 'minecraft:collision_box') out.set('netease:aabb', value)
      else out.set(key, value)
    }
    return out
  })
}
```

项目里：

```ts
import { installNeteaseComponents } from 'your-netease-components'

installNeteaseComponents()
// 后面照常写 BlockAPI.createBlock(...) / new Item(...) / registry.submit()
```

几个细节：

- `defineComponentProvider(family, partial)` 返回一个合并对象：写了的方法用你的，没写的回落到 `@sapdon/components` 的原生实现；你也可以直接调 `NeteaseBlockComponent.setMaterialInstances(...)`。
- 直接传普通对象给 `setComponentProviders` 也行：`setComponentProviders({ block: { setGeometry: (...) => ... } })`。同一族再次调用 `setComponentProviders` 会清掉该族之前的 `overrideComponent` 覆盖。
- 四族方法名与原生类一致（`@sapdon/components` 的 `.d.ts` 有完整签名）；未原生存在的方法名会抛错。
- 框架已内置网易扩展组件接口，无需自己重写（`@sapdon/components` 导出，`@sapdon/core` 也 re-export；完整方法列表见 `src/components/netease/item.ts` / `block.ts`）：
  - `NeteaseItemComponent`：通用组件 `setAllowOffhand` / `setCooldown` / `setCustomTips` / `setEnchantMaterial` / `setFireResistant` / `setFuel` / `setCompostable` / `setShowInHand` / `setRenderOffsets` / `setInitialUserData`；特殊类型组件 `setWeapon` / `setArmor` / `setEgg` / `setRangedWeapon` / `setBucket` / `setShield` / `setProjectileItem`（`netease:projectile`，与 vanilla `setProjectile` 区分）/ `setChargeable` / `setFishingHook`；资源包组件 `setFrameAnimation` / `setFrameAnimInScene`。
  - `NeteaseBlockComponent`：`setAabb` / `setFaceDirectional` / `setFuel` / `setRenderLayer` / `setSolid` / `setPathable` / `setTier` / `setNeteaseBlockEntity`（`netease:block_entity`，与 vanilla `setBlockEntity` 区分）/ `setRandomTick` / `setRedstoneProperty` / `setNeighborChangedSendToScript` / `setFireResistant` / `setConnection` / `setBlockProperties` / `setOnStandOn` / `setOnStepOn` / `setOnStepOff` / `setOnBeforeFallOn` / `setOnAfterFallOn` / `setOnEntityInside` / `setCustomTips`（注意是 `netease:custom_tips`）/ `setListenBlockRemove` / `setMayPlaceOn` / `setBlockContainer` / `setRedstone` / `setWaterDestory` / `setWaterOnly` / `setWaterSource` / `setWaterFlowSource` / `setSnowRecoverAble` / `setCanBuiltOver` / `setBlockCraftingTable` / `setMobSpawner` / `setPortal` / `setTransform` / `setLiquid` / `setFall`。
  - `NeteaseBlockComponent.setBlockContainer({ custom_description?, screen_name, container_size, hopper? })` → `netease:block_container`：`screen_name` 须为 `namespace.screenName`，`container_size` 为 1–108 整数（与 UI 槽位匹配），`hopper` 可选（`input` / `input_slot` / `output` / `output_slot`）。
  - 两者用 `defineComponentProvider` 定义：未改动的方法自动回落 vanilla（可直接调 `NeteaseBlockComponent.setGeometry(...)` 等），也可整体传给 `setComponentProviders`。特殊类型组件的 `custom_item_type` / `base_block` 属于 description 字段，由文件层 resolver 处理。
- 适配包依赖 `@sapdon/components` 即可；npm 没去重、包内带了自己的副本也没关系，注册表状态通过 `globalThis[Symbol.for('sapdon.components.registry')]` 共享。
- 包名包含 `@sapdon/` 时，构建脚本把它当外部依赖从项目 `node_modules` 解析；其他包名会被打进 `main` 的临时产物。两种命名都能用。

## 3. 改写硬编码组件

`TileBlock` 的实体模板、`minecraft:block_sensor`、方块旋转/朝向的 `traits` 不走组件工厂，用 `registerComponentTransform` 处理：

- 钩子收到的第一个参数是 `Map<组件 id, 值>`，第二个参数是 `{ family, kind, owner?, name? }`。
- `kind` 取值：`components`、`permutation`、`trait`、`component_group`。
- 返回新 `Map` 或可迭代的 `[key, value]` 覆盖结果；返回 `null` / `undefined` 表示不改。
- 生效位置：`BasicBlock.addComponent` / `addPermutation` / `registerTrait`、`Item.addComponent`、`BasicEntity` 构造参数（`components` / `component_groups`）与 `addComponent` / `addComponentGroup`、`Biome.addComponent`。`TileBehData.events` 目前不过钩子。
- `registerComponentTransform` 返回一个注销函数；`clearComponentTransforms(family?)` 清空；`resetComponentProviders()` 只清 provider 与单方法覆盖，不清 transform。

检查方式：构建并查看 `dev/<项目名>_BP/blocks/<方块>.json`（或 `entities/`、`items/`），确认被改写的 key 出现在正确位置、不再出现的原 key 已消失。

## 4. 文件层差异：用 `addPacketResolver` 产出网易目录结构

组件只决定 `components` 里的内容。网易的**文件层**还有一些不同：物品要拆成 `netease_items_beh/` 与 `netease_items_res/` 两个文件、`format_version: 1.10`、description 用 `category` / `register_to_create_menu`；方块进 `netease_blocks/`、`format_version: 1.21.0`、容器要 `description.base_block: 'netease_container'`；配方进 `netease_recipes/`。

这些不需要另起一套构建系统，在适配包里登记一个 `addPacketResolver` 即可：它在 core 默认解析器（优先级 `-100`）之前拿到**已经 `toObject()` 过的注册项**，把条目改写成网易文件并列出 `consumed`（认领掉原条目）；产物仍会经过包校验和 CLI 的写盘 / 陈旧产物清理 / `res/` 同步 / HMR。

```ts
// your-netease-components/index.ts
import { addPacketResolver } from '@sapdon/core'

export function installNeteaseAdapter() {
  addPacketResolver(({ entries }) => {
    const files = []
    const consumed = []
    const lang = []

    for (const entry of entries) {
      // 物品：一份 BP + 一份 RP
      if (entry.root === 'behavior' && entry.path === 'items/') {
        const src = entry.data['minecraft:item']
        const id = src.description.identifier
        const menu = src.description.menu_category ?? {}
        const description = { identifier: id }
        if (menu.category !== undefined) description.category = menu.category
        if (menu.is_hidden_in_commands !== undefined) {
          description.register_to_create_menu = !menu.is_hidden_in_commands
        }
        files.push({
          root: 'behavior', path: 'netease_items_beh/', name: entry.name,
          data: { format_version: '1.10', 'minecraft:item': { description, components: src.components } },
        })
        files.push({
          root: 'resource', path: 'netease_items_res/', name: entry.name,
          data: {
            format_version: '1.10',
            'minecraft:item': {
              description: { identifier: id },
              components: { 'minecraft:icon': src.components?.['minecraft:icon'] },
            },
          },
        })
        const label = src.components?.['minecraft:display_name']?.value ?? id
        lang.push(`item.${id}.name=${label}`)
        consumed.push(entry)
        continue
      }

      // 方块：netease_blocks/
      if (entry.root === 'behavior' && entry.path === 'blocks/') {
        const src = entry.data['minecraft:block']
        const components = { ...src.components }
        const container = components['netease:block_container']
        if (container !== undefined) {
          if (!Number.isInteger(container.container_size) || container.container_size < 1 || container.container_size > 108) {
            throw new Error(`${src.description.identifier}: container_size 必须是 1..108`)
          }
          if (typeof container.screen_name !== 'string' || !/^[\w-]+\.[\w.-]+$/.test(container.screen_name)) {
            throw new Error(`${src.description.identifier}: screen_name 必须是 namespace.screen 格式`)
          }
        }
        files.push({
          root: 'behavior', path: 'netease_blocks/', name: entry.name,
          data: {
            format_version: '1.21.0',
            'minecraft:block': {
              ...src,
              description: {
                ...src.description,
                ...(container !== undefined ? { base_block: 'netease_container' } : {}),
              },
              components,
            },
          },
        })
        consumed.push(entry)
        continue
      }

      // 配方：netease_recipes/
      if (entry.root === 'behavior' && entry.path === 'recipes/') {
        files.push({
          root: 'behavior', path: 'netease_recipes/', name: entry.name,
          data: { ...entry.data, format_version: '1.20.10' },
        })
        consumed.push(entry)
      }
    }

    if (lang.length > 0) {
      files.push({
        root: 'resource', path: 'texts/', name: 'zh_CN',
        format: 'text', ext: 'lang', data: lang.join('\n') + '\n',
      })
    }
    return { files, consumed }
  }, { id: 'netease', priority: 10 })
}
```

`main.ts` 里在创建内容之前调用 `installNeteaseAdapter()`，然后照常 `BlockAPI` / `ItemAPI` / `registry.submit()`。几个约定：

- `addPacketResolver(fn, { id, priority })`：`priority` 越大越先执行（core 兜底是 `-100`）；同一 `id` 重复登记会替换旧实现，热重载不会叠加。
- 返回值 `files` 的每一项是 `{ root: 'behavior' | 'resource', path, name, data, format?, ext? }`；默认按 JSON 写，文本（如 `.lang`）用 `format: 'text'` + `ext`。
- 返回 `consumed` 里的条目不会落到原路径（`items/` 等），也不会再交给后面的解析器；不写 `consumed` 时，同 `root|path|name` 的文件也会自动认领。
- 贴图不用拦截：`ItemTextureManager` / `TerrainTextureManager` 注册的图集仍由 core 默认解析器写到 `RP/textures/*_texture.json`。
- 网易容器方块用内置的 `NeteaseBlockComponent.setBlockContainer({ custom_description?, screen_name, container_size, hopper? })` 挂组件（等价于 `setCustomComponentV2('netease:block_container', ...)`，但自带校验）；`base_block` 由上面的 resolver 补上。物品的 `netease:customtips` 用 `NeteaseItemComponent.setCustomTips('§7易碎')`。

确认方式：构建后看 `dev/<项目名>_BP/netease_items_beh/`、`netease_blocks/`、`netease_recipes/` 和 `dev/<项目名>_RP/netease_items_res/`、`texts/zh_CN.lang`；原来的 `items/`、`blocks/`、`recipes/` 下不再出现这些文件。框架侧回归用例见 `node tests/netease-adapter.test.mjs`（用替换 `fetch` 的方式直接断言提交的 BuildPacket）。

## 5. 没生效时查什么

- 确认 `install*()` / `overrideComponent(...)` 在 `main.ts` **创建对象之前**执行，而不是写在 `registry.submit()` 之后。
- `setComponentProviders` 的 key 只能是 `block` / `item` / `entity` / `biome`，未知 key 会直接抛错。
- `overrideComponent` 的方法名拼错会抛 `没有组件方法`，错误信息里列出该族可用方法。
- 测试自己的替换：可以在项目里调用 `resetComponentProviders()` 与 `clearComponentTransforms()` 后对比产物；框架侧回归判据是 `node tests/components-registry.test.mjs`。
