window.__ModuleLoader__.load({
  id: 'dsh-skill-board',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'skills'
    const KIND = 'skills'
    const ID = 'dsh-skill-board'

    const zh = {
      'tab.title': '技能',
      'guide.title': '技能',
      'guide.description': '我有哪些技能、描述是什么、在哪些项目与模式下真的用起来了',
      'header.label': '技能看板',
      loading: '读取中…',
      retry: '重试',
      error: '读取失败',
      refresh: '刷新',
      summary: '结论',
      'unit.skills': '个技能',
      'unit.used': '在用',
      'unit.silent': '没看到用',
      'unit.hits': '命中',
      'unit.loads': '载入',
      'unit.files': '读文件',
      'unit.scripts': '跑脚本',
      'unit.sessions': '会话',
      'unit.new': '新增',
      'filter.all': '全部',
      'filter.used': '在用',
      'filter.silent': '没看到用',
      'period.all': '全部',
      'period.30d': '近 30 天',
      'period.7d': '近 7 天',
      'list.title': '技能清单',
      'list.empty': '这个筛选下没有技能',
      'byPreset.title': '按模式',
      'preset.never': '从未启动',
      'byProject.title': '按项目',
      'docs.title': '文档覆盖',
      'docs.summary': '共 {total} 个 · 读过 {read} · 从未读 {unread}',
      'docs.unread': '从未读',
      'docs.empty': '没有文档',
      'byProject.others': '其余 {n} 个项目一次都没命中',
      'detail.description': '描述',
      'detail.path': '位置',
      'detail.added': '新建',
      'detail.updated': '最近修改',
      'detail.signals': '使用信号',
      'detail.noSignal': '从未在会话日志里看到这个技能被载入、读取或执行。',
      'detail.byProject': '在哪些项目用过',
      'detail.byPreset': '在哪些模式用过',
      'status.在用': '在用',
      'status.曾用': '曾用',
      'status.从未用': '从未用',
      'status.新增未用': '新增未用',
      'layer.领域入口': '领域入口',
      'layer.工序': '工序',
      'layer.本地技能': '本地技能',
      'layer.内置': 'DSH 内置',
      'layer.插件技能': '插件技能',
      'layer.未登记': '未登记',
      note: '载入 = 调了 skill 工具；读文件 = 碰了技能目录；跑脚本 = 执行了技能里的脚本。零信号不等于没用——可能是凭记忆做事，或入口写得不触发。',
      close: '关闭',
      'scan.info': '扫描 {sessions} 个会话 / {calls} 次工具调用',
      'never.used': '从未看到使用',
    }
    const en = {
      'tab.title': 'Skills',
      'guide.title': 'Skills',
      'guide.description': 'What skills I have, what they say, and where they were actually used',
      'header.label': 'Skill board',
      loading: 'Loading…',
      retry: 'Retry',
      error: 'Could not load',
      refresh: 'Refresh',
      summary: 'Summary',
      'unit.skills': 'skills',
      'unit.used': 'in use',
      'unit.silent': 'unseen',
      'unit.hits': 'hits',
      'unit.loads': 'loads',
      'unit.files': 'file reads',
      'unit.scripts': 'runs',
      'unit.sessions': 'sessions',
      'unit.new': 'new',
      'filter.all': 'All',
      'filter.used': 'In use',
      'filter.silent': 'Unseen',
      'period.all': 'All',
      'period.30d': '30 days',
      'period.7d': '7 days',
      'list.title': 'Skills',
      'list.empty': 'No skills in this filter',
      'byPreset.title': 'By preset',
      'preset.never': 'never started',
      'byProject.title': 'By project',
      'docs.title': 'Doc coverage',
      'docs.summary': '{total} files · {read} read · {unread} never read',
      'docs.unread': 'never read',
      'docs.empty': 'No documents',
      'byProject.others': '{n} other projects never hit',
      'detail.description': 'Description',
      'detail.path': 'Location',
      'detail.added': 'Added',
      'detail.updated': 'Updated',
      'detail.signals': 'Usage signals',
      'detail.noSignal': 'Never seen loaded, read, or executed in any session log.',
      'detail.byProject': 'Used in projects',
      'detail.byPreset': 'Used in presets',
      'status.在用': 'In use',
      'status.曾用': 'Dormant',
      'status.从未用': 'Never used',
      'status.新增未用': 'New, unused',
      'layer.领域入口': 'Domain',
      'layer.工序': 'Process',
      'layer.本地技能': 'Local',
      'layer.内置': 'Built-in',
      'layer.插件技能': 'Plugin',
      'layer.未登记': 'Unregistered',
      note: 'Load = skill tool; file read = touched skill dir; run = executed a script. No signal does not mean useless — work may come from memory, or the entry may not trigger.',
      close: 'Close',
      'scan.info': '{sessions} sessions / {calls} tool calls scanned',
      'never.used': 'Never seen used',
    }

    const CSS = `
/* 只有色板与语义色可以共享给标题栏按钮；布局绝不能一起套过去——
   否则 26px 的按钮会被面板的 height:100% / padding:14px 撑成一块灰。 */
.sk-root, .sk-icon-btn {
  --sk-blue: #103060;
  --sk-green: #487048;
  --sk-orange: #d08030;
  --sk-ink: var(--dsw-alias-label-primary);
  --sk-muted: var(--dsw-alias-label-secondary);
  --sk-line: var(--dsw-alias-border-secondary);
  --sk-card: var(--dsw-alias-bg-elevated);
}
.sk-root {
  display: flex; flex-direction: column; gap: 10px; height: 100%; box-sizing: border-box;
  padding: 14px 14px 20px; overflow: auto; background: var(--dsw-specific-sidebar-fill);
  color: var(--sk-ink); font-size: 13px; line-height: 1.45; position: relative;
}
body[data-ds-dark-theme] .sk-root, body[data-ds-dark-theme] .sk-icon-btn {
  --sk-blue: #7ea2dd; --sk-green: #8cbc93; --sk-orange: #e6a365;
}
.sk-root::before {
  content: ''; position: absolute; inset: 0 0 auto 0; height: 200px; pointer-events: none;
  background: radial-gradient(120% 100% at 10% -10%, color-mix(in srgb, var(--sk-blue) 14%, transparent), transparent 70%);
}
@keyframes sk-rise { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes sk-spin { to { transform: rotate(360deg) } }
.sk-head { display: flex; align-items: center; gap: 8px; position: relative; z-index: 1; }
.sk-brand { display: flex; flex-direction: column; gap: 2px; }
.sk-brand b { font-size: 14px; letter-spacing: .04em; }
.sk-brand span { font-size: 11px; color: var(--sk-muted); }
.sk-spacer { flex: 1; }
.sk-icon-btn {
  display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; padding: 0; box-sizing: border-box; flex: none;
  border: 1px solid var(--sk-line); border-radius: 7px; background: transparent; color: var(--sk-muted);
  cursor: pointer; transition: color .15s, border-color .15s;
}
.sk-icon-btn:hover { color: var(--sk-ink); border-color: var(--sk-blue); }
.sk-icon-btn:focus-visible { outline: 2px solid var(--sk-blue); outline-offset: 1px; }
.sk-spin { animation: sk-spin .9s linear infinite; }
.sk-summary {
  position: relative; z-index: 1; display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;
  padding: 10px; border: 1px solid var(--sk-line); border-radius: 10px;
  background: color-mix(in srgb, var(--sk-card) 70%, transparent);
}
.sk-stat { display: flex; flex-direction: column; gap: 1px; }
.sk-stat b { font-size: 17px; font-weight: 650; font-variant-numeric: tabular-nums; }
.sk-stat span { font-size: 10.5px; color: var(--sk-muted); }
.sk-stat.blue b { color: var(--sk-blue); }
.sk-stat.orange b { color: var(--sk-orange); }
.sk-stat.green b { color: var(--sk-green); }
.sk-chips { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: 5px; }
.sk-chip {
  border: 1px solid var(--sk-line); border-radius: 999px; background: transparent; color: var(--sk-muted);
  font-size: 11px; padding: 3px 9px; cursor: pointer; transition: all .15s; white-space: nowrap;
}
.sk-chip:hover { color: var(--sk-ink); }
.sk-chip[data-on="1"] { color: #fff; border-color: transparent; background: var(--sk-blue); }
.sk-chip.orange[data-on="1"] { background: var(--sk-orange); }
.sk-chip:focus-visible { outline: 2px solid var(--sk-blue); outline-offset: 1px; }
.sk-sep { width: 1px; height: 18px; background: var(--sk-line); margin: 0 2px; align-self: center; }
.sk-list { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 5px; }
.sk-row {
  display: flex; align-items: flex-start; gap: 8px; padding: 8px 9px; border: 1px solid var(--sk-line);
  border-radius: 9px; background: color-mix(in srgb, var(--sk-card) 55%, transparent);
  cursor: pointer; text-align: left; color: inherit; font: inherit; width: 100%; box-sizing: border-box;
  animation: sk-rise .25s ease both;
}
.sk-row:hover { border-color: color-mix(in srgb, var(--sk-blue) 45%, var(--sk-line)); }
.sk-row:focus-visible { outline: 2px solid var(--sk-blue); outline-offset: 1px; }
.sk-row[data-open="1"] { border-color: var(--sk-blue); background: color-mix(in srgb, var(--sk-blue) 7%, var(--sk-card)); }
.sk-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 5px; flex: none; background: var(--sk-line); }
.sk-dot.silent { background: var(--sk-orange); }
.sk-dot.used { background: var(--sk-green); }
.sk-dot.dormant { background: var(--sk-muted); opacity: .5; }
.sk-row-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.sk-row-top { display: flex; align-items: center; gap: 6px; }
.sk-name { font-weight: 600; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sk-layer {
  font-size: 9.5px; padding: 0 5px; border-radius: 4px; border: 1px solid var(--sk-line);
  color: var(--sk-muted); flex: none; line-height: 15px;
}
.sk-layer.domain { color: var(--sk-blue); border-color: color-mix(in srgb, var(--sk-blue) 35%, var(--sk-line)); }
.sk-layer.process { color: var(--sk-green); border-color: color-mix(in srgb, var(--sk-green) 35%, var(--sk-line)); }
.sk-layer.unreg { color: var(--sk-orange); border-color: color-mix(in srgb, var(--sk-orange) 35%, var(--sk-line)); }
.sk-layer.builtin { color: var(--sk-muted); border-style: dashed; }
.sk-layer.plugin { color: var(--sk-muted); border-style: dotted; }
.sk-desc { font-size: 11px; color: var(--sk-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sk-sig { display: flex; gap: 6px; flex: none; align-items: center; margin-top: 1px; }
.sk-sig em { font-style: normal; font-size: 10.5px; color: var(--sk-muted); font-variant-numeric: tabular-nums; }
.sk-sig em.load { color: var(--sk-blue); }
.sk-sig em.file { color: var(--sk-green); }
.sk-sig em.run { color: var(--sk-orange); }
.sk-sig em.zero { opacity: .4; }
.sk-detail {
  margin: -1px 0 3px 0; padding: 10px 11px; border: 1px solid color-mix(in srgb, var(--sk-blue) 30%, var(--sk-line));
  border-radius: 0 0 9px 9px; background: color-mix(in srgb, var(--sk-blue) 5%, var(--sk-card));
  display: flex; flex-direction: column; gap: 8px; font-size: 11.5px;
}
.sk-kv { display: flex; gap: 8px; }
.sk-kv b { flex: none; color: var(--sk-muted); font-weight: 500; min-width: 46px; }
.sk-kv span { word-break: break-all; }
.sk-sub { display: flex; flex-direction: column; gap: 3px; }
.sk-sub-title { font-size: 10.5px; color: var(--sk-muted); }
.sk-pill {
  display: inline-flex; gap: 5px; align-items: center; border: 1px solid var(--sk-line);
  border-radius: 999px; padding: 2px 8px; font-size: 10.5px; margin: 1px 2px 1px 0;
}
.sk-pill i { font-style: normal; color: var(--sk-muted); }
.sk-block { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 5px; }
.sk-block-title { font-size: 11px; color: var(--sk-muted); letter-spacing: .03em; }
.sk-prow {
  display: flex; align-items: center; gap: 7px; padding: 5px 8px; border: 1px solid var(--sk-line);
  text-align: left; font: inherit; color: inherit; cursor: pointer; width: 100%; box-sizing: border-box;
  border-radius: 7px; background: color-mix(in srgb, var(--sk-card) 40%, transparent); font-size: 11.5px;
}
.sk-prow .sk-pname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sk-prow .sk-pnum { font-variant-numeric: tabular-nums; color: var(--sk-muted); flex: none; }
.sk-prow.silent .sk-pname { color: var(--sk-muted); }
.sk-doc-list { display: flex; flex-direction: column; gap: 6px; margin: 2px 0 4px 10px; padding-left: 8px; border-left: 2px solid color-mix(in srgb, var(--sk-blue) 25%, var(--sk-line)); }
.sk-doc-layer { display: flex; flex-direction: column; gap: 2px; }
.sk-doc-layer-title { font-size: 10.5px; color: var(--sk-muted); }
.sk-doc-name { font-size: 11px; color: var(--sk-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; opacity: .85; }
.sk-empty { padding: 18px 10px; text-align: center; color: var(--sk-muted); font-size: 12px; border: 1px dashed var(--sk-line); border-radius: 9px; }
.sk-foot { position: relative; z-index: 1; margin-top: auto; padding-top: 6px; font-size: 10.5px; color: var(--sk-muted); line-height: 1.5; }
.sk-err { padding: 10px; border: 1px solid color-mix(in srgb, #c04040 40%, var(--sk-line)); border-radius: 8px; color: #c04040; font-size: 11.5px; }
.sk-tag-new { font-size: 9.5px; color: var(--sk-orange); flex: none; }
`

    function fmtDate(ms) {
      if (!ms) return '—'
      try {
        return new Date(ms).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
      } catch {
        return '—'
      }
    }

    function fmtAgo(ms) {
      if (!ms) return ''
      const days = Math.floor((Date.now() - ms) / 86_400_000)
      if (days <= 0) return '今天'
      if (days === 1) return '昨天'
      if (days < 30) return days + ' 天前'
      return Math.floor(days / 30) + ' 个月前'
    }

    function SkillIcon(props) {
      const size = props?.size ?? 16
      // 实心阶梯块：16px 下线条会糊成「一条线」，所以用填充块 + 橙点，
      // 与记忆（描边文档）、用度（描边柱状）在明暗上都分得开。
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
        h('rect', { x: 3, y: 3, width: 18, height: 18, rx: 4.5, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M7 18h4v-4h4v-4h4v8H7Z', fill: 'currentColor' }),
        h('circle', { cx: 17.6, cy: 7.6, r: 1.7, fill: '#d08030' }),
      )
    }

    function useBoard(period) {
      const [state, setState] = React.useState({ loading: true, data: null, error: null })
      const [tick, setTick] = React.useState(0)
      React.useEffect(() => {
        const controller = new AbortController()
        setState((current) => ({ loading: true, data: current.data, error: null }))
        const params = new URLSearchParams({ period, top: '200' })
        let url = `/skills/data?${params.toString()}`
        try {
          const absolute = new URL(url, document.baseURI)
          url = absolute.pathname + absolute.search
        } catch {
          /* 保持相对路径 */
        }
        fetch(url, { signal: controller.signal, cache: 'no-store' })
          .then(async (response) => {
            if (!response.ok) {
              const body = await response.json().catch(() => ({}))
              throw new Error(body.error || `HTTP ${response.status}`)
            }
            return response.json()
          })
          .then((data) => setState({ loading: false, data, error: null }))
          .catch((error) => {
            if (error.name === 'AbortError') return
            setState((current) => ({ loading: false, data: current.data, error: String(error.message || error) }))
          })
        return () => controller.abort()
      }, [period, tick])
      return { ...state, refresh: () => setTick((n) => n + 1) }
    }

    function StatusDot(props) {
      const { status } = props
      const cls = status === '在用' ? 'used' : status === '曾用' ? 'dormant' : 'silent'
      return h('span', { className: 'sk-dot ' + cls, 'aria-hidden': 'true' })
    }

    function Signal(props) {
      const { row, t } = props
      const parts = []
      if (row.loads > 0) parts.push(h('em', { className: 'load', key: 'l' }, t('unit.loads') + ' ' + row.loads))
      if (row.files > 0) parts.push(h('em', { className: 'file', key: 'f' }, t('unit.files') + ' ' + row.files))
      if (row.scripts > 0) parts.push(h('em', { className: 'run', key: 'r' }, t('unit.scripts') + ' ' + row.scripts))
      if (parts.length === 0) parts.push(h('em', { className: 'zero', key: 'z' }, '0'))
      return h('div', { className: 'sk-sig' }, parts)
    }

    function SkillDetail(props) {
      const { row, t } = props
      const kv = []
      if (row.path) kv.push(h('div', { className: 'sk-kv', key: 'p' }, h('b', null, t('detail.path')), h('span', null, row.path)))
      kv.push(h('div', { className: 'sk-kv', key: 'a' }, h('b', null, t('detail.added')), h('span', null, fmtDate(row.added))))
      if (row.updated && row.updated !== row.added) {
        kv.push(h('div', { className: 'sk-kv', key: 'u' }, h('b', null, t('detail.updated')), h('span', null, fmtDate(row.updated))))
      }

      const signals = []
      if (row.loads) signals.push(h('span', { className: 'sk-pill', key: 'l' }, h('i', null, t('unit.loads')), String(row.loads)))
      if (row.files) signals.push(h('span', { className: 'sk-pill', key: 'f' }, h('i', null, t('unit.files')), String(row.files)))
      if (row.scripts) signals.push(h('span', { className: 'sk-pill', key: 'r' }, h('i', null, t('unit.scripts')), String(row.scripts)))

      return h(
        'div',
        { className: 'sk-detail' },
        row.description ? h('div', null, row.description) : null,
        kv,
        h(
          'div',
          { className: 'sk-sub' },
          h('div', { className: 'sk-sub-title' }, t('detail.signals')),
          signals.length > 0
            ? h('div', null, signals, row.lastUsed ? h('span', { className: 'sk-pill' }, h('i', null, t('detail.updated')), fmtAgo(row.lastUsed)) : null)
            : h('div', { className: 'sk-desc' }, t('detail.noSignal')),
        ),
        row.byProject.length > 0
          ? h(
              'div',
              { className: 'sk-sub' },
              h('div', { className: 'sk-sub-title' }, t('detail.byProject')),
              h(
                'div',
                null,
                row.byProject.map((item, index) =>
                  h('span', { className: 'sk-pill', key: index, title: item.cwd }, item.label, ' · ' + (item.loads + item.files + item.scripts)),
                ),
              ),
            )
          : null,
        row.byPreset.length > 0
          ? h(
              'div',
              { className: 'sk-sub' },
              h('div', { className: 'sk-sub-title' }, t('detail.byPreset')),
              h(
                'div',
                null,
                row.byPreset.map((item, index) =>
                  h('span', { className: 'sk-pill', key: index }, item.preset, ' · ' + (item.loads + item.files + item.scripts)),
                ),
              ),
            )
          : null,
      )
    }

    function LayerTag(props) {
      const { row, t } = props
      const cls = row.layer === '领域入口' ? 'domain' : row.layer === '工序' ? 'process' : row.layer === '未登记' ? 'unreg' : row.layer === '内置' ? 'builtin' : row.layer === '插件技能' ? 'plugin' : ''
      return h('span', { className: 'sk-layer ' + cls }, t('layer.' + row.layer) || row.layer)
    }

    function SkillsPanel(props) {
      const t = props.t
      const [filter, setFilter] = React.useState('all')
      const [open, setOpen] = React.useState('')
      const [openDoc, setOpenDoc] = React.useState('')
      const board = useBoard('all')
      const data = board.data

      const rows = React.useMemo(() => {
        if (!data?.skills) return []
        if (filter === 'used') return data.skills.filter((row) => row.status === '在用')
        if (filter === 'silent') return data.skills.filter((row) => row.status !== '在用')
        return data.skills
      }, [data, filter])

      const totals = data?.totals

      return h(
        'div',
        { className: 'sk-root' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'sk-head' },
          h('div', { className: 'sk-brand' }, h('b', null, t('tab.title')), h('span', null, t('guide.description'))),
          h('div', { className: 'sk-spacer' }),
          h(
            'button',
            {
              type: 'button',
              className: 'sk-icon-btn',
              title: t('refresh'),
              'aria-label': t('refresh'),
              onClick: () => board.refresh(),
            },
            h(
              'svg',
              { width: 14, height: 14, viewBox: '0 0 16 16', className: board.loading ? 'sk-spin' : '', 'aria-hidden': 'true' },
              h('path', { d: 'M13.6 8a5.6 5.6 0 1 1-1.6-3.9', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
              h('path', { d: 'M13.6 2.4v3.2h-3.2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }),
            ),
          ),
        ),

        board.error ? h('div', { className: 'sk-err' }, t('error') + '：' + board.error) : null,

        totals
          ? h(
              'div',
              { className: 'sk-summary' },
              h('div', { className: 'sk-stat' }, h('b', null, String(totals.skills)), h('span', null, t('unit.skills'))),
              h('div', { className: 'sk-stat blue' }, h('b', null, String(totals.used)), h('span', null, t('unit.used'))),
              h('div', { className: 'sk-stat orange' }, h('b', null, String(totals.skills - totals.used)), h('span', null, t('unit.silent'))),
              h('div', { className: 'sk-stat green' }, h('b', null, String(totals.loads + totals.files + totals.scripts)), h('span', null, t('unit.hits'))),
            )
          : null,

        h(
          'div',
          { className: 'sk-chips' },
          ['all', 'used', 'silent'].map((value) =>
            h(
              'button',
              {
                key: value,
                type: 'button',
                className: 'sk-chip' + (value === 'silent' ? ' orange' : ''),
                'data-on': filter === value ? '1' : '0',
                onClick: () => setFilter(value),
              },
              t('filter.' + value),
            ),
          ),
        ),

        data?.scan
          ? h('div', { className: 'sk-block-title' }, t('scan.info').replace('{sessions}', String(data.scan.sessions)).replace('{calls}', String(totals?.toolCalls ?? 0)))
          : null,

        h(
          'div',
          { className: 'sk-list' },
          rows.length === 0
            ? h('div', { className: 'sk-empty' }, board.loading ? t('loading') : t('list.empty'))
            : rows.map((row, index) =>
                h(
                  React.Fragment,
                  { key: row.name },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'sk-row',
                      'data-open': open === row.name ? '1' : '0',
                      style: { animationDelay: Math.min(index, 10) * 18 + 'ms' },
                      onClick: () => setOpen((current) => (current === row.name ? '' : row.name)),
                    },
                    h(StatusDot, { status: row.status }),
                    h(
                      'div',
                      { className: 'sk-row-main' },
                      h(
                        'div',
                        { className: 'sk-row-top' },
                        h('span', { className: 'sk-name', title: row.name }, row.name),
                        h(LayerTag, { row, t }),
                        row.status === '新增未用' ? h('span', { className: 'sk-tag-new' }, '• ' + t('unit.new')) : null,
                      ),
                      h('div', { className: 'sk-desc', title: row.description }, row.description || '—'),
                    ),
                    h(Signal, { row, t }),
                  ),
                  open === row.name ? h(SkillDetail, { row, t }) : null,
                ),
              ),
        ),

        data?.documents?.totals?.total > 0
          ? h(
              'div',
              { className: 'sk-block' },
              h(
                'div',
                { className: 'sk-block-title' },
                t('docs.title') + ' · ' + t('docs.summary')
                  .replace('{total}', String(data.documents.totals.total))
                  .replace('{read}', String(data.documents.totals.read))
                  .replace('{unread}', String(data.documents.totals.unread)),
              ),
              data.documents.domains.map((domain) => {
                const total = domain.layers.reduce((sum, row) => sum + row.total, 0)
                const read = domain.layers.reduce((sum, row) => sum + row.read, 0)
                const isOpen = openDoc === domain.domain
                return h(
                  React.Fragment,
                  { key: domain.domain },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'sk-prow' + (read === 0 ? ' silent' : ''),
                      title: domain.domain,
                      onClick: () => setOpenDoc((current) => (current === domain.domain ? '' : domain.domain)),
                    },
                    h('span', { className: 'sk-pname' }, domain.domain),
                    h('span', { className: 'sk-pnum' }, `${read}/${total}${read === total ? '' : ' · ' + t('docs.unread') + ' ' + (total - read)}`),
                  ),
                  isOpen
                    ? h(
                        'div',
                        { className: 'sk-doc-list' },
                        domain.layers.map((layer) => {
                          const unreadDocs = layer.docs.filter((doc) => doc.status === '从未读')
                          return h(
                            'div',
                            { key: layer.layer, className: 'sk-doc-layer' },
                            h('div', { className: 'sk-doc-layer-title' }, `${layer.layer} ${layer.read}/${layer.total}`),
                            unreadDocs.length === 0
                              ? h('div', { className: 'sk-desc' }, '—')
                              : unreadDocs.slice(0, 12).map((doc) =>
                                  h('div', { key: doc.name, className: 'sk-doc-name', title: doc.path }, doc.name),
                                ),
                            unreadDocs.length > 12
                              ? h('div', { className: 'sk-desc' }, `…另有 ${unreadDocs.length - 12} 个`)
                              : null,
                          )
                        }),
                      )
                    : null,
                )
              }),
            )
          : null,

        data?.byPreset?.length
          ? h(
              'div',
              { className: 'sk-block' },
              h('div', { className: 'sk-block-title' }, t('byPreset.title')),
              data.byPreset.map((row) => {
                const idle = (row.allSessions || 0) === 0
                const label = row.name && row.name !== row.preset ? row.name : row.preset
                return h(
                  'div',
                  { key: row.preset, className: 'sk-prow' + (row.loads + row.files + row.scripts === 0 ? ' silent' : ''), title: row.preset },
                  h('span', { className: 'sk-pname' }, label),
                  h(
                    'span',
                    { className: 'sk-pnum' },
                    idle
                      ? t('preset.never')
                      : `${row.sessions}/${row.allSessions} ${t('unit.sessions')} · ${t('unit.hits')} ${row.loads + row.files + row.scripts}`,
                  ),
                )
              }),
            )
          : null,

        data?.byProject?.length
          ? h(
              'div',
              { className: 'sk-block' },
              h('div', { className: 'sk-block-title' }, t('byProject.title')),
              data.byProject.slice(0, 8).map((row) =>
                h(
                  'div',
                  { key: row.cwd, className: 'sk-prow', title: row.cwd },
                  h('span', { className: 'sk-pname' }, row.label),
                  h('span', { className: 'sk-pnum' }, `${row.sessions}/${row.allSessions} ${t('unit.sessions')} · ${t('unit.hits')} ${row.loads + row.files + row.scripts}`),
                ),
              ),
              data.byProjectSilent > 0
                ? h('div', { className: 'sk-block-title' }, t('byProject.others').replace('{n}', String(data.byProjectSilent)))
                : null,
            )
          : null,

        h('div', { className: 'sk-foot' }, t('note')),
      )
    }

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }))

      try {
        ctx.effect(() =>
          ctx.sidebarRightTabs.register({
            id: ID,
            kind: KIND,
            priority: 'extension',
            title: () => t('tab.title'),
            guide: [
              {
                id: 'skills',
                order: 42,
                title: () => t('guide.title'),
                description: () => t('guide.description'),
                icon: (props) => h(SkillIcon, { size: props?.size ?? 20 }),
              },
            ],
          }),
        )
        ctx.effect(() =>
          ctx.slots.inject('sidebar.right.pane.tab', () =>
            ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID, locale: NS }, SkillsPanel),
          ),
        )
      } catch (error) {
        console.warn('[skills] 注册右侧栏标签失败', error)
      }

      function HeaderButton() {
        const label = t('header.label')
        return h(
          'button',
          {
            type: 'button',
            className: 'sk-icon-btn',
            title: label,
            'aria-label': label,
            onClick: () => {
              try {
                ctx.sidebarRight.openTab(KIND)
              } catch (error) {
                console.warn('[skills] 打开技能面板失败', error)
              }
            },
          },
          h('style', null, CSS),
          h(SkillIcon, { size: 16 }),
        )
      }
      try {
        ctx.effect(() =>
          ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register(
              { name: 'conversation.session.header.utilities', id: 'skills', order: 22, locale: NS },
              HeaderButton,
            ),
          ),
        )
      } catch (error) {
        console.warn('[skills] 注册标题栏按钮失败', error)
      }
    }

    return {
      inject: ['slots', 'locale', 'sidebarRightTabs', 'sidebarRight'],
      apply,
    }
  },
})
