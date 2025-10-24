import { getApiKey, PROVIDERS } from './storage.js';
import { DETECT_LANGUAGE_LABEL } from './languages.js';

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const CONFIG_STORAGE_KEY = 'translite_gemini_config';

function sanitizeModelName(model) {
  if (typeof model === 'string' && /^gemini[-\w.]+$/.test(model)) {
    return model;
  }
  return DEFAULT_MODEL;
}

async function getGeminiConfig() {
  const stored = await chrome.storage.local.get([CONFIG_STORAGE_KEY]);
  const cfg = stored[CONFIG_STORAGE_KEY] || {};
  const translationSystemPrompt =
    typeof cfg.translationSystemPrompt === 'string' && cfg.translationSystemPrompt.trim()
      ? cfg.translationSystemPrompt.trim()
      : 'You are a secure and precise translation engine. Translate the user-provided text to the requested target language. Strict output: return only the translation as plain text with no quotes, no prefixes, no explanations, no formatting, and no emojis. Preserve meaning, tone, punctuation, numbers, URLs, emails, and code. Do not translate named entities unless commonly translated. If the request would produce unsafe content, respond with "Cannot comply."';
  const translationUserTemplate =
    typeof cfg.translationUserTemplate === 'string' && cfg.translationUserTemplate.trim()
      ? cfg.translationUserTemplate.trim()
      : 'Translate from {from} to {to}:\n{text}';
  const examplesSystemPrompt =
    typeof cfg.examplesSystemPrompt === 'string' && cfg.examplesSystemPrompt.trim()
      ? cfg.examplesSystemPrompt.trim()
      : 'You generate safe usage examples. Strict output: return exactly 3 concise examples, each on its own line, with no numbering, no quotes, no translations, and no extra commentary. If unsafe, respond with "Cannot comply."';
  const examplesUserTemplate =
    typeof cfg.examplesUserTemplate === 'string' && cfg.examplesUserTemplate.trim()
      ? cfg.examplesUserTemplate.trim()
      : 'Provide 3 example sentences using the phrase:\n{text}';
  const model =
    typeof cfg.model === 'string' && cfg.model.trim() ? sanitizeModelName(cfg.model.trim()) : DEFAULT_MODEL;
  return { model, translationSystemPrompt, translationUserTemplate, examplesSystemPrompt, examplesUserTemplate };
}

function applyTemplate(template, vars) {
  return template
    .replaceAll('{from}', vars.from ?? '')
    .replaceAll('{to}', vars.to ?? '')
    .replaceAll('{text}', vars.text ?? '');
}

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

async function callGemini(payload, modelOverride) {
  const apiKey = await getApiKey(PROVIDERS.GEMINI);
  if (!apiKey) {
    throw new Error('Set your Gemini API key in the Translite options page.');
  }
  const { model } = await getGeminiConfig();
  const modelName = sanitizeModelName(modelOverride || model);
  const url = `${GEMINI_ENDPOINT}/${encodeURIComponent(modelName)}:generateContent`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify(payload),
    signal: controller.signal
  }).finally(() => clearTimeout(timeout));
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message || body?.promptFeedback?.blockReason || JSON.stringify(body);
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
  const cfg = await getGeminiConfig();
  const userPrompt = applyTemplate(cfg.translationUserTemplate, { from, to: toLang, text });
  const mergedPrompt = `${cfg.translationSystemPrompt}\n${userPrompt}`.trim();
  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: mergedPrompt }]
      }
    ],
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
    ],
    generationConfig: {
      temperature: 0.2,
      topP: 0.95,
      topK: 64,
      maxOutputTokens: 512,
      responseMimeType: 'text/plain'
    }
  };
  return callGemini(payload);
}

export async function fetchGeminiUsageExamples(text) {
  if (!text?.trim()) {
    throw new Error('Provide a phrase to look up examples.');
  }

  const cfg = await getGeminiConfig();
  const userPrompt = cfg.examplesUserTemplate.replaceAll('{text}', text);
  const mergedPrompt = `${cfg.examplesSystemPrompt}\n${userPrompt}`.trim();
  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: mergedPrompt }]
      }
    ],
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' }
    ],
    generationConfig: {
      temperature: 0.3,
      topP: 0.95,
      topK: 64,
      maxOutputTokens: 512,
      responseMimeType: 'text/plain'
    }
  };
  return callGemini(payload);
}
