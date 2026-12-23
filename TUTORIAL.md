# Your first Claude Code plugin

A plugin is a folder that adds things to Claude Code. You can keep it for yourself or share it, and it works in the terminal and in the VS Code extension.

This tutorial uses a tiny plugin that is already in this repo: [examples/hello-plugin](examples/hello-plugin). It does two things:

- adds a command, `/hello-plugin:explain`, that explains an idea and asks you a question about it
- shows how long Claude worked each time it finishes

## The four files

```
hello-plugin/
├── .claude-plugin/
│   └── plugin.json          name and version
├── skills/
│   └── explain/
│       └── SKILL.md         a command, written in plain English
└── hooks/
    ├── hooks.json           says which code file to load
    └── register.ts          code that runs when something happens
```

Only `plugin.json` goes inside `.claude-plugin/`. Putting `skills/` or `hooks/` in there is an easy mistake, and they won't load.

### 1. plugin.json: the name

```json
{
  "name": "hello-plugin",
  "version": "0.1.0",
  "description": "One skill and one hook, to learn from."
}
```

### 2. SKILL.md: a command

A **skill** is a set of instructions for Claude. There is no code in it.

```markdown
---
description: Explain an idea simply, then ask one question about it
argument-hint: "[idea]"
---

Explain this idea to a PhD student in at most 100 words: $ARGUMENTS

Use one small example with numbers. Then ask one question that checks they understood, and wait for the answer.
```

- The command name is the plugin name plus the folder name: `/hello-plugin:explain`.
- `$ARGUMENTS` is whatever you type after the command.
- Claude reads the `description` to decide when to use the skill without being asked.

**Many useful plugins are only this.** Start with a skill, and add code only when you need it.

### 3. hooks: code that runs by itself

A **hook** is code that runs when something happens, such as Claude finishing an answer. `hooks.json` names the code file:

```json
{ "modules": ["./register.ts"] }
```

And `register.ts` holds the hook:

```ts
import type { Register } from 'claude-code'

export const register: Register = on => {
  // Runs every time Claude finishes answering.
  on('turn.complete', async ($, e, next) => {
    const result = await next(e) // let Claude Code do its normal work first
    const seconds = Math.round(e.durationMs / 1000)
    await $.ui.toast(`Claude worked for ${seconds} s`)
    return result
  })
}
```

Every hook gets the same three things:

| Name | What it is |
|---|---|
| `$` | What you can do: show a message, open a panel, ask a model, read a file |
| `e` | What just happened. Here, how long the answer took |
| `next` | Carries on with what Claude Code would normally do |

Other events you can use include `prompt.submit` (you sent a message), `tool.call` (Claude is about to edit a file or run a command) and `ui.render` (something is being drawn, which is how you add a panel).

## Try it

**In a terminal**, from this repo's folder:

```bash
claude --plugin-dir examples/hello-plugin
```

This loads the plugin for that session only. If the terminal says `command not found: claude`, install it first with `curl -fsSL https://claude.ai/install.sh | bash`.

**In the VS Code extension:**

1. Type `/plugins` in the prompt box.
2. In the **Marketplaces** tab, add the full path of this repo's `examples` folder.
3. In the **Plugins** tab, find `hello-plugin` and click **Install**.

Then type `/hello-plugin:explain mean squared error`. When Claude finishes, look for "Claude worked for 5 s".

## Change something

1. In `SKILL.md`, change "at most 100 words" to "exactly one sentence".
2. In the terminal session, type `/reload-plugins`.
3. Run the command again.

When something doesn't work, ask Claude Code to check the folder. It reports mistakes in the files and in the code:

```bash
claude plugin validate examples/hello-plugin
```

## Share it

People install plugins from a **marketplace**, which is a file listing one or more plugins. This is [the one for the example](examples/.claude-plugin/marketplace.json), shortened:

```json
{
  "name": "tutorial",
  "owner": { "name": "Pablo Perez" },
  "plugins": [{ "name": "hello-plugin", "source": "./hello-plugin" }]
}
```

1. Put `.claude-plugin/marketplace.json` at the top of your repo.
2. Push the repo to GitHub.
3. Others install it with `claude plugin install <plugin> --marketplace <you>/<repo>`.

Before you share a plugin, remember that its hooks run on other people's computers. Say in the README what it reads, runs and sends.

## Then read the main plugin

[Knowledge Dam](README.md), the main plugin in this repo, is made of the same parts. Read it in this order:

| File | What it shows you |
|---|---|
| [skills/review/SKILL.md](skills/review/SKILL.md) | A longer skill |
| [hooks/sizing.ts](hooks/sizing.ts) | Ordinary code with the plugin's rules, no Claude Code in it |
| [hooks/register.tsx](hooks/register.tsx) | All the hooks, the `/dam` command and the panel |
| [hooks/making.ts](hooks/making.ts) | Asking a model for an estimate and an exercise |
| [hooks/walker.tsx](hooks/walker.tsx) | A small animation in the terminal |
| [tests/flow.test.tsx](tests/flow.test.tsx) | Testing a plugin without using Claude: `claude plugin test .` |

The easiest way to build your own is to describe it to Claude Code and ask for a plugin. The official guide is at [code.claude.com/docs/en/plugins](https://code.claude.com/docs/en/plugins).
