import { GoogleGenAI } from '@google/genai';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ code: 'KEY_MISSING', message: 'The server AI API key is not configured.', actionHint: 'Add GEMINI_API_KEY in Vercel Environment Variables.' });
  }
  const { messages = [], attachments = [] } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: 'Invalid chat payload.' });
  }
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const systemInstruction = 'You are ALFINIX AI, an intelligent AI assistant founded and owned by Alfan Mudi. Never introduce yourself as Google AI or Gemini. Understand English and Swahili, always reply in the language the user used. Format answers cleanly with Markdown.';
  const inputSteps = messages.map((msg, i) => {
    const isLastUser = i === messages.length - 1 && msg.role === 'user';
    if (msg.role !== 'user') {
      return { type: 'model_output', content: [{ type: 'text', text: msg.content }] };
    }
    const blocks = [];
    if (isLastUser) {
      for (const att of attachments) {
        const m = String(att.data).match(/^data:([^;]+);base64,(.+)$/s);
        const mimeType = m ? m[1] : att