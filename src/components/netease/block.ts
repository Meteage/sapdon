import { defineComponentProvider } from '../registry.js'
import {
    assertBoolean,
    assertInteger,
    assertKeys,
    assertNonEmptyString,
    assertNumber,
    assertPlainObject,
    assertString,
    assertStringArray,
    assertVec3,
    compact,
    component,
    type NeteaseVec3,
} from './helpers.js'

export interface NeteaseAabbBox {
    min: NeteaseVec3
    max: NeteaseVec3
    /** 数组形式多碰撞盒时可用的条件（仅支持 query.is_connect 相关 Molang） */
    enable?: boolean | string
}

export interface NeteaseAabbOptions {
    collision: NeteaseAabbBox | NeteaseAabbBox[]
    clip: NeteaseAabbBox | NeteaseAabbBox[]
}

export interface NeteaseTierOptions {
    digger: 'shovel' | 'pickaxe' | 'hatchet' | 'hoe'
    destroy_special?: boolean
    level?: number
}

export interface NeteaseBlockEntityOptions {
    tick?: boolean
    client_tick?: boolean
    movable?: boolean
}

export interface NeteaseRandomTickOptions {
    enable?: boolean
    tick_to_script?: boolean
}

export interface NeteaseMayPlaceOnOptions {
    block?: string[]
    block_state?: Array<Record<string, any>>
    spawn_resources?: boolean
}

export interface NeteaseBlockContainerHopperSlot {
    /** 0 下 / 1 上 / 2 北 / 3 南 / 4 西 / 5 东 */
    face: number
    slot?: number[]
}

export interface NeteaseBlockContainerHopper {
    input?: boolean
    input_slot?: NeteaseBlockContainerHopperSlot[]
    output?: boolean
    output_slot?: NeteaseBlockContainerHopperSlot[]
}

export interface NeteaseBlockContainerOptions {
    /** 容器 UI 标题文本（可省略） */
    custom_description?: string
    /** 容器界面名，格式 `namespace.screenName` */
    screen_name: string
    /** 槽位数 1..108（须与 UI 槽位数量匹配） */
    container_size: number
    hopper?: NeteaseBlockContainerHopper
}

export interface NeteaseRedstoneOptions {
    type: 'producer' | 'consumer'
    /** 仅 producer 有效，信号强度 1..15 */
    strength?: number
}

export interface NeteaseBlockCraftingTableOptions {
    custom_description?: string
    crafting_tags: string[]
}

export interface NeteasePortalOptions {
    /** 目标维度：0 主世界或 >= 3（1/2 会被引擎视作 0，不可用） */
    target_dimension: number
    particle_east_west?: string
    particle_north_south?: string
}

export interface NeteaseTransformConditions {
    brightness?: { min: number; max: number }
    /** 第 N+1 次随机刻触发转换，value 须 > 0 */
    random_tick_count?: { value: number }
    /** 注意官方字段拼写为 surrouding（少一个 n） */
    surrouding?: { value: string; radius?: number }
}

export interface NeteaseTransformOptions {
    conditions: NeteaseTransformConditions
    result: string
}

export interface NeteaseLiquidMobEffect {
    effect_name: string
    duration: number
    amplifier: number
    show_particle?: boolean
}

export interface NeteaseLiquidOptions {
    /** RGBA，每项 0..255；透明度仅精美图像画质生效 */
    liquid_color?: [number, number, number, number]
    spread_range?: number
    spread_delay?: number
    spread_fire?: boolean
    can_float_boat?: boolean
    bucket_name?: string
    water_splash?: string
    mob_effects?: NeteaseLiquidMobEffect[]
    remove_effects?: string[]
}

export interface NeteaseFallOptions {
    send_python_event?: boolean
    fall_acceleration?: number
    adjust_percentage?: number
    hurt_entity?: boolean
    fall_damage_amount?: number
    max_fall_damage?: number
    min_height_remove_tick?: number
    force_break_tick?: number
    cancel_drop?: boolean
}

function assertAabbBox(box: unknown, label: string): void {
    assertPlainObject(box, label)
    assertKeys(box, ['min', 'max', 'enable'], label)
    assertVec3(box.min, `${label}.min`)
    assertVec3(box.max, `${label}.max`)
    for (let i = 0; i < 3; i++) {
        if (box.min[i] > box.max[i]) throw new Error(`${label}: min[${i}] 不能大于 max[${i}]`)
    }
    if (box.enable !== undefined && typeof box.enable !== 'boolean' && typeof box.enable !== 'string') {
        throw new Error(`${label}.enable 必须是布尔值或 Molang 字符串`)
    }
}

function assertAabbSide(value: unknown, label: string): void {
    if (Array.isArray(value)) {
        if (value.length === 0) throw new Error(`${label} 不能为空数组`)
        value.forEach((box, index) => assertAabbBox(box, `${label}[${index}]`))
    } else {
        assertAabbBox(value, label)
    }
}

function assertContainerSlots(value: unknown, label: string): void {
    if (!Array.isArray(value)) throw new Error(`${label} 必须是数组`)
    for (const [index, rule] of value.entries()) {
        const ruleLabel = `${label}[${index}]`
        assertPlainObject(rule, ruleLabel)
        assertKeys(rule, ['face', 'slot'], ruleLabel)
        assertInteger(rule.face, `${ruleLabel}.face`, 0, 5)
        if (rule.slot !== undefined) {
            if (!Array.isArray(rule.slot)) throw new Error(`${ruleLabel}.slot 必须是整数数组`)
            for (const slot of rule.slot) assertInteger(slot, `${ruleLabel}.slot 的每一项`, 0)
        }
    }
}

/**
 * 网易方块扩展组件接口（`netease:*`，覆盖官方文档「方块组件速查」及各特殊方块专题页中的中国版组件）。
 * 未覆盖的方法（`minecraft:geometry` 等）自动回落 vanilla。
 *
 * `base_block` / `register_to_create_menu` / `category` 属于 `description` 字段、不在组件 Map 里，
 * 需在适配包的文件层 resolver（或 `@sapdon/netease`）中补齐。
 */
export const NeteaseBlockComponent = defineComponentProvider('block', {
    // ── 碰撞 / 渲染 / 物理 ───────────────────────────────────────────────
    /** 碰撞盒（`netease:aabb`；support 单盒对象或带 `enable` 的多盒数组） */
    setAabb(options: NeteaseAabbOptions) {
        assertPlainObject(options, 'setAabb: options')
        assertKeys(options, ['collision', 'clip'], 'setAabb')
        assertAabbSide(options.collision, 'setAabb: collision')
        assertAabbSide(options.clip, 'setAabb: clip')
        return component('netease:aabb', { collision: options.collision, clip: options.clip })
    },

    /** 多面向（`netease:face_directional`；direction 四面向 / facing_direction 六面向） */
    setFaceDirectional(type: 'direction' | 'facing_direction') {
        if (type !== 'direction' && type !== 'facing_direction') {
            throw new Error('setFaceDirectional: type 必须是 "direction" 或 "facing_direction"')
        }
        return component('netease:face_directional', { type })
    },

    /** 方块物品形式作为熔炉燃料（`netease:fuel`，duration 单位秒） */
    setFuel(duration: number) {
        assertNumber(duration, 'setFuel: duration', 0)
        return component('netease:fuel', { duration })
    },

    /** 渲染层（`netease:render_layer`：opaque / alpha / blend / optionalAlpha） */
    setRenderLayer(value: 'opaque' | 'alpha' | 'blend' | 'optionalAlpha') {
        const layers = ['opaque', 'alpha', 'blend', 'optionalAlpha']
        if (!layers.includes(value)) throw new Error(`setRenderLayer: value 必须是 ${layers.join(' / ')} 之一`)
        return component('netease:render_layer', { value })
    },

    /** 是否实心（`netease:solid`；false 时方块内不窒息且不产生阴影） */
    setSolid(value: boolean) {
        assertBoolean(value, 'setSolid: value')
        return component('netease:solid', { value })
    },

    /** AI 寻路是否视为空气（`netease:pathable`） */
    setPathable(value: boolean) {
        assertBoolean(value, 'setPathable: value')
        return component('netease:pathable', { value })
    },

    /** 挖掘工具与等级（`netease:tier`） */
    setTier(options: NeteaseTierOptions) {
        assertPlainObject(options, 'setTier: options')
        assertKeys(options, ['digger', 'destroy_special', 'level'], 'setTier')
        const diggers = ['shovel', 'pickaxe', 'hatchet', 'hoe']
        if (!diggers.includes(options.digger)) throw new Error(`setTier: digger 必须是 ${diggers.join(' / ')} 之一`)
        const destroySpecial = options.destroy_special ?? false
        const level = options.level ?? 0
        assertBoolean(destroySpecial, 'setTier: destroy_special')
        assertInteger(level, 'setTier: level', 0, 4)
        return component('netease:tier', { digger: options.digger, destroy_special: destroySpecial, level })
    },

    // ── 方块实体 / 事件 / 放置 ──────────────────────────────────────────
    /**
     * 网易自定义方块实体（`netease:block_entity`：tick / client_tick / movable）。
     * 与 vanilla 的 `setBlockEntity`（`minecraft:block_entity`）不是同一个组件，故单独命名。
     */
    setNeteaseBlockEntity(options: NeteaseBlockEntityOptions = {}) {
        assertPlainObject(options, 'setNeteaseBlockEntity: options')
        assertKeys(options, ['tick', 'client_tick', 'movable'], 'setNeteaseBlockEntity')
        const tick = options.tick ?? false
        const clientTick = options.client_tick ?? false
        const movable = options.movable ?? true
        assertBoolean(tick, 'setNeteaseBlockEntity: tick')
        assertBoolean(clientTick, 'setNeteaseBlockEntity: client_tick')
        assertBoolean(movable, 'setNeteaseBlockEntity: movable')
        return component('netease:block_entity', { tick, client_tick: clientTick, movable })
    },

    /** 随机 tick（`netease:random_tick`） */
    setRandomTick(options: NeteaseRandomTickOptions = {}) {
        assertPlainObject(options, 'setRandomTick: options')
        assertKeys(options, ['enable', 'tick_to_script'], 'setRandomTick')
        const enable = options.enable ?? false
        const tickToScript = options.tick_to_script ?? false
        assertBoolean(enable, 'setRandomTick: enable')
        assertBoolean(tickToScript, 'setRandomTick: tick_to_script')
        return component('netease:random_tick', { enable, tick_to_script: tickToScript })
    },

    /** 活塞/红石交互属性（`netease:redstone_property`：none / break_on_push / block_push） */
    setRedstoneProperty(value: 'none' | 'break_on_push' | 'block_push') {
        const values = ['none', 'break_on_push', 'block_push']
        if (!values.includes(value)) throw new Error(`setRedstoneProperty: value 必须是 ${values.join(' / ')} 之一`)
        return component('netease:redstone_property', { value })
    },

    /** 邻居变化是否发送脚本事件（`netease:neighborchanged_sendto_script`） */
    setNeighborChangedSendToScript(value: boolean) {
        assertBoolean(value, 'setNeighborChangedSendToScript: value')
        return component('netease:neighborchanged_sendto_script', { value })
    },

    /** 方块掉落物是否防火（`netease:fire_resistant`） */
    setFireResistant(value: boolean) {
        assertBoolean(value, 'setFireResistant: value')
        return component('netease:fire_resistant', { value })
    },

    /** 连接属性（`netease:connection`；供 `query.is_connect` 判断相邻方块） */
    setConnection(blocks: string[]) {
        assertStringArray(blocks, 'setConnection: blocks')
        return component('netease:connection', { blocks })
    },

    /** 特殊方块属性（`netease:block_properties`） */
    setBlockProperties(properties: Array<'piston_block_grabber' | 'slime' | 'breaks_when_fallen_on_by_heavy'>) {
        if (!Array.isArray(properties)) throw new Error('setBlockProperties: properties 必须是数组')
        const allowed = ['piston_block_grabber', 'slime', 'breaks_when_fallen_on_by_heavy']
        for (const prop of properties) {
            if (!allowed.includes(prop)) throw new Error(`setBlockProperties: 未知属性 "${String(prop)}"（可用：${allowed.join(' / ')}）`)
        }
        return component('netease:block_properties', { properties })
    },

    /** 实体站在方块上（`netease:on_stand_on`） */
    setOnStandOn(sendPythonEvent = true) {
        assertBoolean(sendPythonEvent, 'setOnStandOn: sendPythonEvent')
        return component('netease:on_stand_on', { send_python_event: sendPythonEvent })
    },

    /** 实体刚移动到方块上（`netease:on_step_on`） */
    setOnStepOn(sendPythonEvent = true) {
        assertBoolean(sendPythonEvent, 'setOnStepOn: sendPythonEvent')
        return component('netease:on_step_on', { send_python_event: sendPythonEvent })
    },

    /** 实体刚离开方块上方（`netease:on_step_off`） */
    setOnStepOff(sendPythonEvent = true) {
        assertBoolean(sendPythonEvent, 'setOnStepOff: sendPythonEvent')
        return component('netease:on_step_off', { send_python_event: sendPythonEvent })
    },

    /** 实体下落到方块前（`netease:on_before_fall_on`，无字段） */
    setOnBeforeFallOn() {
        return component('netease:on_before_fall_on', {})
    },

    /** 实体下落到方块后（`netease:on_after_fall_on`，无字段） */
    setOnAfterFallOn() {
        return component('netease:on_after_fall_on', {})
    },

    /** 实体碰撞盒位于方块内（`netease:on_entity_inside`） */
    setOnEntityInside(sendPythonEvent = true) {
        assertBoolean(sendPythonEvent, 'setOnEntityInside: sendPythonEvent')
        return component('netease:on_entity_inside', { send_python_event: sendPythonEvent })
    },

    /** 方块物品形式的描述文本（`netease:custom_tips: { value }`，注意方块名下划线、物品名无下划线） */
    setCustomTips(value: string) {
        assertNonEmptyString(value, 'setCustomTips: value')
        return component('netease:custom_tips', { value })
    },

    /** 监听 BlockRemoveServerEvent（`netease:listen_block_remove`） */
    setListenBlockRemove(value: boolean) {
        assertBoolean(value, 'setListenBlockRemove: value')
        return component('netease:listen_block_remove', { value })
    },

    /** 只能放置在指定方块上（`netease:may_place_on`） */
    setMayPlaceOn(options: NeteaseMayPlaceOnOptions) {
        assertPlainObject(options, 'setMayPlaceOn: options')
        assertKeys(options, ['block', 'block_state', 'spawn_resources'], 'setMayPlaceOn')
        if (options.block === undefined && options.block_state === undefined) {
            throw new Error('setMayPlaceOn: 至少提供 block 或 block_state 之一')
        }
        if (options.block !== undefined) assertStringArray(options.block, 'setMayPlaceOn: block')
        if (options.block_state !== undefined) {
            if (!Array.isArray(options.block_state)) throw new Error('setMayPlaceOn: block_state 必须是对象数组')
            options.block_state.forEach((entry, index) => assertPlainObject(entry, `setMayPlaceOn: block_state[${index}]`))
        }
        const spawnResources = options.spawn_resources ?? true
        assertBoolean(spawnResources, 'setMayPlaceOn: spawn_resources')
        return component('netease:may_place_on', compact({
            block: options.block,
            block_state: options.block_state,
            spawn_resources: spawnResources,
        }))
    },

    // ── 特殊方块类型组件 ───────────────────────────────────────────────
    /**
     * 网易容器方块（`netease:block_container`）。
     * 容器还需要 `description.base_block: "netease_container"`（由文件层适配处理）。
     * `container_size` 范围 1..108，须与 UI 槽位匹配。
     */
    setBlockContainer(options: NeteaseBlockContainerOptions) {
        assertPlainObject(options, 'setBlockContainer: options')
        assertKeys(options, ['custom_description', 'screen_name', 'container_size', 'hopper'], 'setBlockContainer')
        if (typeof options.screen_name !== 'string' || !/^[\w-]+\.[\w.-]+$/.test(options.screen_name)) {
            throw new Error(`setBlockContainer: screen_name 必须符合 namespace.screenName 格式（当前：${JSON.stringify(options.screen_name)}）`)
        }
        assertInteger(options.container_size, 'setBlockContainer: container_size', 1, 108)
        if (options.custom_description !== undefined) {
            assertNonEmptyString(options.custom_description, 'setBlockContainer: custom_description')
        }
        if (options.hopper !== undefined) {
            assertPlainObject(options.hopper, 'setBlockContainer: hopper')
            assertKeys(options.hopper, ['input', 'input_slot', 'output', 'output_slot'], 'setBlockContainer: hopper')
            if (options.hopper.input !== undefined) assertBoolean(options.hopper.input, 'setBlockContainer: hopper.input')
            if (options.hopper.output !== undefined) assertBoolean(options.hopper.output, 'setBlockContainer: hopper.output')
            if (options.hopper.input_slot !== undefined) assertContainerSlots(options.hopper.input_slot, 'setBlockContainer: hopper.input_slot')
            if (options.hopper.output_slot !== undefined) assertContainerSlots(options.hopper.output_slot, 'setBlockContainer: hopper.output_slot')
        }
        return component('netease:block_container', compact({
            custom_description: options.custom_description,
            screen_name: options.screen_name,
            container_size: options.container_size,
            hopper: options.hopper,
        }))
    },

    /** 红石方块（`netease:redstone`；strength 仅 producer 有效且取值 1..15） */
    setRedstone(options: NeteaseRedstoneOptions) {
        assertPlainObject(options, 'setRedstone: options')
        assertKeys(options, ['type', 'strength'], 'setRedstone')
        if (options.type !== 'producer' && options.type !== 'consumer') {
            throw new Error('setRedstone: type 必须是 "producer" 或 "consumer"')
        }
        if (options.strength !== undefined) {
            if (options.type !== 'producer') throw new Error('setRedstone: strength 仅对 producer 有效，consumer 不能设置 strength')
            assertInteger(options.strength, 'setRedstone: strength', 1, 15)
        }
        return component('netease:redstone', compact({ type: options.type, strength: options.strength }))
    },

    /** 被水流冲毁（`netease:water_destory`，注意引擎固定拼写 destory） */
    setWaterDestory(value = true) {
        assertBoolean(value, 'setWaterDestory: value')
        return component('netease:water_destory', { value })
    },

    /** 必须放置在水中（`netease:water_only`） */
    setWaterOnly(value = true) {
        assertBoolean(value, 'setWaterOnly: value')
        return component('netease:water_only', { value })
    },

    /** 仅在水源中含水（`netease:water_source`） */
    setWaterSource(value = true) {
        assertBoolean(value, 'setWaterSource: value')
        return component('netease:water_source', { value })
    },

    /** 在水源和流水中都含水（`netease:water_flow_source`） */
    setWaterFlowSource(value = true) {
        assertBoolean(value, 'setWaterFlowSource: value')
        return component('netease:water_flow_source', { value })
    },

    /** 可被积雪覆盖（`netease:snow_recover_able`，需配合 `setCanBuiltOver`） */
    setSnowRecoverAble(value = true) {
        assertBoolean(value, 'setSnowRecoverAble: value')
        return component('netease:snow_recover_able', { value })
    },

    /** 放置方块时能否替换上方雪层（`netease:can_built_over`，需配合 `setSnowRecoverAble`） */
    setCanBuiltOver(value = true) {
        assertBoolean(value, 'setCanBuiltOver: value')
        return component('netease:can_built_over', { value })
    },

    /** 自定义工作台（`netease:block_crafting_table`） */
    setBlockCraftingTable(options: NeteaseBlockCraftingTableOptions) {
        assertPlainObject(options, 'setBlockCraftingTable: options')
        assertKeys(options, ['custom_description', 'crafting_tags'], 'setBlockCraftingTable')
        assertStringArray(options.crafting_tags, 'setBlockCraftingTable: crafting_tags', { nonEmpty: true })
        if (options.custom_description !== undefined) {
            assertNonEmptyString(options.custom_description, 'setBlockCraftingTable: custom_description')
        }
        return component('netease:block_crafting_table', compact({
            custom_description: options.custom_description,
            crafting_tags: options.crafting_tags,
        }))
    },

    /** 自定义刷怪箱（`netease:mob_spawner`，配合 `base_block: "mob_spawner"`） */
    setMobSpawner(type: string) {
        assertNonEmptyString(type, 'setMobSpawner: type')
        return component('netease:mob_spawner', { type })
    },

    /** 自定义传送门（`netease:portal`，配合 `base_block: "portal"`） */
    setPortal(options: NeteasePortalOptions) {
        assertPlainObject(options, 'setPortal: options')
        assertKeys(options, ['target_dimension', 'particle_east_west', 'particle_north_south'], 'setPortal')
        assertInteger(options.target_dimension, 'setPortal: target_dimension', 0)
        if (options.target_dimension === 1 || options.target_dimension === 2) {
            throw new Error('setPortal: target_dimension 不能为 1（下界）或 2（末地），引擎会将其视作 0')
        }
        if (options.particle_east_west !== undefined) assertNonEmptyString(options.particle_east_west, 'setPortal: particle_east_west')
        if (options.particle_north_south !== undefined) assertNonEmptyString(options.particle_north_south, 'setPortal: particle_north_south')
        return component('netease:portal', compact({
            target_dimension: options.target_dimension,
            particle_east_west: options.particle_east_west,
            particle_north_south: options.particle_north_south,
        }))
    },

    /** 农作物阶段转换（`netease:transform`，配合 `base_block: "custom_crop_block"`） */
    setTransform(options: NeteaseTransformOptions) {
        assertPlainObject(options, 'setTransform: options')
        assertKeys(options, ['conditions', 'result'], 'setTransform')
        assertNonEmptyString(options.result, 'setTransform: result')
        assertPlainObject(options.conditions, 'setTransform: conditions')
        const conditions = options.conditions
        assertKeys(conditions, ['brightness', 'random_tick_count', 'surrouding'], 'setTransform: conditions')
        if (Object.keys(conditions).length === 0) throw new Error('setTransform: conditions 不能为空对象')
        const out: Record<string, any> = {}
        if (conditions.brightness !== undefined) {
            assertPlainObject(conditions.brightness, 'setTransform: conditions.brightness')
            assertKeys(conditions.brightness, ['min', 'max'], 'setTransform: conditions.brightness')
            assertInteger(conditions.brightness.min, 'setTransform: conditions.brightness.min', 0, 15)
            assertInteger(conditions.brightness.max, 'setTransform: conditions.brightness.max', 0, 15)
            if (conditions.brightness.min > conditions.brightness.max) {
                throw new Error('setTransform: conditions.brightness.min 不能大于 max')
            }
            out.brightness = { min: conditions.brightness.min, max: conditions.brightness.max }
        }
        if (conditions.random_tick_count !== undefined) {
            assertPlainObject(conditions.random_tick_count, 'setTransform: conditions.random_tick_count')
            assertKeys(conditions.random_tick_count, ['value'], 'setTransform: conditions.random_tick_count')
            assertInteger(conditions.random_tick_count.value, 'setTransform: conditions.random_tick_count.value', 1)
            out.random_tick_count = { value: conditions.random_tick_count.value }
        }
        if (conditions.surrouding !== undefined) {
            assertPlainObject(conditions.surrouding, 'setTransform: conditions.surrouding')
            assertKeys(conditions.surrouding, ['value', 'radius'], 'setTransform: conditions.surrouding')
            assertNonEmptyString(conditions.surrouding.value, 'setTransform: conditions.surrouding.value')
            const radius = conditions.surrouding.radius
            if (radius !== undefined) assertNumber(radius, 'setTransform: conditions.surrouding.radius', 0)
            out.surrouding = compact({ value: conditions.surrouding.value, radius })
        }
        return component('netease:transform', { conditions: out, result: options.result })
    },

    /** 自定义流体（`netease:liquid`，静态 `base_block: "liquid"` + 动态 `base_block: "flowing_liquid"` 成对使用） */
    setLiquid(options: NeteaseLiquidOptions = {}) {
        assertPlainObject(options, 'setLiquid: options')
        assertKeys(options, [
            'liquid_color', 'spread_range', 'spread_delay', 'spread_fire',
            'can_float_boat', 'bucket_name', 'water_splash', 'mob_effects', 'remove_effects',
        ], 'setLiquid')
        if (options.liquid_color !== undefined) {
            if (!Array.isArray(options.liquid_color) || options.liquid_color.length !== 4) {
                throw new Error('setLiquid: liquid_color 必须是 4 个 0~255 整数（RGBA）')
            }
            for (const channel of options.liquid_color) assertInteger(channel, 'setLiquid: liquid_color 的每一项', 0, 255)
        }
        if (options.spread_range !== undefined) assertInteger(options.spread_range, 'setLiquid: spread_range', 1, 8)
        if (options.spread_delay !== undefined) assertInteger(options.spread_delay, 'setLiquid: spread_delay', 0)
        if (options.spread_fire !== undefined) assertBoolean(options.spread_fire, 'setLiquid: spread_fire')
        if (options.can_float_boat !== undefined) assertBoolean(options.can_float_boat, 'setLiquid: can_float_boat')
        if (options.bucket_name !== undefined) assertNonEmptyString(options.bucket_name, 'setLiquid: bucket_name')
        if (options.water_splash !== undefined) assertNonEmptyString(options.water_splash, 'setLiquid: water_splash')
        if (options.mob_effects !== undefined) {
            if (!Array.isArray(options.mob_effects)) throw new Error('setLiquid: mob_effects 必须是数组')
            for (const [index, effect] of options.mob_effects.entries()) {
                const label = `setLiquid: mob_effects[${index}]`
                assertPlainObject(effect, label)
                assertKeys(effect, ['effect_name', 'duration', 'amplifier', 'show_particle'], label)
                assertNonEmptyString(effect.effect_name, `${label}.effect_name`)
                assertInteger(effect.duration, `${label}.duration`, 0)
                assertInteger(effect.amplifier, `${label}.amplifier`, 0)
                if (effect.show_particle !== undefined) assertBoolean(effect.show_particle, `${label}.show_particle`)
            }
        }
        if (options.remove_effects !== undefined) assertStringArray(options.remove_effects, 'setLiquid: remove_effects')
        return component('netease:liquid', compact({ ...options }))
    },

    /** 自定义重力方块（`netease:fall`，配合 `base_block: "custom_heavy_block"`） */
    setFall(options: NeteaseFallOptions = {}) {
        assertPlainObject(options, 'setFall: options')
        assertKeys(options, [
            'send_python_event', 'fall_acceleration', 'adjust_percentage', 'hurt_entity',
            'fall_damage_amount', 'max_fall_damage', 'min_height_remove_tick', 'force_break_tick', 'cancel_drop',
        ], 'setFall')
        if (options.send_python_event !== undefined) assertBoolean(options.send_python_event, 'setFall: send_python_event')
        if (options.fall_acceleration !== undefined) assertNumber(options.fall_acceleration, 'setFall: fall_acceleration', 0)
        if (options.adjust_percentage !== undefined) assertNumber(options.adjust_percentage, 'setFall: adjust_percentage', 0, 1)
        if (options.hurt_entity !== undefined) assertBoolean(options.hurt_entity, 'setFall: hurt_entity')
        if (options.fall_damage_amount !== undefined) assertNumber(options.fall_damage_amount, 'setFall: fall_damage_amount', 0)
        if (options.max_fall_damage !== undefined) assertInteger(options.max_fall_damage, 'setFall: max_fall_damage', 0)
        if (options.min_height_remove_tick !== undefined) assertInteger(options.min_height_remove_tick, 'setFall: min_height_remove_tick', 0)
        if (options.force_break_tick !== undefined) assertInteger(options.force_break_tick, 'setFall: force_break_tick', 0)
        if (options.cancel_drop !== undefined) assertBoolean(options.cancel_drop, 'setFall: cancel_drop')
        return component('netease:fall', compact({ ...options }))
    },
})
