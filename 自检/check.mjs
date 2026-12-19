#!/usr/bin/env node
/**
 * 技能看板自检。
 *
 * 造一个临时技能根与临时会话日志，跑 buildSkillReport，断言四件事：
 *   1. 技能清单：领域入口 + 工序都能扫到，名字与描述来自 frontmatter；
 *   2. 用量识别：skill 工具 = 载入，读技能文件 = 文件，bash 碰技能脚本 = 脚本；
 *   3. 项目 / 模式：cwd 与 agentPreset 都进得了分组；
 *   4. 降级：坏日志不拖垮整体；台账第二次调用不重解析。
 *
 * 退出码即结论：0 全过，1 有失败。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { buildSkillReport } from '../index.js'

let failed = 0
let passed = 0

function ok(name, condition, detail) {
  if (condition) {
    passed += 1
    console.log('  ✓ ' + name)
  } else {
    failed += 1
    console.log('  ✗ ' + name + (detail ? ' — ' + detail : ''))
  }
}

function makeSkill(dir, name, description) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'SKILL.md'),
    ['---', `name: ${name}`, `description: ${description}`, '---', '', `# ${name}`, ''].join('\n'),
    'utf8',
  )
}

function makeSession(root, projectDir, sessionId, lines) {
  const dir = join(root, projectDir, sessionId)
  mkdirSync(dir, { recursive: true })
  const body = lines.map((line) => JSON.stringify(line)).join('\n') + '\n'
  writeFileSync(join(dir, 'session.v4.jsonl.zstd'), zstdCompressSync(Buffer.from(body, 'utf8')))
}

function main() {
  const base = mkdtempSync(join(tmpdir(), 'skills-check-'))
  const skillRoot = join(base, '技能')
  const sessionsRoot = join(base, 'sessions')
  const cacheFile = join(base, '缓存', '台账.json')

  try {
    // 领域入口 + 工序
    makeSkill(join(skillRoot, '产品设计'), 'product-design-method', '设计方法入口')
    makeSkill(join(skillRoot, '产品设计', '工序', '原型迭代'), 'prototype-iteration', '改原型')
    // 工序不应被认成领域入口
    makeSkill(join(skillRoot, '记忆管理'), 'memory-management', '记忆入口')

    // 领域里的素材文档：用来验「文档覆盖」与「读文档不算读技能」。
    mkdirSync(join(skillRoot, '产品设计', '方法体系'), { recursive: true })
    writeFileSync(join(skillRoot, '产品设计', '方法体系', '总纲.md'), '# 总纲\n', 'utf8')
    const domainPath = join(skillRoot, '产品设计', 'SKILL.md')
    const docPath = join(skillRoot, '产品设计', '方法体系', '总纲.md')
    const processPath = join(skillRoot, '产品设计', '工序', '原型迭代', 'SKILL.md')

    // 会话一：shiyi 模式，载入 product-design-method，读了一个工序文件
    makeSession(sessionsRoot, 'proj-a', 'session-1', [
      { type: 'session', cwd: '/work/proj-a', agentPreset: 'shiyi', createdAt: Date.now() - 3 * 86_400_000 },
      { type: 'tool/call', time: Date.now() - 2 * 86_400_000, data: { name: 'skill', arguments: JSON.stringify({ name: 'product-design-method' }) } },
      { type: 'tool/call', time: Date.now() - 1 * 86_400_000, data: { name: 'read', arguments: JSON.stringify({ file_path: processPath }) } },
      { type: 'tool/call', time: Date.now() - 1 * 86_400_000, data: { name: 'bash', arguments: JSON.stringify({ command: 'node ' + processPath }) } },
    ])
    // 会话二：cordis 模式，读领域入口文件；另有一个未登记技能名
    makeSession(sessionsRoot, 'proj-b', 'session-2', [
      { type: 'session', cwd: '/work/proj-b', agentPreset: 'cordis', createdAt: Date.now() - 2 * 86_400_000 },
      { type: 'tool/call', time: Date.now() - 86_400_000, data: { name: 'read', arguments: JSON.stringify({ file_path: domainPath }) } },
      { type: 'tool/call', time: Date.now() - 86_400_000, data: { name: 'read', arguments: JSON.stringify({ file_path: docPath }) } },
      { type: 'tool/call', time: Date.now() - 86_400_000, data: { name: 'skill', arguments: JSON.stringify({ name: 'ghost-skill' }) } },
    ])
    // 会话三：日志坏掉（不是合法 zstd）
    const badDir = join(sessionsRoot, 'proj-c', 'session-bad')
    mkdirSync(badDir, { recursive: true })
    writeFileSync(join(badDir, 'session.v4.jsonl.zstd'), Buffer.from('not zstd at all'))

    console.log('1. 技能清单')
    return buildSkillReport(
      { sessionsRoot, skillRoots: [skillRoot], sharedRoot: skillRoot, cacheFile, timeZone: 'Asia/Shanghai' },
      { period: 'all', top: 100 },
    ).then((first) => {
      const data = first.data
      const byName = new Map(data.skills.map((row) => [row.name, row]))
      ok('扫到领域入口', byName.has('product-design-method'))
      ok('扫到工序', byName.has('prototype-iteration'))
      ok('领域入口层级正确', byName.get('product-design-method')?.layer === '领域入口', byName.get('product-design-method')?.layer)
      ok('工序层级正确', byName.get('prototype-iteration')?.layer === '工序', byName.get('prototype-iteration')?.layer)
      ok('描述来自 frontmatter', byName.get('product-design-method')?.description === '设计方法入口')
      ok('DSH 自带/外部技能不进清单', !byName.has('ghost-skill'))
      ok('排除的调用单独计数', (data.totals.excluded ?? 0) >= 1, String(data.totals.excluded))

      console.log('2. 用量识别')
      const design = byName.get('product-design-method')
      ok('skill 工具记成载入', design.loads === 1, String(design.loads))
      ok('读技能文件记成 file', design.files === 1, String(design.files)) // 会话二读领域入口；会话一读的是工序，最长前缀归工序
      ok('工序被单独计数', byName.get('prototype-iteration').files >= 1)
      ok('状态为在用', design.status === '在用', design.status)
      ok('命中总数大于零', data.totals.hits > 0)
      ok('工具调用数含全部', data.totals.toolCalls === 6, String(data.totals.toolCalls))

      console.log('2.5 文档覆盖')
      const docs = data.documents
      ok('文档被计入', docs?.totals?.total === 1, String(docs?.totals?.total))
      ok('读过的文档计为读过', docs?.totals?.read === 1 && docs?.totals?.unread === 0, `${docs?.totals?.read}/${docs?.totals?.unread}`)
      ok('读文档不算读技能本体', design.files === 1, String(design.files))

      console.log('3. 项目与模式')
      const presets = new Map(data.byPreset.map((row) => [row.preset, row]))
      ok('shiyi 模式有命中', (presets.get('shiyi')?.loads ?? 0) >= 1)
      ok('cordis 模式有命中', (presets.get('cordis')?.files ?? 0) >= 1)
      ok('模式会话数正确', presets.get('shiyi')?.allSessions === 1, String(presets.get('shiyi')?.allSessions))
      const projects = new Map(data.byProject.map((row) => [row.cwd, row]))
      ok('项目按 cwd 分组', projects.has('/work/proj-a') && projects.has('/work/proj-b'))
      ok('项目标签不是全路径', projects.get('/work/proj-a')?.label.includes('proj-a'))

      console.log('4. 降级与台账')
      ok('坏日志不拖垮整体', first.data.totals.sessions === 2, String(first.data.totals.sessions))
      ok('首次扫描解析了会话', first.data.scan.parsed >= 2, String(first.data.scan.parsed))

      return buildSkillReport(
        { sessionsRoot, skillRoots: [skillRoot], sharedRoot: skillRoot, cacheFile, timeZone: 'Asia/Shanghai' },
        { period: 'all', top: 100 },
      ).then((second) => {
        ok('台账二次调用不重解析', second.data.scan.parsed === 0, String(second.data.scan.parsed))
        ok('台账二次调用结果一致', second.data.totals.hits === first.data.totals.hits)
        return undefined
      }).then(() => {
        // 注册表里有、台账里 0 会话的 preset 必须出现，否则「建了没跑过」会被当成「不存在」。
        const fake = { presets: () => ({ list: async () => [{ id: 'ghost-preset', name: '幽灵模式' }, { id: 'shiyi' }, { id: 'xiaojiu' }, { id: 'cordis' }] }) }
        return buildSkillReport(
          { sessionsRoot, skillRoots: [skillRoot], sharedRoot: skillRoot, cacheFile, timeZone: 'Asia/Shanghai' },
          { period: 'all', top: 100 },
          fake,
        ).then((third) => {
          const row = (third.data.byPreset || []).find((item) => item.preset === 'ghost-preset')
          ok('注册但 0 会话的 preset 也会列出', Boolean(row))
          ok('0 会话 preset 标记正确', row?.allSessions === 0 && row?.registered === true)
          ok('真实模式仍在列表里', (third.data.byPreset || []).some((item) => item.preset === 'shiyi'))

          // 排序：DSH 内置在前，自建在后；自建按建成时间。自检不依赖真实 Mode 目录时才断言自建内部顺序。
          const order = (third.data.byPreset || []).map((item) => item.preset)
          const iCordis = order.indexOf('cordis')
          const iShiyi = order.indexOf('shiyi')
          const iXiaojiu = order.indexOf('xiaojiu')
          if (iCordis >= 0 && iShiyi >= 0) ok('内置模式排在自建模式之前', iShiyi > iCordis)
          if (iShiyi >= 0 && iXiaojiu >= 0) ok('自建模式按建成时间排（shiyi 早于 xiaojiu）', iXiaojiu > iShiyi)
        })
      })
    })
  } finally {
    // 延迟到 promise 链结束后再删；这里只登记，不阻塞。
    setTimeout(() => rmSync(base, { recursive: true, force: true }), 500)
  }
}

main()
  .then(() => {
    console.log('')
    console.log(failed === 0 ? `全部通过（${passed} 项）` : `${failed} 项失败 / ${passed + failed} 项`)
    process.exit(failed === 0 ? 0 : 1)
  })
  .catch((error) => {
    console.error('自检崩溃：', error)
    process.exit(1)
  })
