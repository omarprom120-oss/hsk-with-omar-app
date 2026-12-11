# Practice player notes

Notes for anyone touching `video-practice.js`. Read this before adding a line that names
the practised character.

## Two different words in one lesson config

A lesson config carries two characters, and they are not interchangeable:

- `word` / `pinyin` — the **mic word**, the one the learner says out loud at the first stop.
- `typeWord` / `typePinyin` — the **writing/typing character**, the one the video actually
  writes on screen and the one the learner types or draws at the second stop.

They differ in most lessons. Lesson 6, for example, has `word: 今天` and `typeWord: 月`;
lesson 1 has `word: 你好` and `typeWord: 您`. A line in the writing or typing stop that
prints `cfg.word` therefore tells the learner to write a character the lesson never taught.

## Every `cfg.word` in the player (audited 2026-12-11)

| Line | What it does | Feeds | Verdict |
| --- | --- | --- | --- |
| 11 | `HW` / `HWPY` defaults when the panel is created | mic stop heading `دورك: <word> <pinyin>` | correct, mic word |
| 45 | rebuilds that same heading after the config loads | mic stop heading | correct, mic word |
| 121 | `HSK.feedback(cfg.word, res)` | pronunciation feedback text for the mic recording | correct, mic word |
| 163 | list of characters handed to HanziWriter | drawing surface target | correct, already `typeWord \|\| word` |
| 178 | drawing completion line | "رسمت … صح. كمّل الدرس." | **was the bug**, now `typeWord \|\| word` |
| 188 | typing check comparison | accepts or rejects the typed character | correct, already `typeWord \|\| word` |
| 189 | typing refusal message | "اكتب … زي ما هي في الكارت." | correct, already `typeWord \|\| word` |

The mic stop uses `cfg.word`. Everything in the writing/typing stop uses
`cfg.typeWord || cfg.word`, with `cfg.typePinyin || cfg.pinyin` for the pinyin beside it.
No other file uses `cfg.word`; the headings at lines 13 and 24 feed the typing heading only.

When adding a line to the writing stop, grep the file for `cfg.word` afterwards and check
each hit against this table.

## Related invariants that cost a lesson when they are missed

- **The practice config path is derived, not chosen.** `api/video.js` builds it from the
  object key: `hsk2/1/hsk2-1-lesson-06-v3.mp4` → `/practice/hsk2-1-06-v3.json`. A config
  published under any other name is never fetched and the lesson plays with no stops.
- **The row's `bytes` and `seconds` are patched to the render before a preview window
  opens**, so the list and the player agree with the file that is actually served.
- **`hsk_videos` is unique on `object_key` and on `(c, n, ord)`.** A swap moves the old row
  to a retired ord and unpublishes it before the new row takes the live ord.
- **The player is built before the config fetch resolves**, so any value baked in at panel
  creation is wrong for the next lesson; rebuild headings in the config handler.
