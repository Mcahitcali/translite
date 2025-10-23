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
}

async function persistSettings() {
  const from = fromSelect.value || DEFAULT_LANGUAGES.from;
  const to = toSelect.value || DEFAULT_LANGUAGES.to;
  const selectedProvider =
    [...providerInputs].find((input) => input.checked)?.value || DEFAULT_PROVIDER;
  const openRouterKey = apiKeyOpenRouterInput.value.trim();
  const geminiKey = apiKeyGeminiInput.value.trim();

  try {
    await Promise.all([
      setStoredLanguages({ from, to }),
      setProvider(selectedProvider),
      setApiKey(PROVIDERS.OPENROUTER, openRouterKey),
      setApiKey(PROVIDERS.GEMINI, geminiKey)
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
