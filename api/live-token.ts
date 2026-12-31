import type { Request, Response } from 'express';
import {
  createLiveVoiceToken,
  describeLiveVoiceTokenError,
  LIVE_VOICE_MODEL,
} from '../src/lib/liveVoice';

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' });
  }

  const origin = req.get('origin');
  const host = req.get('host');
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return res.status(403).json({ code: 'CROSS_ORIGIN', message: 'Cross-origin requests are not allowed.' });
      }
    } catch {
      return res.status(403).json({ code: 'INVALID_ORIGIN', message: 'Invalid request origin.' });
    }
  }

  const body =
    req.body && typeof req.body === 'object'
      ? (req.body as { language?: unknown; voice?: unknown })
      : {};
  const language = body.language === 'sw' ? 'sw' : 'en';
  const voice = typeof body.voice === 'string' ? body.voice : 'Kore';

  try {
    const token = await createLiveVoiceToken(language, voice);
    return res.status(200).json({ token, model: LIVE_VOICE_MODEL });
  } catch (error) {
    const details = describeLiveVoiceTokenError(error);
    console.error(`[live-token] ${details.code}: ${details.reason || details.message}`);
    return res.status(details.status).json({
      code: details.code,
      message: details.message,
      reason: details.reason,
    });
  }
}
