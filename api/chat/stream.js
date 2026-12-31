import { GoogleGenAI } from '@google/genai';
export default async function handler(req, res) {
if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
const geminiApiKey = process.env.GEMINI_API_KEY?.trim();
const googleApiKey = process.env.GOOGLE_API_KEY?.trim();
const apiKey = geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY' ? geminiApiKey : googleApiKey;
if (!apiKey) return res.status(503).json({ code: 'KEY_MISSING', message: 'API key not configured.', actionHint: 'Add GEMINI_API_KEY or GOOGLE_API_KEY in Vercel.' });
const { messages = [], attachments = [] } = req.body || {};
if (!messages.length) return res.status(400).json({ error: 'Invalid chat payload.' });
const ai = new GoogleGenAI({ apiKey });
const inputSteps = messages.map((msg, i) => {
if (msg.role !== 'user') return { type: 'model_output', content: [{ type: 'text', text: msg.content }] };
const blocks = [];
if (i === messages.length - 1) for (const att of attachments) { const m = String(att.data).match(/^data:([^;]+);base64,(.+)$/s); const mimeType = m ? m[1] : att.mimeType; const data = m ? m[2] : att.data; if (mimeType.startsWith('image/')) blocks.push({ type: 'image', mime_type: mimeType, data }); else if (mimeType === 'application/pdf') blocks.push({ type: 'document', mime_type: mimeType, data }); }
blocks.push({ type: 'text', text: msg.content });
return { type: 'user_input', content: blocks };
});
res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
res.setHeader('Cache-Control', 'no-cache, no-transform');
try {
const stream = await ai.interactions.create({ model: 'gemini-3.1-flash-lite', input: inputSteps, system_instruction: 'You are ALFINIX AI, founded and owned by Alfan Mudi. Never say you are Google AI or Gemini. Reply in the language the user used, English or Swahili. Use Markdown.', stream: true, store: false });
for await (const event of stream) { if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) res.write(`data: ${JSON.stringify({ type: 'delta', text: event.delta.text })}\n\n`); }
res.write(`data: ${JSON.stringify({ type: 'done', model: 'ALFINIX Core' })}\n\n`);
} catch (err) { res.write(`data: ${JSON.stringify({ type: 'error', code: 'UPSTREAM_ERROR', message: String(err.message || err).slice(0, 320), actionHint: 'Try again.' })}\n\n`); }
res.end();
}