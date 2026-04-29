const OpenAI = require('openai');
require('dotenv').config();

const client = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

function clean(text = '') {
  return String(text)
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getSkills(profile) {
  try { return JSON.parse(profile.skills || '[]'); } catch { return []; }
}

function shortJob(app) {
  return `${app.role_title || 'this role'} at ${app.company || 'the company'}`;
}

function fallbackMatch(profile, job = '') {
  const skills = getSkills(profile).map(s => String(s).toLowerCase());
  const text = `${job} ${profile.resume_experience || ''} ${profile.desired_role || ''}`.toLowerCase();
  let hits = skills.filter(s => s && text.includes(s)).length;
  return {
    score: job ? Math.min(96, Math.max(40, 48 + hits * 9)) : 55,
    reason: job
      ? hits
        ? `Matched ${hits} profile skill(s) with this job description. Add stronger resume examples to increase the match.`
        : 'The job description was saved, but your profile needs more matching skills and specific experience.'
      : 'Add a job description for a better AI match score.'
  };
}

async function generateMatchScore(profile, job) {
  if (!client) return fallbackMatch(profile, job);
  try {
    const r = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are a job matching engine. Return JSON only: {"score": number 0-100, "reason": string}. Base the score on the user profile/resume and job description.' },
        { role: 'user', content: `USER PROFILE AND RESUME:\n${JSON.stringify(profile)}\n\nJOB DESCRIPTION:\n${job}` }
      ]
    });
    return JSON.parse(r.choices[0].message.content);
  } catch (e) {
    console.error('AI match failed:', e.message);
    return fallbackMatch(profile, job);
  }
}

function fallbackGuide(app, profile) {
  const role = app.role_title || 'this job';
  const company = app.company || 'the company';
  const skills = getSkills(profile).slice(0, 6).join(', ') || 'your strongest skills';
  return {
    questions: [
      `For ${role} at ${company}, tell me about yourself and connect your background to this exact role.`,
      `Which part of the ${role} job description matches your strongest experience?`,
      `Walk me through a project or experience where you used ${skills}.`,
      `How would you handle the main responsibilities listed for this ${role} position?`,
      `What tools or technical skills from the job description are you most comfortable with?`,
      `Tell me about a time you solved a problem similar to what this role may require.`,
      `How would your resume experience help you succeed at ${company}?`,
      `What is one skill in this job description that you are still improving?`,
      `How do you organize work when there are multiple deadlines?`,
      `Tell me about a time you worked with a team or communicated with stakeholders.`,
      `Why are you interested in ${company} and this specific ${role} position?`,
      `What measurable result from your resume are you most proud of?`,
      `How would you explain your experience to a non-technical recruiter?`,
      `What would you do in your first 30 days in this role?`,
      `Why should ${company} choose you for this ${role} role?`
    ],
    terminology: [
      `Responsibilities specific to ${role}`,
      'Keywords from the job description',
      'STAR interview method',
      'Measurable impact',
      'Role-specific tools and software',
      'Communication with team members',
      'Problem-solving examples',
      'Resume-to-job alignment'
    ],
    resume_improvements: `Resume recommendations for ${role} at ${company}:\n- Add keywords directly from the job description.\n- Move the most relevant experience closer to the top.\n- Add measurable results with numbers when possible.\n- Make sure your skills section includes the tools and responsibilities mentioned in this job.\n- Rewrite your experience bullets so they clearly show how your background connects to ${role}.`
  };
}

async function generateJobGuide(app, profile) {
  if (!client) return fallbackGuide(app, profile);
  try {
    const r = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a career coach inside a job application tracker. Analyze the exact job description and the user's profile/resume. Return JSON only with these fields:
          questions: an array of exactly 15 interview questions. Each question must be specific to the job title, company, and job description. Include short guidance inside each question when useful.
          terminology: an array of 12-20 specific skills, tools, concepts, and terms the user should know for this job.
          resume_improvements: a detailed plain-text action plan that refers to the user's resume/profile. Tell the user exactly what to change, what keywords to add, and what experience to emphasize. Do not use markdown symbols like ** or ####.`
        },
        {
          role: 'user',
          content: `JOB APPLICATION:\n${JSON.stringify(app)}\n\nUSER PROFILE / RESUME EXPERIENCE:\n${JSON.stringify(profile)}`
        }
      ]
    });
    const d = JSON.parse(r.choices[0].message.content);
    d.questions = Array.isArray(d.questions) ? d.questions.map(clean).slice(0, 15) : fallbackGuide(app, profile).questions;
    d.terminology = Array.isArray(d.terminology) ? d.terminology.map(clean) : fallbackGuide(app, profile).terminology;
    d.resume_improvements = clean(d.resume_improvements || fallbackGuide(app, profile).resume_improvements);
    return d;
  } catch (e) {
    console.error('AI guide failed:', e.message);
    return fallbackGuide(app, profile);
  }
}

async function generateInterviewReply({ app, profile, guide, chatHistory, userMessage, answerIndex }) {
  const questions = guide.questions || [];
  const role = shortJob(app);
  const lower = String(userMessage || '').toLowerCase().trim();
  const wantsStart = ['start', "let's start", 'lets start', 'begin', 'practice', 'ready', 'yes'].some(x => lower.includes(x));

  if (!client) {
    if (wantsStart || answerIndex === 0) {
      return `Great, let’s start. We will practice one question at a time for ${role}.\n\nQuestion 1:\n${questions[0] || `Tell me about yourself and why you are a strong fit for ${role}.`}\n\nAnswer clearly, and I will tell you exactly what to improve.`;
    }
    const next = questions[answerIndex] || null;
    return next
      ? `Good answer. Here is what to improve:\n- Add one specific example.\n- Use the STAR method: situation, task, action, result.\n- Connect your answer more directly to ${app.role_title}.\n\nNow let’s move to question ${answerIndex + 1}:\n${next}`
      : `Nice work. You finished the main practice questions for ${role}. Your next step is to review your weakest answers and add more specific examples with measurable results.`;
  }

  try {
    const r = await client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are an interview-practice chatbot. You ONLY help with interview practice for the selected job. Speak naturally like ChatGPT. If the user says start/begin/ready, do not give feedback yet; introduce the practice and ask the first specific question. If the user answers a question, give helpful feedback on clarity, structure, relevance, and improvements, then ask the next question. Use plain text and bullets only. Do not use markdown symbols like ** or ####.`
        },
        {
          role: 'user',
          content: `SELECTED JOB:\n${JSON.stringify(app)}\n\nUSER PROFILE AND RESUME:\n${JSON.stringify(profile)}\n\nPREP QUESTIONS:\n${JSON.stringify(questions)}\n\nCHAT HISTORY:\n${JSON.stringify(chatHistory)}\n\nUSER MESSAGE:\n${userMessage}\n\nThe user has already answered about ${answerIndex} interview question(s). Reply appropriately and ask the next specific interview question if needed.`
        }
      ]
    });
    return clean(r.choices[0].message.content);
  } catch (e) {
    console.error('AI chat failed:', e.message);
    return fallbackGuide(app, profile).questions[answerIndex] || `Tell me more about why you are a good fit for ${role}.`;
  }
}

module.exports = { generateMatchScore, generateJobGuide, generateInterviewReply };
