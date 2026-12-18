// 网易物品/方块扩展组件接口（`src/components/netease/item.ts` / `block.ts`）：
//   `node tests/netease-components.test.mjs`（需 `npx tsc && npx tsc-alias` 生成 dist/）
// 组件名与结构依据网易官方文档：guide/item-components-ref.html、guide/block-components-ref.html
// 及各特殊物品/方块专题页（container_size 1..108、weapon/armor/egg/bucket/shield/fishing_rod 等）。
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { NeteaseItemComponent, NeteaseBlockComponent } = await import('../dist/components/index.js')

/** 断言返回单组件 Map 并取回值 */
function one(map, key) {
    assert.ok(map instanceof Map, '应返回 Map')
    assert.equal(map.size, 1)
    assert.equal(map.has(key), true, `应包含组件 ${key}，实际：${[...map.keys()].join(', ')}`)
    return map.get(key)
}

test('物品通用组件：allow_offhand / cooldown / customtips / enchant_material / fire_resistant / fuel / compostable / show_in_hand', () => {
    assert.deepEqual(one(NeteaseItemComponent.setAllowOffhand(true), 'netease:allow_offhand'), { value: true })
    assert.deepEqual(one(NeteaseItemComponent.setCooldown(), 'netease:cooldown'), { category: 'item', duration: 0 })
    assert.deepEqual(one(NeteaseItemComponent.setCooldown({ category: 'skill', duration: 10 }), 'netease:cooldown'), {
        category: 'skill', duration: 10,
    })
    assert.deepEqual(one(NeteaseItemComponent.setCustomTips('§7易碎'), 'netease:customtips'), { value: '§7易碎' })
    assert.deepEqual(one(NeteaseItemComponent.setEnchantMaterial(false), 'netease:enchant_material'), { value: false })
    assert.deepEqual(one(NeteaseItemComponent.setFireResistant(true), 'netease:fire_resistant'), { value: true })
    assert.deepEqual(one(NeteaseItemComponent.setFuel(3.5), 'netease:fuel'), { duration: 3.5 })
    assert.equal(one(NeteaseItemComponent.setCompostable(48), 'netease:compostable'), 48)
    assert.deepEqual(one(NeteaseItemComponent.setShowInHand(false), 'netease:show_in_hand'), { value: false })

    // 与 vanilla 同名方法的行为差异（覆盖为 netease:* 组件；未覆盖方法仍回落 vanilla）
    assert.ok(NeteaseItemComponent.setCompostable(10).has('netease:compostable'))
    assert.equal(NeteaseItemComponent.setIcon('tex').get('minecraft:icon'), 'tex')
    assert.equal(NeteaseItemComponent.setMaxStackSize(16).get('minecraft:max_stack_size'), 16)

    for (const fn of [
        () => NeteaseItemComponent.setAllowOffhand('yes'),
        () => NeteaseItemComponent.setCooldown({ duration: -1 }),
        () => NeteaseItemComponent.setCooldown({ duration: 1.5 }),
        () => NeteaseItemComponent.setCooldown({ category: '' }),
        () => NeteaseItemComponent.setCustomTips(''),
        () => NeteaseItemComponent.setEnchantMaterial(1),
        () => NeteaseItemComponent.setFireResistant('true'),
        () => NeteaseItemComponent.setFuel(-1),
        () => NeteaseItemComponent.setCompostable(101),
        () => NeteaseItemComponent.setCompostable(1.5),
        () => NeteaseItemComponent.setShowInHand(null),
        () => NeteaseItemComponent.setCooldown({ nope: 1 }),
    ]) assert.throws(fn)
})

test('物品 render_offsets / initial_user_data', () => {
    assert.deepEqual(one(NeteaseItemComponent.setRenderOffsets(), 'netease:render_offsets'), {
        controller_position_adjust: [0.0, 0.0, 0.0],
        controller_rotation_adjust: [0.0, 0.0, 0.0],
        controller_scale: 1.0,
    })
    assert.deepEqual(one(NeteaseItemComponent.setRenderOffsets({
        controller_position_adjust: [0, 0.1, 0],
        controller_rotation_adjust: [0, -45, 0],
        controller_scale: 1.5,
    }), 'netease:render_offsets'), {
        controller_position_adjust: [0, 0.1, 0],
        controller_rotation_adjust: [0, -45, 0],
        controller_scale: 1.5,
    })
    assert.throws(() => NeteaseItemComponent.setRenderOffsets({ controller_position_adjust: [0, 0] }))
    assert.throws(() => NeteaseItemComponent.setRenderOffsets({ controller_scale: -1 }))

    const data = one(NeteaseItemComponent.setInitialUserData({
        display: { Name: '宝石剑', Lore: ['第一行', '第二行'], ShowInHand: true },
        ench: [{ id: { __type__: 2, __value__: 12 }, lvl: 10 }],
        'minecraft:keep_on_death': true,
        'minecraft:item_lock': 2,
    }), 'netease:initial_user_data')
    assert.deepEqual(data, {
        display: { Name: '宝石剑', Lore: ['第一行', '第二行'], ShowInHand: true },
        ench: [{ id: { __type__: 2, __value__: 12 }, lvl: 10 }],
        'minecraft:keep_on_death': true,
        'minecraft:item_lock': 2,
    })
    assert.throws(() => NeteaseItemComponent.setInitialUserData({ 'minecraft:item_lock': 3 }))
    assert.throws(() => NeteaseItemComponent.setInitialUserData({ display: { Lore: 'x' } }))
    assert.throws(() => NeteaseItemComponent.setInitialUserData({ nope: 1 }))
})

test('物品特殊类型组件：weapon / armor / egg / ranged_weapon / bucket / shield / projectile_item / chargeable', () => {
    assert.deepEqual(one(NeteaseItemComponent.setWeapon({
        type: 'sword', level: 3, speed: 8, attack_damage: 7, enchantment: 10,
    }), 'netease:weapon'), {
        type: 'sword', level: 3, speed: 8, attack_damage: 7, enchantment: 10,
    })
    assert.deepEqual(one(NeteaseItemComponent.setWeapon({ type: 'hatchet', level: 0 }), 'netease:weapon'), {
        type: 'hatchet', level: 0, speed: 0, attack_damage: 0, enchantment: 0,
    })
    assert.throws(() => NeteaseItemComponent.setWeapon({ type: 'axe', level: 1 }))
    assert.throws(() => NeteaseItemComponent.setWeapon({ type: 'sword', level: 5 }))
    assert.throws(() => NeteaseItemComponent.setWeapon({ type: 'sword', level: 1, attack_damage: -1 }))

    assert.deepEqual(one(NeteaseItemComponent.setArmor({
        armor_slot: 0, defense: 3, enchantment: 10, toughness: 2, knockback_resistance: 0.1,
    }), 'netease:armor'), {
        defense: 3, enchantment: 10, armor_slot: 0, toughness: 2, knockback_resistance: 0.1,
    })
    assert.deepEqual(one(NeteaseItemComponent.setArmor({ armor_slot: 3 }), 'netease:armor'), {
        defense: 0, enchantment: 0, armor_slot: 3, toughness: 0, knockback_resistance: 0,
    })
    assert.throws(() => NeteaseItemComponent.setArmor({ armor_slot: 4 }))
    assert.throws(() => NeteaseItemComponent.setArmor({ armor_slot: 1, toughness: 21 }))
    assert.throws(() => NeteaseItemComponent.setArmor({ armor_slot: 1, knockback_resistance: 1.1 }))

    assert.deepEqual(one(NeteaseItemComponent.setEgg('mymod:squirrel'), 'netease:egg'), { entity: 'mymod:squirrel' })
    assert.throws(() => NeteaseItemComponent.setEgg(''))

    const ranged = one(NeteaseItemComponent.setRangedWeapon({
        projectile: 'mymod:custom_arrow',
        draw_sound: 'bow.pull',
        shoot_sound: 'bow.hit',
    }), 'netease:ranged_weapon')
    assert.deepEqual(ranged, {
        charge_type: 'default',
        charge_time: 1.0,
        auto_shoot: false,
        charge_on_draw: true,
        projectile: 'mymod:custom_arrow',
        launch_power: 3.0,
        draw_sound: 'bow.pull',
        shoot_sound: 'bow.hit',
    })
    assert.throws(() => NeteaseItemComponent.setRangedWeapon({ projectile: 'x', charge_type: 'gun' }))
    assert.throws(() => NeteaseItemComponent.setRangedWeapon({ projectile: '' }))

    assert.deepEqual(one(NeteaseItemComponent.setBucket('mymod:acid_fluid'), 'netease:bucket'), {
        fill_liquid: 'mymod:acid_fluid',
    })
    assert.deepEqual(one(NeteaseItemComponent.setShield({
        defence_damage_source_list: ['entity_attack', 'projectile'], is_consume_damage: false,
    }), 'netease:shield'), {
        defence_damage_source_list: ['entity_attack', 'projectile'],
        undefence_damage_source_list: [],
        is_consume_damage: false,
    })
    assert.throws(() => NeteaseItemComponent.setShield({ defence_damage_source_list: [1] }))

    // netease:projectile 是字符串；与 vanilla setProjectile（minecraft:projectile）区分
    assert.equal(one(NeteaseItemComponent.setProjectileItem('mymod:custom_arrow'), 'netease:projectile'), 'mymod:custom_arrow')
    assert.ok(NeteaseItemComponent.setProjectile(0, 'minecraft:arrow').has('minecraft:projectile'))
    assert.throws(() => NeteaseItemComponent.setProjectileItem(''))

    assert.deepEqual(one(NeteaseItemComponent.setChargeable({
        charge_complete_time: 2.0, charge_complete_event: 'mymod:charge_complete',
    }), 'netease:chargeable'), {
        charge_on_draw: true,
        charge_complete_time: 2.0,
        charge_complete_event: 'mymod:charge_complete',
    })
    assert.throws(() => NeteaseItemComponent.setChargeable({ charge_complete_time: -1 }))
})

test('物品 fishing_hook / frame_animation / frame_anim_in_scene', () => {
    assert.deepEqual(one(NeteaseItemComponent.setFishingHook({
        hook_entity: 'minecraft:creeper', line_color: [0.2, 0.8, 0.2, 1.0],
    }), 'netease:fishing_hook'), {
        hook_entity: 'minecraft:creeper',
        line_max: 32,
        line_color: [0.2, 0.8, 0.2, 1.0],
    })
    assert.deepEqual(one(NeteaseItemComponent.setFishingHook({ hook_entity: 'x', line_max: 50 }), 'netease:fishing_hook'), {
        hook_entity: 'x', line_max: 50,
    })
    assert.throws(() => NeteaseItemComponent.setFishingHook({ hook_entity: 'x', line_color: [255, 0, 0, 255] }))
    assert.throws(() => NeteaseItemComponent.setFishingHook({ hook_entity: 'x', line_max: 0 }))

    assert.deepEqual(one(NeteaseItemComponent.setFrameAnimation({
        frame_count: 3, texture_name: 'custom_bow_pulling', animate_in_toolbar: false,
    }), 'netease:frame_animation'), {
        frame_count: 3, texture_name: 'custom_bow_pulling', animate_in_toolbar: false,
    })
    assert.throws(() => NeteaseItemComponent.setFrameAnimation({ frame_count: 0, texture_name: 'x' }))
    assert.deepEqual(one(NeteaseItemComponent.setFrameAnimInScene({
        texture_path: 'textures/items/magic_orb_anim', ticks_per_frame: 4,
    }), 'netease:frame_anim_in_scene'), {
        texture_path: 'textures/items/magic_orb_anim', ticks_per_frame: 4,
    })
    assert.throws(() => NeteaseItemComponent.setFrameAnimInScene({ texture_path: '', ticks_per_frame: 4 }))
})

test('方块碰撞/渲染/物理组件：aabb / face_directional / fuel / render_layer / solid / pathable / tier', () => {
    const box = { min: [0.25, 0, 0.25], max: [0.75, 0.5, 0.75] }
    assert.deepEqual(one(NeteaseBlockComponent.setAabb({ collision: box, clip: box }), 'netease:aabb'), {
        collision: box, clip: box,
    })
    const multi = [
        { min: [0, 0, 0], max: [1, 1, 1], enable: 'query.is_connect(0)' },
        { min: [0, 0, 0], max: [1, 0.5, 1], enable: true },
    ]
    assert.deepEqual(one(NeteaseBlockComponent.setAabb({ collision: multi, clip: box }), 'netease:aabb').collision, multi)
    assert.throws(() => NeteaseBlockComponent.setAabb({ collision: { min: [1, 0, 0], max: [0, 1, 1] }, clip: box }))
    assert.throws(() => NeteaseBlockComponent.setAabb({ collision: [], clip: box }))
    assert.throws(() => NeteaseBlockComponent.setAabb({ collision: { min: [0, 0, 0], max: [1, 1, 1], enable: 1 }, clip: box }))
    assert.throws(() => NeteaseBlockComponent.setAabb({ collision: { min: [0, 0], max: [1, 1, 1] }, clip: box }))

    assert.deepEqual(one(NeteaseBlockComponent.setFaceDirectional('direction'), 'netease:face_directional'), { type: 'direction' })
    assert.deepEqual(one(NeteaseBlockComponent.setFaceDirectional('facing_direction'), 'netease:face_directional'), { type: 'facing_direction' })
    assert.throws(() => NeteaseBlockComponent.setFaceDirectional('six'))

    assert.deepEqual(one(NeteaseBlockComponent.setFuel(10), 'netease:fuel'), { duration: 10 })
    assert.throws(() => NeteaseBlockComponent.setFuel(-1))
    for (const value of ['opaque', 'alpha', 'blend', 'optionalAlpha']) {
        assert.deepEqual(one(NeteaseBlockComponent.setRenderLayer(value), 'netease:render_layer'), { value })
    }
    assert.throws(() => NeteaseBlockComponent.setRenderLayer('transparent'))
    assert.deepEqual(one(NeteaseBlockComponent.setSolid(false), 'netease:solid'), { value: false })
    assert.deepEqual(one(NeteaseBlockComponent.setPathable(true), 'netease:pathable'), { value: true })
    assert.throws(() => NeteaseBlockComponent.setSolid(0))

    assert.deepEqual(one(NeteaseBlockComponent.setTier({ digger: 'pickaxe', destroy_special: true, level: 2 }), 'netease:tier'), {
        digger: 'pickaxe', destroy_special: true, level: 2,
    })
    assert.deepEqual(one(NeteaseBlockComponent.setTier({ digger: 'shovel' }), 'netease:tier'), {
        digger: 'shovel', destroy_special: false, level: 0,
    })
    assert.throws(() => NeteaseBlockComponent.setTier({ digger: 'axe' }))
    assert.throws(() => NeteaseBlockComponent.setTier({ digger: 'pickaxe', level: 5 }))
})

test('方块实体/事件/放置组件：block_entity / random_tick / redstone_property / connection / on_* / may_place_on', () => {
    assert.deepEqual(one(NeteaseBlockComponent.setNeteaseBlockEntity({
        tick: true, client_tick: false, movable: false,
    }), 'netease:block_entity'), { tick: true, client_tick: false, movable: false })
    assert.deepEqual(one(NeteaseBlockComponent.setNeteaseBlockEntity(), 'netease:block_entity'), {
        tick: false, client_tick: false, movable: true,
    })
    assert.throws(() => NeteaseBlockComponent.setNeteaseBlockEntity({ tick: 1 }))
    // vanilla setBlockEntity 仍可用（minecraft:block_entity）
    assert.ok(NeteaseBlockComponent.setBlockEntity(true).has('minecraft:block_entity'))

    assert.deepEqual(one(NeteaseBlockComponent.setRandomTick({ enable: true, tick_to_script: true }), 'netease:random_tick'), {
        enable: true, tick_to_script: true,
    })
    assert.deepEqual(one(NeteaseBlockComponent.setRedstoneProperty('break_on_push'), 'netease:redstone_property'), {
        value: 'break_on_push',
    })
    assert.throws(() => NeteaseBlockComponent.setRedstoneProperty('push'))
    assert.deepEqual(one(NeteaseBlockComponent.setNeighborChangedSendToScript(true), 'netease:neighborchanged_sendto_script'), { value: true })
    assert.deepEqual(one(NeteaseBlockComponent.setFireResistant(true), 'netease:fire_resistant'), { value: true })
    assert.deepEqual(one(NeteaseBlockComponent.setConnection(['mymod:wire', 'minecraft:furnace']), 'netease:connection'), {
        blocks: ['mymod:wire', 'minecraft:furnace'],
    })
    assert.throws(() => NeteaseBlockComponent.setConnection(['ok', '']))

    assert.deepEqual(one(NeteaseBlockComponent.setBlockProperties(['slime', 'piston_block_grabber']), 'netease:block_properties'), {
        properties: ['slime', 'piston_block_grabber'],
    })
    assert.throws(() => NeteaseBlockComponent.setBlockProperties(['unknown']))

    for (const [method, key] of [
        ['setOnStandOn', 'netease:on_stand_on'],
        ['setOnStepOn', 'netease:on_step_on'],
        ['setOnStepOff', 'netease:on_step_off'],
        ['setOnEntityInside', 'netease:on_entity_inside'],
    ]) {
        assert.deepEqual(one(NeteaseBlockComponent[method](), key), { send_python_event: true })
        assert.deepEqual(one(NeteaseBlockComponent[method](false), key), { send_python_event: false })
        assert.throws(() => NeteaseBlockComponent[method]('yes'))
    }
    assert.deepEqual(one(NeteaseBlockComponent.setOnBeforeFallOn(), 'netease:on_before_fall_on'), {})
    assert.deepEqual(one(NeteaseBlockComponent.setOnAfterFallOn(), 'netease:on_after_fall_on'), {})
    assert.deepEqual(one(NeteaseBlockComponent.setCustomTips('需要铁镐'), 'netease:custom_tips'), { value: '需要铁镐' })
    assert.throws(() => NeteaseBlockComponent.setCustomTips(''))
    assert.deepEqual(one(NeteaseBlockComponent.setListenBlockRemove(true), 'netease:listen_block_remove'), { value: true })

    assert.deepEqual(one(NeteaseBlockComponent.setMayPlaceOn({
        block: ['minecraft:grass', 'minecraft:dirt'], spawn_resources: false,
    }), 'netease:may_place_on'), {
        block: ['minecraft:grass', 'minecraft:dirt'], spawn_resources: false,
    })
    assert.deepEqual(one(NeteaseBlockComponent.setMayPlaceOn({ block_state: [{ name: 'minecraft:farmland' }] }), 'netease:may_place_on'), {
        block_state: [{ name: 'minecraft:farmland' }], spawn_resources: true,
    })
    assert.throws(() => NeteaseBlockComponent.setMayPlaceOn({ spawn_resources: true }))
    assert.throws(() => NeteaseBlockComponent.setMayPlaceOn({ block: [1] }))
})

test('方块特殊类型组件：block_container / redstone / 含水 / 含雪 / 工作台 / 刷怪箱 / 传送门 / transform / liquid / fall', () => {
    // 容器：container_size 1..108，custom_description 可选，支持 hopper
    const container = one(NeteaseBlockComponent.setBlockContainer({
        custom_description: '自定义储物箱',
        screen_name: 'mymod_ui.custom_chest_screen',
        container_size: 108,
        hopper: {
            input: true,
            input_slot: [{ face: 1, slot: [0, 1, 2] }],
            output: true,
            output_slot: [{ face: 0, slot: [18, 19] }],
        },
    }), 'netease:block_container')
    assert.equal(container.custom_description, '自定义储物箱')
    assert.equal(container.container_size, 108)
    assert.deepEqual(container.hopper.input_slot, [{ face: 1, slot: [0, 1, 2] }])
    assert.deepEqual(one(NeteaseBlockComponent.setBlockContainer({
        screen_name: 'a.b', container_size: 1,
    }), 'netease:block_container'), { screen_name: 'a.b', container_size: 1 })
    for (const bad of [
        { screen_name: 'bad', container_size: 1 },
        { screen_name: 'a.b', container_size: 0 },
        { screen_name: 'a.b', container_size: 109 },
        { screen_name: 'a.b', container_size: 1.5 },
        { screen_name: 'a.b', container_size: 1, custom_description: '' },
        { screen_name: 'a.b', container_size: 1, hopper: { input_slot: [{ face: 6 }] } },
        { screen_name: 'a.b', container_size: 1, hopper: { output_slot: [{ face: 0, slot: [-1] }] } },
    ]) assert.throws(() => NeteaseBlockComponent.setBlockContainer(bad))

    assert.deepEqual(one(NeteaseBlockComponent.setRedstone({ type: 'producer', strength: 10 }), 'netease:redstone'), {
        type: 'producer', strength: 10,
    })
    assert.deepEqual(one(NeteaseBlockComponent.setRedstone({ type: 'consumer' }), 'netease:redstone'), { type: 'consumer' })
    assert.throws(() => NeteaseBlockComponent.setRedstone({ type: 'producer', strength: 16 }))
    assert.throws(() => NeteaseBlockComponent.setRedstone({ type: 'consumer', strength: 1 }))
    assert.throws(() => NeteaseBlockComponent.setRedstone({ type: 'wire' }))

    assert.deepEqual(one(NeteaseBlockComponent.setWaterDestory(), 'netease:water_destory'), { value: true })
    assert.deepEqual(one(NeteaseBlockComponent.setWaterOnly(false), 'netease:water_only'), { value: false })
    assert.deepEqual(one(NeteaseBlockComponent.setWaterSource(), 'netease:water_source'), { value: true })
    assert.deepEqual(one(NeteaseBlockComponent.setWaterFlowSource(), 'netease:water_flow_source'), { value: true })
    assert.throws(() => NeteaseBlockComponent.setWaterDestory(1))
    assert.deepEqual(one(NeteaseBlockComponent.setSnowRecoverAble(), 'netease:snow_recover_able'), { value: true })
    assert.deepEqual(one(NeteaseBlockComponent.setCanBuiltOver(false), 'netease:can_built_over'), { value: false })

    assert.deepEqual(one(NeteaseBlockComponent.setBlockCraftingTable({
        custom_description: '魔法工作台', crafting_tags: ['magic_crafting'],
    }), 'netease:block_crafting_table'), {
        custom_description: '魔法工作台', crafting_tags: ['magic_crafting'],
    })
    assert.throws(() => NeteaseBlockComponent.setBlockCraftingTable({ crafting_tags: [] }))
    assert.throws(() => NeteaseBlockComponent.setBlockCraftingTable({ crafting_tags: [1] }))

    assert.deepEqual(one(NeteaseBlockComponent.setMobSpawner('minecraft:zombie'), 'netease:mob_spawner'), {
        type: 'minecraft:zombie',
    })
    assert.throws(() => NeteaseBlockComponent.setMobSpawner(''))

    assert.deepEqual(one(NeteaseBlockComponent.setPortal({
        target_dimension: 21, particle_east_west: 'p:ew', particle_north_south: 'p:ns',
    }), 'netease:portal'), {
        target_dimension: 21, particle_east_west: 'p:ew', particle_north_south: 'p:ns',
    })
    assert.throws(() => NeteaseBlockComponent.setPortal({ target_dimension: 1 }))
    assert.throws(() => NeteaseBlockComponent.setPortal({ target_dimension: 2 }))
    assert.throws(() => NeteaseBlockComponent.setPortal({ target_dimension: -1 }))

    assert.deepEqual(one(NeteaseBlockComponent.setTransform({
        conditions: {
            brightness: { min: 9, max: 15 },
            random_tick_count: { value: 1 },
            surrouding: { value: 'minecraft:farmland', radius: 1 },
        },
        result: 'mymod:tomato_stage1',
    }), 'netease:transform'), {
        conditions: {
            brightness: { min: 9, max: 15 },
            random_tick_count: { value: 1 },
            surrouding: { value: 'minecraft:farmland', radius: 1 },
        },
        result: 'mymod:tomato_stage1',
    })
    assert.throws(() => NeteaseBlockComponent.setTransform({ conditions: {}, result: 'x' }))
    assert.throws(() => NeteaseBlockComponent.setTransform({
        conditions: { brightness: { min: 16, max: 15 } }, result: 'x',
    }))
    assert.throws(() => NeteaseBlockComponent.setTransform({
        conditions: { random_tick_count: { value: 0 } }, result: 'x',
    }))
    assert.throws(() => NeteaseBlockComponent.setTransform({
        conditions: { surrounding: { value: 'x' } }, result: 'x',
    }))

    const liquid = one(NeteaseBlockComponent.setLiquid({
        liquid_color: [0, 180, 60, 200],
        spread_range: 4,
        spread_delay: 5,
        spread_fire: false,
        can_float_boat: true,
        bucket_name: 'mymod:green_water_bucket',
        water_splash: 'minecraft:water_splash_particle_manual',
        mob_effects: [{ effect_name: 'slowness', duration: 3, amplifier: 1, show_particle: true }],
        remove_effects: ['speed', 'jump_boost'],
    }), 'netease:liquid')
    assert.deepEqual(liquid.liquid_color, [0, 180, 60, 200])
    assert.deepEqual(liquid.mob_effects, [{ effect_name: 'slowness', duration: 3, amplifier: 1, show_particle: true }])
    assert.deepEqual(one(NeteaseBlockComponent.setLiquid({ spread_range: 8 }), 'netease:liquid'), { spread_range: 8 })
    assert.throws(() => NeteaseBlockComponent.setLiquid({ liquid_color: [0, 0, 0, 256] }))
    assert.throws(() => NeteaseBlockComponent.setLiquid({ spread_range: 9 }))
    assert.throws(() => NeteaseBlockComponent.setLiquid({ mob_effects: [{ effect_name: 'x', duration: 1, amplifier: 0, nope: 1 }] }))

    const fall = one(NeteaseBlockComponent.setFall({
        send_python_event: true,
        fall_acceleration: 0.04,
        adjust_percentage: 0.98,
        hurt_entity: true,
        fall_damage_amount: 2.0,
        max_fall_damage: 40,
        min_height_remove_tick: 100,
        force_break_tick: 600,
        cancel_drop: false,
    }), 'netease:fall')
    assert.equal(fall.max_fall_damage, 40)
    assert.deepEqual(one(NeteaseBlockComponent.setFall(), 'netease:fall'), {})
    assert.throws(() => NeteaseBlockComponent.setFall({ adjust_percentage: 1.5 }))
    assert.throws(() => NeteaseBlockComponent.setFall({ max_fall_damage: 1.5 }))
    assert.throws(() => NeteaseBlockComponent.setFall({ nope: true }))
})
