// 兼容 re-export：组件实现已抽到 @sapdon/components（vanilla 实现 + 可替换门面）。
// 旧路径 `@sapdon/core/entity/componets/entityComponet.js` 与 core 内部 import 都继续可用；
// 门面是活绑定，覆盖（setComponentProviders / overrideComponent）对本文件使用者同样生效。
export { EntityComponent } from '../../../components/index.js'
