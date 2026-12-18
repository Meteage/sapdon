/**
 * 组件层共享类型：四族组件工厂的入参/出参类型与实体 rideable 类型。
 *
 * 这些类型原先散落在 `@sapdon/core`（`item/types.ts`、`type.ts`）；组件实现抽离到
 * `@sapdon/components` 后集中放在这里，core 侧 re-export 保持旧导入路径可用。
 * 本文件**不得** import `@sapdon/core`（依赖方向只能是 core → components）。
 */

/**
 * 物品组件 Map：以 Minecraft 组件名为 key
 */
export type ItemComponentMap = Map<string, unknown>

/**
 * 食物组件选项
 */
export interface FoodComponentOptions {
    nutrition?: number
    saturationModifier?: number
    canAlwaysEat?: boolean
    usingConvertsTo?: string
}

/**
 * 方块描述符：字符串、带状态的名称对象或标签 Molang 查询对象
 */
export type BlockDescriptor =
    | string
    | { name: string; states?: Record<string, unknown> }
    | { tags: string }

/**
 * 数值范围
 */
export interface Range {
    min: number
    max: number
}

/**
 * 物品稀有度
 */
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic'

/**
 * 放置方块组件选项
 */
export interface BlockPlacerOptions {
    replaceBlockItem?: boolean
    alignedPlacement?: boolean
    useOn?: BlockDescriptor[]
}

/**
 * 使用修饰组件选项
 */
export interface UseModifiersOptions {
    movementModifier?: number
    useDuration?: number
    emitVibrations?: boolean
    startSound?: string
    startUsing?: 'always' | 'if_first'
}

/**
 * 图标纹理（对象格式）
 */
export interface IconTextures {
    default: string
    dyed?: string
    iconTrim?: string
    bundleOpenBack?: string
    bundleOpenFront?: string
}

/**
 * 冷却组件选项
 */
export interface CooldownOptions {
    category: string
    duration: number
    type?: 'use' | 'attack'
}

/**
 * 挖掘组件选项
 */
export interface DiggerOptions {
    destroySpeeds: { block: BlockDescriptor; speed: number }[]
    useEfficiency?: boolean
}

/**
 * 耐久传感器阈值
 */
export interface DurabilityThreshold {
    durability: number
    particleType?: string
    soundEvent?: string
}

/**
 * 耐久传感器组件选项
 */
export interface DurabilitySensorOptions {
    durabilityThresholds: DurabilityThreshold[]
}

/**
 * 放置实体组件选项
 */
export interface EntityPlacerOptions {
    dispenseOn?: BlockDescriptor[]
    useOn?: BlockDescriptor[]
}

/**
 * 动能武器组件选项
 */
export interface KineticWeaponOptions {
    delay: number
    hitboxMargin?: number
    reach?: Range
    creativeReach?: Range
    damageMultiplier?: number
    damageModifier?: number
    damageConditions?: Record<string, unknown>
    dismountConditions?: Record<string, unknown>
    knockbackConditions?: Record<string, unknown>
}

/**
 * 穿刺武器组件选项
 */
export interface PiercingWeaponOptions {
    hitboxMargin?: number
    reach?: Range
    creativeReach?: Range
}

/**
 * 唱片组件选项
 */
export interface RecordOptions {
    comparatorSignal: number
    duration: number
    soundEvent: string
}

/**
 * 修复条目
 */
export interface RepairItem {
    items: (string | { tags: string })[]
    repairAmount?: number | string
}

/**
 * 射击组件弹药
 */
export interface ShooterAmmunition {
    item: string
    searchInventory?: boolean
    useInCreative?: boolean
    useOffhand?: boolean
}

/**
 * 射击组件选项
 */
export interface ShooterOptions {
    ammunition: ShooterAmmunition[]
    chargeOnDraw?: boolean
    maxDrawDuration?: number
    scalePowerByDrawDuration?: boolean
}

/**
 * 容器物品组件选项
 */
export interface StorageItemOptions {
    maxSlots: number
    allowNestedStorageItems: boolean
    allowedItems?: string[]
    bannedItems?: string[]
}

/**
 * 挥砍音效组件选项
 */
export interface SwingSoundsOptions {
    attackMiss?: string
    attackHit?: string
    attackCriticalHit?: string
}

export interface RideableComponent {
    controllingSeat: number
    crouchingSkipInteract: boolean
    familyTypes: string[]
    interactText: string
    onRiderEnterEvent: string
    onRiderExitEvent: string
    passengerMaxWidth: number
    pullInEntities: boolean
    seatCount: number
    seats: Partial<RideableSeat>[]
}

export type RideableComponentDesc = Partial<RideableComponent>

export interface RideableSeat {
    camera_relax_distance_smoothing: number
    lock_rider_rotation: number
    max_rider_count: number
    min_rider_count: number
    position: [number, number, number]
    rotate_rider_by: string
    third_person_camera_radius: number
}
