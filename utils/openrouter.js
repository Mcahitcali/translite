import { getApiKey, PROVIDERS } from './storage.js';
import { DETECT_LANGUAGE_LABEL } from './languages.js';

const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';

/**
 * Performs the network request to OpenRouter using the stored API key.
 */
async function callOpenRouter(messages) {
  const apiKey = await getApiKey(PROVIDERS.OPENROUTER);
  if (!apiKey) {
    throw new Error('Set your OpenRouter API key in the Translite options page.');
  }

  const response = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: DEFAULT_MODEL,
      messages
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenRouter request failed (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenRouter returned an empty response.');
  }

  return content.trim();
}

/**
 * Requests a translation for the provided text.
 */
export async function translateWithOpenRouter(text, fromLang, toLang) {
  if (!text?.trim()) {
    throw new Error('Nothing to translate.');
  }

  const from = fromLang && fromLang !== DETECT_LANGUAGE_LABEL ? fromLang : 'auto-detect';
  const messages = [
    {
      role: 'system',
      content: 'You are a precise translation assistant. Respond with only the translated text unless asked otherwise.'
    },
    {
      role: 'user',
      content: `Translate from ${from} to ${toLang}: ${text}`
    }
  ];

  return callOpenRouter(messages);
}

/**
 * Requests three contextual usage examples for the provided phrase.
 */
export async function fetchOpenRouterUsageExamples(text) {
  if (!text?.trim()) {
    throw new Error('Provide a phrase to look up examples.');
  }

  const messages = [
    {
      role: 'system',
      content: 'You provide short, informative usage examples.'
    },
    {
      role: 'user',
      content: `Show 3 example sentences using the phrase: "${text}"`
    }
  ];

  return callOpenRouter(messages);
}
