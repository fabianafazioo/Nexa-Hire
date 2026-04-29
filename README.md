# NexaHire V4

This version includes:
- Forgot password demo flow
- Job seeker and recruiter roles
- US-only state dropdowns
- Zipcode fields
- Fixed resume saving/replacing
- Job seeker messages restricted to recruiter-started conversations
- Search bar for messages
- Recruiter search using dropdown state and zipcode
- Applications page with sidebar job list
- AI Interview Studio with sidebar, tabs, and persistent chatbot
- Cleaner chatbot formatting without visible markdown symbols

## Backend
```bash
cd backend
cp .env.example .env
psql -d job_application_tracker -f schema.sql
npm install
npm run dev
```

Make sure `.env` says:
```env
PORT=5001
DATABASE_URL=postgres://fabianafazio@localhost:5432/job_application_tracker
JWT_SECRET=mysecret123
OPENAI_API_KEY=
```

## Frontend
```bash
cd frontend
npm install
npm start
```

Open http://localhost:4200

Forgot password returns the reset token on screen for demo. In production, it would be emailed.

## V5 AI Interview Fixes

This version improves the AI Interview Studio:

- AI questions are generated from the exact job description, company, role, and user profile/resume.
- Skills to know are generated from the job description.
- Resume improvements compare the user's saved profile/resume experience to the selected job.
- Chatbot is larger and easier to read.
- Chatbot now starts correctly: if the user says "let's start", it asks the first interview question instead of giving feedback.
- Chatbot gives feedback after real answers and then moves to the next question.
- Recruiters can view resumes from Job Seekers and Favorites when a resume exists.

If you already generated old generic AI guides, click "Regenerate AI Guide" inside AI Interview Studio.
