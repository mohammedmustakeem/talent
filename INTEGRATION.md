# How to connect the AI part

The AI part uses the same function names and data shapes as the demo API, so **no screen changes**.

## 1. Copy these into the Next.js project
| Copy | What it is |
|---|---|
| `lib/ai/` | AI, rules, knowledge import |
| `lib/server/` | Login check and database access, for your APIs too |
| `lib/types.ts` | Replaces yours. Only additions, nothing was removed |
| `lib/api-ai.ts` | All AI functions for the screens |
| `components/unread-note.tsx`, `company-rules.tsx`, `report-view.tsx`, `knowledge-upload.tsx`, `new-role-form.tsx` | Ready parts for the screens. See section 5 |
| `app/company-rules/`, `app/employees/[id]/report/` | Two ready pages |
| `app/api/v1/` | The AI APIs and the login APIs (`auth/`). Do not delete APIs you made yourself |
| `.env.example` | Names of the keys |
| `scripts/`, `knowledge/`, `db/` | Demo data, a note about the knowledge file, database files |

Delete these old files if you have them: `lib/ai/knowledge-files.ts`, `knowledge/demo-rag/`, `knowledge/mapping.json`, `knowledge/manifest.json`, `knowledge/placeholder.json`.
Add this line to `.gitignore`: `knowledge/handover-*/`

Do not copy `package.json`. Instead run:
```
npm install @supabase/supabase-js @supabase/ssr
npm install -D tsx
```
and add these to `"scripts"` in your own `package.json`:
```
"seed": "tsx --env-file=.env.local scripts/seed.ts",
"knowledge": "tsx --env-file=.env.local scripts/import-knowledge.ts"
```

## 2. Supabase: when and how
Supabase is our real database and login. You need it from **step 10**. Steps 1 to 9 run on demo data without it.

| Step | What Supabase is used for | Which value |
|---|---|---|
| 10 | Real login | URL + publishable key |
| 11 | Demo data. **Shreyansh runs this, not you** | URL + secret key |
| 12 to 16 | Your APIs read and save data | URL + publishable key, through `lib/server/` |
| 17 | The AI part saves evidence and results | URL + secret key, already built in |
| 20 | Live app: the same values go into the hosting settings | All three |

### a. Put the keys in
Get the 3 values from Shreyansh in private. Create `.env.local` in the project root, next to `package.json`:
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...
```
- Save, then **stop and restart** `npm run dev`. It reads this file only at the start.
- `.gitignore` must contain `.env*`. Never push this file.
- `SUPABASE_SECRET_KEY` is for the server only. Never use it in a screen, and never put `NEXT_PUBLIC_` in front of it.
- No AI key is needed on your computer.

### b. Tables and demo data are already there
Do **not** run `db/schema.sql`, `db/002_ai.sql`, `db/003_master_rag.sql`, `npm run knowledge` or `npm run seed`. They were run on our database. `seed` deletes and reloads all demo data, so ask Shreyansh first.

### c. Connect the login (step 10)
The login APIs are ready in `app/api/v1/auth/`. If you already wrote your own and it works, keep yours. In `lib/api.ts`:
```ts
import type { User } from "./types";

const auth = {
  login: (email: string, password: string) => http<User>("POST", "/auth/login", { email, password }),
  logout: () => http<null>("POST", "/auth/logout"),
  getSession: () => http<User | null>("GET", "/auth/session"),
};
export const api = { ...mock, ...auth };
```
Check: log in as `employee@demo.test` with `demo1234`. In the Network tab you see `/api/v1/auth/login` with status 200.

**This is normal during steps 10 to 16:** after the real login, functions that still use demo data say "Please log in", because the demo part does not know the real login. Each screen works again when its functions are real. To work on a demo screen meanwhile, remove `...auth` for that time.

## 3. Your own APIs: use the same helper
```ts
import { body, handle } from "@/lib/server/http";
export const GET = () => handle(async ({ db }) => {
  const { data, error } = await db.from("employees").select("*").order("id");
  if (error) throw new Error(error.message);
  return data;
});
```
- `handle` checks the login and returns errors as `{ "error": "..." }`. For your own errors: `throw new ApiError(400, "message")` from `lib/types.ts`.
- `db` shows only what this person may see. `user` has `id`, `tenant_id`, `employee_id` and `role`.
- Never use `admin` in your APIs. It skips every access rule.

## 4. Switch the screens to the real AI
Do this only after your own login and note APIs are real. Demo IDs such as `conv_01` do not exist in the database.

In `lib/api.ts`:
```ts
import { aiApi } from "./api-ai";
export const api = { ...mock, ...auth, ...yourFunctions, ...aiApi };
```

## 5. New parts to place (about 5 small changes)
The two pages work as soon as the files are copied. They need the real login and `api.listRoles`.

| Where | What to add |
|---|---|
| `components/sidebar.tsx`, HR | `{ label: "Company rules", href: "/company-rules", icon: ListChecks }` (`ListChecks` from `lucide-react`) |
| Readiness page | A link "Open report" to `/employees/${id}/report?role=${roleId}` |
| Readiness page, HR only | `<ConditionsBox employeeId={id} roleId={roleId} onSaved={reload} />` from `@/components/company-rules` |
| Roles page, HR only | `<NewRoleForm />` from `@/components/new-role-form` |
| Admin page, Knowledge tab | `<KnowledgeUpload onSaved={setReleases} />` from `@/components/knowledge-upload` |

**Next role:** the table `roles` has a new column `next_role_id`. It is the normal next step after a role. Let HR choose it on the role page, and open that role first on the readiness page.

**Interest is private.** The table `interests` has a new column `shared`, normally `false`. In your interest API save `{ interest, shared }`, and put a checkbox "Share this with my manager and HR" next to the choice. Until the employee ticks it, the manager and HR get `employee_interest: null`. Show "Not shared" then. The profile also has `interest_shared`.

**An employee looks at another role:** nothing is saved, and the result has version 0. This is on purpose.

**Patterns** are for the manager and HR only. The employee gets an empty list, so hide that part when it is empty.

**Evidence review card:** show `evidence.behaviour_text` under the competency when it is there. It is the exact behaviour that the evidence fits.

## One addition on the Evidence review screen
On a card that goes **against** the person, show two choices: "Was allowed to decide?" and "Had a fair chance?" with Yes, No, Not known. Fill them from `had_authority` and `had_opportunity`. If the reviewer changes them, send:
```ts
api.reviewEvidence(id, { decision: "edit", expected_version, changes: { had_authority: true, had_opportunity: true } })
```
Without two Yes answers the system never calls it a shortfall. This is on purpose.

## When the AI cannot read a note
The answer page then shows "Incomplete coverage" until somebody has read the note. On the Evidence review page, after `getEvidence` returned `res`:
```tsx
import { AnswersBox, UnreadNoteForm } from "@/components/unread-note";

<AnswersBox answers={res.answers} />
{res.unread && canReview && (
  <UnreadNoteForm conversationId={conversation.id} noteDate={conversation.date} competencies={competencies} onSaved={() => void loadData()} />
)}
```
`competencies` is a list of `{ id, title }`. Take it from `api.listCompetencies()`.
In your `GET /home` API, `notes_to_review` must also contain submitted notes that have no job with status `done`. Otherwise nobody finds them.

## Corrections
```ts
api.resolveCorrection(id, true, "no_authority", "Finance") // was not allowed to decide; Finance was. Finance gets the next action.
api.resolveCorrection(id, true, "wrong_evidence")          // it did not happen like that
```
When HR accepts, ask which one it is. For the first one, add a small text field: "Who could decide?" (optional).

## Demo cases
| Login | Person | Role to open | Shows |
|---|---|---|---|
| `employee@demo.test` | Asha, `emp_14` | `role_rsl` | FRS section D: 2 of 3 met. Correct Delegation (E07), the gap is withdrawn |
| `riya@demo.test` | Riya, `emp_16` | `role_rol` | FRS 12.4: decides too late. Correct Decision-making (O07) with "Finance", the gap is withdrawn and Finance gets the action |

## Good to know
- A note can have about 20,000 characters. A longer one fails with a message that asks to split it.
- Without an AI key, a submitted note ends as `failed` with Retry. That is correct.
- While "Same event?" is not answered, both accounts count as one event.
- A result has version 0 until the person has reviewed evidence. It cannot be approved yet, so hide the decision buttons.
- Answers to the optional questions are shown to the reviewer. They do not change the result by themselves.
- On hosting, the analyze API needs up to 60 seconds of running time.

## What goes to the AI company
Default (`AI_SEND_RAG` empty): the note, the names of people in it, and our own short texts for all 48 skills at 4 levels and for the signals of P001 and P002 (`lib/ai/own-texts.ts`). No text of the Master RAG is sent. The readiness result still uses the full RAG in the database.
`AI_SEND_RAG=yes`, only after the client has allowed it: short parts of the RAG are sent, and new notes also get the exact RAG behaviour.
