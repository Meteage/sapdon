/**
 * 网易扩展组件校验工具（纯函数，零依赖）。
 * 字段与取值范围依据网易官方开发者文档 `guide/item-components-ref.html`、
 * `guide/block-components-ref.html` 及各特殊物品/方块专题页。
 */

export type NeteaseVec3 = [number, number, number]

export function isPlainObject(value: unknown): value is Record<string, any> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function assertPlainObject(value: unknown, label: string): asserts value is Record<string, any> {
    if (!isPlainObject(value)) throw new Error(`${label} 必须是对象`)
}

export function assertKeys(value: Record<string, any>, allowed: readonly string[], caller: string): void {
    for (const key of Object.keys(value)) {
        if (!allowed.includes(key)) {
            throw new Error(`${caller}: 未知字段 "${key}"（可用：${allowed.join(' / ')}）`)
        }
    }
}

export function assertBoolean(value: unknown, label: string): asserts value is boolean {
    if (typeof value !== 'boolean') throw new Error(`${label} 必须是布尔值`)
}

export function assertNonEmptyString(value: unknown, label: string): asserts value is string {
    if (typeof value !== 'string' || value.trim().length === 0) throw new Error(`${label} 必须是非空字符串`)
}

export function assertString(value: unknown, label: string): asserts value is string {
    if (typeof value !== 'string') throw new Error(`${label} 必须是字符串`)
}

export function assertNumber(value: unknown, label: string, min?: number, max?: number): asserts value is number {
    if (typeof value !== 'number' || !Number.isFinite(value) ||
        (min !== undefined && value < min) || (max !== undefined && value > max)) {
        const range = min !== undefined && max !== undefined ? `（${min}..${max}）`
            : min !== undefined ? `（>= ${min}）`
                : max !== undefined ? `（<= ${max}）` : ''
        throw new Error(`${label} 必须是有效数字${range}`)
    }
}

export function assertInteger(value: unknown, label: string, min?: number, max?: number): asserts value is number {
    if (!Number.isInteger(value) || (min !== undefined && (value as number) < min) ||
        (max !== undefined && (value as number) > max)) {
        const range = min !== undefined && max !== undefined ? `（${min}..${max}）`
            : min !== undefined ? `（>= ${min}）`
                : max !== undefined ? `（<= ${max}）` : ''
        throw new Error(`${label} 必须是整数${range}`)
    }
}

export function assertVec3(value: unknown, label: string): asserts value is NeteaseVec3 {
    if (!Array.isArray(value) || value.length !== 3 || value.some((n) => typeof n !== 'number' || !Number.isFinite(n))) {
        throw new Error(`${label} 必须是 3 个有效数字组成的数组`)
    }
}

export function assertStringArray(value: unknown, label: string, options: { nonEmpty?: boolean } = {}): asserts value is string[] {
    if (!Array.isArray(value)) throw new Error(`${label} 必须是字符串数组`)
    if (options.nonEmpty && value.length === 0) throw new Error(`${label} 不能为空`)
    for (const item of value) assertNonEmptyString(item, `${label} 的每一项`)
}

/** 去掉 undefined 字段，保持键顺序 */
export function compact<T extends Record<string, any>>(value: T): T {
    const out: Record<string, any> = {}
    for (const key of Object.keys(value)) {
        if (value[key] !== undefined) out[key] = value[key]
    }
    return out as T
}

/** 生成单组件 Map */
export function component(id: string, value: unknown): Map<string, any> {
    return new Map([[id, value]])
}
