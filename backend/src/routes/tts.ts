import { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';
import { saveFile } from '../storage/index.js';
import { v4 as uuidv4 } from 'uuid';

// Google Cloud TTS — high-quality voices using existing Google API key
// Uses generative TTS API endpoint (works with API key, no service account needed)
const GOOGLE_TTS_BASE = 'https://texttospeech.googleapis.com/v1';

// Voice presets — curated list of premium Google + ElevenLabs voices
export const VOICE_PRESETS = {
  google: [
    { id: 'en-US-Studio-O',     label: 'Studio Female (US)',  gender: 'FEMALE',  lang: 'en-US' },
    { id: 'en-US-Studio-Q',     label: 'Studio Male (US)',    gender: 'MALE',    lang: 'en-US' },
    { id: 'en-US-Neural2-J',    label: 'Warm Male (US)',      gender: 'MALE',    lang: 'en-US' },
    { id: 'en-US-Neural2-F',    label: 'Calm Female (US)',    gender: 'FEMALE',  lang: 'en-US' },
    { id: 'en-GB-Neural2-B',    label: 'British Male',        gender: 'MALE',    lang: 'en-GB' },
    { id: 'en-GB-Neural2-A',    label: 'British Female',      gender: 'FEMALE',  lang: 'en-GB' },
    { id: 'en-AU-Neural2-D',    label: 'Australian Male',     gender: 'MALE',    lang: 'en-AU' },
    { id: 'en-IN-Neural2-A',    label: 'Indian Female',       gender: 'FEMALE',  lang: 'en-IN' },
  ],
  elevenlabs: [
    // Pre-existing free voices from ElevenLabs library
    { id: '21m00Tcm4TlvDq8ikWAM', label: 'Rachel (US Female)',     gender: 'FEMALE' },
    { id: 'pNInz6obpgDQGcFmaJgB', label: 'Adam (US Male)',         gender: 'MALE' },
    { id: 'IKne3meq5aSn9XLyUdCD', label: 'Charlie (Aussie Male)',  gender: 'MALE' },
    { id: 'EXAVITQu4vr4xnSDxMaL', label: 'Bella (US Female Soft)', gender: 'FEMALE' },
    { id: 'TxGEqnHWrfWFTfGW9XjX', label: 'Josh (US Male Deep)',    gender: 'MALE' },
  ],
};

export async function ttsRoutes(app: FastifyInstance) {
  // List available voices
  app.get('/api/v1/tts/voices', async (_request, reply) => {
    const providers: any[] = [];
    if (env.google) providers.push({ id: 'google', label: 'Google Cloud TTS', voices: VOICE_PRESETS.google });
    if (process.env.ELEVENLABS_API_KEY) providers.push({ id: 'elevenlabs', label: 'ElevenLabs', voices: VOICE_PRESETS.elevenlabs });
    return reply.send({ providers });
  });

  // Generate speech audio
  app.post<{ Body: { text: string; voice?: string; provider?: string; speed?: number } }>(
    '/api/v1/tts/generate',
    async (request, reply) => {
      const { text, voice, provider = 'google', speed = 1.0 } = request.body || {};
      if (!text?.trim()) return reply.status(400).send({ error: 'No text provided' });

      try {
        if (provider === 'elevenlabs') {
          const url = await generateElevenLabs(text, voice || VOICE_PRESETS.elevenlabs[0].id);
          return reply.send({ url, provider: 'elevenlabs' });
        }
        const url = await generateGoogleTTS(text, voice || VOICE_PRESETS.google[0].id, speed);
        return reply.send({ url, provider: 'google' });
      } catch (err: any) {
        return reply.status(500).send({ error: err.message });
      }
    }
  );
}

async function generateGoogleTTS(text: string, voice: string, speed: number): Promise<string> {
  if (!env.google) throw new Error('GOOGLE_API_KEY not configured');

  const lang = voice.startsWith('en-GB') ? 'en-GB'
             : voice.startsWith('en-AU') ? 'en-AU'
             : voice.startsWith('en-IN') ? 'en-IN'
             : 'en-US';

  const response = await fetch(`${GOOGLE_TTS_BASE}/text:synthesize?key=${env.google}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      input: { text },
      voice: { languageCode: lang, name: voice },
      audioConfig: { audioEncoding: 'MP3', speakingRate: speed, pitch: 0 },
    }),
  });

  if (!response.ok) {
    const t = await response.text();
    throw new Error(`Google TTS error: ${response.status} - ${t.slice(0, 200)}`);
  }

  const data = await response.json() as any;
  if (!data.audioContent) throw new Error('No audio content returned');

  const buffer = Buffer.from(data.audioContent, 'base64');
  const filename = `tts-${uuidv4()}.mp3`;
  return saveFile(buffer, filename);
}

async function generateElevenLabs(text: string, voiceId: string): Promise<string> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) throw new Error('ELEVENLABS_API_KEY not configured');

  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      'Accept': 'audio/mpeg',
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.4 },
    }),
  });

  if (!response.ok) {
    const t = await response.text();
    throw new Error(`ElevenLabs error: ${response.status} - ${t.slice(0, 200)}`);
  }

  const buffer = Buffer.from(await response.arrayBuffer());
  const filename = `tts-${uuidv4()}.mp3`;
  return saveFile(buffer, filename);
}
