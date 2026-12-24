# HealthScribe

A medical records app for people who have prescriptions from many doctors. Give it a prescription, a lab report, a voice note
or a video of the visit, and AI turns it into structured data (medicines, dosages, symptoms, vitals, lab results, allergies).
You check it and save it. Then the app warns you about medicines that don't go together, and a chatbot answers questions
about your own history ("what was my last BP?", "which antibiotics have I taken?").

## What it does

- **Reads prescriptions** - English with Gemini vision, or Hindi / Marathi / other Indian scripts with a
  Sarvam OCR + Gemini hybrid. You review and edit the result before it is saved.
- **Reads other files too** - PDFs, Word and Excel files, CSV / HL7 / FHIR lab exports, X-ray files (DICOM), voice notes
  and videos. Recordings also get a transcript.
- **Checks your medicines** - looks up what is inside each brand and warns about allergies, dangerous combinations and the
  same ingredient twice (Zerodol P and Dolo 650 both contain paracetamol). This is plain code with two database tables, no AI.
- **Knows what you take now** - works out from the prescriptions which medicines are active, finished or replaced, and asks
  "Still taking this?" when it can't tell.
- **Chat with your records** - a RAG chatbot that only answers from your own records and says
  "I don't have that information" when something isn't there.
- **Compares your doctors** - they don't see each other's prescriptions, so it shows where they overlap: the same ingredient
  twice, two medicines for one problem, or a changed dose.
- **One page for the next doctor** - a private link + QR code. First what you take now, allergies, clashes, changes and lab
  results outside the normal range, then all visits (expires after 7 days, can be turned off).

**Try it without an account:** "Try it with a sample patient" on the first page opens the app with a made-up patient. Every
visitor gets their own copy.

HealthScribe is a portfolio project and not medical advice.

## How it works

```
                 ┌──────────────┐
  React app ───► │   Django     │  login (JWT), records, medicine checks, share links
  (Vite)         │  backend     │──────────┐
      │          └──────────────┘          │ internal calls (X-Internal-Key)
      │                                    ▼
      │          ┌──────────────────────────────────────────────┐
      └────────► │  FastAPI AI service                          │
   (same JWT)    │   /extract_data  Gemini  or  Sarvam → Gemini │
                 │   /chat/stream   RAG over pgvector           │
                 └──────────────────────────────────────────────┘
                                    │
             Supabase Postgres (records, medicine tables, embeddings, chat history)
```

**1. Extraction** - two engines, chosen by the language the user picks:

| Engine | How | Use it for |
|---|---|---|
| Gemini | Gemini reads the file and fills a strict JSON schema | English (faster) |
| Hybrid | Sarvam OCR reads the text first, then Gemini gets the image **and** that text, checks one against the other and fills the same JSON | Hindi, Marathi and other Indian scripts |

If Sarvam fails, the hybrid falls back to Gemini. Dates are copied exactly as written and parsed in code, day-first
(`12/08/2026` = 12 August), because Indian prescriptions are written that way.

The file type is detected from the first bytes of the file, not from its name (`file_types.py`):

| Kind | Formats | Limit |
|---|---|---|
| Photo | JPG, PNG, WebP, HEIC, TIFF, BMP, GIF, AVIF | 15 MB |
| Document | PDF (25 MB), DOCX, XLSX | 15 MB |
| Text | TXT, CSV, JSON (FHIR), XML, HL7, HTML | 1 MB |
| Scan | DICOM | 30 MB |
| Recording | MP3, WAV, M4A, OGG, FLAC, WebM | 25 MB |
| Video | MP4, MOV, WebM | 50 MB |

The app doesn't store the original file, only what you saved. Recordings go through the Gemini Files API and the uploaded
copy is deleted afterwards.

**2. Medicine checks** (`backend/api/medicines.py`)
- Every brand name is looked up in a table of 245,988 medicine names sold in India, which gives its ingredients
  ("Zerodol P" → aceclofenac + paracetamol).
- If a name isn't in the table, the app doesn't guess. It says that this medicine was not checked, because a wrong
  ingredient could hide a real danger.
- The ingredients are compared with the allergy list (also by family: penicillin → amoxicillin) and with 40,202 known
  interactions between ingredients.
- A newer prescription only replaces an older one if it's the same medicine or from the same doctor. Two doctors may not know
  about each other, so in that case both stay and the patient sees the double ingredient.
- Every medicine taken now is compared with older ones from other doctors (`find_changes`), by ingredient and by problem.
- Gemini is only used to explain a known interaction in one simple sentence, when the patient asks. The sentence is saved, so
  it's only written once.

**3. Chatbot (RAG)**
- Each record is embedded as **one chunk** (`gemini-embedding-001`) - a visit is short, and splitting it
  would separate symptoms from the medicines given for them.
- Retrieval uses **MMR with λ = 0.7**, which picks relevant records but skips near-duplicates (patients have
  many almost identical follow-up visits).
- For questions like "latest", "last time" or "current", the newest records are added as well, because
  embeddings have no idea which visit is the most recent. Records are given to the model newest first.
- Every search is filtered by the logged-in user's id, so one patient can never see another patient's records.

## Evaluation

### Medicine lookup (public data, December 2026)

Two public question sets by Eka Care ask for the generic name of an Indian brand. Every brand was looked up in the table and the
ingredients were compared with the answer key (a one-off test, the script is not in the repo).

| | IndianBrandedDrug-MCQA | indian_drug_mcqa (mostly rare or new brands, supplements) |
|---|---|---|
| Brands | 727 | 1,512 |
| Found in the table | 463 (**64%**) | 128 (8%) |
| ... exactly the right ingredients | 402 (**87%** of the found ones) | 86 |
| ... one ingredient missing | 45 (10%) | 5 |
| ... different from the answer key | 16 (3%, partly only naming) | 37 |

Of the most prescribed brands, 134 of 181 were found (74%). This only measures the lookup. How complete the interaction
warnings are was not measured.

**Known limits:** a brand that isn't in the table is not checked (the app says so). Most combination products in the source list
have at most two ingredients. Some ingredients are missing in the interaction data, and aceclofenac, nimesulide and etoricoxib
use the interactions of a close relative. The status of a medicine comes from the prescriptions, not from what is really taken.

### Chatbot and extraction (synthetic data, October 2026)

Two scripts call the real app code, save every raw output, and can recompute the numbers with `--rescore`.
Both test sets are **synthetic**: real medical records can't be used for privacy reasons, and there is no public dataset of
Indian patient histories or full prescriptions with labels. The extraction prompt and schema were extended after October, and
only prescription images were tested, so run the scripts again before quoting these numbers for the current version.

**RAG chatbot, similarity search vs. MMR** (`evaluate_rag.py`) - 49 records of 4 synthetic patients and 70 questions: easy lookups,
"latest" and "current dose" questions, a harder group (counting visits, comparing dates, "when did I first start...", typos and
Hinglish), and 9 questions the bot should refuse.

| | Similarity search | MMR (λ = 0.7) |
|---|---|---|
| Answer accuracy (61 answerable questions) | 90.2% | **91.8%** |
| Accuracy on the harder questions (29) | 79.3% | **86.2%** |
| Duplicate records in the retrieved context | 14.3% | **8.0%** |
| Right record retrieved (top 5) | 98.4% | 98.4% |
| Correctly refused out-of-scope questions | 9 / 9 | 9 / 9 |
| Records leaked from other patients | 0 | 0 |
| Median answer time | 1.06s | 1.07s |
| **Faithfulness (LLM-as-a-judge)** | - | **100%** (60 judged answers) |

Other MMR settings (retrieval only): λ = 0.3 → 83.6% right record, λ = 0.5 → 88.5%, λ = 0.7 → 98.4%.

- **Answer accuracy** - each question has facts a correct answer must contain (a value, a date, a medicine name). Checked in code.
- **Duplicate records** - share of the retrieved records with the same symptoms and medicines as another one.
- **Faithfulness** - a stronger Gemini model sees the records and the answer, and decides if every fact comes from those
  records. Its verdicts agreed with the code checks 98.3% of the time.

**Extraction, Gemini vs. hybrid** (`evaluate.py`) - 50 synthetic prescriptions with 97 medicines: 20 English, 15 Hindi and
15 Marathi, each in a printed, a handwriting and a phone-photo style. Every one has a printed "Specialist in: ..." list that must
**not** be read as symptoms. Results on the 30 Indic prescriptions (56 medicines):

| | Gemini only | Hybrid (Sarvam OCR + Gemini) |
|---|---|---|
| **Medicine exact-match accuracy** | 89.3% (50 / 56) | **91.1%** (51 / 56) |
| Medicine F1 (close spelling counts) | 89.3% | **92.9%** |
| Made-up medicines | 6 | **4** |
| Symptoms found | **100%** | 96.7% |
| Medicine strength / frequency | 100% / 100% | 100% / 100% |
| Visit date, vitals, doctor name, allergies | 100% | 100% |

**Speed (all 50 prescriptions):** Gemini only **2.3s** median, hybrid **3.8s** (1.6x slower, it makes two calls).
On the 20 English prescriptions both engines scored 100%, and neither took letterhead text for symptoms.

The hybrid's lead is 1 medicine out of 56, so read it as "slightly better on Indic scripts in this run". Every miss was a
medicine name that was off by a letter or two, for example "Sital" for "Cital". The images use clean fonts, so these numbers are an upper
bound - real doctor handwriting is harder.

To run them: `python evaluate_rag.py` and `python evaluate.py` in `ai_service/`. The test data and results are in
`ai_service/eval_data/`, which is not in git.

## Project structure

```
MF_Health/
├── ai_service/                  # FastAPI
│   ├── main.py                  # endpoints, login check, rate limits
│   ├── extraction.py            # prompts, JSON schema, Gemini / hybrid extraction, recordings
│   ├── file_types.py            # detects the file type and converts files Gemini can't read
│   ├── gemini.py                # list of models, tries the next one if one fails
│   ├── rag_chain.py             # embeddings, retrieval (MMR + date-aware), chat
│   └── evaluate.py, evaluate_rag.py
├── backend/                     # Django
│   └── api/
│       ├── models.py, views.py, serializers.py, urls.py, tests.py
│       ├── medicines.py         # ingredients, allergies, what is taken now, interactions
│       ├── ai_service.py        # calls to the AI service
│       └── management/commands/ # load_medicines, reembed_records
└── frontend/src/                # React (Vite + Tailwind)
    ├── components/              # dashboard, add a record + review, chat, shared report
    └── landing/, scenes/        # landing page and 3D scenes (three.js)
```

## Tech stack

- **AI:** Gemini (`gemini-3.5-flash-lite` with fallback models), `gemini-embedding-001`, Sarvam AI OCR
- **RAG:** LangChain, pgvector on Supabase (Chroma locally when there is no database)
- **Backend:** Django + DRF (JWT auth), FastAPI
- **Frontend:** React, Vite, Tailwind, Motion, three.js (built with the help of an AI assistant)
- **Hosting:** Render (backends), Vercel (frontend), Supabase (Postgres)

## Data sources

Neither dataset is in this repo, `load_medicines` downloads them.

- **[Indian Medicine Dataset](https://github.com/junioralive/Indian-Medicine-Dataset)** (MIT) - brands sold in India and their ingredients.
- **[DDInter](https://ddinter.scbdd.com/)** (CC BY-NC-SA 4.0, **non-commercial use only**) - which ingredients interact, and how badly.
  Xiong G. et al., "DDInter: an online drug-drug interaction database towards improving clinical decision-making and patient
  safety", *Nucleic Acids Research* 50(D1), 2022, [doi:10.1093/nar/gkab880](https://doi.org/10.1093/nar/gkab880).

## Security

- The AI service takes the user from the Django JWT, never from the request body.
- Every Django endpoint needs a login unless it says otherwise (sign-up, login, health check and share links).
- Django → AI service calls (embedding, deleting, explanations) need a shared `X-Internal-Key`.
- Rate limits: extraction 5/min and chat 20/min per user, login 10/min per account, sign-up and sample patients 20/hour per
  address, explanations 10/min per user.
- Uploads without a login or over the size limit are refused before the file is read.
- Share links expire after 7 days and can be turned off; the QR code is generated in the browser. Transcripts are never shared.

## Setup

You need two `.env` files.

**ai_service/.env**
```
GENAI_API_KEY=your-gemini-key
SARVAM_API_KEY=your-sarvam-key
JWT_SECRET_KEY=same-value-as-django-SECRET_KEY
INTERNAL_API_KEY=any-long-random-string
DATABASE_URL=                     # leave empty to use a local Chroma folder (chat history is then only kept in memory)
```

**backend/.env**
```
SECRET_KEY=your-django-secret
DEBUG=True
INTERNAL_API_KEY=same-value-as-in-ai_service
DATABASE_URL=                     # leave empty to use SQLite
AI_SERVICE_URL=http://localhost:8001
```

`DEBUG` is off unless set to `True`, and with `DEBUG` off Django won't start without a `SECRET_KEY`.

Run each service:

```bash
# backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py load_medicines    # once, fills the medicine tables (about a minute)
python manage.py runserver

# ai service
cd ai_service
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8001

# frontend
cd frontend
npm install
npm run dev
```

Without `load_medicines` the app works, but every medicine shows up as "not in our list".
If some records are missing from the chatbot (for example the AI service was asleep when they were saved),
run `python manage.py reembed_records` in `backend/`.

## API

**Django (port 8000)**
- `POST /api/auth/sample/` - logs a visitor in with a new sample patient, only the newest 30 are kept
- `POST /api/auth/register/`, `/api/auth/login/`, `/api/auth/refresh/`, `GET / PATCH /api/auth/profile/` (PATCH changes the allergy list)
- `GET / POST /api/save_record/` - list / save records, `DELETE /api/save_record/?id=<id>` - delete
- `GET /api/records/<id>/transcript/` - transcript of a recording (only for the owner)
- `GET /api/safety/` - medicines with their status, allergy conflicts, interactions, double ingredients, and what could not be checked
- `POST /api/medicines/<id>/` - answer to "Still taking this?" (`{"taking": true}`)
- `GET /api/medicines/lookup/?name=<name>` - what is inside a medicine
- `GET /api/interactions/<id>/explain/` - one sentence about an interaction
- `POST / DELETE /api/share/generate/` - create / turn off the share link, `GET /api/share/<token>/` - view a shared report

**FastAPI (port 8001)** - needs the Django JWT (`Authorization: Bearer <token>`)
- `POST /extract_data?engine=gemini|hybrid&language=hi-IN` - read a file (`language` is only used by the hybrid engine)
- `POST /chat/stream`, `POST /chat/clear` - chatbot
- `GET /health` - no login needed

Internal (Django only, `X-Internal-Key`): `POST /embed_record`, `/delete_record`, `/explain_interaction`

License: MIT

---

## Summary

**HealthScribe | Django, FastAPI, React, LangChain, pgvector, Gemini, Sarvam AI, Supabase | Demo**

- Built a full-stack medical records platform that digitizes handwritten prescriptions through a hybrid OCR pipeline (Gemini vision for English, Sarvam OCR + Gemini for Indic scripts), plus a LangChain RAG assistant with date-aware retrieval and grounded refusals over each patient's records.
- Built a medicine safety check in Django and Postgres that turns Indian brand names into ingredients (246K names) and finds allergy conflicts, repeated ingredients and known drug interactions (40K pairs) without an LLM; on a public set of 727 brands it found 64%, 87% of those with exactly the right ingredients.
- Benchmarked Gemini-only extraction against a Sarvam OCR + Gemini hybrid on 50 synthetic English, Hindi and Marathi prescriptions across 6 clinical fields: 89.3% vs. 91.1% exact-match accuracy on Indic-script medicines, with the hybrid 1.6x slower (3.8s vs. 2.3s).
- Benchmarked MMR retrieval (λ = 0.7) against semantic similarity search on 70 queries: 92% vs. 90% accuracy (86% vs. 79% on harder queries), 44% less redundant context; 100% faithfulness on 60 answers graded by an LLM judge.
