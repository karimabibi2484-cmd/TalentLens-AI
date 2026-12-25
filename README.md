# TalentLens AI

**Look Beyond Keywords. Discover Real Potential.**

TalentLens AI is an explainable resume screening and talent intelligence web application designed to process batches of up to **1,500 PDF, DOCX, or TXT resumes** per screening session.

## Key Capabilities

- **Job Description NLP Analyzer**: Paste a job description to extract mandatory skills, preferred skills, certifications, education, and minimum experience—editable before screening begins.
- **Chunked Bulk Upload (up to 1,500 resumes)**: Drag-and-drop PDF/DOCX/TXT files in 20-file chunks with signature validation, SHA-256 duplicate detection, cancel/retry support, and a clearly labeled Demo Batch Generator.
- **Real-Time Processing Center**: FIFO producer-consumer worker queue with bounded concurrency, per-file error isolation, live counts, and honest ETA.
- **Explainable Ranking Dashboard**: Server-side paginated, sortable, filterable table with Natural-Language **Smart Search**, live recruiter-controlled scoring weights, **Explain My Rank**, **Fair Screening Mode**, CSV export, and real Excel (`.xlsx`) export.
- **Candidate Intelligence Profile**: **Evidence Mapping** with explicit vs. inferred skill tags, exact excerpts, resume quality alerts, KNN similar candidate discovery, notes, shortlisting, and feedback capture.
- **Side-by-Side Comparison, Reports & ML Studio**: Compare up to 5 finalists, explore K-Means + 2D PCA skill clusters, inspect honest model evaluations (Logistic Regression, Decision Tree, Random Forest, Linear SVM, Soft-Voting Ensemble), and test the SkillTrie and weighted SkillGraph BFS explorers.
- **Audit Trail & Data Retention**: Logged criteria edits, weight updates, exports, shortlisting, and one-click batch deletion.

---

## Easiest Way to Push to GitHub & Deploy (Beginner Friendly)

### Step 1: Push Your Code to GitHub (No Commands Needed)
1. Click the **Open GitHub** button in AI Studio chat (or the GitHub icon in the top toolbar).
2. Sign in with your GitHub account.
3. Choose **Create New Repository** (for example: `talentlens-ai`) and click **Push**.
4. Wait a few seconds — all your files are now safely on GitHub!

### Step 2: Deploy It Live for Free (Using Render)
1. Go to [render.com](https://render.com) and sign in using your **GitHub account**.
2. Click **New +** → **Web Service**.
3. Select your new `talentlens-ai` repository.
4. Use these simple settings:
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npx tsx server.ts`
   - **Environment Variable**: add `NODE_ENV` = `production`
5. Click **Create Web Service**.
6. Wait 2–3 minutes — Render will give you a live `https://...onrender.com` link to share with anyone!

*(Tip: You can also deploy with Docker using the included `Dockerfile` and `docker-compose.yml`.)*

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Run Automated Tests

```bash
npm test
```

### Build for Production

```bash
npm run build
NODE_ENV=production npx tsx server.ts
```

## Notes on Data & Privacy

- All passwords are hashed with salted `scrypt`.
- Candidate scoring excludes protected personal characteristics.
- Screening scores never auto-reject candidates; they assist human evaluation.
- Persistent runtime state is stored in `data/store.json` (ignored by Git).
