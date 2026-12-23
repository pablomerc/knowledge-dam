---
description: Summarise the Knowledge Dam exercise log before a supervisor meeting. Use when the user asks what they have missed, what to revise, or what to bring to their supervisor.
argument-hint: "[period, for example: last 2 weeks]"
---

Summarise the student's exercises from `.knowledge-dam/log.md` in the project folder.

Period to cover: $ARGUMENTS
If no period is given, cover the last 14 days. If there are no entries in that period, say so and cover the whole log.

If the file does not exist, say that no exercises have been answered in this project yet, and that `/dam now` gives one. Then stop.

How to read the log:

- Each `##` heading is one exercise, with its date and title.
- `Result` is one of: Solid, Partly there, Missed, Not settled by Claude's work.
- `Needed an explanation first` means the student asked for the idea to be explained.
- A `###` heading adds to an earlier exercise with the same title: a comparison with Claude's work, or a question the student asked. The latest result counts.
- `You asked` marks questions the student asked about the exercise. They show what was still unclear.
- An exercise that came back and was then Solid is fixed. Leave it out of the lists below.

Write to the student as "you". Use these headings, and leave out any that would be empty:

1. **Bring to your supervisor**: the open questions that matter most for the research, at most 3.
2. **Can't explain yet**: concepts that were missed or needed an explanation. Give the correct idea in one sentence each.
3. **Choices to justify**: design decisions where the reasoning was weak, and what is missing from it.
4. **Predictions that were off**: what you expected and what happened.
5. **Code to practise**: the functions or patterns that were missed.

End with one line: how many exercises were answered, and how many were Solid.

Use only what the log says. Do not invent results, and do not praise. Do not change the log.
