import { getApiKey, PROVIDERS } from './storage.js';
import { DETECT_LANGUAGE_LABEL } from './languages.js';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

function extractTextFromResponse(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return '';
  }

  return parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

async function callGemini(prompt) {
  const apiKey = await getApiKey(PROVIDERS.GEMINI);
  if (!apiKey) {
    throw new Error('Set your Gemini API key in the Translite options page.');
  }

  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }]
        }
      ]
    })
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message || JSON.stringify(body);
    throw new Error(`Gemini request failed (${response.status}): ${message}`);
  }

  const text = extractTextFromResponse(body);
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }

  return text;
}

export async function translateWithGemini(text, fromLang, toLang) {
  if (!text?.trim()) {
    throw new Error('Nothing to translate.');
  }

  const from = fromLang && fromLang !== DETECT_LANGUAGE_LABEL ? fromLang : 'auto-detect';
  const prompt = `Translate from ${from} to ${toLang}: ${text}\nRespond with only the translated text.`;
  return callGemini(prompt);
}

export async function fetchGeminiUsageExamples(text) {
  if (!text?.trim()) {
    throw new Error('Provide a phrase to look up examples.');
  }

  const prompt = `Show 3 example sentences using the phrase: "${text}"`;
  return callGemini(prompt);
}
