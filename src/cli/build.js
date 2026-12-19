import path from 'path'
import { pathNotExist, readFile, generateUUID, saveFile, copyFileSync } from "./utils.js"
import { writeBuildPacket } from './load.js'

import {
    AddonManifestHeader,
    AddonManifestModule,
    AddonManifest,
    AddonManifestMetadata
} from '@sapdon/utils/manifest.js'

import { fileURLToPath } from 'url'
import fs from 'fs'
import { rollup } from 'rollup'
import commonjs from '@rollup/plugin-commonjs'
import { nodeResolve } from '@rollup/plugin-node-resolve'
import ts from '@rollup/plugin-typescript'
import { typescriptPaths as paths } from 'rollup-plugin-typescript-paths'
import json from '@rollup/plugin-json'
import { visualizer } from 'rollup-plugin-visualizer'
import terser from '@rollup/plugin-terser'

import { syncDevFilesServer, syncResourceFiles, listFilesRecursive } from './dev-server/syncFiles.js'
import { BUILD_PROTOCOL } from '@sapdon/utils/protocol.js'
import cp from 'child_process'
import { server, startDevServer } from './dev-server/index.js'
import { GRegistryServer } from './registryServer.js'
import { getBuildConfig } from './meta/buildConfig.js'
import { normalizeManifestDependencies, missingManifestDependencies } from './meta/manifestDependencies.js'
import { getBuildDirBp, getProjectPath } from './init.js'


// 获取当前文件的目录路径
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

//读取配置文件
// const pathConfig = JSON.parse(readFile(path.join(__dirname, "./build.config")))

// 外部化规则：框架包与 Minecraft 模块一律按前缀判断，新增子包不用改这里
const rollupIgnores = [
    'rollup',
    'typescript',
    '@sapdon/',
    '@minecraft/',
]

// 网易模组（`mod.info` 的 `platform: "netease"`）：Python ModSDK 脚本与配置直接放进 BP，
// 不再生成国际版 ScriptAPI 的 `script` 模块。
// 脚本源目录取 `build.config.buildOptions.netease.scripts`（默认 `scripts`），
// 输出目录取 `buildOptions.netease.scriptsOutput`（默认 `<projectName>_Script`）。
function syncNeteaseBehaviorFiles(projectPath, buildBehDirPath, projectName, neteaseConfig = {}) {
    const scriptsSource = neteaseConfig.scripts ?? 'scripts'
    const scriptsOutput = neteaseConfig.scriptsOutput ?? `${projectName}_Script`
    const dirs = [
        [scriptsSource, scriptsOutput],
        ['modconfigs', 'modconfigs'],
        ['netease_recipes', 'netease_recipes'],
    ]
    for (const [sourceDir, outputDir] of dirs) {
        const src = path.join(projectPath, sourceDir)
        if (!fs.existsSync(src)) continue
        fs.cpSync(
            src,
            path.join(buildBehDirPath, outputDir),
            { recursive: true, force: true }
        )
    }
}

function removeBundledScripts(buildBehDirPath, scriptOutput) {
    if (!scriptOutput) return
    const target = path.join(buildBehDirPath, scriptOutput)
    for (const file of [target, `${target}.map`]) {
        fs.rmSync(file, { force: true })
    }
    const dir = path.dirname(target)
    if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
        fs.rmdirSync(dir)
    }
}

// 放在模块级：`submit` handler 只注册一次（HMR 复用），每次构建刷新它读到的上下文
let activeBuildContext = null
let activeWriteOptions = null

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// 从 mod.info 读取/生成 BP、RP 持久化 UUID，写回 mod.info 保持同步
function loadOrCreateUuids(modInfoPath, modInfo) {
    if (typeof modInfo.bp === 'string' && uuidPattern.test(modInfo.bp) &&
        typeof modInfo.rp === 'string' && uuidPattern.test(modInfo.rp)) {
        return { bp: modInfo.bp, rp: modInfo.rp }
    }
    const uuids = {
        bp: generateUUID(),
        rp: generateUUID()
    }
    // 同步写回 mod.info，确保下次构建读取到的是同一组 UUID
    saveFile(modInfoPath, JSON.stringify({ ...modInfo, ...uuids }, null, 2))
    console.log('已在 mod.info 生成持久化 UUID 用于 BP/RP 交叉绑定')
    return uuids
}

/**
 * manifest 已存在时，提示 `build.config` 里新增、但还没写进 manifest 的依赖。
 * manifest 只在首次构建时生成；这里只提示、不改写（不覆盖手工改过的 manifest）。
 * 配置本身不合法时照样抛错（与首次生成走同一套校验）。
 */
function warnMissingManifestDependencies(manifestPath, buildConfig, modInfo, projectPath) {
    const ownUuids = [modInfo.bp, modInfo.rp].filter((uuid) => typeof uuid === 'string')
    const expected = normalizeManifestDependencies(buildConfig.buildOptions.dependencies, ownUuids)
    if (expected.length === 0) return

    let manifest
    try {
        manifest = JSON.parse(readFile(manifestPath))
    } catch (error) {
        console.warn(`[sapdon] 读不了 ${manifestPath}，跳过依赖比对：${error?.message ?? error}`)
        return
    }
    const missing = missingManifestDependencies(expected, manifest?.dependencies)
    if (missing.length === 0) return

    const relative = path.relative(projectPath, manifestPath)
    console.warn(
        `[sapdon] build.config 的 dependencies 里有 ${missing.length} 项不在现有的 ${relative} 中：\n` +
        missing.map((dependency) => `  - ${JSON.stringify(dependency)}`).join('\n') + '\n' +
        `[sapdon] manifest 只在首次构建时生成。删除 ${relative} 后重新构建即可写入（BP/RP 的 UUID 取自 mod.info，不会变）。`
    )
}

//脚本打包器
export const scriptBundler = {
    js: async (source, target, sourcemap) => {
        const buildConfig = getBuildConfig()
        try {
            const bundle = await rollup({
                input: source,
                plugins: [
                    nodeResolve({
                        preferBuiltins: true
                    }),
                    //@ts-ignore
                    commonjs(),
                    //@ts-ignore
                    json(),
                    // visualizer({ open: true }),  //可视化分析, 打包出问题取消注释这一行
                    ...(buildConfig.buildOptions.buildMode === 'prod' ? [
                        terser(),
                    ] : []),
                ],
                // 空脚本是合法场景（只做 JSON 注册的项目），不必每帧刷一条 warning
                onwarn(warning, warn) {
                    if (warning.code === 'EMPTY_BUNDLE') return
                    warn(warning)
                },
                external(name) {
                    for (const candidate of rollupIgnores) {
                        if (name.includes(candidate)) {
                            return true
                        }
                    }
                    return false
                }
            })
    
            await bundle.write({
                file: target,
                format: 'esm',
                sourcemap,
            })
    
            bundle.close()
        } catch (e) {
            // 不能只 console.error：吞掉异常会让 CLI 打印「构建完成」并 exit 0（缺口 6）
            throw new Error(`脚本打包失败（${source}）：${e?.message ?? e}`)
        }
    },

    //ts先通过rollup处理后再复制
    ts: async (source, target, sourcemap) => {
        const projectPath = getProjectPath()
        const buildConfig = getBuildConfig()
        const targetOpt = {
            file: target,
            format: 'esm',
            sourcemap,
        }

        try {
            const bundle = await rollup({
                input: source,
                plugins: [
                    paths(),
                    nodeResolve({
                        preferBuiltins: true
                    }),
                    //@ts-ignore
                    ts({
                        tsconfig: path.join(projectPath, 'tsconfig.json'),
                        compilerOptions: { outDir: path.dirname(targetOpt.file) },
                    }),
                    //@ts-ignore
                    commonjs(),
                    //@ts-ignore
                    json(),
                    // visualizer({ open: true }),  //可视化分析, 打包出问题取消注释这一行
                    ...(buildConfig.buildOptions.buildMode === 'prod' ? [
                        terser(),
                    ] : []),
                ],
                // 空脚本是合法场景（只做 JSON 注册的项目），不必每帧刷一条 warning
                onwarn(warning, warn) {
                    if (warning.code === 'EMPTY_BUNDLE') return
                    warn(warning)
                },
                external(name) {
                    for (const candidate of rollupIgnores) {
                        if (name.includes(candidate)) {
                            return true
                        }
                    }
                    return false
                }
            })

            await bundle.write(targetOpt)
    
            bundle.close()
        } catch (e) {
            // 同 js：必须向上抛（缺口 6）
            throw new Error(`脚本打包失败（${source}）：${e?.message ?? e}`)
        }
    },

    any: async (a, b) => {
        const buildConfig = getBuildConfig()
        buildConfig.buildOptions.useJs
            ? await scriptBundler.js(a, b)
            : await scriptBundler.ts(a, b)
    },
}

async function bundleScripts(useJs=false) {
    const elementType = useJs ? 'js' : 'ts'
    const projectPath = getProjectPath()
    const buildConfig = getBuildConfig()
    const { scriptEntry, scriptOutput, buildMode } = buildConfig.buildOptions
    const targetPath = path.join(getBuildDirBp(), scriptOutput)
    fs.mkdirSync(path.dirname(targetPath), { recursive: true })
    await scriptBundler[elementType](
        path.join(projectPath, scriptEntry),
        targetPath,
        buildMode === 'dev' ? true : false
    )
}

/**
 * 在子进程中执行构建脚本（main.ts 的临时产物）。
 *
 * ⚠️ 用 spawn(process.execPath, …) 而不是 fork：
 *   fork 一定会建立 IPC 命名管道（沙箱/受限环境下 `spawn EPERM`），
 *   而框架的传输层走 HTTP（`core/transport/client.ts` → localhost:49037），从不使用 IPC。
 *   两者对「跑一个 Node 脚本」等价，spawn 少一个命名管道依赖。
 *
 * ⚠️ 必须检查退出码：子进程失败（如构建脚本抛异常）时若不抛，CLI 会继续走到
 *   「构建完成」并 exit 0，产出 dev/ 里的旧产物 —— 见 AGENTS.md「构建成功不可信」。
 */
async function runOnChild(targetFilePath, context) {
    const code = await new Promise((resolve, reject) => {
        const child = cp.spawn(process.execPath, [targetFilePath], {
            stdio: 'inherit',
            // 构建上下文交给子进程：core 用它解析图集等 addon 产物
            env: { ...process.env, SAPDON_BUILD_CONTEXT: JSON.stringify(context) },
        })
        child.on('error', reject)
        child.on('exit', (exitCode, signal) => resolve(signal ? `signal ${signal}` : exitCode))
    })
    if (code !== 0) {
        throw new Error(`构建脚本执行失败（退出代码 ${code}）：${targetFilePath}`)
    }
}

async function runScript(src, context) {
    const randomName = '.' + crypto.randomUUID() + '.js'
    const targetFilePath = path.join(path.dirname(src), '.tmp', randomName)

    await scriptBundler.any(src, targetFilePath)
    try {
        await runOnChild(targetFilePath, context)
    } finally {
        fs.rmSync(targetFilePath, { force: true })
    }
}

export function projectCanBuild(projectPath) {
    console.log("开始构建项目")
    console.log("项目路径：" + projectPath)
    //检查项目是否存在
    if (pathNotExist(projectPath)) {
        console.log("项目不存在")
        return false
    }
    //检查项目是否有build.config文件
    if (pathNotExist(path.join(projectPath, "build.config"))) {
        console.log("项目没有build.config文件")
        return false
    }

    return true
}

//构建项目
/**
 * `server`
 * 
 * 在使用前使用 `projectCanBuild` 确保项目可以构建
 * @param {string} projectPath 
 * @param {string} projectName 
 */
export const buildProject = async (projectPath, projectName) => {
    //读取build.config文件
    const buildConfig = getBuildConfig()
    //读取mod.info文件
    const modInfoPath = path.join(projectPath, "mod.info")
    const modInfo = JSON.parse(readFile(modInfoPath))
    const isNetease = modInfo.platform === "netease"
    const min_engine_version = versionStringToArray(modInfo.min_engine_version)

    const buildDirPath = path.join(projectPath, buildConfig.buildOptions.buildDir)
    const buildBehDirPath = path.join(buildDirPath, `${projectName}_BP/`)
    const buildResDirPath = path.join(buildDirPath, `${projectName}_RP/`)

    const absoluteModPath = path.join(projectPath, buildConfig.buildOptions.buildEntry)

    if (!server.isListening()) {
        //生成manifest.json文件
        //判断manifest.json是否已经生成过了，生成过了就不用生成
        const manifestPath = path.join(buildBehDirPath, "manifest.json")
        if (pathNotExist(manifestPath)) {
            const uuids = loadOrCreateUuids(modInfoPath, modInfo)
            const versionArray = versionStringToArray(modInfo.version)
            // 脚本模块依赖原样透传；包依赖（uuid）校验后把 version 规范成数组
            const dependencies = normalizeManifestDependencies(buildConfig.buildOptions.dependencies, [uuids.bp, uuids.rp])

            const behManifest = generateBehManifest(
                modInfo.name,
                modInfo.description,
                modInfo.version,
                {
                    min_engine_version: min_engine_version,
                },
                dependencies,
                isNetease ? null : buildConfig.buildOptions.scriptOutput,
                uuids.bp,
                uuids.rp,
                versionArray
            )

            const resManifest = generateResManifest(
                modInfo.name,
                modInfo.description,
                modInfo.version,
                {
                    min_engine_version: min_engine_version,
                },
                [],
                isNetease ? null : uuids.bp,
                uuids.rp,
                versionArray
            )

            //BP
            saveFile(path.join(buildBehDirPath, "manifest.json"), behManifest)
            //RP
            saveFile(path.join(buildResDirPath, "manifest.json"), resManifest)
        } else {
            warnMissingManifestDependencies(manifestPath, buildConfig, modInfo, projectPath)
        }

        //复制pack_icon.png
        const packIconPath = path.join(projectPath, "pack_icon.png")

        copyFileSync(packIconPath, path.join(buildBehDirPath, "pack_icon.png"))
        copyFileSync(packIconPath, path.join(buildResDirPath, "pack_icon.png"))

        // 现在只有一个resource
        // ⚠️ 不再直接用 `copyFolder`：它只合并、从不删除，从 `res/` 删掉的资源会永远留在 dev/ 与游戏里。
        //    `syncResourceFiles` = copyFolder + 「只删框架自己从 res/ 拷过的、且 res/ 里已不存在的文件」清单。
        const resource = buildConfig.buildOptions.resource
        const sourcePath = path.join(projectPath, resource.path)
        syncResourceFiles(projectPath, projectName, sourcePath, buildResDirPath)

        if (isNetease) {
            syncNeteaseBehaviorFiles(
                projectPath,
                buildBehDirPath,
                projectName,
                buildConfig.buildOptions.netease
            )
            removeBundledScripts(buildBehDirPath, buildConfig.buildOptions.scriptOutput)
        }

        // 在客户端启动前启动服务器
        startDevServer()
        GRegistryServer.startServer()
        server.handle('submit', async (packet) => {
            // debug：跳过生成，只同步已有 dev/ 目录
            if (buildConfig.buildOptions.buildMode !== "debug") {
                await writeBuildPacket(packet, activeWriteOptions)
            }
        })
    }

    // 构建上下文：交给子进程里的 core，用来解析图集等 addon 产物
    const resourceTextures = listFilesRecursive(path.join(buildResDirPath, 'textures'))
        .map((rel) => `textures/${rel}`)
    activeBuildContext = {
        protocol: BUILD_PROTOCOL,
        projectName,
        projectPath,
        buildDir: buildConfig.buildOptions.buildDir,
        buildMode: buildConfig.buildOptions.buildMode,
        resourceFiles: resourceTextures,
    }
    activeWriteOptions = { projectPath, buildPath: buildDirPath, projectName }

    // buildEntry (有可能生成ts或js文件, 所以需要先编译)
    await runScript(absoluteModPath, activeBuildContext)
    // scriptEntry（网易模组使用 Python ModSDK 脚本，不走国际版 JS/ScriptAPI 打包）
    if (!isNetease) {
        await bundleScripts(buildConfig.buildOptions.useJs)
    }
    await syncDevFilesServer(projectPath, projectName)

    // 默认构建完成后自动退出；设置 keepServer: true 则保持开发服务器常开（配合 useHMR 使用）
    if (!getBuildConfig().buildOptions.keepServer) {
        console.log('[sapdon] 构建完成，开发服务器已自动退出。')
        console.log('[sapdon] 如需保持服务器常开（HMR / 热更新），请在 build.config 中设置 "buildOptions.keepServer": true')
        process.exit(0)
    }
}

function versionStringToArray(versionString) {
    // 使用 split 方法将字符串按 '.' 分割成数组
    const parts = versionString.split('.')

    // 使用 map 方法将每个部分转换为数字
    const versionArray = parts.map(part => Number(part))

    return versionArray
}

const generateBehManifest = (name, description, version, options = {}, dependencies = [], entry, headerUuid, rpUuid, versionArray) => {
    console.log("开始生成 behavior_packs/manifest.json")
    const header = new AddonManifestHeader(
        (name + "_BP"),
        description,
        versionArray,
        headerUuid,
        options
    )
    const module = new AddonManifestModule(
        "行为模块",
        "data",
        generateUUID(),
        versionArray
    )
    const modules = [module]
    if (entry) {
        const script_module = new AddonManifestModule(
            "脚本模块",
            "script",
            generateUUID(),
            versionArray
        )
        script_module.entry = entry
        modules.push(script_module)
    }

    const metadata = new AddonManifestMetadata(
        ["@sapdon"],
        "MIT",
        {
            "sapdon": ["1.0.0"]
        },
        "addon",
        "https://github.com/junjun260/sapdon"
    )

    const manifest = new AddonManifest(
        2,//格式版本
        header,
        modules,
        [
            ...dependencies,
            { uuid: rpUuid, version: versionArray }
        ],
        null,
        metadata
    )

    return JSON.stringify(manifest, null, 2)
}

const generateResManifest = (name, description, version, options = {}, dependencies = [], bpUuid, headerUuid, versionArray) => {
    const header = new AddonManifestHeader(
        (name + "_RP"),
        description,
        versionArray,
        headerUuid,
        options
    )
    const module = new AddonManifestModule(
        "资源模块",
        "resources",
        generateUUID(),
        versionArray
    )

    const metadata = new AddonManifestMetadata(
        ["@sapdon"],
        "MIT",
        {
            "sapdon": ["1.0.0"]
        },
        "addon",
        "https://github.com/junjun260/sapdon"
    )

    const manifest = new AddonManifest(
        2,//格式版本
        header,
        [module],
        [
            ...dependencies,
            ...(bpUuid ? [{ uuid: bpUuid, version: versionArray }] : [])
        ],
        null,
        metadata
    )

    return JSON.stringify(manifest, null, 2)
}
