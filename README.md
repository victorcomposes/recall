# Recall

A static site that pairs an animated step-through lesson with spaced-repetition recall cards. Watch a lesson, answer cards from memory, and cards return on an SM-2 schedule. A failed card opens the lesson at the step that shows the answer.

No framework, no bundler, no npm dependency. Node 18 or newer runs the build script and the test.

## Add a concept

1. Create `concepts/<id>.json`. The file name equals `id`.
2. Fields: `id`, `track` (`swe`, `security` or `devops`), `title`, `why`, optional `sources` (URLs), `lesson`, `cards`.
3. `lesson` is an animated-diagram JSON document. See `~/.claude/skills/animated-diagram/SKILL.md`.
4. Each card is `{ "id", "q", "a", "step" }`. `step` is a 1-based index into `lesson.steps`.
5. Run `node build.mjs`. It rejects a missing field, a duplicate card id, an unknown track and a step out of range.

## Build and test

```
node test.mjs     # scheduler and validator self-check
node build.mjs    # validate, build lessons, write docs/concepts.json
```

The build calls the animated-diagram engine at `~/.claude/skills/animated-diagram/build.mjs`. Set `ANIMATED_DIAGRAM_BUILD` to use another path.

Serve `docs/` with any static server to try it. GitHub Pages serves the same folder. All URLs are relative.

## Generated files

Do not edit these by hand. `node build.mjs` rewrites them.

- `docs/concepts.json`
- `docs/lessons/<id>.html`

## Progress

Card state lives in one `localStorage` key in one browser. Use Export and Import in the footer to move it.
