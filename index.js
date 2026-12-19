/**
 * 技能看板（Host 侧）
 *
 * 一件实事：回答「技能体系到底有没有用起来」。
 *   - 我有哪些技能、描述是什么 —— 优先问 DSH 的 skills 注册表（实时、准确），
 *     再用磁盘扫描补上不进 catalog 的工序层；
 *   - 在哪些项目、哪个模式、被载入 / 读取 / 执行过 —— 读本机会话日志。
 *
 * 设计约束：
 *   - 日志与技能文件都只读。首次全量扫描后按 (size, mtime) 增量，台账可随时删除重建；
 *   - 只注册一个工具，零系统提示注入；
 *   - skills 服务不可用、日志读坏、路径不存在，都只降级为「没数据」，不影响会话。
 *
 * 三种「用到」的信号必须分开，否则会误判：
 *   load   = 调了 skill 工具真的载入了技能正文（最强的信号）；
 *   file   = 用 read/grep/bash 直接碰了技能目录里的文件（Hermes 侧只能这样）；
 *   script = 直接跑了技能目录里的脚本（最像「真在干活」）。
 */
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { zstdDecompressSync } from 'node:zlib'

const ZSTD_MAGIC = 0xfd2fb528
const DEFAULT_TIME_ZONE = 'Asia/Shanghai'
const LEDGER_VERSION = 1
const HERE = dirname(fileURLToPath(import.meta.url))

const DEFAULTS = {
  sessionsRoot: '~/.dsh/sessions',
  // 只量我们自己维护、会持续生长的两处。DSH 自带（bundled / preset 层）不展现。
  skillRoots: ['~/智能体/技能', '~/.dsh/skills'],
  // 挂载视图是同一批技能的软链，只用来认日志里出现的别名路径，不单独成行。
  aliasRoots: ['~/智能体/挂载'],
  // 我们自己创建的模式（一个目录 = 一个 preset），用来和 DSH 内置模式分开排序。
  modeRoot: '~/智能体/Mode',
  sharedRoot: '~/智能体/技能',
  // 派生数据不落正本根：台账可随时删除重建，放用户缓存目录（~/.dsh/cache）。
  cacheFile: '~/.dsh/cache/dsh-skills/台账.json',
  timeZone: DEFAULT_TIME_ZONE,
}

export const inject = ['tools']

/** 同一进程内串行建报告：并发请求不会同时重建台账。 */
let reportChain = Promise.resolve()

function reportSerialized(settings, query, context) {
  const next = reportChain.then(() => buildSkillReport(settings, query, context))
  reportChain = next.catch(() => {})
  return next
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
  })
  response.end(JSON.stringify(payload))
}

function handleDataRoute(settings, context, request, response) {
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' })
    response.end()
    return
  }
  const url = new URL(typeof request.url === 'string' ? request.url : '/', 'http://localhost')
  const query = {
    period: url.searchParams.get('period') || 'all',
    top: Number(url.searchParams.get('top') || 30),
  }
  reportSerialized(settings, query, context)
    .then((report) => sendJson(response, 200, report.data))
    .catch((error) => sendJson(response, 500, { error: String(error?.message ?? error) }))
}

export function apply(ctx, config = {}) {
  const settings = resolveSettings(config)
  const context = {
    skills: () => (typeof ctx.get === 'function' ? ctx.get('skills') : undefined),
    presets: () => (typeof ctx.get === 'function' ? ctx.get('agentPresets') : undefined),
  }
  const disposers = [ctx.tools.register(toolDefinition(settings, context))]

  // 界面从这里取数。webServer 是可选的：没有它的宿主照常只有工具。
  try {
    const disposeRoute = ctx.inject(['webServer'], (child) => {
      try {
        return child.webServer.register({
          kind: 'exact',
          path: '/skills/data',
          handler: (request, response) => handleDataRoute(settings, context, request, response),
        })
      } catch (error) {
        console.warn('[skills] 注册 /skills/data 失败（不影响报告工具）', error)
        return undefined
      }
    })
    if (typeof disposeRoute === 'function') disposers.push(disposeRoute)
  } catch (error) {
    console.warn('[skills] 无法订阅 webServer（不影响报告工具）', error)
  }

  return () => {
    for (const dispose of disposers.splice(0)) {
      try {
        dispose()
      } catch {
        /* 卸载时忽略清理错误 */
      }
    }
  }
}

/* ---------------------------------------------------------------- 设置与路径 */

function resolveSettings(config = {}) {
  const pick = (key, fallback) => {
    const value = config[key]
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback
  }
  return {
    sessionsRoot: pick('sessionsRoot', DEFAULTS.sessionsRoot),
    skillRoots: Array.isArray(config.skillRoots) && config.skillRoots.length > 0
      ? config.skillRoots.map((item) => String(item).trim()).filter(Boolean)
      : DEFAULTS.skillRoots,
    aliasRoots: Array.isArray(config.aliasRoots) && config.aliasRoots.length > 0
      ? config.aliasRoots.map((item) => String(item).trim()).filter(Boolean)
      : DEFAULTS.aliasRoots,
    modeRoot: pick('modeRoot', DEFAULTS.modeRoot),
    sharedRoot: pick('sharedRoot', DEFAULTS.sharedRoot),
    cacheFile: pick('cacheFile', DEFAULTS.cacheFile),
    timeZone: pick('timeZone', DEFAULTS.timeZone),
  }
}

function resolveHome(path) {
  const text = String(path ?? '')
  if (text === '~') return homedir()
  if (text.startsWith('~/') || text.startsWith('~\\')) return join(homedir(), text.slice(2))
  return text
}

/** 路径比较键：Windows 下分隔符统一为 /、小写；POSIX 原样（标准5 T1）。 */
function pathKey(value) {
  let text = String(value || '')
  if (process.platform === 'win32') text = text.replace(/\\/g, '/').toLowerCase()
  return text
}

function expand(path) {
  return resolve(resolveHome(path))
}

function safeReaddir(path) {
  try {
    return readdirSync(path, { withFileTypes: true })
  } catch {
    return []
  }
}

function safeStat(path) {
  try {
    return statSync(path)
  } catch {
    return undefined
  }
}

function realpathOf(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/* ---------------------------------------------------------------- 技能清单 */

/**
 * 技能清单 = 我们自己维护的两个磁盘根。
 *
 *   ~/智能体/技能   → 领域入口（<领域>/SKILL.md）+ 工序（<领域>/工序/<名>/SKILL.md）
 *   ~/.dsh/skills   → 本地技能（<name>/SKILL.md）
 *
 * DSH 自带（source: bundled / preset 层）一律不进清单：它们随客户端更新，
 * 不归我们优化，量了也只是噪音。注册表只用来给同名技能补描述与来源。
 * 挂载视图（~/智能体/挂载/*）是同一批技能的软链，只作路径别名，
 * 好让日志里写挂载路径的调用也能认出来。
 */
async function collectSkills(settings, context) {
  const byName = new Map()

  const add = (entry) => {
    if (!entry || !entry.name) return
    const existing = byName.get(entry.name)
    if (!existing) {
      byName.set(entry.name, {
        name: entry.name,
        description: entry.description ?? '',
        layer: entry.layer ?? '本地技能',
        domain: entry.domain ?? '',
        source: entry.source ?? '',
        provider: entry.provider ?? '',
        files: [],
        dirs: [],
        fromRegistry: false,
      })
    } else if (!existing.description && entry.description) {
      existing.description = entry.description
    }
    if (entry.layer === '领域入口' || entry.layer === '工序') byName.get(entry.name).layer = entry.layer
    if (entry.domain) byName.get(entry.name).domain = entry.domain
    mergeFile(byName.get(entry.name), entry.path)
  }

  // 一、磁盘：我们自己维护的两个根。根不同，层级判定不同。
  for (const root of settings.skillRoots) {
    scanSkillRoot(expand(root), root, settings.sharedRoot, add)
  }

  // 二、挂载视图：只作路径别名。realpath 对回正本，把用户实际看到的路径补进 files。
  for (const root of settings.aliasRoots) {
    scanAliasRoot(expand(root), byName)
  }

  // 三、注册表：只补描述 / 来源，不新增行——bundled 与 preset 层不进清单。
  try {
    const skills = typeof context?.skills === 'function' ? context.skills() : undefined
    if (skills && typeof skills.list === 'function') {
      const rows = await skills.list({})
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || typeof row.name !== 'string') continue
        const existing = byName.get(row.name)
        if (!existing) continue
        if (!existing.description) existing.description = String(row.description ?? '')
        existing.source = String(row.source ?? existing.source ?? '')
        existing.provider = String(row.provider ?? existing.provider ?? '')
      }
    }
  } catch {
    // 注册表不可用：描述退回 frontmatter，看板照常成立。
  }

  const list = []
  for (const entry of byName.values()) {
    const primary = entry.files[0]
    const stat = primary ? safeStat(primary) : undefined
    list.push({
      name: entry.name,
      description: entry.description,
      layer: entry.layer,
      domain: entry.domain,
      source: entry.source || 'file',
      provider: entry.provider,
      path: primary ?? '',
      files: entry.files,
      dirs: entry.dirs,
      fromRegistry: entry.fromRegistry,
      added: stat?.birthtimeMs ? Math.round(stat.birthtimeMs) : stat?.mtimeMs ? Math.round(stat.mtimeMs) : 0,
      updated: stat?.mtimeMs ? Math.round(stat.mtimeMs) : 0,
    })
  }
  list.sort((a, b) => a.name.localeCompare(b.name))
  return list
}

/** 技能目录里除 SKILL.md 之外的素材层：方法体系 / 模板 / 文档。 */
const DOC_LAYERS = ['方法体系', '模板', '文档']

/**
 * 收集领域内的文档（不登记成技能，只统计「有没有被读过」）。
 * 只扫共享根下的领域目录；~/.dsh/skills 通常没有这三层，扫了也无害。
 */
function collectDocuments(settings) {
  const out = []
  for (const configured of settings.skillRoots) {
    // 只处理共享根；本地技能根不参与文档统计。
    if (!resolveRootLike(configured, settings.sharedRoot)) continue
    const root = expand(configured)
    for (const domain of safeReaddir(root)) {
      if (!domain.isDirectory()) continue
      for (const layer of DOC_LAYERS) {
        walkDocFiles(join(root, domain.name, layer), (file) => {
          const stat = safeStat(file)
          out.push({
            domain: domain.name,
            layer,
            name: relative(join(root, domain.name, layer), file),
            path: file,
            added: stat?.birthtimeMs ? Math.round(stat.birthtimeMs) : stat?.mtimeMs ? Math.round(stat.mtimeMs) : 0,
            updated: stat?.mtimeMs ? Math.round(stat.mtimeMs) : 0,
            reads: 0,
            lastRead: 0,
          })
        })
      }
    }
  }
  return out
}

function walkDocFiles(dir, visit, depth = 0) {
  if (depth > 3) return
  for (const entry of safeReaddir(dir)) {
    if (entry.name.startsWith('.')) continue
    const absolute = join(dir, entry.name)
    if (entry.isDirectory()) {
      walkDocFiles(absolute, visit, depth + 1)
      continue
    }
    if (!/\.(md|html)$/i.test(entry.name)) continue
    visit(absolute)
  }
}

function mergeFile(entry, path) {
  if (typeof path !== 'string' || path.length === 0) return
  const absolute = resolve(resolveHome(path))
  if (!entry.files.includes(absolute)) entry.files.push(absolute)
  const dir = dirname(absolute)
  if (!entry.dirs.includes(dir)) entry.dirs.push(dir)
  // 软链视图：把解析后的真实路径也记一份，日志里可能写的是任一形式。
  const real = realpathOf(absolute)
  if (!entry.files.includes(real)) entry.files.push(real)
  const realDir = dirname(real)
  if (!entry.dirs.includes(realDir)) entry.dirs.push(realDir)
}

function scanSkillRoot(root, configured, sharedRoot, add) {
  const stat = safeStat(root)
  if (!stat?.isDirectory()) return
  // 共享根与本地技能根的层级语义不同，按配置里写的根判断。
  const shared = resolveRootLike(configured, sharedRoot)
  walkSkillDir(root, root, add, 0, shared)
}

function resolveRootLike(configured, canonical) {
  return resolveHome(configured) === resolveHome(canonical)
}

const MAX_DEPTH = 4

function walkSkillDir(root, dir, add, depth, shared) {
  if (depth > MAX_DEPTH) return
  for (const entry of safeReaddir(dir)) {
    const absolute = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      walkSkillDir(root, absolute, add, depth + 1, shared)
      continue
    }
    if (entry.name !== 'SKILL.md') continue
    const meta = readSkillFrontmatter(absolute)
    if (!meta?.name) continue
    const rel = relative(root, absolute).split(sep)
    const { layer, domain } = classifySkillPath(rel, shared)
    add({
      name: meta.name,
      description: meta.description ?? '',
      layer,
      domain,
      source: 'file',
      path: absolute,
    })
  }
}

/**
 * 挂载视图：~/智能体/挂载/<模式>/<领域>/SKILL.md 是指向正本的软链。
 * 找到它指向的正本已收录的技能，把这条软链路径补进该技能的 files。
 */
function scanAliasRoot(root, byName) {
  const stat = safeStat(root)
  if (!stat?.isDirectory()) return
  const realToName = new Map()
  for (const entry of byName.values()) {
    for (const file of entry.files) {
      realToName.set(realpathOf(file), entry.name)
    }
  }
  const visit = (dir, depth) => {
    if (depth > MAX_DEPTH) return
    for (const entry of safeReaddir(dir)) {
      if (!entry.isDirectory()) continue
      if (entry.name === 'node_modules' || entry.name === '.git') continue
      const absolute = join(dir, entry.name)
      const skillFile = join(absolute, 'SKILL.md')
      if (safeStat(skillFile)?.isFile()) {
        const real = realpathOf(skillFile)
        const name = realToName.get(real)
        if (name) mergeFile(byName.get(name), skillFile)
      }
      visit(absolute, depth + 1)
    }
  }
  visit(root, 0)
}

/**
 * 按相对路径判断层级（只对共享根）：
 *   <领域>/SKILL.md              = 领域入口
 *   <领域>/工序/<名>/SKILL.md     = 工序
 *   <领域>/.../SKILL.md          = 领域内的其它技能文件
 * 不在共享根下的（~/.dsh/skills）一律是本地技能。
 */
function classifySkillPath(rel, shared) {
  const parts = rel.filter(Boolean)
  if (!shared) return { layer: '本地技能', domain: parts[0] ?? '' }
  if (parts.length >= 3 && parts[1] === '工序') {
    return { layer: '工序', domain: parts[0] }
  }
  if (parts.length === 2 && parts[1] === 'SKILL.md') {
    return { layer: '领域入口', domain: parts[0] }
  }
  return { layer: '本地技能', domain: parts[0] ?? '' }
}

/** 只读 frontmatter 的 name / description；读不到返回 undefined。 */
function readSkillFrontmatter(file) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
  if (!text.startsWith('---')) return undefined
  const end = text.indexOf('\n---', 3)
  if (end < 0) return undefined
  const block = text.slice(3, end)
  const name = matchField(block, 'name')
  if (!name) return undefined
  return { name, description: matchField(block, 'description') ?? '' }
}

function matchField(block, key) {
  const match = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(block)
  if (!match) return undefined
  let value = match[1].trim()
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1)
  }
  return value.length > 0 ? value : undefined
}

/* ---------------------------------------------------------------- 会话日志 */

/**
 * 扫出 zstd 容器里每个独立帧的 [start, end)。与 dsh-session-persistence-jsonl
 * 的 scanZstdFrames 同一规则：按帧头与 block header 结构走完每个帧，遇到不完整的
 * 尾帧就停在它之前。不能靠 zstdDecompressSync 猜边界——多帧拼接的文件它只解第一帧
 * 且不报错，靠「最大成功前缀」会把整个文件当成一帧，导致后面所有帧都读不到。
 */
function scanZstdFrames(buffer, maxFrames = Number.POSITIVE_INFINITY) {
  const frames = []
  let offset = 0
  while (offset < buffer.length) {
    const start = offset
    if (buffer.length - offset < 4) break
    if (buffer.readUInt32LE(offset) !== ZSTD_MAGIC) break
    offset += 4
    if (offset === buffer.length) break
    const descriptor = buffer.readUInt8(offset)
    offset += 1
    if ((descriptor & 24) !== 0) break
    const contentSizeFlag = descriptor >>> 6
    const singleSegment = (descriptor & 32) !== 0
    const checksum = (descriptor & 4) !== 0
    const dictionaryFlag = descriptor & 3
    const dictionaryBytes = dictionaryFlag === 3 ? 4 : dictionaryFlag
    const contentSizeBytes = contentSizeFlag === 0 ? (singleSegment ? 1 : 0) : 1 << contentSizeFlag
    if (buffer.length - offset < (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes) break
    offset += (singleSegment ? 0 : 1) + dictionaryBytes + contentSizeBytes
    let complete = false
    for (;;) {
      if (buffer.length - offset < 3) return frames
      const blockHeader = buffer.readUIntLE(offset, 3)
      offset += 3
      const lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >>> 1) & 3
      const blockSize = blockHeader >>> 3
      if (blockType === 3) return frames
      const payload = blockType === 1 ? 1 : blockSize
      if (buffer.length - offset < payload) return frames
      offset += payload
      if (lastBlock) {
        complete = true
        break
      }
    }
    if (!complete) return frames
    if (checksum) {
      if (buffer.length - offset < 4) return frames
      offset += 4
    }
    frames.push({ start, end: offset })
    if (frames.length === maxFrames) break
  }
  return frames
}

function findLogFile(sessionDir) {
  const preferred = safeReaddir(sessionDir)
    .filter((entry) => entry.isFile() && /^session\..*\.jsonl(\.zstd)?$/.test(entry.name))
    .map((entry) => entry.name)
    .sort()
  return preferred.find((name) => name.endsWith('.zstd')) ?? preferred[0]
}

/**
 * 解析一个会话：只抽三类事件，正文与结果不进内存。
 *   session       → cwd / agentPreset / createdAt
 *   tool/call     → 工具名 + 参数（用来认 skill 载入与技能文件访问）
 *   session/title → 会话标题（项目标签用）
 */
function parseSession(file, id) {
  const buffer = readFileSync(file)
  let cwd = ''
  let preset = ''
  let title = ''
  let createdAt = 0
  const calls = []

  const consume = (text) => {
    for (const line of text.split('\n')) {
      if (line.length < 12) continue
      if (line.startsWith('{"type":"session",')) {
        try {
          const header = JSON.parse(line)
          if (typeof header.cwd === 'string') cwd = header.cwd
          if (typeof header.agentPreset === 'string') preset = header.agentPreset
          if (Number.isFinite(Number(header.createdAt))) createdAt = Number(header.createdAt)
        } catch {
          /* 头部读坏不影响使用记录 */
        }
        continue
      }
      if (line.startsWith('{"type":"tool/call"')) {
        let event
        try {
          event = JSON.parse(line)
        } catch {
          continue
        }
        const time = Number(event.time)
        if (!Number.isFinite(time)) continue
        const name = String(event?.data?.name ?? '')
        if (!name) continue
        const raw = event?.data?.arguments
        const args = typeof raw === 'string' ? raw : raw && typeof raw === 'object' ? JSON.stringify(raw) : ''
        calls.push([time, name, args])
        continue
      }
      if (line.includes('"type":"session/title",')) {
        try {
          const event = JSON.parse(line)
          if (typeof event?.data?.title === 'string' && event.data.title.trim()) title = event.data.title.trim()
        } catch {
          /* 标题读坏不影响使用记录 */
        }
      }
    }
  }

  if (file.endsWith('.zstd')) {
    const frames = scanZstdFrames(buffer)
    if (frames.length === 0) throw new Error('没有可解压的 zstd 帧')
    let carry = ''
    for (const frame of frames) {
      const chunk = carry + zstdDecompressSync(buffer.subarray(frame.start, frame.end)).toString('utf8')
      const cut = chunk.lastIndexOf('\n')
      if (cut < 0) {
        carry = chunk
        continue
      }
      carry = chunk.slice(cut + 1)
      consume(chunk.slice(0, cut + 1))
    }
    if (carry.trim()) consume(carry)
  } else {
    consume(buffer.toString('utf8'))
  }

  return { id, file, cwd, preset, title, createdAt, calls }
}

/* ---------------------------------------------------------------- 台账缓存 */

async function loadLedger(file) {
  try {
    const parsed = JSON.parse(await readFile(file, 'utf8'))
    if (parsed && parsed.version === LEDGER_VERSION && parsed.sessions && typeof parsed.sessions === 'object') {
      return parsed
    }
  } catch {
    /* 首次或缓存损坏：重建 */
  }
  return { version: LEDGER_VERSION, sessions: {} }
}

async function saveLedger(file, ledger) {
  await mkdir(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(ledger), 'utf8')
  await rename(tmp, file)
}

/** 增量刷新台账：只重解析 size 或 mtime 变过的会话；消失的会话清掉。 */
function refreshLedger(settings, ledger) {
  const root = expand(settings.sessionsRoot)
  const seen = new Set()
  let parsed = 0
  let failed = 0

  for (const project of safeReaddir(root)) {
    if (!project.isDirectory() || project.name.startsWith('.')) continue
    const projectDir = join(root, project.name)
    for (const entry of safeReaddir(projectDir)) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue
      const sessionDir = join(projectDir, entry.name)
      const logName = findLogFile(sessionDir)
      if (!logName) continue
      const file = join(sessionDir, logName)
      const stat = safeStat(file)
      if (!stat?.isFile() || stat.size === 0) continue
      seen.add(entry.name)
      const cached = ledger.sessions[entry.name]
      if (cached && cached.size === stat.size && cached.mtimeMs === stat.mtimeMs) continue
      try {
        const parsedSession = parseSession(file, entry.name)
        ledger.sessions[entry.name] = {
          ...parsedSession,
          size: stat.size,
          mtimeMs: stat.mtimeMs,
        }
        parsed += 1
      } catch {
        failed += 1
        // 读坏不覆盖旧缓存：宁可显示旧数，也不把已统计过的会话抹掉。
      }
    }
  }

  for (const id of Object.keys(ledger.sessions)) {
    if (!seen.has(id)) delete ledger.sessions[id]
  }
  return { parsed, failed, sessions: seen.size }
}

/* ---------------------------------------------------------------- 聚合 */

function resolveRange(query, now) {
  const period = typeof query.period === 'string' ? query.period : 'all'
  if (period === '7d') return { start: now - 7 * 86_400_000, end: now, label: '近 7 天' }
  if (period === '30d') return { start: now - 30 * 86_400_000, end: now, label: '近 30 天' }
  return { start: 0, end: now, label: '全部历史' }
}

function projectLabel(cwd) {
  if (!cwd) return '（未知项目）'
  const parts = String(cwd).split(/[\\/]+/).filter(Boolean)
  // 取最后三段：两个月牙名（如「工作 / 智能体」）会撞名，多一段才够区分。
  return parts.slice(-3).join(' / ') || String(cwd)
}

/**
 * 把一次工具调用翻译成「碰了哪个技能、用什么信号」。
 * 先判 skill 工具（载入），其余工具在参数里找技能路径（文件 / 脚本）。
 */
function classifyCall(call, skillIndex) {
  const [time, name, args] = call
  if (name === 'skill') {
    const skillName = extractSkillName(args)
    if (skillName) {
      const skill = skillIndex.byName.get(skillName)
      if (skill) return { kind: 'load', skill, time }
      // DSH 自带 / 预设层技能不在我们的清单里：计数但不进技能行，单独报「已排除」。
      return { kind: 'excluded', time }
    }
  }
  if (!args || typeof args !== 'string' || args.length < 8) return undefined
  const hit = skillIndex.matchPath(args)
  if (!hit) return undefined
  const kind = name === 'bash' ? 'script' : 'file'
  return { kind, skill: hit, time }
}

function extractSkillName(args) {
  if (typeof args !== 'string' || args.length === 0) return undefined
  try {
    const parsed = JSON.parse(args)
    if (parsed && typeof parsed.name === 'string') return parsed.name
  } catch {
    /* 不是 JSON：退回正则 */
  }
  const match = /"name"\s*:\s*"([^"]+)"/.exec(args)
  return match ? match[1] : undefined
}

/**
 * 已注册的 preset 清单（含从未启动过的）。
 * 只统计「日志里出现过的模式」会让「建了但没跑过」和「不存在」看起来一样，
 * 所以这里把注册表也读进来，和台账做并集。
 */
async function collectPresets(context) {
  try {
    const presets = typeof context?.presets === 'function' ? context.presets() : undefined
    if (!presets || typeof presets.list !== 'function') return []
    const rows = await presets.list()
    const out = []
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!row || typeof row.id !== 'string' || row.id.length === 0) continue
      out.push({ id: row.id, name: typeof row.name === 'string' && row.name ? row.name : row.id })
    }
    return out
  } catch {
    return []
  }
}

/**
 * 我们自己创建的模式：扫 ~/智能体/Mode/<角色>-mode 目录，读 cordis.patch.yml 里的 preset id，
 * 用目录 birthtime 当「建成时间」。用来把内置模式与自建模式分开、并按时间先后排。
 */
function collectModePresets(settings) {
  const root = expand(settings.modeRoot)
  const out = []
  for (const entry of safeReaddir(root)) {
    if (!entry.isDirectory() || entry.name === 'node_modules') continue
    const dir = join(root, entry.name)
    const patch = join(dir, 'cordis.patch.yml')
    let id = ''
    try {
      const text = readFileSync(patch, 'utf8')
      const match = /preset-[\w-]+[\s\S]{0,400}?config:\s*\n\s*id:\s*([a-z0-9-]+)/.exec(text)
      if (match) id = match[1]
    } catch {
      /* 没有 patch：退回目录名 */
    }
    if (!id) id = entry.name.replace(/-mode$/i, '').toLowerCase()
    const stat = safeStat(dir)
    out.push({ id, createdAt: stat?.birthtimeMs ? Math.round(stat.birthtimeMs) : stat?.mtimeMs ? Math.round(stat.mtimeMs) : 0 })
  }
  return out
}

/** 路径索引：所有技能文件与所在目录 → 技能。最长的前缀优先，避免领域入口遮住工序。 */
function buildSkillIndex(skills) {
  const byName = new Map()
  const byPath = []
  for (const skill of skills) {
    byName.set(skill.name, skill)
    for (const file of skill.files) {
      if (file) byPath.push({ path: file, skill })
    }
    for (const dir of skill.dirs) {
      if (dir) byPath.push({ path: dir + sep, skill })
    }
  }
  byPath.sort((a, b) => b.path.length - a.path.length)

  return {
    byName,
    matchPath(text) {
      const haystack = pathKey(text)
      for (const entry of byPath) {
        if (haystack.includes(pathKey(entry.path))) return entry.skill
      }
      return undefined
    },
  }
}

function aggregate(ledger, skills, query, timeZone, now, settings, registeredPresets = [], customModes = [], documents = []) {
  const range = resolveRange(query, now)
  const index = buildSkillIndex(skills)
  // 技能正本所在的共享根目录 = 正在「整理技能本身」的会话，不能算成「在项目里用起来」。
  const sharedHome = settings?.sharedRoot ? dirname(expand(settings.sharedRoot)) : ''
  const sharedHomeKey = sharedHome ? pathKey(sharedHome).replace(/\/+$/, '') : ''
  const isMaintenance = (cwd) => {
    if (!sharedHomeKey) return false
    const key = pathKey(cwd)
    return key === sharedHomeKey || key.startsWith(sharedHomeKey + '/')
  }

  // 文档匹配：先用共享根前缀快速筛掉绝大多数调用，再线性比 75 条路径。
  const docPrefix = settings?.sharedRoot ? pathKey(expand(settings.sharedRoot)) : ''
  const matchDocument = (text) => {
    if (!docPrefix || typeof text !== 'string') return undefined
    const haystack = pathKey(text)
    if (!haystack.includes(docPrefix)) return undefined
    for (const doc of documents) {
      if (doc.path && haystack.includes(pathKey(doc.path))) return doc
    }
    return undefined
  }

  const signals = (row) => row.loads + row.files + row.scripts
  const hasSignal = (row) => signals(row) > 0
  const bySignal = (a, b) => signals(b) - signals(a) || b.sessions - a.sessions

  const usage = new Map()
  const ensure = (name) => {
    if (!usage.has(name)) {
      usage.set(name, {
        name,
        loads: 0,
        files: 0,
        scripts: 0,
        lastUsed: 0,
        byProject: new Map(),
        byPreset: new Map(),
      })
    }
    return usage.get(name)
  }

  const projects = new Map()
  const presets = new Map()
  let toolCalls = 0
  let considered = 0
  let excluded = 0

  for (const session of Object.values(ledger.sessions)) {
    const cwd = session.cwd || ''
    const preset = session.preset || '（默认）'
    const projectKey = cwd ? pathKey(cwd) : '（未知项目）'
    if (!projects.has(projectKey)) {
      projects.set(projectKey, {
        cwd: projectKey,
        label: projectLabel(cwd),
        sessions: 0,
        allSessions: 0,
        loads: 0,
        files: 0,
        scripts: 0,
        lastUsed: 0,
        maintenance: isMaintenance(cwd),
      })
    }
    if (!presets.has(preset)) {
      presets.set(preset, { preset, sessions: 0, allSessions: 0, loads: 0, files: 0, scripts: 0, lastUsed: 0 })
    }
    projects.get(projectKey).allSessions += 1
    presets.get(preset).allSessions += 1

    let touched = false
    for (const call of Array.isArray(session.calls) ? session.calls : []) {
      const time = Number(call?.[0])
      if (!Number.isFinite(time) || time < range.start || time > range.end) continue
      toolCalls += 1
      const args = call?.[2]
      const doc = typeof args === 'string' && args.length > 0 ? matchDocument(args) : undefined
      if (doc) {
        doc.reads += 1
        if (time > doc.lastRead) doc.lastRead = time
      }
      const hit = classifyCall(call, index)
      if (!hit) continue
      if (hit.kind === 'excluded') {
        excluded += 1
        continue
      }
      // 读的是领域里的素材文档（方法体系 / 模板 / 文档），那是「查资料」，
      // 不算「读技能本体」，否则技能的文件数会被素材撑大。
      if (doc && hit.kind === 'file') continue
      touched = true
      considered += 1

      const name = hit.skill?.name
      const row = ensure(name)
      if (hit.kind === 'load') row.loads += 1
      else if (hit.kind === 'file') row.files += 1
      else row.scripts += 1
      if (time > row.lastUsed) row.lastUsed = time

      const rowProject = row.byProject.get(projectKey) ?? { cwd: projectKey, label: projectLabel(cwd), loads: 0, files: 0, scripts: 0, lastUsed: 0 }
      const rowPreset = row.byPreset.get(preset) ?? { preset, loads: 0, files: 0, scripts: 0, lastUsed: 0 }
      if (hit.kind === 'load') {
        rowProject.loads += 1
        rowPreset.loads += 1
      } else if (hit.kind === 'file') {
        rowProject.files += 1
        rowPreset.files += 1
      } else {
        rowProject.scripts += 1
        rowPreset.scripts += 1
      }
      if (time > rowProject.lastUsed) rowProject.lastUsed = time
      if (time > rowPreset.lastUsed) rowPreset.lastUsed = time
      row.byProject.set(projectKey, rowProject)
      row.byPreset.set(preset, rowPreset)

      const projectRow = projects.get(projectKey)
      const presetRow = presets.get(preset)
      if (hit.kind === 'load') {
        projectRow.loads += 1
        presetRow.loads += 1
      } else if (hit.kind === 'file') {
        projectRow.files += 1
        presetRow.files += 1
      } else {
        projectRow.scripts += 1
        presetRow.scripts += 1
      }
      if (time > projectRow.lastUsed) projectRow.lastUsed = time
      if (time > presetRow.lastUsed) presetRow.lastUsed = time
    }
    if (touched) {
      projects.get(projectKey).sessions += 1
      presets.get(preset).sessions += 1
    }
  }

  const recent30 = now - 30 * 86_400_000
  const recent7 = now - 7 * 86_400_000

  const rows = skills.map((skill) => {
    const used = usage.get(skill.name)
    const total = used ? used.loads + used.files + used.scripts : 0
    let status = '从未用'
    if (total > 0) {
      status = used.lastUsed >= recent30 ? '在用' : '曾用'
    } else if (skill.added && skill.added >= recent7) {
      status = '新增未用'
    }
    return {
      name: skill.name,
      description: skill.description,
      layer: skill.layer,
      domain: skill.domain,
      source: skill.source,
      provider: skill.provider,
      path: skill.path,
      added: skill.added,
      updated: skill.updated,
      loads: used?.loads ?? 0,
      files: used?.files ?? 0,
      scripts: used?.scripts ?? 0,
      total,
      lastUsed: used?.lastUsed ?? 0,
      status,
      byProject: [...(used?.byProject.values() ?? [])].sort((a, b) => b.lastUsed - a.lastUsed).slice(0, 5),
      byPreset: [...(used?.byPreset.values() ?? [])].sort((a, b) => b.lastUsed - a.lastUsed),
    }
  })

  // 排序：有信号 → 按最近使用；无信号 → 新增未用在前（最值得关注），再按新增时间。
  rows.sort((a, b) => {
    if (a.total !== b.total) return b.total - a.total
    if (a.added !== b.added) return b.added - a.added
    return a.name.localeCompare(b.name)
  })

  const totals = {
    skills: rows.length,
    used: rows.filter((row) => row.status === '在用').length,
    dormant: rows.filter((row) => row.status === '曾用').length,
    neverUsed: rows.filter((row) => row.status === '从未用' || row.status === '新增未用').length,
    newUnused: rows.filter((row) => row.status === '新增未用').length,
    loads: rows.reduce((sum, row) => sum + row.loads, 0),
    files: rows.reduce((sum, row) => sum + row.files, 0),
    scripts: rows.reduce((sum, row) => sum + row.scripts, 0),
    toolCalls,
    hits: considered,
    excluded,
    sessions: Object.keys(ledger.sessions).length,
  }

  return {
    rangeLabel: range.label,
    totals,
    skills: rows.slice(0, Math.max(1, Math.min(200, query.top))),
    allSkills: rows,
    documents: summarizeDocuments(documents),
    byProject: [...projects.values()].filter(hasSignal).sort(bySignal),
    byProjectSilent: [...projects.values()].filter((row) => !hasSignal(row)).length,
    // 模式全列：没有信号本身是结论（这个模式的技能一次都没被用），不能过滤掉。
    // 注册表里有、台账里 0 会话的 preset 也要出现——「建了没跑过」必须和「不存在」分开。
    byPreset: mergePresets(presets, registeredPresets, customModes),
  }
}

/**
 * 文档覆盖汇总：按领域 → 按层（方法体系 / 模板 / 文档）统计读了几个、哪几个没读。
 * 这一块回答的是「方法体系是不是摆设」，比领域入口被载入几次更重要。
 */
function summarizeDocuments(documents) {
  const domains = new Map()
  let total = 0
  let read = 0
  for (const doc of documents) {
    total += 1
    const readIt = doc.reads > 0
    if (readIt) read += 1
    if (!domains.has(doc.domain)) domains.set(doc.domain, new Map())
    const layers = domains.get(doc.domain)
    if (!layers.has(doc.layer)) layers.set(doc.layer, { layer: doc.layer, total: 0, read: 0, docs: [] })
    const row = layers.get(doc.layer)
    row.total += 1
    if (readIt) row.read += 1
    row.docs.push({
      name: doc.name,
      path: doc.path,
      reads: doc.reads,
      lastRead: doc.lastRead,
      status: readIt ? '读过' : '从未读',
    })
  }
  const list = []
  for (const [domain, layers] of domains) {
    const rows = [...layers.values()].sort((a, b) => a.total === b.total ? 0 : b.total - a.total)
    for (const row of rows) row.docs.sort((a, b) => b.reads - a.reads || a.name.localeCompare(b.name))
    list.push({ domain, layers: rows })
  }
  list.sort((a, b) => a.domain.localeCompare(b.domain))
  return { totals: { total, read, unread: total - read }, domains: list }
}

/** DSH 内置模式的固定先后（用户要求「默认的排前面」）。 */
const BUILTIN_PRESET_ORDER = ['standard', 'ptc', 'cordis', 'minimal']

/**
 * 模式表 = 台账 ∪ 注册表 ∪ 自建模式目录。
 * 排序规则（创始人定）：**DSH 内置模式在前（按固定顺序），我们创建的模式按建成时间在后**，
 * 「（默认）」这种没有 preset 的历史会话排最后。不再按使用量排——那是「哪个模式用得少」，
 * 会被误读成「哪个模式更重要」。
 */
function mergePresets(observed, registered, customModes = []) {
  const custom = new Map(customModes.map((item) => [item.id, item.createdAt]))
  const merged = new Map()
  for (const [preset, row] of observed) {
    merged.set(preset, { ...row, registered: false, custom: custom.has(preset), createdAt: custom.get(preset) ?? 0 })
  }
  for (const item of registered) {
    const existing = merged.get(item.id)
    if (existing) {
      existing.registered = true
      existing.name = item.name || existing.name
      existing.custom = custom.has(item.id)
      existing.createdAt = custom.get(item.id) ?? 0
      continue
    }
    merged.set(item.id, {
      preset: item.id,
      name: item.name,
      sessions: 0,
      allSessions: 0,
      loads: 0,
      files: 0,
      scripts: 0,
      lastUsed: 0,
      registered: true,
      custom: custom.has(item.id),
      createdAt: custom.get(item.id) ?? 0,
    })
  }

  const rank = (row) => {
    if (row.preset === '' || row.preset === '（默认）') return [3, 0]
    if (row.custom) return [1, row.createdAt || 0]
    const index = BUILTIN_PRESET_ORDER.indexOf(row.preset)
    return [0, index >= 0 ? index : 500]
  }
  const rows = [...merged.values()]
  rows.sort((a, b) => {
    const ra = rank(a)
    const rb = rank(b)
    if (ra[0] !== rb[0]) return ra[0] - rb[0]
    if (ra[1] !== rb[1]) return ra[1] - rb[1]
    return a.preset.localeCompare(b.preset)
  })
  return rows
}

function wireReport(result, frame) {
  const strip = (row) => ({
    name: row.name,
    description: row.description,
    layer: row.layer,
    domain: row.domain,
    source: row.source,
    provider: row.provider,
    path: row.path,
    added: row.added,
    updated: row.updated,
    loads: row.loads,
    files: row.files,
    scripts: row.scripts,
    total: row.total,
    lastUsed: row.lastUsed,
    status: row.status,
    byProject: row.byProject,
    byPreset: row.byPreset,
  })
  return {
    generatedAt: frame.now,
    timeZone: frame.timeZone,
    range: result.rangeLabel,
    scan: frame.scan,
    totals: result.totals,
    documents: result.documents,
    excluded: result.totals.excluded,
    skills: result.skills.map(strip),
    byProject: result.byProject,
    byProjectSilent: result.byProjectSilent,
    byPreset: result.byPreset,
  }
}

function renderText(result, frame) {
  const t = result.totals
  const lines = []
  lines.push(`## 技能看板 · ${result.rangeLabel}`)
  lines.push(`扫描 ${frame.scan.sessions} 个会话 / ${t.toolCalls} 次工具调用；命中我们的技能 ${t.hits} 次（载入 ${t.loads} · 读文件 ${t.files} · 跑脚本 ${t.scripts}）。`)
  if (t.excluded > 0) lines.push(`另有 ${t.excluded} 次调用来自 DSH 自带 / 预设层技能，按口径排除，不计入。`)
  lines.push('')
  lines.push(`**${t.skills} 个技能**：在用 ${t.used} · 曾用 ${t.dormant} · 从未用/新增未用 ${t.neverUsed}（其中近 7 天新增未用 ${t.newUnused}）。`)
  lines.push('')

  const used = result.allSkills.filter((row) => row.total > 0)
  if (used.length > 0) {
    lines.push('**有信号的技能**')
    for (const row of used) {
      const last = row.lastUsed ? new Date(row.lastUsed).toISOString().slice(0, 10) : '—'
      lines.push(`- ${row.name}（${row.layer}）：载入 ${row.loads} · 读文件 ${row.files} · 跑脚本 ${row.scripts} · 最近 ${last}`)
    }
    lines.push('')
  }

  const dormant = result.allSkills.filter((row) => row.status === '曾用')
  if (dormant.length > 0) {
    lines.push('**曾用、近 30 天不再用**')
    for (const row of dormant) {
      const last = row.lastUsed ? new Date(row.lastUsed).toISOString().slice(0, 10) : '—'
      lines.push(`- ${row.name}（${row.layer}）· 最近 ${last} · 共 ${row.total} 次`)
    }
    lines.push('')
  }

  const silent = result.allSkills.filter((row) => row.total === 0)
  if (silent.length > 0) {
    lines.push('**从未看到使用的技能（最值得关注）**')
    for (const row of silent.slice(0, 60)) {
      const added = row.added ? new Date(row.added).toISOString().slice(0, 10) : '—'
      lines.push(`- ${row.name}（${row.layer}）· 建于 ${added}${row.description ? ' · ' + row.description : ''}`)
    }
    if (silent.length > 60) lines.push(`- …另有 ${silent.length - 60} 条`)
    lines.push('')
  }

  const newest = [...result.allSkills].filter((row) => row.added).sort((a, b) => b.added - a.added).slice(0, 8)
  if (newest.length > 0) {
    lines.push('**最近新增 / 改过的技能**')
    for (const row of newest) {
      lines.push(`- ${row.name}（${row.layer}）· ${new Date(row.added).toISOString().slice(0, 10)}`)
    }
    lines.push('')
  }

  const docs = result.documents
  if (docs && docs.totals.total > 0) {
    lines.push(`**文档覆盖**（方法体系 / 模板 / 文档 共 ${docs.totals.total} 个：读过 ${docs.totals.read} · 从未读 ${docs.totals.unread}）`)
    for (const domain of docs.domains) {
      const parts = domain.layers.map((row) => `${row.layer} ${row.read}/${row.total}`)
      lines.push(`- ${domain.domain}：${parts.join(' · ')}`)
    }
    lines.push('')
  }

  if (result.byProject.length > 0) {
    lines.push('**按项目**')
    for (const row of result.byProject.slice(0, 12)) {
      const tag = row.maintenance ? '（技能维护，不算项目使用）' : ''
      lines.push(`- ${row.label}${tag}：命中 ${row.sessions}/${row.allSessions} 个会话 · 载入 ${row.loads} · 读文件 ${row.files} · 跑脚本 ${row.scripts}`)
    }
    if (result.byProjectSilent > 0) lines.push(`- 其余 ${result.byProjectSilent} 个项目一次都没命中`)
    lines.push('')
  }
  if (result.byPreset.length > 0) {
    lines.push('**按模式**')
    for (const row of result.byPreset) {
      const never = row.sessions === 0 && row.allSessions === 0 ? '（从未启动过这个模式）' : ''
      lines.push(`- ${row.preset}${never}：命中 ${row.sessions}/${row.allSessions} 个会话 · 载入 ${row.loads} · 读文件 ${row.files} · 跑脚本 ${row.scripts}`)
    }
    lines.push('')
  }
  lines.push('口径：载入 = 调了 skill 工具；读文件 = 用 read/grep 等碰了技能目录；跑脚本 = 用 bash 执行技能目录里的脚本。零信号不等于技能没用——用户可能凭记忆在做事，或技能入口写得不触发。')
  return lines.join('\n')
}

export async function buildSkillReport(config = {}, query = {}, context = {}) {
  const settings = resolveSettings(config)
  const now = Date.now()
  const ledgerFile = expand(settings.cacheFile)
  const ledger = await loadLedger(ledgerFile)
  const before = Object.keys(ledger.sessions).length
  const scan = refreshLedger(settings, ledger)
  if (scan.parsed > 0 || before === 0) {
    try {
      await saveLedger(ledgerFile, ledger)
    } catch {
      // 台账写不进去只影响下次扫描耗时，本次报告仍可用。
    }
  }

  const skills = await collectSkills(settings, context)
  const documents = collectDocuments(settings)
  const presets = await collectPresets(context)
  const customModes = collectModePresets(settings)
  const result = aggregate(ledger, skills, query, settings.timeZone, now, settings, presets, customModes, documents)
  const frame = { timeZone: settings.timeZone, scan, now }
  return { text: renderText(result, frame), data: wireReport(result, frame) }
}

function toolDefinition(settings, context) {
  return {
    name: 'skill_board',
    description:
      '技能看板：列出本机所有技能（领域入口 / 工序 / 本地技能）及其描述，并统计每个技能在哪些项目、哪个模式下被载入（skill 工具）、读取（碰了技能文件）或执行（跑了技能目录里的脚本）。用来回答「技能体系有没有真的用起来 / 哪些技能从没用过」。只读本机会话日志与技能目录，零上下文注入；首次扫描要几秒，之后按文件增量。',
    parameters: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          enum: ['7d', '30d', 'all'],
          description: '统计区间，默认 all（看「建了没用」必须看全量）。',
        },
        top: { type: 'integer', minimum: 1, maximum: 200, description: '返回技能条数上限，默认 60。' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: value?.text ?? '' }],
    },
    execute: async (args) => {
      const report = await buildSkillReport(settings, args && typeof args === 'object' ? args : {}, context)
      return { text: report.text }
    },
  }
}

// 自检专用导出：不参与插件运行时。
export { parseSession, scanZstdFrames, collectSkills, aggregate }
