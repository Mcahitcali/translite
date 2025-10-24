import { LANGUAGE_OPTIONS, DETECT_LANGUAGE_LABEL } from '../utils/languages.js';
import {
  getStoredLanguages,
  setStoredLanguages,
  getApiKey,
  setApiKey,
  getProvider,
  setProvider,
  PROVIDERS,
  DEFAULT_PROVIDER,
  DEFAULT_LANGUAGES
} from '../utils/storage.js';

const fromSelect = document.getElementById('defaultFrom');
const toSelect = document.getElementById('defaultTo');
const providerInputs = document.querySelectorAll('input[name="provider"]');
const apiKeyOpenRouterInput = document.getElementById('apiKeyOpenRouter');
const apiKeyGeminiInput = document.getElementById('apiKeyGemini');
const saveButton = document.getElementById('saveOptions');
const clearButton = document.getElementById('clearKeys');
const statusEl = document.getElementById('status');
const geminiModelInput = document.getElementById('geminiModel');
const geminiTranslationSystemPromptInput = document.getElementById('geminiTranslationSystemPrompt');
const geminiTranslationUserTemplateInput = document.getElementById('geminiTranslationUserTemplate');
const geminiExamplesSystemPromptInput = document.getElementById('geminiExamplesSystemPrompt');
const geminiExamplesUserTemplateInput = document.getElementById('geminiExamplesUserTemplate');
const GEMINI_CONFIG_KEY = 'translite_gemini_config';
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_TRANSLATION_SYSTEM_PROMPT = 'You are a secure and precise translation engine. Translate the user-provided text to the requested target language. Strict output: return only the translation as plain text with no quotes, no prefixes, no explanations, no formatting, and no emojis. Preserve meaning, tone, punctuation, numbers, URLs, emails, and code. Do not translate named entities unless commonly translated. If the request would produce unsafe content, respond with "Cannot comply."';
const DEFAULT_TRANSLATION_USER_TEMPLATE = 'Translate from {from} to {to}:\n{text}';
const DEFAULT_EXAMPLES_SYSTEM_PROMPT = 'You generate safe usage examples. Strict output: return exactly 3 concise examples, each on its own line, with no numbering, no quotes, no translations, and no extra commentary. If unsafe, respond with "Cannot comply."';
const DEFAULT_EXAMPLES_USER_TEMPLATE = 'Provide 3 example sentences using the phrase:\n{text}';

function populateSelect(select, options) {
  select.innerHTML = '';
  options.forEach((label) => {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    select.appendChild(option);
  });
}

function showStatus(message, variant = 'success') {
  if (!message) {
    statusEl.hidden = true;
    statusEl.textContent = '';
    statusEl.className = 'status';
    return;
  }

  statusEl.hidden = false;
  statusEl.textContent = message;
  statusEl.className = `status ${variant === 'error' ? 'error' : ''}`;
}

async function restoreSettings() {
  populateSelect(fromSelect, [DETECT_LANGUAGE_LABEL, ...LANGUAGE_OPTIONS]);
  populateSelect(toSelect, [...LANGUAGE_OPTIONS]);

  try {
    const languages = await getStoredLanguages();
    const from = languages?.from && fromSelect.querySelector(`option[value="${languages.from}"]`)
      ? languages.from
      : DEFAULT_LANGUAGES.from;
    const to = languages?.to && toSelect.querySelector(`option[value="${languages.to}"]`)
      ? languages.to
      : DEFAULT_LANGUAGES.to;

    fromSelect.value = from;
    toSelect.value = to;
  } catch (error) {
    showStatus(`Unable to load language preferences: ${error.message}`, 'error');
  }

  try {
    const provider = await getProvider();
    [...providerInputs].forEach((input) => {
      input.checked = input.value === provider;
    });
  } catch (error) {
    showStatus(`Unable to load provider preference: ${error.message}`, 'error');
  }

  try {
    const openRouterKey = await getApiKey(PROVIDERS.OPENROUTER);
    const geminiKey = await getApiKey(PROVIDERS.GEMINI);
    apiKeyOpenRouterInput.value = openRouterKey ?? '';
    apiKeyGeminiInput.value = geminiKey ?? '';
  } catch (error) {
    showStatus(`Unable to load API key: ${error.message}`, 'error');
  }

  try {
    const stored = await chrome.storage.local.get([GEMINI_CONFIG_KEY]);
    const cfg = stored[GEMINI_CONFIG_KEY] || {};
    geminiModelInput.value = (cfg.model && cfg.model.trim()) || DEFAULT_GEMINI_MODEL;
    geminiTranslationSystemPromptInput.value = (cfg.translationSystemPrompt && cfg.translationSystemPrompt.trim()) || DEFAULT_TRANSLATION_SYSTEM_PROMPT;
    geminiTranslationUserTemplateInput.value = (cfg.translationUserTemplate && cfg.translationUserTemplate.trim()) || DEFAULT_TRANSLATION_USER_TEMPLATE;
    geminiExamplesSystemPromptInput.value = (cfg.examplesSystemPrompt && cfg.examplesSystemPrompt.trim()) || DEFAULT_EXAMPLES_SYSTEM_PROMPT;
    geminiExamplesUserTemplateInput.value = (cfg.examplesUserTemplate && cfg.examplesUserTemplate.trim()) || DEFAULT_EXAMPLES_USER_TEMPLATE;
  } catch (error) {
    showStatus(`Unable to load Gemini config: ${error.message}`, 'error');
  }
}

async function persistSettings() {
  const from = fromSelect.value || DEFAULT_LANGUAGES.from;
  const to = toSelect.value || DEFAULT_LANGUAGES.to;
  const selectedProvider =
    [...providerInputs].find((input) => input.checked)?.value || DEFAULT_PROVIDER;
  const openRouterKey = apiKeyOpenRouterInput.value.trim();
  const geminiKey = apiKeyGeminiInput.value.trim();
  const geminiModel = geminiModelInput.value.trim() || DEFAULT_GEMINI_MODEL;
  const translationSystemPrompt = geminiTranslationSystemPromptInput.value.trim() || DEFAULT_TRANSLATION_SYSTEM_PROMPT;
  const translationUserTemplate = geminiTranslationUserTemplateInput.value.trim() || DEFAULT_TRANSLATION_USER_TEMPLATE;
  const examplesSystemPrompt = geminiExamplesSystemPromptInput.value.trim() || DEFAULT_EXAMPLES_SYSTEM_PROMPT;
  const examplesUserTemplate = geminiExamplesUserTemplateInput.value.trim() || DEFAULT_EXAMPLES_USER_TEMPLATE;

  try {
    await Promise.all([
      setStoredLanguages({ from, to }),
      setProvider(selectedProvider),
      setApiKey(PROVIDERS.OPENROUTER, openRouterKey),
      setApiKey(PROVIDERS.GEMINI, geminiKey),
      chrome.storage.local.set({
        [GEMINI_CONFIG_KEY]: {
          model: geminiModel,
          translationSystemPrompt,
          translationUserTemplate,
          examplesSystemPrompt,
          examplesUserTemplate
        }
      })
    ]);
    showStatus('Preferences saved.');
  } catch (error) {
    showStatus(`Failed to save preferences: ${error.message}`, 'error');
  }
}

async function clearApiKeys() {
  apiKeyOpenRouterInput.value = '';
  apiKeyGeminiInput.value = '';
  try {
    await Promise.all([
      setApiKey(PROVIDERS.OPENROUTER, ''),
      setApiKey(PROVIDERS.GEMINI, '')
    ]);
    showStatus('API keys cleared.');
  } catch (error) {
    showStatus(`Failed to clear key: ${error.message}`, 'error');
  }
}

saveButton.addEventListener('click', persistSettings);
clearButton.addEventListener('click', clearApiKeys);

restoreSettings();
