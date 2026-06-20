# FocusWell AI - Mental Wellness Tracker for Exam Students

FocusWell AI is a Generative AI-powered mental wellness tracker for students preparing for high-stakes exams such as NEET, JEE, CUET, CAT, GATE, UPSC, and board exams.

## Problem Statement

Students preparing for high-stakes exams often face stress, anxiety, burnout, comparison pressure, fear of failure, sleep issues, and low motivation. Most mood trackers only collect numbers and do not understand open-ended emotions. FocusWell AI uses Generative AI to analyze daily mood logs and journal entries to detect hidden stress triggers, emotional patterns, and personalized wellness needs.

## Solution Overview

FocusWell AI lets students log mood, stress, energy, sleep, study hours, exam pressure, journal reflections, and gratitude. The backend uses Google Gemini / GenAI to analyze entries and provide personalized coping strategies, mindfulness exercises, motivational support, Burnout Radar, Kind Reframes, Exam Pressure Decoder, and Tomorrow Recovery Plans.

If `GEMINI_API_KEY` is not configured, the backend still runs in fallback mode with local rule-based analysis so demos and tests remain reliable.

## Key Features

- Daily mood, stress, energy, sleep, and study check-in
- Open-ended journal and gratitude logging
- AI-powered emotional tone analysis
- Hidden stress trigger detection
- Personalized coping strategies
- Mindfulness micro-exercises
- Burnout Radar
- Exam Pressure Decoder
- 2-Minute Reset breathing exercise
- Tomorrow Recovery Plan
- Kind Reframe for negative self-talk
- Pattern dashboard with mood, stress, study-load, burnout, and trigger insights
- AI companion chat for exam anxiety and study pressure
- Safety support card for crisis language
- No login required
- No database required
- Backend JSON file storage

## Tech Stack

Frontend:

- React
- Vite
- CSS / modern responsive UI
- Recharts

Backend:

- Node.js
- Express.js
- Google GenAI / Gemini API
- JSON file storage
- Helmet
- CORS
- Rate limiting
- Dotenv

## Architecture

```text
frontend/
backend/
README.md
```

- Frontend is designed for deployment on Vercel.
- Backend is designed for deployment on Render.
- Backend stores logs in `backend/data/wellness-store.json`.
- Gemini API is called only from the backend.
- Frontend never exposes API keys.

## How Generative AI Is Used

FocusWell AI uses Gemini from the backend to:

- Analyze student journal text
- Understand emotional tone
- Detect stress triggers
- Find thinking patterns
- Estimate burnout risk
- Generate personalized coping plans
- Suggest mindfulness exercises
- Create supportive motivational messages
- Power AI companion chat

## Safety Approach

- FocusWell AI is not a medical service.
- It does not diagnose mental health conditions.
- It does not replace a therapist, doctor, counselor, or emergency support.
- For self-harm, suicide, abuse, or crisis language, the app encourages the user to contact a trusted person and local emergency support immediately.
- Responses are designed to remain calm, supportive, non-judgmental, and practical.

## Screenshots

Add screenshots before final submission:

- Dashboard screenshot
- Daily Check-in screenshot
- AI Insight screenshot
- Pattern Dashboard screenshot
- AI Companion Chat screenshot

## Local Setup

### Backend

```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

Backend runs on `http://localhost:5000`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Frontend runs on `http://localhost:5173`.

## Environment Variables

Backend `backend/.env`:

```env
GEMINI_API_KEY=your_google_api_key_here
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
```

Frontend `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

Important:

- Do not commit real `.env` files.
- Do not commit API keys.
- Only commit `.env.example` files.
- Real API keys must be added only in local `.env` files and deployment environment variables.

## API Routes

- `GET /api/health`
- `GET /api/profile`
- `POST /api/profile`
- `GET /api/logs`
- `POST /api/logs`
- `POST /api/ai/analyze-log`
- `POST /api/ai/chat`
- `GET /api/insights`
- `GET /api/export`

## Testing

Backend:

```bash
cd backend
npm test
```

Frontend:

```bash
cd frontend
npm test
```

## Production Build

Frontend:

```bash
cd frontend
npm run build
```

Backend:

```bash
cd backend
npm start
```

## Deployment

Use one GitHub repository with `frontend` and `backend` folders.

### Render Backend Deployment

1. Create a new Web Service.
2. Connect the GitHub repository.
3. Set Root Directory: `backend`
4. Set Build Command: `npm install`
5. Set Start Command: `npm start`
6. Add environment variables:
   - `GEMINI_API_KEY`
   - `NODE_ENV=production`
   - `FRONTEND_URL=https://your-vercel-app.vercel.app`

### Vercel Frontend Deployment

1. Import the same GitHub repository.
2. Set Framework Preset: `Vite`
3. Set Root Directory: `frontend`
4. Set Build Command: `npm run build`
5. Set Output Directory: `dist`
6. Add environment variable:
   - `VITE_API_BASE_URL=https://your-render-backend-url.onrender.com`

## Security Notes

- `GEMINI_API_KEY` is read only by the backend from `backend/.env` or Render environment variables.
- `.env` and `.env.local` are ignored by git.
- Frontend never receives or stores the Gemini API key.
- Backend uses `helmet`, `cors`, `express-rate-limit`, JSON body size limits, input validation, and string sanitization.
- Frontend renders user and AI content as text and does not use dangerous HTML rendering.
- No database, auth system, or third-party secret storage is used.

## Future Improvements

- Optional user accounts
- Cloud database storage
- College dashboard
- Counselor escalation workflow
- More Indian language support
- Voice journaling
- Calendar-based study and wellness planning
- Offline-first mobile app
