# Agent skills installed for this project

The project uses the open Agent Skills format through [skills.sh](https://www.skills.sh/docs) and the
[Vercel Skills CLI](https://github.com/vercel-labs/skills). Installs are project-scoped, copied into
`.agents/skills/`, pinned in `skills-lock.json`, and made with telemetry disabled.

## Browser extension skills

Source: [quangpl/browser-extension-skills](https://github.com/quangpl/browser-extension-skills) (MIT).

- `extension-create` — Manifest V3 project scaffolding choices
- `extension-dev` — Chrome APIs, content scripts, popup, and debugging
- `extension-manifest` — manifest and permission validation
- `extension-analyze` — security and Web Store compliance review
- `extension-test` — unit/integration and browser testing guidance
- `extension-ui` — accessible popup/options UI
- `extension-assets` — icons and store assets
- `extension-review` — pre-submission review
- `extension-publish` — Chrome Web Store preparation

## General UI and writing skills

Source: [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills).

- `web-design-guidelines`
- `writing-guidelines`

## Restore or inspect

```sh
npx skills list
npx skills install --frozen-lockfile
```

The installed skill files are reference material, not executable extension code. Review their source
and local changes before using them in another agent. Reddit and GitHub projects listed in
`docs/research.md` were used as product/design references; no Reddit content is installed as a skill.
