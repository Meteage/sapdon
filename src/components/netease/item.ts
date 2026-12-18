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

export interface NeteaseCooldownOptions {
    /** 冷却类型，同类型共享冷却；默认 "item" */
    category?: string
    /** 冷却时间（tick）；默认 0 */
    duration?: number
}

export interface NeteaseRenderOffsetsOptions {
    controller_position_adjust?: NeteaseVec3
    controller_rotation_adjust?: NeteaseVec3
    controller_scale?: number
}

export interface NeteaseInitialUserDataOptions {
    display?: { Name?: string; Lore?: string[]; ShowInHand?: boolean }
    ench?: Array<{
        id: number | { __type__: number; __value__: number }
        lvl: number | { __type__: number; __value__: number }
    }>
    'minecraft:keep_on_death'?: boolean
    /** 0：不锁定，1：无法移动，2：无法丢弃 */
    'minecraft:item_lock'?: 0 | 1 | 2
}

export interface NeteaseWeaponOptions {
    type: 'sword' | 'shovel' | 'pickaxe' | 'hatchet' | 'hoe'
    /** 工具等级（影响挖掘等级判定与铁砧修复材料） */
    level: number
    speed?: number
    attack_damage?: number
    enchantment?: number
}

export interface NeteaseArmorOptions {
    /** 0 头 / 1 胸 / 2 腿 / 3 脚 */
    armor_slot: 0 | 1 | 2 | 3
    defense?: number
    enchantment?: number
    toughness?: number
    knockback_resistance?: number
}

export interface NeteaseRangedWeaponOptions {
    /** 发射的抛射物实体 identifier */
    projectile: string
    charge_type?: 'default' | 'crossbow'
    charge_time?: number
    auto_shoot?: boolean
    charge_on_draw?: boolean
    launch_power?: number
    draw_sound?: string
    shoot_sound?: string
}

export interface NeteaseShieldOptions {
    defence_damage_source_list?: string[]
    undefence_damage_source_list?: string[]
    is_consume_damage?: boolean
}

export interface NeteaseChargeableOptions {
    charge_on_draw?: boolean
    charge_complete_time?: number
    charge_complete_event?: string
}

export interface NeteaseFishingHookOptions {
    hook_entity: string
    line_max?: number
    line_color?: [number, number, number, number]
}

export interface NeteaseFrameAnimationOptions {
    frame_count: number
    texture_name: string
    animate_in_toolbar?: boolean
}

export interface NeteaseFrameAnimInSceneOptions {
    texture_path: string
    ticks_per_frame: number
}

const COLOR4 = (value: unknown, label: string): void => {
    if (!Array.isArray(value) || value.length !== 4 ||
        value.some((n) => typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 1)) {
        throw new Error(`${label} 必须是 4 个 0.0~1.0 的数字（RGBA）`)
    }
}

/**
 * 网易物品扩展组件接口（`netease:*`，覆盖官方文档「物品组件速查」中的中国版组件）。
 * 未覆盖的方法（`minecraft:icon` / `minecraft:max_stack_size` 等）自动回落 vanilla。
 *
 * - 标注「需 `custom_item_type`」的组件要配合适配包的 description 字段（或 `@sapdon/netease`）使用
 * - 资源包组件（`frame_anim_in_scene`）应出现在 `netease_items_res` 物品 JSON 中
 */
export const NeteaseItemComponent = defineComponentProvider('item', {
    // ── 通用组件（behavior） ─────────────────────────────────────────────
    /** 是否可放入副手（`netease:allow_offhand: { value }`） */
    setAllowOffhand(value: boolean) {
        assertBoolean(value, 'setAllowOffhand: value')
        return component('netease:allow_offhand', { value })
    },

    /** 使用冷却（`netease:cooldown`；同 category 共享冷却，duration 单位 tick） */
    setCooldown(options: NeteaseCooldownOptions = {}) {
        assertPlainObject(options, 'setCooldown: options')
        assertKeys(options, ['category', 'duration'], 'setCooldown')
        const category = options.category ?? 'item'
        const duration = options.duration ?? 0
        assertNonEmptyString(category, 'setCooldown: category')
        assertInteger(duration, 'setCooldown: duration', 0)
        return component('netease:cooldown', { category, duration })
    },

    /**
     * 物品描述文本，显示在名称下方（`netease:customtips: { value }`）。
     * @param value 非空字符串，支持 `§` 颜色代码
     */
    setCustomTips(value: string) {
        assertNonEmptyString(value, 'setCustomTips: value')
        return component('netease:customtips', { value })
    },

    /** 是否可作为附魔台材料（`netease:enchant_material: { value }`） */
    setEnchantMaterial(value: boolean) {
        assertBoolean(value, 'setEnchantMaterial: value')
        return component('netease:enchant_material', { value })
    },

    /** 是否防火（`netease:fire_resistant: { value }`，类似下界合金） */
    setFireResistant(value: boolean) {
        assertBoolean(value, 'setFireResistant: value')
        return component('netease:fire_resistant', { value })
    },

    /** 熔炉燃料（`netease:fuel: { duration }`，duration 单位秒） */
    setFuel(duration: number) {
        assertNumber(duration, 'setFuel: duration', 0)
        return component('netease:fuel', { duration })
    },

    /** 堆肥成功概率（`netease:compostable`，值为 0~100 的整数，注意不是对象） */
    setCompostable(chance: number) {
        assertInteger(chance, 'setCompostable: chance', 0, 100)
        return component('netease:compostable', chance)
    },

    /** 手持时是否显示（`netease:show_in_hand: { value }`） */
    setShowInHand(value: boolean) {
        assertBoolean(value, 'setShowInHand: value')
        return component('netease:show_in_hand', { value })
    },

    /** 右手渲染偏移（`netease:render_offsets`） */
    setRenderOffsets(options: NeteaseRenderOffsetsOptions = {}) {
        assertPlainObject(options, 'setRenderOffsets: options')
        assertKeys(options, ['controller_position_adjust', 'controller_rotation_adjust', 'controller_scale'], 'setRenderOffsets')
        const position = options.controller_position_adjust ?? [0.0, 0.0, 0.0]
        const rotation = options.controller_rotation_adjust ?? [0.0, 0.0, 0.0]
        const scale = options.controller_scale ?? 1.0
        assertVec3(position, 'setRenderOffsets: controller_position_adjust')
        assertVec3(rotation, 'setRenderOffsets: controller_rotation_adjust')
        assertNumber(scale, 'setRenderOffsets: controller_scale', 0)
        return component('netease:render_offsets', {
            controller_position_adjust: position,
            controller_rotation_adjust: rotation,
            controller_scale: scale,
        })
    },

    /** 初始 userData（`netease:initial_user_data`：显示信息 / 初始附魔 / 死亡保留 / 锁定） */
    setInitialUserData(options: NeteaseInitialUserDataOptions) {
        assertPlainObject(options, 'setInitialUserData: options')
        assertKeys(options, ['display', 'ench', 'minecraft:keep_on_death', 'minecraft:item_lock'], 'setInitialUserData')
        const out: Record<string, any> = {}
        if (options.display !== undefined) {
            assertPlainObject(options.display, 'setInitialUserData: display')
            assertKeys(options.display, ['Name', 'Lore', 'ShowInHand'], 'setInitialUserData: display')
            if (options.display.Name !== undefined) assertString(options.display.Name, 'setInitialUserData: display.Name')
            if (options.display.Lore !== undefined) assertStringArray(options.display.Lore, 'setInitialUserData: display.Lore')
            if (options.display.ShowInHand !== undefined) assertBoolean(options.display.ShowInHand, 'setInitialUserData: display.ShowInHand')
            out.display = compact(options.display)
        }
        if (options.ench !== undefined) {
            if (!Array.isArray(options.ench)) throw new Error('setInitialUserData: ench 必须是数组')
            const checkShort = (value: unknown, label: string): void => {
                if (typeof value === 'number') {
                    assertInteger(value, label)
                } else {
                    assertPlainObject(value, label)
                    assertKeys(value, ['__type__', '__value__'], label)
                    assertInteger(value.__type__, `${label}.__type__`)
                    assertInteger(value.__value__, `${label}.__value__`)
                }
            }
            for (const [index, entry] of options.ench.entries()) {
                assertPlainObject(entry, `setInitialUserData: ench[${index}]`)
                assertKeys(entry, ['id', 'lvl'], `setInitialUserData: ench[${index}]`)
                checkShort(entry.id, `setInitialUserData: ench[${index}].id`)
                checkShort(entry.lvl, `setInitialUserData: ench[${index}].lvl`)
            }
            out.ench = options.ench
        }
        if (options['minecraft:keep_on_death'] !== undefined) {
            assertBoolean(options['minecraft:keep_on_death'], 'setInitialUserData: minecraft:keep_on_death')
            out['minecraft:keep_on_death'] = options['minecraft:keep_on_death']
        }
        if (options['minecraft:item_lock'] !== undefined) {
            assertInteger(options['minecraft:item_lock'], 'setInitialUserData: minecraft:item_lock', 0, 2)
            out['minecraft:item_lock'] = options['minecraft:item_lock']
        }
        return component('netease:initial_user_data', out)
    },

    // ── 特殊类型专属组件（需在 description 设置对应 custom_item_type） ────
    /**
     * 武器/工具属性（`netease:weapon`，需 `custom_item_type: "weapon"`）。
     * 注意斧的 type 是 `hatchet` 而非 axe。
     */
    setWeapon(options: NeteaseWeaponOptions) {
        assertPlainObject(options, 'setWeapon: options')
        assertKeys(options, ['type', 'level', 'speed', 'attack_damage', 'enchantment'], 'setWeapon')
        const types = ['sword', 'shovel', 'pickaxe', 'hatchet', 'hoe']
        if (!types.includes(options.type)) {
            throw new Error(`setWeapon: type 必须是 ${types.join(' / ')} 之一`)
        }
        assertInteger(options.level, 'setWeapon: level', 0, 4)
        const speed = options.speed ?? 0
        const attackDamage = options.attack_damage ?? 0
        const enchantment = options.enchantment ?? 0
        assertInteger(speed, 'setWeapon: speed', 0)
        assertInteger(attackDamage, 'setWeapon: attack_damage', 0)
        assertInteger(enchantment, 'setWeapon: enchantment', 0)
        return component('netease:weapon', {
            type: options.type,
            level: options.level,
            speed,
            attack_damage: attackDamage,
            enchantment,
        })
    },

    /** 盔甲属性（`netease:armor`，需 `custom_item_type: "armor"`） */
    setArmor(options: NeteaseArmorOptions) {
        assertPlainObject(options, 'setArmor: options')
        assertKeys(options, ['armor_slot', 'defense', 'enchantment', 'toughness', 'knockback_resistance'], 'setArmor')
        assertInteger(options.armor_slot, 'setArmor: armor_slot', 0, 3)
        const defense = options.defense ?? 0
        const enchantment = options.enchantment ?? 0
        const toughness = options.toughness ?? 0
        const knockback = options.knockback_resistance ?? 0.0
        assertInteger(defense, 'setArmor: defense', 0)
        assertInteger(enchantment, 'setArmor: enchantment', 0)
        assertInteger(toughness, 'setArmor: toughness', 0, 20)
        assertNumber(knockback, 'setArmor: knockback_resistance', 0, 1)
        return component('netease:armor', {
            defense,
            enchantment,
            armor_slot: options.armor_slot,
            toughness,
            knockback_resistance: knockback,
        })
    },

    /** 生物蛋（`netease:egg: { entity }`，需 `custom_item_type: "egg"`） */
    setEgg(entity: string) {
        assertNonEmptyString(entity, 'setEgg: entity')
        return component('netease:egg', { entity })
    },

    /** 远程武器（`netease:ranged_weapon`，需 `custom_item_type: "ranged_weapon"`） */
    setRangedWeapon(options: NeteaseRangedWeaponOptions) {
        assertPlainObject(options, 'setRangedWeapon: options')
        assertKeys(options, [
            'projectile', 'charge_type', 'charge_time', 'auto_shoot',
            'charge_on_draw', 'launch_power', 'draw_sound', 'shoot_sound',
        ], 'setRangedWeapon')
        assertNonEmptyString(options.projectile, 'setRangedWeapon: projectile')
        const chargeType = options.charge_type ?? 'default'
        if (chargeType !== 'default' && chargeType !== 'crossbow') {
            throw new Error('setRangedWeapon: charge_type 必须是 "default" 或 "crossbow"')
        }
        const chargeTime = options.charge_time ?? 1.0
        const autoShoot = options.auto_shoot ?? false
        const chargeOnDraw = options.charge_on_draw ?? true
        const launchPower = options.launch_power ?? 3.0
        const drawSound = options.draw_sound ?? ''
        const shootSound = options.shoot_sound ?? ''
        assertNumber(chargeTime, 'setRangedWeapon: charge_time', 0)
        assertBoolean(autoShoot, 'setRangedWeapon: auto_shoot')
        assertBoolean(chargeOnDraw, 'setRangedWeapon: charge_on_draw')
        assertNumber(launchPower, 'setRangedWeapon: launch_power', 0)
        assertString(drawSound, 'setRangedWeapon: draw_sound')
        assertString(shootSound, 'setRangedWeapon: shoot_sound')
        return component('netease:ranged_weapon', {
            charge_type: chargeType,
            charge_time: chargeTime,
            auto_shoot: autoShoot,
            charge_on_draw: chargeOnDraw,
            projectile: options.projectile,
            launch_power: launchPower,
            draw_sound: drawSound,
            shoot_sound: shootSound,
        })
    },

    /** 自定义桶（`netease:bucket: { fill_liquid }`，需 `custom_item_type: "bucket"`） */
    setBucket(fillLiquid: string) {
        assertNonEmptyString(fillLiquid, 'setBucket: fillLiquid')
        return component('netease:bucket', { fill_liquid: fillLiquid })
    },

    /** 盾牌（`netease:shield`，需 `custom_item_type: "shield"`） */
    setShield(options: NeteaseShieldOptions = {}) {
        assertPlainObject(options, 'setShield: options')
        assertKeys(options, ['defence_damage_source_list', 'undefence_damage_source_list', 'is_consume_damage'], 'setShield')
        const defence = options.defence_damage_source_list ?? []
        const undefence = options.undefence_damage_source_list ?? []
        const consume = options.is_consume_damage ?? true
        assertStringArray(defence, 'setShield: defence_damage_source_list')
        assertStringArray(undefence, 'setShield: undefence_damage_source_list')
        assertBoolean(consume, 'setShield: is_consume_damage')
        return component('netease:shield', {
            defence_damage_source_list: defence,
            undefence_damage_source_list: undefence,
            is_consume_damage: consume,
        })
    },

    /**
     * 抛射物物品（`netease:projectile`，值为实体 identifier 字符串，需 `custom_item_type: "projectile_item"`）。
     * 与 vanilla 的 `setProjectile`（`minecraft:projectile`）不是同一个组件，故单独命名。
     */
    setProjectileItem(entity: string) {
        assertNonEmptyString(entity, 'setProjectileItem: entity')
        return component('netease:projectile', entity)
    },

    /** 蓄力物品（`netease:chargeable`；需搭配 `minecraft:use_duration`） */
    setChargeable(options: NeteaseChargeableOptions = {}) {
        assertPlainObject(options, 'setChargeable: options')
        assertKeys(options, ['charge_on_draw', 'charge_complete_time', 'charge_complete_event'], 'setChargeable')
        const chargeOnDraw = options.charge_on_draw ?? true
        const completeTime = options.charge_complete_time ?? 1.0
        const completeEvent = options.charge_complete_event ?? ''
        assertBoolean(chargeOnDraw, 'setChargeable: charge_on_draw')
        assertNumber(completeTime, 'setChargeable: charge_complete_time', 0)
        assertString(completeEvent, 'setChargeable: charge_complete_event')
        return component('netease:chargeable', {
            charge_on_draw: chargeOnDraw,
            charge_complete_time: completeTime,
            charge_complete_event: completeEvent,
        })
    },

    /** 自定义鱼竿（`netease:fishing_hook`，需 `custom_item_type: "fishing_rod"`） */
    setFishingHook(options: NeteaseFishingHookOptions) {
        assertPlainObject(options, 'setFishingHook: options')
        assertKeys(options, ['hook_entity', 'line_max', 'line_color'], 'setFishingHook')
        assertNonEmptyString(options.hook_entity, 'setFishingHook: hook_entity')
        const lineMax = options.line_max ?? 32
        assertInteger(lineMax, 'setFishingHook: line_max', 1)
        const out: Record<string, any> = { hook_entity: options.hook_entity, line_max: lineMax }
        if (options.line_color !== undefined) {
            COLOR4(options.line_color, 'setFishingHook: line_color')
            out.line_color = options.line_color
        }
        return component('netease:fishing_hook', out)
    },

    /** 蓄力序列帧（`netease:frame_animation`，配合 `item_texture.json` 的贴图数组） */
    setFrameAnimation(options: NeteaseFrameAnimationOptions) {
        assertPlainObject(options, 'setFrameAnimation: options')
        assertKeys(options, ['frame_count', 'texture_name', 'animate_in_toolbar'], 'setFrameAnimation')
        assertInteger(options.frame_count, 'setFrameAnimation: frame_count', 1)
        assertNonEmptyString(options.texture_name, 'setFrameAnimation: texture_name')
        if (options.animate_in_toolbar !== undefined) assertBoolean(options.animate_in_toolbar, 'setFrameAnimation: animate_in_toolbar')
        return component('netease:frame_animation', compact({
            frame_count: options.frame_count,
            texture_name: options.texture_name,
            animate_in_toolbar: options.animate_in_toolbar,
        }))
    },

    /** 手持/掉落序列帧（`netease:frame_anim_in_scene`，写在资源包 `netease_items_res`） */
    setFrameAnimInScene(options: NeteaseFrameAnimInSceneOptions) {
        assertPlainObject(options, 'setFrameAnimInScene: options')
        assertKeys(options, ['texture_path', 'ticks_per_frame'], 'setFrameAnimInScene')
        assertNonEmptyString(options.texture_path, 'setFrameAnimInScene: texture_path')
        assertInteger(options.ticks_per_frame, 'setFrameAnimInScene: ticks_per_frame', 1)
        return component('netease:frame_anim_in_scene', {
            texture_path: options.texture_path,
            ticks_per_frame: options.ticks_per_frame,
        })
    },
})
