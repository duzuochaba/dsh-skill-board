# Skill board · dsh-skill-board

English | [中文](README.zh.md)

> DeepSeek Harness (DSH) plugin · 0.1.0 open-source release (based on internal v1.3.0)

Answer one question: **are the skills you maintain actually being used?**

It scans installed skills and DSH session logs, counts for each skill how it is **loaded / read / executed** in which projects and modes, and shows it on a single-screen board.

**What it saves you:** shows at a glance which skills are unused and which docs were never read — less dead documentation and fewer rebuilt wheels.

![Skill board with six fictional demo skills: totals, load / read / script counts.](docs/screenshot.jpg)

> Screenshot: real DSH UI with fictional demo data; no real account or project is shown.


## What it tells you

- Which skills you have, their descriptions, when they were added;
- In which projects and modes each skill was **loaded / read / executed**;
- Which skills are in use, which have gone quiet, which never appeared;
- Documentation coverage: which docs have never been read.

**Two default skill roots** (configurable):

- `~/智能体/技能` — domain entries (`<domain>/SKILL.md`) and procedures (`<domain>/工序/<name>/SKILL.md`)
- `~/.dsh/skills` — local skills (`<name>/SKILL.md`)

The `~/智能体/...` paths are the author's layout; change `skillRoots` / `aliasRoots` / `modeRoot` / `sharedRoot` in `cordis.patch.yml` for your own layout — keeping only `~/.dsh/skills` also works.

DSH bundled skills (`source: bundled`) and preset layers are not shown; they are counted only as "excluded" in the logs.

## How to use

- Right sidebar "技能" tab, or the "技能看板" button in the session header;
- Or ask the model "技能用起来了吗" — the `skill_board` tool (`period` = `7d` / `30d` / `all`, default `all`; `top` default 60, max 200).

Top of the panel: four numbers — skills / in use / no signal / hits. Below: the skill list (all / in use / no signal; each row has status, level tag, description and three counts; expand for projects and modes), then documentation coverage, by mode, by project.


## Install

```sh
dsh plugin --profile desktop add github:duzuochaba/dsh-skill-board
```

Requires DSH `^0.3.0-rc.4`; zero npm dependencies.

## Cost and boundaries

- **0 characters injected per step** (no prompt section); registers **one tool**, `skill_board`.
- One read-only route `GET /skills/data` (skill names, descriptions, paths, project/mode labels and counts only).
- Logs and skill files are **read-only**; the ledger is `~/.dsh/cache/dsh-skills/台账.json` (safe to delete, rebuilds automatically).
- The first full scan depends on session volume; afterwards incremental by `(size, mtime)`.
- Roots, log dir and time zone are configured in `cordis.patch.yml`: `skillRoots` / `aliasRoots` / `sharedRoot` / `sessionsRoot` / `timeZone`.
- **No signal ≠ useless**: the model may act from memory, or a skill's trigger may not fire; the board shows signals, not causation.
- **File reads are a weak signal**, and "used once" is not "used well".

## Self-check

```bash
node 自检/check.mjs
```

30 checks: skill scanning, three signal types, bundled exclusion, project and mode grouping, registered presets with zero sessions, documentation coverage, bad-log degradation, ledger incrementality.

## Docs

- Design, data sources and signal definitions: [`docs/DESIGN.md`](docs/DESIGN.md) (Chinese)

## License

[MIT](LICENSE)
