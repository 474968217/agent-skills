#!/usr/bin/env node
/**
 * 导出当前 DSH profile 的插件清单，写入仓库根目录的 dsh-plugins.json，并生成 DSH_PLUGINS.md。
 *
 * 背景约定（2026-11-22 访谈结论）：
 *   - 清单不锁版本，安装方永远装 latest；lastVerified 仅供排障，安装方忽略
 *   - 导出全自动：profile 的 dependencies 就是清单边界（stock 组合包不在依赖表里，天然排除）
 *   - 合并按包名：只刷新 lastVerified / enabledHint，其余手写字段原样保留
 *   - 默认只增不删：删除需要 --prune <name> 或 --prune-missing
 *
 * 用法：
 *   node scripts/export-dsh-plugins.mjs [--profile <name|path>] [--prune <name>]... [--prune-missing] [--check] [--dry-run]
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const JSON_PATH = path.join(REPO_ROOT, 'dsh-plugins.json')
const MD_PATH = path.join(REPO_ROOT, 'DSH_PLUGINS.md')
const REPO_SLUG = '474968217/agent-skills'
const BRANCH = 'main'
const BT = String.fromCharCode(96)

function printHelp() {
  console.log(
    [
      '用法: node scripts/export-dsh-plugins.mjs [选项]',
      '',
      '选项:',
      '  --profile <name|path>  profile 名称或目录，默认自动定位唯一的 profile',
      '  --prune <name>         从清单删除某条（可重复）',
      '  --prune-missing        删除所有「本机未安装」的条目',
      '  --check                只检查清单是否最新，过期则退出码 1',
      '  --dry-run              打印结果但不写文件',
    ].join('\n'),
  )
}

function parseArgs(argv) {
  const out = { profile: null, prune: [], pruneMissing: false, check: false, dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--profile') out.profile = argv[++i]
    else if (a === '--prune') out.prune.push(argv[++i])
    else if (a === '--prune-missing') out.pruneMissing = true
    else if (a === '--check') out.check = true
    else if (a === '--dry-run') out.dryRun = true
    else if (a === '--help' || a === '-h') { printHelp(); process.exit(0) }
    else { console.error('未知参数: ' + a); process.exit(2) }
  }
  return out
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'))
}

function profileHasBundles(dir) {
  try {
    const pkg = readJson(path.join(dir, 'package.json'))
    return Array.isArray(pkg && pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles)
  } catch {
    return false
  }
}

function resolveProfile(arg) {
  const base = path.join(os.homedir(), '.dsh', 'profiles')
  if (arg) {
    const asDir = path.isAbsolute(arg) ? arg : path.join(base, arg)
    if (profileHasBundles(asDir)) return asDir
    if (profileHasBundles(arg)) return path.resolve(arg)
    throw new Error('找不到 profile: ' + arg + '（需要含 dsh.profile.bundles 的 package.json）')
  }
  if (!fs.existsSync(base)) throw new Error('不存在 profile 目录: ' + base)
  const candidates = fs
    .readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(base, d.name))
    .filter(profileHasBundles)
  if (candidates.length === 1) return candidates[0]
  if (candidates.length === 0) throw new Error('没有找到可用 profile')
  throw new Error('存在多个 profile，请用 --profile 指定:\n  ' + candidates.map((c) => path.basename(c)).join('\n  '))
}

function readInstalledPkg(profileDir, name) {
  try {
    return readJson(path.join(profileDir, 'node_modules', ...name.split('/'), 'package.json'))
  } catch {
    return null
  }
}

function cleanDescription(desc) {
  if (!desc) return ''
  return String(desc).replace(/\s+/g, ' ').trim()
}

function githubFromDir(dir) {
  try {
    const pkg = readJson(path.join(dir, 'package.json'))
    const repo = pkg && pkg.repository
    const url = typeof repo === 'string' ? repo : repo && repo.url
    const m = String(url || '').match(/github\.com[:/]+([^/]+)\/([^/.#]+?)(?:\.git)?(?:[#/].*)?$/)
    if (m) return 'github:' + m[1] + '/' + m[2]
  } catch {
    // 读不到 package.json 就当推不出来
  }
  return null
}

function deriveInstall(name, declared, profileDir) {
  const spec = String(declared || '')
  if (spec.startsWith('github:')) return { type: 'github', spec }
  if (spec.startsWith('git+') || spec.startsWith('git@')) return { type: 'git', spec: spec.split('#')[0] }
  if (spec.startsWith('file:') || spec.startsWith('link:')) {
    // 本地 link 装不到别的设备：能推出 GitHub 源就换成 github:，否则保留原样并靠 note 说明
    const target = spec.replace(/^(?:file:|link:)/, '')
    const dir = path.resolve(profileDir || '.', target)
    const gh = githubFromDir(dir)
    if (gh) return { type: 'github', spec: gh }
    return { type: 'path', spec }
  }
  if (/^https?:\/\//.test(spec)) return { type: 'tarball', spec, frozen: true }
  return { type: 'npm', spec: name + '@latest' }
}

function hostOf(install) {
  if (install.registry) {
    try { return new URL(install.registry).host } catch { return String(install.registry) }
  }
  const spec = String(install.spec || '')
  const scp = spec.match(/^(?:git\+)?git@([^:]+):/)
  if (scp) return scp[1]
  const url = spec.match(/^(?:github:|git\+)?(?:https?|ssh|git):\/\/([^/]+)/)
  if (url) return url[1]
  if (install.type === 'github') return 'github.com'
  return 'registry.npmjs.org'
}

function guessNetwork(host) {
  return /(^|\.)huya\.(com|info)$/i.test(host) ? 'internal' : 'public'
}

function nowIso() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const hh = pad(Math.floor(Math.abs(off) / 60))
  const mm = pad(Math.abs(off) % 60)
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) +
    sign + hh + ':' + mm
}

function readDshVersion(profileDir) {
  if (process.env.DSH_VERSION) return String(process.env.DSH_VERSION).trim()
  let dir = profileDir
  for (let i = 0; i < 6; i++) {
    for (const candidate of ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh']) {
      const pkg = readInstalledPkg(dir, candidate)
      if (pkg && pkg.version) return pkg.version
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return ''
}

function buildEntry(profileDir, name, declared, prior, bundles, stamp) {
  const derived = deriveInstall(name, declared, profileDir)
  const priorInstall = prior && prior.install
  // 手写 install 优先；但如果旧条目是本机路径而这次能推出可移植的源，就升级它
  const install = priorInstall && !(priorInstall.type === 'path' && derived.type !== 'path') ? priorInstall : derived
  // host 由 install 推导；只有本机路径源（推导不出 host）才沿用旧值
  const host = install.type === 'path' && prior && prior.host ? prior.host : hostOf(install)
  const installed = readInstalledPkg(profileDir, name)
  const version = (installed && installed.version) || null
  const entry = {
    name,
    title: (prior && prior.title) || (installed && installed.description ? cleanDescription(installed.description) : ''),
    note: (prior && prior.note) || '',
    install,
    network: (prior && prior.network) || guessNetwork(host),
    host,
    enabledHint: bundles.includes(name),
  }
  if (version) entry.lastVerified = { version, at: stamp }
  else if (prior && prior.lastVerified) entry.lastVerified = prior.lastVerified
  return entry
}

function inlineCode(s) {
  return BT + s + BT
}

function renderMarkdown(catalog, profileName) {
  const plugins = catalog.plugins
  const internal = plugins.filter((p) => p.network === 'internal')
  const rawBase = 'https://raw.githubusercontent.com/' + REPO_SLUG + '/' + BRANCH + '/'
  const jsdelivr = 'https://cdn.jsdelivr.net/gh/' + REPO_SLUG + '@' + BRANCH + '/dsh-plugins.json'
  const row = (p) => {
    const spec = p.install.registry
      ? '<code>' + p.install.spec + '</code><br><sub>registry: ' + p.install.registry + '</sub>'
      : '<code>' + p.install.spec + '</code>'
    const note = p.note || (p.install.type === 'git' ? 'git 源，装默认分支 HEAD' : p.install.type === 'github' ? 'GitHub 源码直装' : '')
    return '| <code>' + p.name + '</code> | ' + spec + ' | ' + (p.network === 'internal' ? '内网' : '公网') + ' | ' +
      (p.enabledHint ? '✅' : '—') + ' | ' + note + ' |'
  }
  const lines = [
    '# DSH 插件清单',
    '',
    '> 本文件由 ' + inlineCode('scripts/export-dsh-plugins.mjs') + ' 生成，**不要手改**；要改内容请改 ' +
      inlineCode('dsh-plugins.json') + ' 后重新生成。',
    '',
    '从 ' + inlineCode(profileName) + ' profile 导出（' +
      (catalog.dshVersion ? 'DSH ' + catalog.dshVersion + '，' : '') + catalog.exportedAt.replace('T', ' ') +
      '），共 **' + plugins.length + '** 个插件，其中内网插件 ' + internal.length + ' 个。',
    '',
    '每个插件是做什么的，见 ' + inlineCode('dsh-plugins.json') + ' 的 ' + inlineCode('title') + ' 字段。',
    '',
    '**怎么用**：在新设备的 DSH 里把仓库地址交给 agent，说「按这个仓库的 DSH_PLUGINS.md 把插件装齐」即可；agent 读机器可读的 ' +
      inlineCode('dsh-plugins.json') + '，照第二节执行。',
    '',
    '清单**不锁版本**：安装方一律取 latest。' + inlineCode('lastVerified') + ' 是导出时本机的版本，仅供排障，安装时忽略。',
    '',
    '## 一、安装前提',
    '',
    '- DSH 已安装，且能打开插件页（桌面端或 CLI 所在设备）',
    '- 安装会写 profile 目录（' + inlineCode('~/.dsh/profiles/<name>/package.json') + '），需要 ' +
      inlineCode('danger-full-access') + ' 或当次批准',
    '- ' + inlineCode('dsh plugin') + ' 依赖 profile 目录里的 pnpm；缺失时按 DSH 启动器提示处理',
    '',
    '## 二、agent 执行契约',
    '',
    '按顺序执行，不要跳步：',
    '',
    '1. **读清单**：本地 clone 仓库，或 ' + inlineCode(rawBase + 'dsh-plugins.json') + '；GitHub 不通时用 ' +
      inlineCode(jsdelivr) + '。',
    '2. **探测网络**：按 ' + inlineCode('host') + ' 去重，5s 超时。git/github 源用 ' + inlineCode('git ls-remote') +
      '，npm registry 用 HTTP GET。不可达的 host 记下来，下面整组跳过。',
    '3. **读目标机已装**：目标 profile 的 ' + inlineCode('package.json') + ' 里 ' + inlineCode('dependencies') +
      ' 已存在的包**默认跳过**（用户明确要求刷新时才重装）。',
    '4. **逐条安装**：',
    '   - 有 ' + inlineCode('plugin_manager') + ' 工具时：' + inlineCode('install_bundle({ spec })') +
      '（官方路径，自动写依赖与 ' + inlineCode('dsh.profile.bundles') + '）',
    '   - 否则：' + inlineCode('dsh plugin add <spec>') + '；条目带 ' + inlineCode('registry') + ' 时追加 ' +
      inlineCode('--registry=<registry>') + '。**装完必须把包名补进 ' + inlineCode('dsh.profile.bundles') +
      '**（纯 pnpm add 不会让插件生效），并保证 JSON 合法。',
    '5. **收尾**：HMR 未开启时安装后需要重启 DSH 才生效——**提示用户重启，不要自行重启**。',
    '6. **报告**：输出四分类表 ' + inlineCode('installed / already-present / unreachable / failed') +
      '，每行附实际装到的版本（读 ' + inlineCode('node_modules/<pkg>/package.json') + '）。',
    '',
    '> 权限说明：整批安装前一次性征求授权即可，不要逐条打断。',
    '',
    '## 三、清单',
    '',
    '| 插件 | 安装地址 | 网络 | 本机启用 | 备注 |',
    '|------|---------|------|---------|------|',
    ...plugins.map(row),
    '',
    '## 四、内网插件',
    '',
  ]
  if (internal.length === 0) {
    lines.push('（当前清单没有内网插件。）', '')
  } else {
    lines.push(
      '| 插件 | host | 说明 |',
      '|------|------|------|',
      ...internal.map((p) => '| <code>' + p.name + '</code> | ' + p.host + ' | ' + (p.note || '需要公司网络；不可达时跳过并告知用户') + ' |'),
      '',
      '公网设备上这些 host 不可达属**预期行为**，不算失败：跳过、在报告里单列，并提示用户「该插件需要公司网络，稍后在内网设备上补装」。',
      '',
    )
  }
  lines.push(
    '## 五、更新与卸载',
    '',
    '- 全量刷新到 latest：对清单里每个包重跑第 4 步的安装动作（已装的也重装）',
    '- 单条更新：' + inlineCode('dsh plugin add <name>@latest'),
    '- 卸载：' + inlineCode('dsh plugin remove <name>') + '，并从 ' + inlineCode('dsh.profile.bundles') +
      ' 删掉对应行，然后重启',
    '',
    '## 六、排障',
    '',
    '| 症状 | 常见原因 | 处理 |',
    '|------|---------|------|',
    '| 装完插件页看不到 | 包名没进 ' + inlineCode('dsh.profile.bundles') + ' | 补进 bundles 列表后重启 |',
    '| ' + inlineCode('dsh plugin add') + ' 报 404 | 该包只在私有 registry 上 | 用条目里的 ' + inlineCode('registry') + ' 追加 ' + inlineCode('--registry') + ' |',
    '| 安装卡住 / 超时 | 内网 host 不可达 | 按第四节跳过该组 |',
    '| peer 依赖冲突 | 插件与当前 DSH 版本不兼容 | 升级 DSH 或跳过该插件，并在报告里记录 |',
    '',
    '## 七、刷新本清单',
    '',
    '在导出设备上执行：',
    '',
    '~~~bash',
    'node scripts/export-dsh-plugins.mjs                  # 刷新版本与启用状态，新装插件自动追加',
    'node scripts/export-dsh-plugins.mjs --prune <name>   # 显式删除某个条目',
    'node scripts/export-dsh-plugins.mjs --prune-missing  # 删除本机已卸载的全部条目',
    '~~~',
    '',
    '脚本只覆盖 ' + inlineCode('lastVerified') + ' 与 ' + inlineCode('enabledHint') +
      '，其余字段（' + inlineCode('title') + ' / ' + inlineCode('note') + ' / ' + inlineCode('install') + ' / ' +
      inlineCode('network') + ' / ' + inlineCode('host') + '）原样保留。',
    '',
  )
  return lines.join('\n')
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const profileDir = resolveProfile(args.profile)
  const profileName = path.basename(profileDir)
  const pkg = readJson(path.join(profileDir, 'package.json'))
  const deps = pkg.dependencies || {}
  const bundles = (pkg.dsh && pkg.dsh.profile && pkg.dsh.profile.bundles) || []
  const dshVersion = readDshVersion(profileDir)
  const stamp = nowIso()

  const existing = fs.existsSync(JSON_PATH) ? readJson(JSON_PATH) : { plugins: [] }
  const seen = new Set()
  const pruned = []
  const added = []
  const updated = []
  const missing = []

  const entries = []
  for (const prior of existing.plugins || []) {
    if (Object.prototype.hasOwnProperty.call(deps, prior.name)) {
      const next = buildEntry(profileDir, prior.name, deps[prior.name], prior, bundles, stamp)
      const nextVersion = next.lastVerified ? next.lastVerified.version : null
      const priorVersion = prior.lastVerified ? prior.lastVerified.version : null
      if (nextVersion !== priorVersion || next.enabledHint !== prior.enabledHint) {
        updated.push(prior.name)
      }
      entries.push(next)
      seen.add(prior.name)
    } else if (args.prune.includes(prior.name) || args.pruneMissing) {
      pruned.push(prior.name)
    } else {
      missing.push(prior.name)
      entries.push(prior)
    }
  }

  const fresh = Object.keys(deps).filter((name) => !seen.has(name)).sort()
  for (const name of fresh) {
    if (args.prune.includes(name)) { pruned.push(name); continue }
    entries.push(buildEntry(profileDir, name, deps[name], undefined, bundles, stamp))
    added.push(name)
  }

  const catalog = {
    schemaVersion: 1,
    exportedAt: stamp,
    ...(dshVersion ? { dshVersion } : {}),
    profile: profileName,
    plugins: entries,
  }
  const jsonText = JSON.stringify(catalog, null, 2) + '\n'
  const mdText = renderMarkdown(catalog, profileName)

  const jsonChanged = !fs.existsSync(JSON_PATH) || fs.readFileSync(JSON_PATH, 'utf8') !== jsonText
  const mdChanged = !fs.existsSync(MD_PATH) || fs.readFileSync(MD_PATH, 'utf8') !== mdText

  if (args.check) {
    const normalize = (s) => s.replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}/g, '<TIMESTAMP>')
    const jsonStale = !fs.existsSync(JSON_PATH) || normalize(fs.readFileSync(JSON_PATH, 'utf8')) !== normalize(jsonText)
    const mdStale = !fs.existsSync(MD_PATH) || normalize(fs.readFileSync(MD_PATH, 'utf8')) !== normalize(mdText)
    if (jsonStale || mdStale) {
      console.error('清单不是最新的：请运行 node scripts/export-dsh-plugins.mjs' + (jsonStale ? ' [json]' : '') + (mdStale ? ' [md]' : ''))
      process.exit(1)
    }
    console.log('清单已是最新')
    return
  }

  if (!args.dryRun) {
    fs.mkdirSync(path.dirname(JSON_PATH), { recursive: true })
    fs.writeFileSync(JSON_PATH, jsonText, 'utf8')
    fs.writeFileSync(MD_PATH, mdText, 'utf8')
  }

  console.log(
    [
      'profile   : ' + profileDir,
      '插件总数  : ' + entries.length + '（dependencies ' + Object.keys(deps).length + ' 条）',
      '新增      : ' + (added.length ? added.join(', ') : '无'),
      '版本变化  : ' + (updated.length ? updated.join(', ') : '无'),
      '本机未安装: ' + (missing.length ? missing.join(', ') : '无'),
      '已删除    : ' + (pruned.length ? pruned.join(', ') : '无'),
      '写文件    : ' + (args.dryRun ? 'dry-run，未写入' : 'dsh-plugins.json + DSH_PLUGINS.md'),
    ].join('\n'),
  )
}

main()
