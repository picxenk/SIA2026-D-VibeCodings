// 그림 분석. API 키가 있으면 비전 AI에게 분위기를 묻고,
// 없으면 1-bit 픽셀 통계로 조성·템포·에너지를 추정한다.
// 두 경우 모두 음악 생성에 필요한 같은 모양의 객체를 돌려준다.

import { BLACK, bitmapToCanvas } from './bitmap.js';

const SCALE_NAMES = ['major', 'minor', 'dorian', 'pentatonic'];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// ---------- 로컬 분석 ----------

export function analyzeLocally(doc) {
  const { width, height, pixels } = doc;
  const total = width * height;
  let black = 0;
  let edges = 0;
  let hash = 2166136261;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const value = pixels[i];
      hash ^= value;
      hash = Math.imul(hash, 16777619);
      if (value !== BLACK) continue;

      black++;
      if (x + 1 < width && pixels[i + 1] !== BLACK) edges++;
      if (x > 0 && pixels[i - 1] !== BLACK) edges++;
      if (y + 1 < height && pixels[i + width] !== BLACK) edges++;
      if (y > 0 && pixels[i - width] !== BLACK) edges++;
    }
  }

  const coverage = black / total;
  const edgeDensity = edges / (total * 4);
  const energy = clamp(edgeDensity * 3.2 + Math.min(coverage, 0.5) * 0.5, 0, 1);
  const brightness = clamp(1 - coverage * 1.25, 0, 1);

  let mood;
  if (energy < 0.2) mood = brightness > 0.5 ? '고요한' : '쓸쓸한';
  else if (energy < 0.5) mood = brightness > 0.5 ? '따뜻한' : '몽환적인';
  else mood = brightness > 0.45 ? '경쾌한' : '긴장감 있는';

  const scales = {
    고요한: 'pentatonic',
    쓸쓸한: 'minor',
    따뜻한: 'major',
    몽환적인: 'dorian',
    경쾌한: 'major',
    '긴장감 있는': 'minor',
  };

  const seed = hash >>> 0;
  return {
    source: 'local',
    mood,
    energy,
    brightness,
    tempo: Math.round(56 + energy * 80),
    scale: scales[mood],
    key: seed % 12,
    seed,
    reason: `검은 픽셀 ${Math.round(coverage * 100)}% · 윤곽 밀도 ${Math.round(edgeDensity * 100)}%`,
  };
}

// ---------- AI 분석 ----------

const PROMPT = `You are a music director for a 1-bit black-and-white drawing app.
Look at the drawing and choose background music that fits its mood.
Reply with ONLY a JSON object, no markdown:
{
  "mood": "one or two Korean words",
  "energy": 0.0 to 1.0 (calm to intense),
  "brightness": 0.0 to 1.0 (dark to bright),
  "tempo": integer BPM from 50 to 160,
  "scale": "major" | "minor" | "dorian" | "pentatonic",
  "reason": "one short Korean sentence"
}`;

export async function requestAIMood(doc, settings, signal) {
  const text = await requestVision(drawingDataURL(doc), PROMPT, settings, signal);
  return parseMoodJSON(text);
}

// 그림과 프롬프트를 받아 선택한 제공자의 원문 답변을 돌려준다.
// 음악 분석과 이모지 변환이 같은 키·설정을 공유한다.
export async function requestVision(dataURL, prompt, settings, signal) {
  return settings.provider === 'gemini'
    ? callGemini(dataURL, prompt, settings, signal)
    : callOpenAI(dataURL, prompt, settings, signal);
}

function drawingDataURL(doc) {
  const canvas = document.createElement('canvas');
  canvas.width = doc.width;
  canvas.height = doc.height;
  bitmapToCanvas(doc, canvas);
  return canvas.toDataURL('image/png');
}

async function callOpenAI(dataURL, prompt, settings, signal) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.key}`,
    },
    signal,
    body: JSON.stringify({
      model: settings.model || 'gpt-4o-mini',
      temperature: 0.7,
      messages: [
        { role: 'system', content: prompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Analyze this drawing.' },
            { type: 'image_url', image_url: { url: dataURL, detail: 'low' } },
          ],
        },
      ],
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const error = await response.json();
      detail = error.error?.message || '';
    } catch {
      // 응답이 JSON이 아닐 수 있다.
    }
    throw new Error(detail || `OpenAI 오류 (${response.status})`);
  }

  const data = await response.json();
  return data.choices?.[0]?.message?.content || '';
}

async function callGemini(dataURL, prompt, settings, signal) {
  const model = settings.model || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': settings.key,
    },
    signal,
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [
            { text: `${prompt}\n\nAnalyze this drawing.` },
            { inline_data: { mime_type: 'image/png', data: dataURL.split(',')[1] } },
          ],
        },
      ],
      generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const error = await response.json();
      detail = error.error?.message || '';
    } catch {
      // 응답이 JSON이 아닐 수 있다.
    }
    throw new Error(detail || `Gemini 오류 (${response.status})`);
  }

  const data = await response.json();
  return data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
}

function parseMoodJSON(text) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('AI 응답에서 JSON을 찾지 못했습니다');
  return JSON.parse(match[0]);
}

// AI가 준 값 중 쓸 수 있는 것만 골라 로컬 분석 결과 위에 덮는다.
// seed와 key는 그림 자체에서 나온 값을 유지해 멜로디가 그림마다 달라지게 한다.
export function mergeMood(raw, fallback) {
  const mood = { ...fallback, source: 'ai' };
  if (typeof raw.mood === 'string' && raw.mood.trim()) mood.mood = raw.mood.trim().slice(0, 24);
  if (SCALE_NAMES.includes(raw.scale)) mood.scale = raw.scale;

  const tempo = Number(raw.tempo);
  if (Number.isFinite(tempo)) mood.tempo = Math.round(clamp(tempo, 50, 160));
  const energy = Number(raw.energy);
  if (Number.isFinite(energy)) mood.energy = clamp(energy, 0, 1);
  const brightness = Number(raw.brightness);
  if (Number.isFinite(brightness)) mood.brightness = clamp(brightness, 0, 1);
  if (typeof raw.reason === 'string' && raw.reason.trim()) mood.reason = raw.reason.trim().slice(0, 120);
  return mood;
}
