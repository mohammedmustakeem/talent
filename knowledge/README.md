# Knowledge (Master RAG)
The Master RAG is confidential. It is NOT in this zip and must never go to GitHub.
Whoever loads it puts Master.json and Manifest.json in `knowledge/handover-d/` (ignored by git), or uploads both on the Admin screen.

- `npm run knowledge -- knowledge/handover-d` checks every row and loads it as "staged"
- `npm run knowledge -- knowledge/handover-d --activate` also makes it active

It is loaded into Supabase once. Everybody who uses the same Supabase project then works with it.
Only Master.json is imported. Cases.json, the guides and the expected answers never go into the app.

`npm run mvp-scope` writes `knowledge/handover-d/mvp.json`: only the records that the MVP uses. It is for reading and testing. The app always imports the full Master.json.
