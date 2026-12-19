# Skill board · Design and implementation

English | [中文](DESIGN.zh.md)

> Engineering doc; it changes with the code. Introduction and usage are in [`../README.md`](../README.md).
> Version v0.1.0 (first public release; corresponds to internal v1.3.0) · doc updated 2026-12-20

---

## 1. Where the data comes from

| Data | Source | Notes |
|:--|:--|:--|
| Skill list | Two roots on disk | `~/智能体/技能` + `~/.dsh/skills`; only `SKILL.md` counts |
| Description | frontmatter | `name` / `description`; filled in from the registry where possible |
| Path aliases | `~/智能体/挂载/*` | Symlink view; used only to recognize mount paths in logs, never listed as rows |
| Usage records | `~/.dsh/sessions/*/session-*/session.v4.jsonl.zstd` | `tool/call` events; the `session` header gives `cwd` and `agentPreset` |
| Created / modified time | Skill file `birthtime` / `mtime` | Used to tell "what was added" |
| Mode list | `agentPresets.list()` ∪ presets seen in logs | **Presets in the registry with 0 sessions are listed too**, otherwise "built but never ran" and "does not exist" look the same |
| Documentation coverage | Scan `技能/<领域>/{方法体系,模板,文档}\**` | Counts, per domain, which docs were **never read** — answering "is the methodology just decoration?"; reading source material does not count as reading the skill itself |

**Mode-table ordering**: DSH built-in modes come first (fixed `standard → ptc → cordis`), self-created mode directories `~/智能体/Mode/*` follow in directory-creation order, and `（默认）` (default; early sessions with no agentPreset) comes last. **Not ordered by usage** — that would misread "used less" as "less important".

## 2. Three kinds of signals

Counted separately; mixing them leads to wrong conclusions:

| Signal | How it's detected | Strength |
|:--|:--|:--|
| **Load** | The `skill` tool was called and the skill body was actually read into context | Strongest |
| **File read** | Touched the skill directory with `read` / `grep`, etc. | Weak (reading a skill file with read / grep also counts as "in use") |
| **Script run** | Ran a script inside the skill directory with `bash` | Closest to "actually doing the work" |

Tidying up skills inside `~/智能体` is labeled **skill maintenance**, not project usage.

## 3. Ledger and performance

- The ledger lives at `~/.dsh/cache/dsh-skills/台账.json`; it can be deleted and rebuilds automatically; it is never written to the source roots.
- The first full scan takes about 10–13 seconds (544 sessions); afterwards it is incremental by `(size, mtime)`.
- If the registry, logs or paths fail, the board simply degrades to empty data; sessions are unaffected.

## 4. Self-check coverage

`node 自检/check.mjs`, 30 checks: skill scanning (domain entries / procedures), detection of the three signals, bundled-DSH exclusion, project and mode grouping, registered presets with 0 sessions listed, documentation coverage (read / never read / reading a doc does not count as reading a skill), bad-log degradation, ledger incrementality.

## 5. Directory structure

```text
技能看板/
├── index.js            # Host: scans skills, parses logs, ledger, skill_board tool, /skills/data
├── client.js           # Client: right-sidebar skill board
├── cordis.patch.yml    # plugin entry
├── 自检/check.mjs      # 30 checks
├── docs/DESIGN.md      # this document
├── locale/ · icon.svg
└── README.md
```

## 6. Change log

- 2026-11-28: split out of README.md; added the data-source table, the three-signal definitions, the ledger and self-check coverage.
- 2026-11-28: v1.3 adds documentation coverage.
