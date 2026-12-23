# Plan: a Claude Code plugin that keeps PhD students thinking

Status, 23 December 2026: steps 1 to 6 are built. Step 7, the trial with other students, is next. [README.md](README.md) describes the plugin as it is now.

## The idea

When you give Claude a longer task, the plugin uses the wait to give you a short exercise about that same task.

1. **Think.** You get an exercise that fits what you asked for and how long it will take.
2. **Compare.** When Claude finishes, you see your answer next to the real code, choice or result.
3. **Go deeper.** You get a short explanation or a follow-up question on whatever you missed.

There are two modes: **Research** (a mix of exercises about your own work) and **Code learning** (Python, PyTorch, JAX and ML concepts, separate from your task). It is for your own use first, and built so other people can install it.

### Example

> **You ask Claude:** "Write the code to evaluate my regression model."
>
> **If the wait is about 3 min (code practice):** Write MSE in one line of NumPy, without using scikit-learn.
>
> **If the wait is about 10 min (concept):** How is MSE calculated, and why are the errors squared? Your data has a few extreme values: would you still report MSE, or MAE?
>
> **When Claude finishes:** You see your answer next to the line Claude wrote, `np.mean((y_true - y_pred) ** 2)`, and a short note on anything you missed.

## Why this version

### What already exists

I read the project pages of the closest plugins. I haven't installed or tested them.

| Type | Examples | What they leave open |
|---|---|---|
| Quiz about your code while you wait | [quizwhile](https://github.com/ediprodan/quizwhile), [code-arcade](https://github.com/JJHaynes/code-arcade) | Questions are about code, not research decisions, and don't scale with the length of the wait |
| Lessons and quizzes on what Claude built | [Learning Companion](https://github.com/Komeyl94/claude-learning-companion), [Claude Learning Mode](https://github.com/Tykok/learning-with-claude) | Aimed at software skills |
| Mock thesis defence | [PanelReady](https://github.com/Jzrmanzano/panelready) | Works from a written thesis, not your daily work |
| Predict, then check an experiment | [mad-science](https://github.com/samuhs/mad-science), [scientific-method](https://github.com/88plug/scientific-method), [agentic-experiments](https://github.com/KadenMc/agentic-experiments) | They make the *AI* work scientifically. They don't train the student |

They are all small: between 0 and 6 GitHub stars each.

**What I didn't find anywhere:** exercises chosen by both the kind of task and the expected wait, checked against the real work, and collected into a record of what you couldn't yet explain. That combination is our angle.

Concept questions and code practice do exist elsewhere on their own. Ours have to be better by being about research decisions and your actual task. My search wasn't exhaustive, so "I found none" is as far as I'd go.

### Options I compared

| Option | New? | Useful to a PhD student? | Decision |
|---|---|---|---|
| Quiz on your code while waiting | No | Somewhat | Don't build on its own |
| Python, PyTorch, JAX and ML exercises | Partly | Yes, to keep coding skills | Use for short waits, and as its own mode |
| Only predicting experiment results | I found none | Only when you're running an experiment | Use as one exercise type |
| Exercise matched to the task and the wait | I found none | Yes: it covers everyday work and what supervisors ask | **Main mode** |

### Evidence

- In [a trial with 52 mostly junior developers](https://www.anthropic.com/research/AI-assistance-coding-skills), the group using AI scored 17% lower on understanding. Those who asked conceptual questions tended to do better. Anthropic, which makes Claude, ran the study.
- [Guessing before seeing the answer](https://link.springer.com/article/10.3758/s13421-021-01218-6) can help you remember it, even when the guess is wrong.
- I found no data on which tool PhD students would want. That part is my judgement, so we should test it with 3 to 5 students before promoting it.

## How it works

### The wait decides how big the exercise is

| Expected wait | Research mode | Code learning mode |
|---|---|---|
| Under 1 min | Nothing | Nothing |
| 1 to 5 min | Small code practice: write or fix a few lines related to the task | A puzzle, or a quick concept question |
| 5 to 20 min | One question that fits the task (see below) | Write a small function |
| 20 to 30 min | A question with follow-ups, or a key step worked out by hand | Write a component, such as attention in PyTorch or a training step in JAX |
| Over 30 min | Mini defence: 3 or 4 questions across the whole task | Build a tiny model and explain it, or rewrite one from PyTorch to JAX |

The short code practice is there to keep your coding skills over the long term. Anything you miss comes back in a later short wait.

### The task decides what kind of question it is

This applies to Research mode, for waits over 5 minutes.

| You asked Claude to... | Exercise | Example |
|---|---|---|
| Write analysis code | **Concept** | How is MSE calculated, and why square the errors? |
| Build or implement something | **Design decision** | Would you drop rows with missing values or fill them in? Why, for this data? |
| Run an experiment | **Prediction** | Which version will win, and by how much? |
| Fix a bug | **Diagnosis** | The loss becomes NaN after 200 steps. What would you check first? |
| Do something routine | **Code practice** | Rewrite this loop from your project without a loop |

**Every question has an "Explain it to me" button.** If you don't know the topic, you get a short explanation using your own task, then one quick question to check it made sense.

### Code learning mode

You choose the topics, and it rotates between them. The exercises don't depend on what you asked Claude to do.

| Topic | Format | Example |
|---|---|---|
| **Python** | Puzzle | `def f(x, seen=[]): seen.append(x); return seen`. You call `f(1)`, then `f(2)`. What does the second call return? |
| **PyTorch** | Puzzle | `a` has shape `(32, 1)` and `b` has shape `(32,)`. What shape is `a - b`, and why is that a problem in a loss? |
| **JAX** | Small function | Use `vmap` and `grad` to get one gradient per example instead of the average |
| **ML research concepts** | Concept | Why does attention divide the scores by the square root of the key size? |

- **Any topic can use any format:** puzzle, small function or concept.
- **They come from a library**, so they open at once. Letting Claude write new ones is an option, off by default.
- **You can run your code in the panel.** It uses Python on your computer and shows syntax errors, other errors, and which checks pass.
- **`/dam setup` gets PyTorch and JAX** in a conda environment of their own. Without them Run can't work for those exercises, but you still get feedback from Claude, who reads the code.
- **Anything you miss comes back later**, as in Research mode.

### Rules

- **It never holds Claude up.** The estimate runs alongside the task.
- **After you answer, you can keep going:** ask Claude more about it, or do a quick coding exercise, while the task runs.
- **You can always skip**, or turn it off for the session.
- **It says when it doesn't know.** If Claude's work doesn't answer the question, it tells you instead of inventing an answer.
- **Design questions can have several good answers.** It compares your reasoning with Claude's choice, and doesn't assume Claude is right.
- **Late answers are marked.** If the result was already on screen when you answered, the log says so.

### Estimating the time

A small, fast model (Haiku) reads your request and estimates the time. In a quick test it took 2 to 3 seconds and gave these estimates. I didn't run the tasks to check them.

| Request | Estimate |
|---|---|
| Rename a variable | 45 seconds |
| Train a small model and plot the results | 7 minutes |
| Reproduce a paper's results table | 3 hours |

The plugin will record how long tasks really take and use that to correct later estimates.

### The log

Each exercise saves your answer, the real outcome and the gap. A review command then lists:

- concepts you needed explained
- design choices you couldn't justify
- predictions you got wrong
- code practice to repeat
- questions to bring to your next supervisor meeting

It is saved in your project folder, because a plugin's own data folder is deleted by default when it's uninstalled. It would be kept out of git unless you choose otherwise.

### Privacy and cost

- The log stays on your computer.
- To write questions, the plugin sends your request and relevant parts of your work to Claude through your own account.
- Each request uses a little of your Claude usage for the estimate, and each exercise uses a bit more. A stronger model than Haiku would write the research questions, and you could change that in the settings.

## What I'll build

```
plugin_experiment/
├── PLAN.md               this plan
├── TUTORIAL.md           plugin basics, for a first-timer
├── README.md             what it does and how to install it
├── LICENSE
├── .claude-plugin/
│   ├── plugin.json       name, version, settings
│   └── marketplace.json  lets other people install it
├── hooks/                estimate, exercise choice, side panel, comparison
├── library/              the ready-made coding exercises
├── environment.yml       the Python they run in
├── python/               runs your code in the panel
├── skills/               the review command
├── examples/             a tiny plugin for the tutorial
└── tests/
```

**Tutorial contents:** what a plugin is, the folder layout, skills (commands), hooks (code that runs when something happens), side panels, testing on your own computer, and sharing. It uses a tiny plugin as the example. Both plugins work in the terminal and in the VS Code extension.

**Settings:** mode (Research or Code learning), code topics (Python, PyTorch, JAX, ML concepts), your research topic and level, and how the exercise appears.

## Steps

| Step | What you get | How we know it works |
|---|---|---|
| 1 | Repo and tutorial | You can follow it and load a tiny example plugin |
| 2 | Research mode for waits of 1 to 20 minutes: code practice, then questions matched to the task | You use it on a real analysis task in VS Code |
| 3 | Comparison and log, with missed items coming back later | Your answer and Claude's work appear side by side |
| 4 | Code learning mode | You finish one exercise in each of the four topics and get correct feedback |
| 5 | Exercises for waits over 20 minutes | You complete one mini defence |
| 6 | README, licence and install file | It installs cleanly from a fresh start |
| 7 | Trial with 3 to 5 PhD students, then publish on GitHub | They keep it switched on after a week |

Nothing is published without asking you first.

## Risks

| Risk | What we do about it |
|---|---|
| It gets annoying and people turn it off | Start with a small line, easy skipping and nothing under 1 minute |
| Questions are too generic or too easy | Ask for your topic and level once, and use the actual task and files |
| Estimates are wrong | Learn from real times. The exercise stays open if Claude finishes early |
| The feedback is wrong | Show the real result it's based on, and let you disagree |
| The panel misbehaves in VS Code | Automated tests cover it, and it works live in the terminal. It still needs a try by hand in the extension |
| Older Claude Code versions can't run it | State the minimum version in the plugin |

## Decisions for you

If you have no preference, I'll use the default.

| Question | Default |
|---|---|
| What is your research field? | General machine learning |
| Should the panel open by itself? | No: show a small "exercise ready" line first |
| Are the wait lengths and exercise types right? | As in the two tables above |
| What should it be called? | **Knowledge Dam**, with the command `/dam` and a pixel beaver as its mascot. The beaver is an original drawing, not based on MIT's Tim the Beaver |
| Which licence? | MIT, which lets anyone use and change it |
