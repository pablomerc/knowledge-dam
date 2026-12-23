# Knowledge Dam

<a href="https://youtu.be/VyiX-9lIZfY"><img src="assets/beaver-dam.png" alt="A pixel beaver on top of its dam, holding the next log, with the river held back behind it" width="520"></a>

▶ **[Watch the 1-minute video](https://youtu.be/VyiX-9lIZfY)**

**Build your knowledge dam.** Beavers build a dam log by log. You build your knowledge exercise by exercise, while Claude works.

Knowledge Dam is a Claude Code plugin for PhD students. While Claude works on your request, it gives you a short exercise about that same work, so you still understand it when Claude finishes.

> **You ask Claude:** "Write the code to evaluate my regression model."
>
> **While you wait:** How is MSE calculated, and why are the errors squared? Your data has a few extreme values: would you still report MSE, or MAE?
>
> **When Claude finishes:** you see how your answer compares with what Claude did, if its work bears on the question.

It works in the terminal and is built for the VS Code extension and the desktop app too. This is an early version: so far it has been tried live only in the terminal.

New to plugins? Start with the [tutorial](TUTORIAL.md).

## Install

You need Claude Code 2.1.357 or later.

Run this in a terminal:

```bash
claude plugin install knowledge-dam --marketplace pablomerc/knowledge-dam
```

This installs it for the terminal, the VS Code extension and the desktop app on that computer. Restart any open sessions.

You can also do it inside VS Code: type `/plugins`, add `pablomerc/knowledge-dam` in the **Marketplaces** tab, then install `knowledge-dam` in the **Plugins** tab.

To try it for one session without installing, download this repo and run `claude --plugin-dir /path/to/the/folder`.

### Python for the exercises

Type `/dam setup` once. It makes a conda environment called `knowledge-dam` with NumPy, PyTorch and JAX, and the plugin uses it from then on. It needs [conda](https://conda-forge.org/download/), a few GB of space and some minutes.

Without it, the plugin uses the Python it finds (3.8 or later) and starts with exercises that need no packages.

## What you get

A small, fast model estimates how long your request will take. The estimate decides the size of the exercise.

| Expected wait | Research mode | Code mode |
|---|---|---|
| Under 1 min | Nothing | Nothing |
| 1 to 5 min | A few lines of code related to your task | A puzzle or a quick concept |
| 5 to 20 min | One question that fits the task | A small function |
| 20 to 30 min | A question and a follow-up | A component, such as attention |
| Over 30 min | A mini defence with 4 questions | A tiny model and a follow-up question |

- **Research mode** matches the question to what you asked for: a concept for analysis code, a design decision when you build something, a prediction for an experiment, a diagnosis for a bug.
- **Code mode** rotates between ML research, PyTorch, JAX and Python, whatever Claude is doing.

Coding exercises come from a [library of 84](library), so they open at once. If you prefer new ones written for your topics, level and research field, type `/dam custom`. Research questions are always written for your task, and appear while they are being written.

A small beaver appears above the prompt when an exercise is ready. Open it, skip it or ignore it: Claude never waits for you.

In the panel you can:

- **Run** your Python code and see its output, syntax errors, other errors and which checks pass
- choose **Explain it to me** if you don't know the topic, then answer one quick question about it
- **Answer in a file** if you prefer your editor
- **Ask Claude** more about the exercise after you answer, or disagree with the feedback, while the main task keeps running
- start a **Quick coding exercise** and come back to your feedback later

What you miss comes back after 1, 3, 7, 14 and 30 days.

## Commands

| Command | What it does |
|---|---|
| `/dam` | Open the panel |
| `/dam now 5` | Get an exercise of about 5 minutes now |
| `/dam research` or `/dam code` | Switch mode for this session |
| `/dam library` or `/dam custom` | Coding exercises from the library, or written by Claude, for this session |
| `/dam setup` | Get Python with NumPy, PyTorch and JAX for the exercises |
| `/dam topic <text>` | Set the research topic for this project |
| `/dam off` or `/dam on` | Turn it off or on for this session |
| `/knowledge-dam:review` | Summarise your log before a supervisor meeting |

## Settings

Type `/plugin` in the terminal or `/plugins` in VS Code, choose Knowledge Dam, then **Configure options**.

| Setting | Default |
|---|---|
| Mode | research |
| Research topic | empty |
| Level: starting out, comfortable or advanced | comfortable |
| Code learning topics | ML research, PyTorch, JAX, Python |
| Let Claude write the coding exercises | off |
| Animated beaver | on |
| Open the panel by itself | off |
| Python to run exercises with | the `knowledge-dam` environment, else the project's own, else `python3` |
| Model for questions and feedback | sonnet |

## Privacy, cost and safety

- **Your answers stay in your project**, in `.knowledge-dam/log.md`. The folder is kept out of git. Your scores for repeat questions and past wait times are kept in Claude Code's own settings folder.
- **It sends text to Claude through your own account**: your request, part of the recent conversation, your answers, and what Claude wrote or ran for that request. Nothing goes anywhere else.
- **It uses some of your Claude usage**: one small request to Haiku for each message you send, then a few requests to Sonnet for each exercise. Opening a library exercise uses none; its feedback does.
- **Your code runs on your computer**, with your permissions and a limit of 60 seconds, and only when you press Run or Enter. There is no sandbox, so treat it like running a script yourself.
- **The feedback can be wrong.** When it compares your answer with Claude's work, it shows the passage it used.

## Develop

```bash
claude plugin validate .
claude plugin test .
python3 -m unittest discover tests
```

The last command runs every solution in the library against its checks. Use the `knowledge-dam` environment for it, or the PyTorch and JAX ones are skipped.

**To add an exercise**, copy one in [library/](library), change it, and run that command.

[PLAN.md](PLAN.md) explains why it works this way.

## Licence

[MIT](LICENSE)
