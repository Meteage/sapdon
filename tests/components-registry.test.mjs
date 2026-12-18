// `@sapdon/components` 组件抽离 + 可替换机制的进程内验证：
//   `npx tsc && npx tsc-alias && node tests/components-registry.test.mjs`
//
// 覆盖：
//   1. 默认门面输出与 vanilla 逐字段一致；旧深路径 re-export 是同一门面
//   2. overrideComponent 单方法覆盖 → 用户调用与 core 内部默认组件同时生效
//   3. setComponentProviders 整族替换（含 defineComponentProvider 部分覆盖/回落）
//   4. registerComponentTransform 改写/丢弃硬编码组件（components/permutation/trait/
//      entity 构造参数/component_group），无钩子时原样返回
//   5. 非法入参报错；reset/卸载钩子恢复
import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'

const {
    BlockComponent,
    ItemComponent,
    EntityComponent,
    BiomeComponent,
    VanillaBlockComponent,
    VanillaItemComponent,
    VanillaEntityComponent,
    VanillaBiomeComponent,
    setComponentProviders,
    overrideComponent,
    resetComponentProviders,
    defineComponentProvider,
    registerComponentTransform,
    clearComponentTransforms,
    applyComponentTransforms,
    NeteaseBlockComponent,
    NeteaseItemComponent,
} = await import('../dist/components/index.js')

const { BasicBlock } = await import('../dist/core/block/basicBlock.js')
const { Item } = await import('../dist/core/item/item.js')
const { ItemCategory } = await import('../dist/core/item/types.js')
const { BasicEntity } = await import('../dist/core/entity/basicEntity.js')
const { Biome } = await import('../dist/core/biome/biome.js')

const TEX = ['t0', 't1', 't2', 't3', 't4', 't5']

beforeEach(() => {
    resetComponentProviders()
    clearComponentTransforms()
})

afterEach(() => {
    resetComponentProviders()
    clearComponentTransforms()
})

test('默认门面与 vanilla 输出一致', () => {
    assert.deepEqual(
        [...BlockComponent.setGeometry('minecraft:geometry.full_block')],
        [...VanillaBlockComponent.setGeometry('minecraft:geometry.full_block')]
    )
    assert.deepEqual(
        [...BlockComponent.setCollisionBoxCustom([-8, 0, -8], [16, 16, 16])],
        [...VanillaBlockComponent.setCollisionBoxCustom([-8, 0, -8], [16, 16, 16])]
    )
    assert.deepEqual([...ItemComponent.setIcon('tex')], [...VanillaItemComponent.setIcon('tex')])
    assert.deepEqual(
        [...ItemComponent.setMaxStackSize(16)],
        [...VanillaItemComponent.setMaxStackSize(16)]
    )
    assert.deepEqual(
        [...EntityComponent.setPhysics(false, false)],
        [...VanillaEntityComponent.setPhysics(false, false)]
    )
    assert.deepEqual(
        [...BiomeComponent.setClimate(0.5, 0.2, 0.8)],
        [...VanillaBiomeComponent.setClimate(0.5, 0.2, 0.8)]
    )
})

test('旧深路径 shim 与 @sapdon/components 导出的是同一个门面', async () => {
    const blockShim = await import('../dist/core/block/blockComponent.js')
    const itemShim = await import('../dist/core/item/itemComponents.js')
    const entityShim = await import('../dist/core/entity/componets/entityComponet.js')
    const biomeShim = await import('../dist/core/biome/biomeComponent.js')
    assert.equal(blockShim.BlockComponent, BlockComponent)
    assert.equal(itemShim.ItemComponent, ItemComponent)
    assert.equal(entityShim.EntityComponent, EntityComponent)
    assert.equal(biomeShim.BiomeComponent, BiomeComponent)
})

test('overrideComponent：只改一个方法，用户调用与 core 默认组件同时生效', () => {
    overrideComponent('item', 'setIcon', (texture) => new Map([['netease:icon', { texture }]]))

    // 用户直接调用门面
    const userMap = ItemComponent.setIcon('foo')
    assert.equal(userMap.has('minecraft:icon'), false)
    assert.deepEqual(userMap.get('netease:icon'), { texture: 'foo' })
    // 未覆盖的方法仍走 vanilla
    assert.equal(ItemComponent.setMaxStackSize(10).get('minecraft:max_stack_size'), 10)

    // core 内部默认组件（Item 构造函数）也走覆盖后的实现
    const item = new Item('test:overridden', ItemCategory.Items, 'tex')
    const json = item.toObject()['minecraft:item'].components
    assert.deepEqual(json['netease:icon'], { texture: 'tex' })
    assert.equal('minecraft:icon' in json, false)
    assert.equal(json['minecraft:max_stack_size'], 64)

    // reset 后恢复 vanilla
    resetComponentProviders()
    assert.equal(ItemComponent.setIcon('tex').get('minecraft:icon'), 'tex')
})

test('overrideComponent：block 族的默认 geometry 也随覆盖变化', () => {
    overrideComponent('block', 'setGeometry', (identifier) => new Map([['netease:geometry', identifier]]))
    const block = new BasicBlock('test:block', 'construction', [...TEX])
    assert.equal(block.components.has('minecraft:geometry'), false)
    assert.equal(block.components.get('netease:geometry'), 'minecraft:geometry.full_block')
    assert.ok(block.components.has('minecraft:material_instances'), '未覆盖的默认组件仍走 vanilla')
})

test('defineComponentProvider：部分覆盖 + 未写方法回落 vanilla，可直接调用也可注册', () => {
    const provider = defineComponentProvider('block', {
        setGeometry: (identifier) => new Map([['netease:geo', identifier]]),
    })
    // 直接调用
    assert.equal(provider.setGeometry('x').get('netease:geo'), 'x')
    assert.equal(provider.setLightEmission(7).get('minecraft:light_emission'), 7)

    // 整族注册
    setComponentProviders({ block: provider })
    assert.equal(BlockComponent.setGeometry('y').get('netease:geo'), 'y')
    assert.equal(BlockComponent.setLightEmission(3).get('minecraft:light_emission'), 3)

    // 普通对象（不经过 defineComponentProvider）也可以作为整族实现
    setComponentProviders({ block: { setGeometry: () => new Map([['netease:plain', true]]) } })
    assert.equal(BlockComponent.setGeometry('z').get('netease:plain'), true)
    assert.equal(BlockComponent.setLightEmission(4).get('minecraft:light_emission'), 4)

    // setComponentProviders 会清掉该族之前的单方法覆盖
    overrideComponent('block', 'setLightEmission', () => new Map([['minecraft:light_emission', 15]]))
    assert.equal(BlockComponent.setLightEmission(1).get('minecraft:light_emission'), 15)
    setComponentProviders({ block: { setLightEmission: () => new Map([['netease:light', 9]]) } })
    assert.equal(BlockComponent.setLightEmission(1).get('netease:light'), 9)
})

test('实体与生物群系的整族替换也生效', () => {
    setComponentProviders({
        entity: defineComponentProvider('entity', {
            setPhysics: () => new Map([['netease:physics', false]]),
        }),
        biome: defineComponentProvider('biome', {
            setClimate: () => new Map([['netease:climate', true]]),
        }),
    })
    const entity = new BasicEntity('test:entity')
    entity.addComponent(EntityComponent.setPhysics(true, true))
    assert.deepEqual(entity.components.get('netease:physics'), false)

    const biome = new Biome('test:biome')
    biome.addComponent(BiomeComponent.setClimate(0.1, 0.2, 0.3))
    assert.equal(biome.components.get('netease:climate'), true)
})

test('非法入参报错（未知族 / 未知方法 / 非函数）', () => {
    assert.throws(() => setComponentProviders({ nope: {} }), /未知的组件族/)
    assert.throws(() => setComponentProviders(null), /setComponentProviders/)
    assert.throws(() => setComponentProviders({ block: 'not-object' }), /block 的实现必须是对象/)
    assert.throws(() => setComponentProviders({ block: { setGeometry: 1 } }), /必须是函数/)
    assert.throws(() => overrideComponent('block', 'setNotAComponent', () => new Map()), /没有组件方法/)
    assert.throws(() => overrideComponent('nope', 'setGeometry', () => new Map()), /未知的组件族/)
    assert.throws(() => overrideComponent('block', 'setGeometry', 'nope'), /实现必须是函数/)
    assert.throws(() => defineComponentProvider('block', { setGeometry: 1 }), /必须是函数/)
    assert.throws(() => registerComponentTransform('block', 1), /必须是函数/)
})

test('无 transform 时 applyComponentTransforms 原样返回入参（不复制、不改写）', () => {
    const map = new Map([['minecraft:geometry', { identifier: 'x' }]])
    assert.equal(applyComponentTransforms('block', map, { kind: 'components' }), map)
    const obj = { 'minecraft:geometry': { identifier: 'x' } }
    assert.equal(applyComponentTransforms('block', obj, { kind: 'components' }), obj)
})

test('registerComponentTransform：改写/丢弃 block 的组件、变体与 trait', () => {
    const contexts = []
    const undo = registerComponentTransform('block', (map, ctx) => {
        contexts.push(`${ctx.family}:${ctx.kind}`)
        const out = new Map()
        for (const [key, value] of map) {
            if (key === 'minecraft:geometry') continue
            if (key === 'minecraft:collision_box') out.set('netease:aabb', value)
            else if (key === 'minecraft:placement_direction') out.set('netease:face_directional', value)
            else out.set(key, value)
        }
        return out
    })

    const block = new BasicBlock('test:transformed', 'construction', [...TEX])
    assert.equal(block.components.has('minecraft:geometry'), false, '默认 geometry 被丢弃')
    assert.ok(block.components.has('minecraft:material_instances'))

    block.addComponent(new Map([['minecraft:collision_box', { origin: [0, 0, 0], size: [16, 16, 16] }]]))
    assert.deepEqual(block.components.get('netease:aabb'), { origin: [0, 0, 0], size: [16, 16, 16] })
    assert.equal(block.components.has('minecraft:collision_box'), false)

    block.addPermutation('q.x == 1', new Map([['minecraft:geometry', { identifier: 'g' }]]))
    assert.deepEqual(block.permutations[0], { condition: 'q.x == 1', components: {} })

    block.registerTrait('minecraft:placement_direction', { enabled_states: ['minecraft:cardinal_direction'] })
    assert.ok(block.traits.has('netease:face_directional'))
    assert.equal(block.traits.has('minecraft:placement_direction'), false)

    assert.ok(contexts.includes('block:components'))
    assert.ok(contexts.includes('block:permutation'))
    assert.ok(contexts.includes('block:trait'))

    // 注销钩子后默认行为恢复
    undo()
    const plain = new BasicBlock('test:plain', 'construction', [...TEX])
    assert.ok(plain.components.has('minecraft:geometry'))
})

test('registerComponentTransform：实体构造参数 / component_group / 后续 addComponent 均可改写', () => {
    registerComponentTransform('entity', (map, ctx) => {
        if (ctx.kind === 'component_group' && ctx.name === 'item_despawn') {
            return new Map([...map].filter(([key]) => key !== 'minecraft:transformation'))
        }
        const out = new Map()
        for (const [key, value] of map) {
            if (key === 'minecraft:inventory') out.set('netease:inventory', value)
            else out.set(key, value)
        }
        return out
    })

    const entity = new BasicEntity('test:entity', {}, {
        components: { 'minecraft:inventory': { inventory_size: 27 }, 'minecraft:physics': {} },
        component_groups: {
            item_despawn: {
                'minecraft:transformation': { drop_inventory: true },
                'minecraft:instant_despawn': {},
            },
        },
    })
    assert.deepEqual(entity.components.get('netease:inventory'), { inventory_size: 27 })
    assert.equal(entity.components.has('minecraft:inventory'), false)
    assert.equal('minecraft:transformation' in entity.component_groups.get('item_despawn'), false)
    assert.ok('minecraft:instant_despawn' in entity.component_groups.get('item_despawn'))

    entity.addComponent(new Map([['minecraft:inventory', { inventory_size: 9 }]]))
    assert.deepEqual(entity.components.get('netease:inventory'), { inventory_size: 9 })

    entity.addComponentGroup('grp', new Map([['minecraft:inventory', { inventory_size: 5 }]]))
    assert.equal(entity.component_groups.get('grp').get('netease:inventory').inventory_size, 5)
})

test('registerComponentTransform：item / biome 的 addComponent 走钩子', () => {
    registerComponentTransform('item', (map) => new Map(
        [...map].map(([key, value]) => [key === 'minecraft:icon' ? 'netease:icon' : key, value])
    ))
    registerComponentTransform('biome', () => new Map([['netease:climate', { ok: true }]]))

    const item = new Item('test:item', ItemCategory.Items, 'tex')
    assert.equal(item.toObject()['minecraft:item'].components['netease:icon'], 'tex')
    assert.equal('minecraft:icon' in item.toObject()['minecraft:item'].components, false)

    const biome = new Biome('test:biome')
    biome.addComponent(BiomeComponent.setClimate(0.1, 0.2, 0.3))
    assert.deepEqual(biome.components.get('netease:climate'), { ok: true })
})

test('clearComponentTransforms 支持按族清理；transform 返回 null/undefined 表示不改', () => {
    registerComponentTransform('item', () => null)
    const item = new Item('test:item', ItemCategory.Items, 'tex')
    assert.ok(item.components.has('minecraft:icon'))

    const undo = registerComponentTransform('item', () => new Map([['netease:only', 1]]))
    clearComponentTransforms('item')
    const item2 = new Item('test:item2', ItemCategory.Items, 'tex')
    assert.ok(item2.components.has('minecraft:icon'))
    undo() // 清理后调用注销函数不抛错
})

test('注册表状态挂在 globalThis[Symbol.for("sapdon.components.registry")] 上', () => {
    const state = globalThis[Symbol.for('sapdon.components.registry')]
    assert.ok(state && typeof state === 'object')
})

test('网易物品/方块组件接口：netease:customtips / netease:block_container（含校验与 vanilla 回落）', () => {
    const tips = NeteaseItemComponent.setCustomTips('§7易碎')
    assert.deepEqual(tips.get('netease:customtips'), { value: '§7易碎' })
    assert.equal(NeteaseItemComponent.setIcon('tex').get('minecraft:icon'), 'tex')
    assert.throws(() => NeteaseItemComponent.setCustomTips(''), /value/)
    assert.throws(() => NeteaseItemComponent.setCustomTips('   '), /value/)
    assert.throws(() => NeteaseItemComponent.setCustomTips(123), /value/)

    const container = NeteaseBlockComponent.setBlockContainer({
        custom_description: '样本箱', screen_name: 'lab.box_screen', container_size: 9,
    })
    assert.deepEqual(container.get('netease:block_container'), {
        custom_description: '样本箱', screen_name: 'lab.box_screen', container_size: 9,
    })
    assert.equal(NeteaseBlockComponent.setGeometry('geometry.x').get('minecraft:geometry').identifier, 'geometry.x')
    assert.equal(NeteaseBlockComponent.setLightEmission(7).get('minecraft:light_emission'), 7)
    for (const bad of [
        null, [], 'x',
        { custom_description: 'x', screen_name: 'bad', container_size: 9 },
        { custom_description: 'x', screen_name: 'a.b', container_size: 0 },
        { custom_description: 'x', screen_name: 'a.b', container_size: 109 },
        { custom_description: 'x', screen_name: 'a.b', container_size: 1.5 },
        { custom_description: '', screen_name: 'a.b', container_size: 1 },
        { custom_description: 'x', screen_name: 'a.b' },
    ]) {
        assert.throws(() => NeteaseBlockComponent.setBlockContainer(bad))
    }

    setComponentProviders({ block: NeteaseBlockComponent, item: NeteaseItemComponent })
    const block = new BasicBlock('test:netease', 'construction', [...TEX])
    block.addComponent(NeteaseBlockComponent.setBlockContainer({
        custom_description: '储物箱', screen_name: 'test.ui', container_size: 27,
    }))
    assert.deepEqual(block.components.get('netease:block_container'), {
        custom_description: '储物箱', screen_name: 'test.ui', container_size: 27,
    })
    assert.ok(block.components.has('minecraft:geometry'), '未覆盖的默认组件仍走 vanilla')
    const item = new Item('test:netease_item', ItemCategory.Items, 'tex')
    item.addComponent(NeteaseItemComponent.setCustomTips('§a可用'))
    assert.deepEqual(item.components.get('netease:customtips'), { value: '§a可用' })
    assert.equal(item.components.get('minecraft:icon'), 'tex')
})
