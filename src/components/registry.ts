import { VanillaBlockComponent } from './vanilla/blockComponent.js'
import { VanillaItemComponent } from './vanilla/itemComponents.js'
import { VanillaEntityComponent } from './vanilla/entityComponet.js'
import { VanillaBiomeComponent } from './vanilla/biomeComponent.js'

/**
 * 组件族：方块 / 物品 / 实体 / 生物群系。
 * 每族的「实现」是一个带静态方法的对象（默认 = `Vanilla*Component`）。
 */
export type ComponentFamily = 'block' | 'item' | 'entity' | 'biome'

export interface ComponentFamilyMap {
    block: typeof VanillaBlockComponent
    item: typeof VanillaItemComponent
    entity: typeof VanillaEntityComponent
    biome: typeof VanillaBiomeComponent
}

const VANILLA: ComponentFamilyMap = {
    block: VanillaBlockComponent,
    item: VanillaItemComponent,
    entity: VanillaEntityComponent,
    biome: VanillaBiomeComponent,
}

/** 全部组件族（顺序固定：block / item / entity / biome） */
export const COMPONENT_FAMILIES: readonly ComponentFamily[] = ['block', 'item', 'entity', 'biome']

/** 单族实现的「部分覆盖」：只需写要替换的方法，其余回落到 vanilla */
export type ComponentProviderPatch<K extends ComponentFamily> = Partial<ComponentFamilyMap[K]>

/**
 * 组件映射变换函数的上下文。
 * `kind` 取 `'components' | 'permutation' | 'trait' | 'component_group'` 等（由调用方传入）。
 */
export interface ComponentTransformContext {
    family: ComponentFamily
    kind: string
    owner?: string
    name?: string
}

/** 调用方传给 `applyComponentTransforms` 的上下文（family 由函数补上） */
export type ComponentTransformInput = Omit<ComponentTransformContext, 'family'>

/** 返回新 Map / 可迭代的键值对覆盖结果；返回 `null | undefined` 表示「不改」 */
export type ComponentTransformResult =
    | Map<string, any>
    | Iterable<[string, any]>
    | null
    | undefined

/**
 * 组件映射变换：在组件 Map 写入模型对象之前改写/丢弃条目。
 * 用于统一处理「不走组件工厂」的硬编码组件（trait、变体、实体模板、`netease:*` 重写等）。
 */
export type ComponentTransform = (
    map: Map<string, any>,
    ctx: ComponentTransformContext
) => ComponentTransformResult

interface RegistryState {
    providers: Partial<Record<ComponentFamily, Record<PropertyKey, any>>>
    overrides: Partial<Record<ComponentFamily, Map<PropertyKey, Function>>>
    transforms: Partial<Record<ComponentFamily, ComponentTransform[]>>
}

// 注册表挂在 globalThis 上：用户的适配包可能自带一份 @sapdon/components 副本
// （npm 未去重 / 被单独打包）或与 core 分属不同 bundle；Symbol.for 保证共享同一状态，
// 否则会出现「调了 setComponentProviders 但 core 侧没生效」的隐蔽问题。
const STATE_KEY = Symbol.for('sapdon.components.registry')

function getState(): RegistryState {
    const holder = globalThis as any
    let state: RegistryState | undefined = holder[STATE_KEY]
    if (!state || typeof state !== 'object') {
        state = { providers: {}, overrides: {}, transforms: {} }
        holder[STATE_KEY] = state
    }
    if (!state.providers || typeof state.providers !== 'object') state.providers = {}
    if (!state.overrides || typeof state.overrides !== 'object') state.overrides = {}
    if (!state.transforms || typeof state.transforms !== 'object') state.transforms = {}
    return state
}

function describeAvailableMethods(family: ComponentFamily): string {
    const vanilla = VANILLA[family] as any
    return Object.getOwnPropertyNames(vanilla)
        .filter((name) => !['length', 'name', 'prototype'].includes(name) && typeof vanilla[name] === 'function')
        .join(', ')
}

function validateProviderObject(family: ComponentFamily, provider: unknown, caller: string): Record<PropertyKey, any> {
    if (provider === null || (typeof provider !== 'object' && typeof provider !== 'function')) {
        throw new Error(`${caller}: ${family} 的实现必须是对象（或类 / defineComponentProvider 的返回值）`)
    }
    const patch = provider as Record<PropertyKey, any>
    for (const key of Reflect.ownKeys(patch)) {
        if (key === 'length' || key === 'name' || key === 'prototype') continue
        // 允许额外方法（适配包可挂 NetEase 专用 helper），但每一项都必须是函数
        if (typeof patch[key] !== 'function') {
            throw new Error(`${caller}: ${family}.${String(key)} 必须是函数`)
        }
    }
    return patch
}

/**
 * 整族替换组件实现：只写想换的方法，未提供的方法自动回落到 vanilla。
 *
 * 调用后对该族**之前登记的单方法覆盖（`overrideComponent`）会被清空**（新实现接管整族）。
 * 未出现的族保持不变；要恢复默认请用 `resetComponentProviders()`。
 *
 * @param providers 例如 `{ block: NeteaseBlockComponent, item: NeteaseItemComponent }`
 * @throws 不是对象、出现未知族名、或某方法不是函数
 */
export function setComponentProviders(
    providers: Partial<{ [K in ComponentFamily]: ComponentProviderPatch<K> }>
): void {
    if (!providers || typeof providers !== 'object' || Array.isArray(providers)) {
        throw new Error('setComponentProviders: 必须传入 { block?, item?, entity?, biome? } 对象')
    }
    for (const key of Object.keys(providers)) {
        if (!COMPONENT_FAMILIES.includes(key as ComponentFamily)) {
            throw new Error(
                `setComponentProviders: 未知的组件族 "${key}"，可选值：${COMPONENT_FAMILIES.join(' / ')}`
            )
        }
    }
    // 先全部校验，再写入，避免半套生效
    const pending: Array<[ComponentFamily, Record<PropertyKey, any>]> = []
    for (const family of COMPONENT_FAMILIES) {
        if (!Object.prototype.hasOwnProperty.call(providers, family)) continue
        const provider = (providers as Record<string, unknown>)[family]
        if (provider === undefined) continue
        pending.push([family, validateProviderObject(family, provider, 'setComponentProviders')])
    }
    const state = getState()
    for (const [family, provider] of pending) {
        state.providers[family] = provider
        state.overrides[family] = new Map()
    }
}

/**
 * 单方法覆盖：替换某族的一个组件工厂（例如 `overrideComponent('block', 'setGeometry', fn)`）。
 * 覆盖优先于当前 provider 与 vanilla；未覆盖的方法仍走 provider / vanilla。
 *
 * @throws 未知组件族 / 组件方法不存在 / impl 不是函数
 */
export function overrideComponent<K extends ComponentFamily, M extends keyof ComponentFamilyMap[K]>(
    family: K,
    method: M,
    impl: ComponentFamilyMap[K][M]
): void {
    if (!COMPONENT_FAMILIES.includes(family)) {
        throw new Error(`overrideComponent: 未知的组件族 "${String(family)}"，可选值：${COMPONENT_FAMILIES.join(' / ')}`)
    }
    const vanilla = VANILLA[family] as any
    if (
        typeof method !== 'string' ||
        ['length', 'name', 'prototype'].includes(method) ||
        typeof vanilla[method] !== 'function'
    ) {
        throw new Error(
            `overrideComponent: ${family} 族没有组件方法 "${String(method)}"。可选：${describeAvailableMethods(family)}`
        )
    }
    if (typeof impl !== 'function') {
        throw new Error(`overrideComponent: ${family}.${method} 的实现必须是函数`)
    }
    const state = getState()
    const overrides = state.overrides[family] ?? (state.overrides[family] = new Map())
    overrides.set(method, impl as unknown as Function)
}

/** 恢复 vanilla 默认实现：清空所有整族 provider 与单方法覆盖（不清理 transform 钩子） */
export function resetComponentProviders(): void {
    const state = getState()
    state.providers = {}
    state.overrides = {}
}

/**
 * 定义一个组件实现：以 vanilla 为底，只覆盖 `partial` 里给出的方法。
 * 返回对象可直接用于 `setComponentProviders`，也可直接调用其方法。
 * 允许附带额外方法（适配包专用的扩展组件工厂，例如 `netease:block_container`）；
 * 返回值类型会保留这些额外方法的签名。
 */
export function defineComponentProvider<
    K extends ComponentFamily,
    P extends Record<string, (...args: any[]) => any>
>(
    family: K,
    partial: ComponentProviderPatch<K> & P
): ComponentFamilyMap[K] & P {
    if (!COMPONENT_FAMILIES.includes(family)) {
        throw new Error(`defineComponentProvider: 未知的组件族 "${String(family)}"，可选值：${COMPONENT_FAMILIES.join(' / ')}`)
    }
    if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
        throw new Error('defineComponentProvider: partial 必须是对象（写要覆盖的方法）')
    }
    const vanilla = VANILLA[family] as any
    const patch = partial as Record<PropertyKey, any>
    for (const key of Reflect.ownKeys(patch)) {
        if (key === 'length' || key === 'name' || key === 'prototype') continue
        if (typeof patch[key] !== 'function') {
            throw new Error(`defineComponentProvider(${family}): ${String(key)} 必须是函数`)
        }
    }
    return new Proxy(vanilla, {
        get(target, prop) {
            if (prop in patch) {
                const value = patch[prop]
                return typeof value === 'function' ? value.bind(patch) : value
            }
            const value = target[prop]
            return typeof value === 'function' ? value.bind(target) : value
        },
        has(target, prop) {
            return prop in patch || prop in target
        },
    }) as ComponentFamilyMap[K] & P
}

/**
 * 登记一个组件映射变换钩子（按登记顺序执行）。
 * 钩子返回新 Map/键值对覆盖结果；返回 `null | undefined` 表示不改。
 * 返回的函数用于注销该钩子。
 */
export function registerComponentTransform(family: ComponentFamily, transform: ComponentTransform): () => void {
    if (!COMPONENT_FAMILIES.includes(family)) {
        throw new Error(`registerComponentTransform: 未知的组件族 "${String(family)}"，可选值：${COMPONENT_FAMILIES.join(' / ')}`)
    }
    if (typeof transform !== 'function') {
        throw new Error('registerComponentTransform: transform 必须是函数')
    }
    const state = getState()
    const list = state.transforms[family] ?? (state.transforms[family] = [])
    list.push(transform)
    return () => {
        const current = state.transforms[family]
        if (!current) return
        const index = current.indexOf(transform)
        if (index !== -1) current.splice(index, 1)
    }
}

/** 清空组件映射变换钩子：不传 family = 清空全部族 */
export function clearComponentTransforms(family?: ComponentFamily): void {
    const state = getState()
    if (family === undefined) {
        state.transforms = {}
        return
    }
    if (!COMPONENT_FAMILIES.includes(family)) {
        throw new Error(`clearComponentTransforms: 未知的组件族 "${String(family)}"，可选值：${COMPONENT_FAMILIES.join(' / ')}`)
    }
    delete state.transforms[family]
}

/**
 * 对组件映射应用当前已登记的全部变换钩子。
 * 没有任何钩子时**原样返回入参**（不复制、不改写 → 默认产物不变）。
 */
export function applyComponentTransforms(
    family: ComponentFamily,
    components: Map<string, any>,
    ctx: ComponentTransformInput
): Map<string, any>
export function applyComponentTransforms(
    family: ComponentFamily,
    components: Record<string, any>,
    ctx: ComponentTransformInput
): Record<string, any>
export function applyComponentTransforms(
    family: ComponentFamily,
    components: Map<string, any> | Record<string, any>,
    ctx: ComponentTransformInput
): Map<string, any> | Record<string, any> {
    const list = getState().transforms[family]
    if (!list || list.length === 0) return components
    const isMap = components instanceof Map
    let current: Map<string, any> = isMap
        ? new Map(components as Map<string, any>)
        : new Map(Object.entries((components ?? {}) as Record<string, any>))
    const context: ComponentTransformContext = { ...ctx, family }
    for (const transform of list.slice()) {
        const next = transform(current, context)
        if (next === null || next === undefined) continue
        current = next instanceof Map ? next : new Map(next as Iterable<[string, any]>)
    }
    return isMap ? current : Object.fromEntries(current)
}

function createFacade<K extends ComponentFamily>(family: K): ComponentFamilyMap[K] {
    const vanilla = VANILLA[family] as any
    return new Proxy(vanilla, {
        get(target, prop) {
            const state = getState()
            const override = state.overrides[family]?.get(prop)
            if (typeof override === 'function') return override
            const provider = state.providers[family]
            if (provider && prop in provider) {
                const value = provider[prop]
                return typeof value === 'function' ? value.bind(provider) : value
            }
            const value = target[prop]
            return typeof value === 'function' ? value.bind(target) : value
        },
        has(target, prop) {
            const state = getState()
            if (state.overrides[family]?.has(prop)) return true
            const provider = state.providers[family]
            if (provider && prop in provider) return true
            return prop in target
        },
    }) as ComponentFamilyMap[K]
}

/**
 * 四族组件门面：**每次调用时**解析当前生效的实现
 * （单方法覆盖 → 整族 provider → vanilla）。
 * 用户代码与 `@sapdon/core` 内部默认组件都通过它们调用，故覆盖同时作用于两者。
 */
export const BlockComponent: typeof VanillaBlockComponent = createFacade('block')
export const ItemComponent: typeof VanillaItemComponent = createFacade('item')
export const EntityComponent: typeof VanillaEntityComponent = createFacade('entity')
export const BiomeComponent: typeof VanillaBiomeComponent = createFacade('biome')
