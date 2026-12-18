/**
 * `@sapdon/components` — 构建期组件工厂（方块/物品/实体/生物群系）。
 *
 * - `Vanilla*Component`：原版 Bedrock 组件实现（纯函数，返回 `Map<组件 id, 值>`）
 * - `BlockComponent` / `ItemComponent` / `EntityComponent` / `BiomeComponent`：可替换门面
 * - `setComponentProviders` / `overrideComponent` / `defineComponentProvider`：替换入口
 * - `registerComponentTransform` / `applyComponentTransforms`：组件映射改写钩子
 *
 * 本包不依赖 `@sapdon/core`，第三方可单独依赖它提供自己的组件实现包。
 */
export * from './types.js'
export * from './registry.js'
export * from './netease/index.js'
export { VanillaBlockComponent } from './vanilla/blockComponent.js'
export { VanillaItemComponent } from './vanilla/itemComponents.js'
export { VanillaEntityComponent } from './vanilla/entityComponet.js'
export { VanillaBiomeComponent } from './vanilla/biomeComponent.js'
