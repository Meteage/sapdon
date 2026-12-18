export type MaterialDesc<Parts extends string = '*'> = Record<Parts | '*', `material.${string}`>

// rideable 类型已随 EntityComponent 迁到 @sapdon/components；这里 re-export 保持旧导入路径。
export type {
    RideableComponent,
    RideableComponentDesc,
    RideableSeat,
} from '../components/types.js'
