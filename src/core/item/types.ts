/**
 * 物品菜单栏分类枚举
 * 用于 Item / Food / FlipbookItem 及 ItemAPI 的 category 参数
 */
export enum ItemCategory {
    Commands = 'commands',
    Construction = 'construction',
    Equipment = 'equipment',
    Nature = 'nature',
    Items = 'items',
    None = 'none',
}

/**
 * 物品选项
 * snake_case（对应 Minecraft JSON 字段）与 camelCase 互为别名，camelCase 优先
 */
export interface ItemOptions {
    group?: string
    hide_in_command?: boolean
    hideInCommand?: boolean
    max_stack_size?: number
    maxStackSize?: number
    format_version?: string
    formatVersion?: string
    /**
     * 图标纹理名称；传 null 表示不添加 minecraft:icon 组件
     */
    icon?: string | null
    displayName?: string
}

/**
 * 3D 手持物品骨骼变换（动画中的 position/rotation/scale）
 */
export interface ModelBoneTransform {
    position?: [number, number, number]
    rotation?: [number, number, number]
    scale?: number | [number, number, number]
}

/**
 * 3D 手持物品选项（Method 2：model binding）
 */
export interface CreateModelItemOptions extends ItemOptions {
    /**
     * 几何根骨骼名，内置动画将作用于该骨骼；必须与用户 geometry 中带
     * binding（q.item_slot_to_bone_name）的骨骼名一致。默认 "rightitem"。
     */
    boneName?: string
    /**
     * 默认材质。默认 "entity"（不透明，同官方示例）；
     * 模型含透明像素时可用 "entity_alphatest"。
     */
    material?: string
    /**
     * 覆盖内置第一人称握持姿态（默认参照官方示例）
     */
    holdFirstPerson?: ModelBoneTransform
    /**
     * 覆盖内置第三人称握持姿态（默认参照官方示例）
     */
    holdThirdPerson?: ModelBoneTransform
}

/**
 * 食物选项
 */
export interface FoodOptions extends ItemOptions {
    animation?: string
    movement?: number
    useDuration?: number
    canAlwaysEat?: boolean
    nutrition?: number
    saturationModifier?: number
    /**
     * 是否为肉类（自动追加 minecraft:is_meat 标签）
     */
    isMeat?: boolean
    /**
     * 是否为鱼类（自动追加 minecraft:is_fish 标签）
     */
    isFish?: boolean
    /**
     * 是否为熟食（自动追加 minecraft:is_cooked 标签）
     */
    isCooked?: boolean
}

/**
 * 可投掷组件选项
 */
export interface ThrowableOptions {
    doSwingAnimation?: boolean
    launchPowerScale?: number
    maxDrawDuration?: number
    maxLaunchPower?: number
    minDrawDuration?: number
    scalePowerByDrawDuration?: boolean
}

// 组件选项类型已随组件实现迁到 @sapdon/components；这里 re-export 保持旧导入路径。
export * from '../../components/types.js'
