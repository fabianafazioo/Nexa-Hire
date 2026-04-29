const express = require('express');
const pool = require('../config/db');
const auth = require('../middleware/auth');
const role = require('../middleware/roles');
const { generateJobGuide, generateInterviewReply } = require('../utils/ai');

const router = express.Router();

async function loadApplicationAndProfile(userId, applicationId) {
  const app = (await pool.query('SELECT * FROM applications WHERE id=$1 AND user_id=$2', [applicationId, userId])).rows[0];
  const profile = (await pool.query('SELECT * FROM job_seeker_profiles WHERE user_id=$1', [userId])).rows[0] || {};
  return { app, profile };
}

router.get('/guide/:applicationId', auth, role('job_seeker'), async (req, res) => {
  try {
    const refresh = req.query.refresh === '1';
    const { app, profile } = await loadApplicationAndProfile(req.user.id, req.params.applicationId);
    if (!app) return res.status(404).json({ message: 'Application not found.' });

    const existing = await pool.query(
      'SELECT * FROM ai_job_guides WHERE user_id=$1 AND application_id=$2',
      [req.user.id, req.params.applicationId]
    );

    if (existing.rows.length && !refresh) return res.json(existing.rows[0]);

    const g = await generateJobGuide(app, profile);

    let saved;
    if (existing.rows.length) {
      saved = await pool.query(
        `UPDATE ai_job_guides
         SET questions=$1, terminology=$2, resume_improvements=$3, updated_at=CURRENT_TIMESTAMP
         WHERE user_id=$4 AND application_id=$5
         RETURNING *`,
        [JSON.stringify(g.questions), JSON.stringify(g.terminology), g.resume_improvements, req.user.id, req.params.applicationId]
      );
    } else {
      saved = await pool.query(
        `INSERT INTO ai_job_guides (user_id,application_id,questions,terminology,resume_improvements)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [req.user.id, req.params.applicationId, JSON.stringify(g.questions), JSON.stringify(g.terminology), g.resume_improvements]
      );
    }

    res.json(saved.rows[0]);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Could not generate AI guide.' });
  }
});

router.get('/chat/:applicationId', auth, role('job_seeker'), async (req, res) => {
  try {
    const { app } = await loadApplicationAndProfile(req.user.id, req.params.applicationId);
    if (!app) return res.status(404).json({ message: 'Application not found.' });

    let r = await pool.query(
      'SELECT * FROM interview_chats WHERE user_id=$1 AND application_id=$2 ORDER BY created_at ASC',
      [req.user.id, req.params.applicationId]
    );

    if (!r.rows.length) {
      r = await pool.query(
        "INSERT INTO interview_chats (user_id,application_id,sender,content) VALUES ($1,$2,'ai',$3) RETURNING *",
        [req.user.id, req.params.applicationId, `Let’s practice for ${app.role_title} at ${app.company}. Type “let’s start” when you are ready, and I will ask you the first question.`]
      );
    }

    res.json(r.rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Could not load interview chat.' });
  }
});

router.post('/chat/:applicationId', auth, role('job_seeker'), async (req, res) => {
  try {
    const content = String(req.body.content || '').trim();
    if (!content) return res.status(400).json({ message: 'Message is required.' });

    const { app, profile } = await loadApplicationAndProfile(req.user.id, req.params.applicationId);
    if (!app) return res.status(404).json({ message: 'Application not found.' });

    await pool.query(
      "INSERT INTO interview_chats (user_id,application_id,sender,content) VALUES ($1,$2,'user',$3)",
      [req.user.id, req.params.applicationId, content]
    );

    let guideRow = (await pool.query(
      'SELECT * FROM ai_job_guides WHERE user_id=$1 AND application_id=$2',
      [req.user.id, req.params.applicationId]
    )).rows[0];

    if (!guideRow) {
      const g = await generateJobGuide(app, profile);
      guideRow = (await pool.query(
        `INSERT INTO ai_job_guides (user_id,application_id,questions,terminology,resume_improvements)
         VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [req.user.id, req.params.applicationId, JSON.stringify(g.questions), JSON.stringify(g.terminology), g.resume_improvements]
      )).rows[0];
    }

    const questions = JSON.parse(guideRow.questions || '[]');
    const history = (await pool.query(
      'SELECT sender,content,created_at FROM interview_chats WHERE user_id=$1 AND application_id=$2 ORDER BY created_at ASC',
      [req.user.id, req.params.applicationId]
    )).rows;

    const lower = content.toLowerCase();
    const startWords = ['start', "let's start", 'lets start', 'begin', 'ready'];
    const isStart = startWords.some(w => lower.includes(w));
    const answeredCount = history.filter(m => m.sender === 'user' && !startWords.some(w => String(m.content).toLowerCase().includes(w))).length;
    const answerIndex = isStart ? 0 : answeredCount;

    const reply = await generateInterviewReply({
      app,
      profile,
      guide: { questions },
      chatHistory: history,
      userMessage: content,
      answerIndex
    });

    await pool.query(
      "INSERT INTO interview_chats (user_id,application_id,sender,content,feedback) VALUES ($1,$2,'ai',$3,$3)",
      [req.user.id, req.params.applicationId, reply]
    );

    res.json({ message: 'Saved' });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Could not process interview practice.' });
  }
});

module.exports = router;
