import { FastifyInstance } from 'fastify';
import { env } from '../config/env.js';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export async function aiRoutes(app: FastifyInstance) {

  // Story Director — optimizes a script into production-ready scene descriptions
  app.post<{ Body: { script: string; genre?: string; style?: string } }>(
    '/api/v1/ai/story-director',
    async (request, reply) => {
      const { script, genre = '', style = '' } = request.body || {};
      if (!script?.trim()) return reply.status(400).send({ error: 'No script provided' });
      if (!env.google) return reply.status(503).send({ error: 'Google API key not configured' });

      const systemPrompt = `You are an expert film storyboard director and visual storyteller. Your job is to take a raw script/story and transform it into production-ready storyboard scene descriptions optimized for AI image generation.

CRITICAL RULES:
1. CHARACTER CONSISTENCY: Define ONE detailed character description in the first line starting with "CHARACTER:" — include exact hair color, eye color, skin tone, age, build, clothing. Every scene MUST reference this exact description.
2. STYLE CONSISTENCY: Define a visual style in the second line starting with "STYLE:" — include art direction, color palette, lighting approach, camera style.
3. Each scene must start with "SCENE X:" followed by the description.
4. Every scene description must include:
   - Camera angle (wide shot, close-up, medium shot, over-the-shoulder, etc.)
   - Lighting description (warm, cold, dramatic, soft, neon, natural, etc.)
   - Character reference: "the [CHARACTER description] character" in every scene they appear
   - Environment details (textures, colors, atmosphere)
   - Mood and emotion
5. Keep descriptions to 2-3 sentences max per scene.
6. Ensure visual FLOW — each scene should logically follow the previous one.
7. Output ONLY the formatted scenes. No commentary.`;

      const userPrompt = `Transform this script into optimized storyboard scenes${genre ? ` in ${genre} genre` : ''}${style ? ` with ${style} visual style` : ''}:

${script}`;

      try {
        const response = await fetch(
          `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }
              ],
              generationConfig: { temperature: 0.7, maxOutputTokens: 2000 },
            }),
          }
        );

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Gemini API error: ${response.status} - ${text.slice(0, 200)}`);
        }

        const data = await response.json() as any;
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error('No response from Gemini');

        return reply.send({ optimized: text });

      } catch (err: any) {
        return reply.status(500).send({ error: err.message });
      }
    }
  );

  // Prompt Enhancer — takes a simple prompt and makes it detailed for image gen
  app.post<{ Body: { prompt: string; type?: string } }>(
    '/api/v1/ai/enhance-prompt',
    async (request, reply) => {
      const { prompt, type = 'image' } = request.body || {};
      if (!prompt?.trim()) return reply.status(400).send({ error: 'No prompt provided' });
      if (!env.google) return reply.status(503).send({ error: 'Google API key not configured' });

      const systemPrompt = `You are an expert AI image/video prompt engineer. Take the user's simple description and enhance it into a detailed, vivid prompt optimized for AI ${type} generation. Include: composition, lighting, color palette, mood, style details, camera angle. Keep it under 100 words. Output ONLY the enhanced prompt, nothing else.`;

      try {
        const response = await fetch(
          `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\nEnhance this prompt: ' + prompt }] }
              ],
              generationConfig: { temperature: 0.7, maxOutputTokens: 300 },
            }),
          }
        );

        if (!response.ok) throw new Error(`Gemini error: ${response.status}`);

        const data = await response.json() as any;
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        return reply.send({ enhanced: text || prompt });

      } catch (err: any) {
        return reply.send({ enhanced: prompt }); // fallback to original
      }
    }
  );

  // Drama Director — breaks screenplay into structured scenes
  app.post<{ Body: { script: string; genre?: string } }>(
    '/api/v1/ai/drama-director',
    async (request, reply) => {
      const { script, genre = '' } = request.body || {};
      if (!script?.trim()) return reply.status(400).send({ error: 'No script provided' });
      if (!env.google) return reply.status(503).send({ error: 'Google API key not configured' });

      const systemPrompt = `You are an Emmy-winning film director and screenwriter. Transform this script/story into a precise, structured production breakdown.

CRITICAL RULES:
1. CHARACTER DETECTION — Identify EVERY single named character in the script. Do NOT skip or combine characters. Even if a character is mentioned only briefly with a name, include them. Re-read the script and list every proper noun that refers to a person.

2. CHARACTER APPEARANCE — For each character, provide a richly detailed visual description (60-150 words) in their "appearance" field. Include:
   - Approximate age (estimate if not stated)
   - Hair color, length, style
   - Eye color, skin tone, ethnicity context
   - Body build (slim/athletic/curvy/burly/etc.)
   - Specific clothing/outfit appropriate to their role
   - One memorable distinguishing feature
   If the script doesn't describe them, INFER reasonable defaults based on their role, name, setting, and culture.

3. SCENE BREAKDOWN — Break the script into 5-12 cinematic scenes that follow proper dramatic structure: establish → develop → escalate → climax → resolve.

4. SCENE DESCRIPTIONS MUST BE CLEAN — Refer to characters BY NAME ONLY. Do NOT inline appearance/age/hair/outfit details inside the scene description (those belong in each character's "appearance" field). The scene description should focus on:
   - What is happening (action, blocking, choreography)
   - The environment (location specifics, props, atmosphere)
   - The emotional beat (what tension/feeling/turning point this scene captures)
   ❌ BAD: "Ivy (26, long sun-kissed blonde hair, blue eyes, tanned, lean, wearing worn cowboy boots) desperately tries to appeal to Colton Black (35, dark styled hair, sharp grey eyes, in a custom-tailored three-piece suit)"
   ✅ GOOD: "Ivy desperately tries to appeal to Colton Black, presenting a ranch brochure. He cruelly dismisses her, pulling her close and questioning her audacity."

5. List every character appearing in a scene in that scene's "characters" array (by their exact name from the characters list).

6. Use professional cinema language for camera, lighting, mood.

7. CONTINUITY GROUPING — Group consecutive scenes that share the same physical location/background into a "sceneGroupId" string (e.g. "noodle-stall-int", "neon-street-ext"). All scenes in the same setting must share the same sceneGroupId so they can use a unified background. When the location truly changes (different room, different building, exterior to interior, time-jump), use a new sceneGroupId.

8. CONTINUITY FLAG — Set "continuesFromPrev": true when this scene's action immediately picks up where the previous scene left off (no time jump, same characters in motion, the camera essentially keeps rolling). Use false for any cut to a different beat, time jump, or location change.

${genre ? `Genre: ${genre}` : ''}`;

      // JSON schema for Gemini's structured output mode — ensures perfect parsing
      const responseSchema = {
        type: "object",
        properties: {
          characters: {
            type: "array",
            description: "Every named character in the script. Don't skip any.",
            items: {
              type: "object",
              properties: {
                name: { type: "string", description: "The character's exact name as in the script" },
                role: { type: "string", description: "Their role in the story (protagonist/antagonist/supporting/etc)" },
                appearance: { type: "string", description: "Detailed visual description: age, hair, eyes, skin, build, clothing, distinguishing features" },
                voiceProfile: { type: "string", description: "How they speak / vocal qualities" },
              },
              required: ["name", "role", "appearance"],
            },
          },
          scenes: {
            type: "array",
            description: "Cinematic scene-by-scene breakdown with all production details",
            items: {
              type: "object",
              properties: {
                sceneNumber: { type: "integer" },
                location: { type: "string", description: "Format: INT./EXT. LOCATION - TIME OF DAY" },
                sceneGroupId: { type: "string", description: "Slug-style id grouping scenes that share the same physical location/background (e.g. 'noodle-stall-int'). Consecutive scenes in same setting share this." },
                continuesFromPrev: { type: "boolean", description: "True if this scene picks up directly from the previous one with no time-jump or location change. Triggers last-frame chaining for visual continuity." },
                characters: { type: "array", items: { type: "string" }, description: "Names of characters appearing in this scene" },
                description: { type: "string", description: "Vivid 2-4 sentence description that includes character appearances" },
                camera: { type: "string", enum: ["Wide Shot", "Medium Shot", "Close-Up", "Extreme Close-Up", "Over-the-Shoulder", "Dutch Angle", "Bird's Eye", "Low Angle", "Tracking Shot", "Establishing Shot", "POV", "Two-Shot"] },
                lighting: { type: "string", enum: ["Natural", "Dramatic", "Soft", "Hard", "Backlit", "Silhouette", "Neon", "Candlelight", "Golden Hour", "Moonlight", "Low-Key", "High-Key"] },
                mood: { type: "string", enum: ["Tense", "Romantic", "Eerie", "Heroic", "Melancholic", "Joyful", "Mysterious", "Chaotic", "Serene", "Ominous", "Hopeful", "Desperate", "Triumphant", "Neutral"] },
                transitionIn: { type: "string" },
                transitionOut: { type: "string" },
                duration: { type: "integer", description: "Scene duration in seconds (5-15)" },
                shotType: { type: "string", description: "Camera movement: static, pan-left, pan-right, tilt-up, dolly-in, tracking, etc." },
                timeOfDay: { type: "string" },
                dialogue: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      character: { type: "string" },
                      line: { type: "string" },
                    },
                    required: ["character", "line"],
                  },
                },
                musicCue: { type: "string", description: "Music/SFX suggestion" },
              },
              required: ["sceneNumber", "description", "camera", "lighting", "mood", "duration"],
            },
          },
        },
        required: ["characters", "scenes"],
      };

      // Try JSON-schema mode first; fall back to plain text mode if quota / model rejects it
      const tryJsonMode = async () => {
        const r = await fetch(
          `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: systemPrompt + '\n\nScript:\n' + script }] }],
              generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 8000,
                responseMimeType: 'application/json',
                responseSchema,
              },
            }),
          }
        );
        if (!r.ok) {
          const t = await r.text();
          throw Object.assign(new Error(`Gemini JSON error: ${r.status}`), { status: r.status, detail: t });
        }
        const d = await r.json() as any;
        return d.candidates?.[0]?.content?.parts?.[0]?.text;
      };

      const tryTextMode = async (modelName = 'gemini-2.5-flash') => {
        const textPrompt = `${systemPrompt}

OUTPUT FORMAT — EXACTLY THIS:
=== CHARACTERS ===
For EVERY named character (do not skip anyone):
NAME: [exact name from script]
ROLE: [protagonist/antagonist/supporting]
APPEARANCE: [60-150 word visual description]
VOICE: [vocal qualities]
---
(repeat for each character)

=== SCENES ===
SCENE 1:
LOCATION: ...
CHARACTERS: [names]
DESCRIPTION: [includes full appearance of any character in scene]
CAMERA: ...
LIGHTING: ...
MOOD: ...
TRANSITION_OUT: ...
DURATION: ...
SHOT_TYPE: ...
DIALOGUE: CharacterName: "line"
MUSIC: ...
---
(repeat for each scene, 5-12 scenes)

Script:
${script}`;

        const r = await fetch(
          `${GEMINI_BASE}/models/${modelName}:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: textPrompt }] }],
              generationConfig: { temperature: 0.7, maxOutputTokens: 6000 },
            }),
          }
        );
        if (!r.ok) {
          const t = await r.text();
          throw Object.assign(new Error(`Gemini text error: ${r.status}`), { status: r.status, detail: t });
        }
        const d = await r.json() as any;
        return d.candidates?.[0]?.content?.parts?.[0]?.text;
      };

      try {
        let text: string | undefined;
        try {
          text = await tryJsonMode();
        } catch (e: any) {
          console.warn(`[AI Director] JSON mode failed (${e.status}). Falling back to text mode.`);
          text = await tryTextMode();
        }
        if (!text) throw new Error('No response from Gemini');

        // Try JSON parse first
        try {
          const parsed = JSON.parse(text);
          return reply.send({ structured: parsed, optimized: text });
        } catch {
          return reply.send({ optimized: text });
        }
      } catch (err: any) {
        return reply.status(500).send({ error: err.message + (err.detail ? ` — ${String(err.detail).slice(0, 200)}` : '') });
      }
    }
  );

  // Comic Director — breaks a story into pages with panels
  app.post<{ Body: { story: string; pageCount?: number; genre?: string; artStyle?: string } }>(
    '/api/v1/ai/comic-director',
    async (request, reply) => {
      const { story, pageCount = 5, genre = '', artStyle = '' } = request.body || {};
      if (!story?.trim()) return reply.status(400).send({ error: 'No story provided' });
      if (!env.google) return reply.status(503).send({ error: 'Google API key not configured' });

      const systemPrompt = `You are an expert manga/comic book director and visual storyteller. Your job is to take a story and break it into EXACT comic book pages with panel descriptions optimized for AI image generation.

RULES:
1. Define ALL characters first with EXACT visual descriptions:
   CHARACTER 1: [name], [exact hair color/style], [eye color], [skin tone], [age], [build], [outfit]
   CHARACTER 2: [name], [exact details...]
2. Define the visual style:
   STYLE: [art direction, color palette, inking style]
3. Break the story into EXACTLY ${pageCount} pages.
4. Each page gets 3-6 panels. Format:
   PAGE 1:
   PANEL 1: [Camera angle]. [Character with FULL description] [action]. [Background details]. [Mood/lighting].
   PANEL 2: [Description...]
   ...
5. EVERY panel description MUST re-state the character's appearance for AI consistency.
6. Include camera angles: close-up, medium shot, wide shot, bird's eye, etc.
7. Include emotions and expressions.
8. Panel descriptions should be vivid but under 50 words each.
9. Include dialogue suggestions as: DIALOGUE: "text here"
10. Ensure dramatic pacing — start slow, build tension, climax, resolution.
${genre ? `\nGenre: ${genre}` : ''}
${artStyle ? `\nArt Style: ${artStyle}` : ''}
Output ONLY the formatted pages. No commentary.`;

      try {
        const response = await fetch(
          `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                { role: 'user', parts: [{ text: systemPrompt + '\n\nStory:\n' + story }] }
              ],
              generationConfig: { temperature: 0.7, maxOutputTokens: 8000 },
            }),
          }
        );

        if (!response.ok) {
          const text = await response.text();
          throw new Error(`Gemini API error: ${response.status} - ${text.slice(0, 200)}`);
        }

        const data = await response.json() as any;
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error('No response from Gemini');

        return reply.send({ optimized: text });
      } catch (err: any) {
        return reply.status(500).send({ error: err.message });
      }
    }
  );

  // Product Director — generates structured commercial shot list
  app.post<{ Body: {
    productName?: string; productDescription?: string;
    brand?: any; targetDuration?: number; usps?: string[]
  } }>(
    '/api/v1/ai/product-director',
    async (request, reply) => {
      const { productName = '', productDescription = '', brand = {}, targetDuration = 30, usps = [] } = request.body || {};
      if (!productDescription?.trim()) return reply.status(400).send({ error: 'No product description provided' });
      if (!env.google) return reply.status(503).send({ error: 'Google API key not configured' });

      const brandStr = [
        brand.name && `Brand name: ${brand.name}`,
        brand.tagline && `Tagline: ${brand.tagline}`,
        brand.tone && `Tone: ${brand.tone}`,
        brand.audience && `Target audience: ${brand.audience}`,
        brand.cta && `Call to action: ${brand.cta}`,
      ].filter(Boolean).join('\n');

      const uspsStr = usps.length ? `Key USPs:\n${usps.map(u => `- ${u}`).join('\n')}` : '';

      const systemPrompt = `You are an Emmy-winning commercial director crafting a ${targetDuration}-second product commercial.

CRITICAL RULES:
1. Output a structured shot list with EXACTLY the right pacing for ${targetDuration} seconds.
   - 15s: 4-6 shots
   - 30s: 6-9 shots
   - 60s: 9-12 shots
2. Follow this dramatic arc: REVEAL (open) → FEATURES (showcase) → BENEFITS (lifestyle/use) → CTA (close).
3. EVERY shot description MUST mention the exact product appearance for AI consistency.
4. Use cinematic camera language and varied archetypes.

OUTPUT FORMAT (one shot per block):
SHOT 1:
ARCHETYPE: [reveal | hero-360 | lifestyle | detail-macro | scale | unboxing | cta-pack]
DESCRIPTION: [Vivid 1-2 sentence description that includes product appearance + action + environment]
CAMERA: [Wide Shot | Medium Shot | Close-Up | Extreme Close-Up | Low Angle | Bird's Eye | Tracking Shot | Dolly In | Macro Pull-Out | Crane Down]
LIGHTING: [Studio | Dramatic | Soft | Hard | Backlit | Golden Hour | Neon | Low-Key | High-Key]
MOOD: [Premium | Energetic | Sophisticated | Warm | Bold | Minimalist | Mysterious]
DURATION: [seconds — must sum to roughly ${targetDuration}]
TRANSITION: [Cut | Fade | Dissolve | Whip Pan | Match Cut]
VOICEOVER: [the actual VO line for this shot, or NONE]

Output ONLY the shot blocks. No commentary.`;

      const userPrompt = `Product: ${productName}
Description: ${productDescription}
${uspsStr}
${brandStr}
Target duration: ${targetDuration} seconds`;

      try {
        const response = await fetch(
          `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${env.google}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }],
              generationConfig: { temperature: 0.8, maxOutputTokens: 4000 },
            }),
          }
        );
        if (!response.ok) {
          const t = await response.text();
          throw new Error(`Gemini error: ${response.status} - ${t.slice(0, 200)}`);
        }
        const data = await response.json() as any;
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!text) throw new Error('No response from Gemini');
        return reply.send({ shotList: text });
      } catch (err: any) {
        return reply.status(500).send({ error: err.message });
      }
    }
  );
}
