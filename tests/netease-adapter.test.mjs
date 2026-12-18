// 网易文件层适配的轻量做法（doc/user/guides/components.md 第 4 节）：
//   `node tests/netease-adapter.test.mjs`（需 `npx tsc && npx tsc-alias` 生成 dist/）
//
// 用现有的 `addPacketResolver` 在 core 默认解析器（-100）之前改写序列化后的注册项：
//   物品 → behavior/netease_items_beh + resource/netease_items_res（1.10）
//   方块 → behavior/netease_blocks（1.21.0，容器补 base_block）
//   配方 → behavior/netease_recipes（1.20.10）
//   语言 → resource/texts/zh_CN.lang（format: 'text', ext: 'lang'）
// 不新增包 / 命令 / 入口，产物仍走 validateBuildPacket + CLI 的 writeBuildPacket。
import { test } from 'node:test'
import assert from 'node:assert/strict'

const posts = []
globalThis.fetch = async (url, init) => {
    posts.push({ url: String(url), body: JSON.parse(init.body) })
    return { ok: true, status: 200 }
}

// 必须从 core 入口 import：入口会登记 core 默认解析器（resolveBuild，priority -100），
// 这样贴图图集才会像真实项目里一样由它产出。
const {
    registry, GRegistry, addPacketResolver,
    Item, ItemCategory, ItemComponent, NeteaseItemComponent,
    BasicBlock, BlockComponent, NeteaseBlockComponent,
    AddonRecipeShapeless, ItemTextureManager,
} = await import('../dist/core/index.js')

function installNeteaseAdapter() {
    addPacketResolver(({ entries }) => {
        const files = []
        const consumed = []
        const lang = []

        for (const entry of entries) {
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
    }, { id: 'netease-adapter-test', priority: 10 })
}

installNeteaseAdapter()

const tube = new Item('demo:tube', ItemCategory.Items, 'tube')
tube.addComponent(ItemComponent.setDisplayName('试管'))
tube.addComponent(NeteaseItemComponent.setCustomTips('§7易碎'))
GRegistry.register('demo_tube', 'behavior', 'items/', tube)

const box = new BasicBlock('demo:box', 'construction', ['clay', 'clay', 'clay', 'clay', 'clay', 'clay'])
box.addComponent(NeteaseBlockComponent.setBlockContainer({
    custom_description: '储物箱', screen_name: 'demo.box_screen', container_size: 9,
}))
GRegistry.register('demo_box', 'behavior', 'blocks/', box)

const recipe = new AddonRecipeShapeless('1.20.10', {})
    .identifier('demo:tube').tags(['crafting_table'])
    .ingredients([{ item: 'minecraft:glass' }, { item: 'minecraft:glass' }, { item: 'minecraft:glass' }])
    .output({ item: 'demo:tube', count: 2 })
GRegistry.register('demo_recipe', 'behavior', 'recipes/', recipe)

ItemTextureManager.registerTexture('tube', 'textures/items/tube')

test('addPacketResolver 把注册项改写成网易文件并认领原条目（仍走完整 submit 管线）', () => {
    registry.submit()

    assert.equal(posts.length, 1)
    assert.match(posts[0].url, /submit$/)
    const packet = posts.at(-1).body[0]
    const keyOf = (file) => `${file.root}|${file.path}${file.name}.${file.ext ?? 'json'}`
    const files = Object.fromEntries(packet.files.map((file) => [keyOf(file), file]))

    // 物品：BP + RP，原 items/ 不再出现
    const itemBeh = files['behavior|netease_items_beh/demo_tube.json']
    assert.ok(itemBeh, '应生成 netease_items_beh/demo_tube.json')
    assert.equal(itemBeh.data.format_version, '1.10')
    assert.deepEqual(itemBeh.data['minecraft:item'].description, {
        identifier: 'demo:tube', category: 'items', register_to_create_menu: true,
    })
    assert.equal(itemBeh.data['minecraft:item'].components['minecraft:icon'], 'tube')
    assert.deepEqual(itemBeh.data['minecraft:item'].components['netease:customtips'], { value: '§7易碎' })
    assert.ok(itemBeh.data['minecraft:item'].components['minecraft:max_stack_size'])
    const itemRes = files['resource|netease_items_res/demo_tube.json']
    assert.ok(itemRes, '应生成 netease_items_res/demo_tube.json')
    assert.equal(itemRes.data.format_version, '1.10')
    assert.deepEqual(itemRes.data['minecraft:item'].description, { identifier: 'demo:tube' })
    assert.equal(itemRes.data['minecraft:item'].components['minecraft:icon'], 'tube')
    assert.equal(files['behavior|items/demo_tube.json'], undefined, '原 items/ 条目应被 consumed')

    // 方块：netease_blocks/ + 容器 base_block
    const block = files['behavior|netease_blocks/demo_box.json']
    assert.ok(block, '应生成 netease_blocks/demo_box.json')
    assert.equal(block.data.format_version, '1.21.0')
    assert.equal(block.data['minecraft:block'].description.identifier, 'demo:box')
    assert.equal(block.data['minecraft:block'].description.base_block, 'netease_container')
    assert.deepEqual(block.data['minecraft:block'].components['netease:block_container'], {
        custom_description: '储物箱', screen_name: 'demo.box_screen', container_size: 9,
    })
    assert.equal(files['behavior|blocks/demo_box.json'], undefined)

    // 配方：netease_recipes/
    const recipeFile = files['behavior|netease_recipes/demo_recipe.json']
    assert.ok(recipeFile, '应生成 netease_recipes/demo_recipe.json')
    assert.equal(recipeFile.data.format_version, '1.20.10')
    assert.equal(recipeFile.data['minecraft:recipe_shapeless'].result.item, 'demo:tube')
    assert.equal(files['behavior|recipes/demo_recipe.json'], undefined)

    // 语言：text + .lang
    const lang = files['resource|texts/zh_CN.lang']
    assert.ok(lang, '应生成 texts/zh_CN.lang')
    assert.equal(lang.format, 'text')
    assert.equal(lang.ext, 'lang')
    assert.equal(lang.data, 'item.demo:tube.name=试管\n')

    // 贴图仍由 core 默认解析器产出（未被拦截）
    assert.ok(files['resource|textures/item_texture.json'], 'core 默认解析器应继续产出图集')
    assert.ok(files['resource|textures/terrain_texture.json'])
})

test('网易容器校验失败会在 submit 时中止（不发出 POST）', () => {
    const before = posts.length
    const bad = new BasicBlock('demo:bad', 'construction', ['clay', 'clay', 'clay', 'clay', 'clay', 'clay'])
    bad.addComponent(BlockComponent.setCustomComponentV2('netease:block_container', {
        custom_description: '坏容器', screen_name: 'demo.bad_screen', container_size: 109,
    }))
    GRegistry.register('demo_bad', 'behavior', 'blocks/', bad)

    assert.throws(() => registry.submit(), /demo:bad: container_size 必须是 1\.\.108/)
    assert.equal(posts.length, before, '校验失败时不应发出构建包')
})
