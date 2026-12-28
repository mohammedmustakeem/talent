# Knowledge files (Master RAG)

`demo-rag/` holds **demo content**. It has every record type and count that FRS FR-07 names, but TalentOS has not approved it. Never present it to the client as their method.

## Replace it with the client's Master RAG
1. Make a new folder, for example `knowledge/master-rag/`, and put the client's files in it as CSV. From Excel: File > Save As > CSV UTF-8, one file per sheet.
2. Add `manifest.json` like the one in `demo-rag/`: a new `release_id` and the client's record counts.
3. If file or column names differ, copy `mapping.json` into the folder and change the names there. Example: `"competency": { "Competency Name": "title" }`. No code changes.
4. Check it: `npm run knowledge -- knowledge/master-rag`. Every problem is listed by record ID. Nothing is active yet.
5. When there are 0 problems and TalentOS approves: run it again with `--activate`.

Old approved results do not change. New assessments use the new file. To go back: Admin > Knowledge > Roll back.

## Columns
| File | Columns |
|---|---|
| `competencies.csv` | id, pillar, title, shows, against |
| `anchors.csv` | id, competency_id, level, shows, against |
| `functional_skills.csv` | id, function, title |
| `nudges.csv` | id, competency_id, question |
| `development.csv` | id, competency_id, level, exposure, immersion, stretch, proof |
| `potential.csv` | id, dimension, title |
| `patterns.csv` | id, title, signals, counter_signals, explanation. Signals look like `O02.shows;E07.against` |
| `rules.csv` | id, title, source |
| `config.csv` | setting, value |

`shows` = behaviour that supports the competency. `against` = behaviour that goes against it.

## What the MVP uses
Used in every assessment: competencies, anchors, nudges, development, patterns, config. Stored and checked, but not used yet: functional skills, potential behaviours and the text of the rules. The rules themselves run in `lib/ai/rules.ts`; if the client's ENG rules differ, that file must change.
