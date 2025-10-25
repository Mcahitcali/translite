import { LANGUAGE_OPTIONS, DETECT_LANGUAGE_LABEL } from '../utils/languages.js';
import { getStoredLanguages, setStoredLanguages, PROVIDERS, DEFAULT_LANGUAGES, recordTranslationLog } from '../utils/storage.js';

const fromSelect = document.getElementById('popupFrom');
const toSelect = document.getElementById('popupTo');
const swapBtn = document.getElementById('popupSwap');
const translateBtn = document.getElementById('popupTranslate');
const openModalBtn = document.getElementById('popupOpenModal');
const openOptionsBtn = document.getElementById('openOptions');
const textArea = document.getElementById('popupText');
const resultEl = document.getElementById('popupResult');
const statusEl = document.getElementById('popupStatus');
const openDictionaryBtn = document.getElementById('openDictionaryBtn');
const studyNowBtn = document.getElementById('studyNowBtn');

let currentFrom = DEFAULT_LANGUAGES.from;
let currentTo = DEFAULT_LANGUAGES.to;

const PROVIDER_LABELS = {
  [PROVIDERS.OPENROUTER]: 'OpenRouter',
  [PROVIDERS.GEMINI]: 'Gemini'
};

function formatProvider(provider) {
  return PROVIDER_LABELS[provider] || PROVIDER_LABELS[PROVIDERS.OPENROUTER];
}
function populateSelects() {
  fromSelect.innerHTML = '';
  toSelect.innerHTML = '';

  [DETECT_LANGUAGE_LABEL, ...LANGUAGE_OPTIONS].forEach((label) => {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    fromSelect.appendChild(option);
  });

  LANGUAGE_OPTIONS.forEach((label) => {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    toSelect.appendChild(option);
  });
}

function showStatus(message, variant = 'info') {
  if (!message) {
    statusEl.hidden = true;
    statusEl.textContent = '';
    statusEl.className = 'status';
    return;
  }

  statusEl.hidden = false;
  statusEl.textContent = message;
  statusEl.className = `status${variant === 'error' ? ' error' : ''}`;
}

function setResult(content) {
  resultEl.textContent = content || 'No translation yet.';
}

function withLoading(isLoading) {
  translateBtn.disabled = isLoading;
  openModalBtn.disabled = isLoading;
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}

async function restorePreferences() {
  populateSelects();
  try {
    const languages = await getStoredLanguages();
    const from = languages?.from && fromSelect.querySelector(`option[value="${languages.from}"]`)
      ? languages.from
      : DEFAULT_LANGUAGES.from;
    const to = languages?.to && toSelect.querySelector(`option[value="${languages.to}"]`)
      ? languages.to
      : DEFAULT_LANGUAGES.to;
    currentFrom = from;
    currentTo = to;
    fromSelect.value = from;
    toSelect.value = to;
  } catch (error) {
    showStatus(`Unable to load saved languages: ${error.message}`, 'error');
  }
}

async function persistLanguages() {
  setStoredLanguages({ from: currentFrom, to: currentTo }).catch(() => {});
}

async function handleTranslate() {
  const text = textArea.value.trim();
  if (!text) {
    showStatus('Please enter text to translate.', 'error');
    return;
  }

  showStatus('Translating…');
  withLoading(true);

  try {
    const response = await sendMessage({
      type: 'TRANSLATE_TEXT',
      text,
      fromLang: currentFrom,
      toLang: currentTo
    });

    if (!response?.ok) {
      throw new Error(response?.error || 'Translation failed.');
    }

    setResult(response.translation);
    showStatus(`Translation ready (${formatProvider(response.provider)}).`);
    try {
      await recordTranslationLog({
        text,
        translation: response.translation,
        from: currentFrom,
        to: currentTo,
        provider: response.provider || '',
        sourceUrl: 'popup',
        sourceTitle: 'Translite Popup'
      });
    } catch (_) {}
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    withLoading(false);
  }
}

async function handleOpenModal() {
  showStatus('');
  withLoading(true);
  try {
    const response = await sendMessage({
      type: 'POPUP_OPEN_MODAL',
      text: textArea.value.trim()
    });
    if (!response?.ok) {
      throw new Error(response?.error || 'Unable to open modal.');
    }
    showStatus('Modal requested on the active tab.');
  } catch (error) {
    showStatus(error.message, 'error');
  } finally {
    withLoading(false);
  }
}

function swapLanguages() {
  if (currentFrom === DETECT_LANGUAGE_LABEL) {
    currentFrom = currentTo;
    currentTo = DEFAULT_LANGUAGES.to;
  } else {
    const temp = currentFrom;
    currentFrom = currentTo;
    currentTo = temp;
  }

  fromSelect.value = currentFrom;
  toSelect.value = currentTo;
  persistLanguages();
}

fromSelect.addEventListener('change', (event) => {
  currentFrom = event.target.value;
  persistLanguages();
});

toSelect.addEventListener('change', (event) => {
  currentTo = event.target.value;
  persistLanguages();
});

swapBtn.addEventListener('click', swapLanguages);
translateBtn.addEventListener('click', handleTranslate);
openModalBtn.addEventListener('click', handleOpenModal);

openOptionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

openDictionaryBtn?.addEventListener('click', async () => {
  try {
    await chrome.storage.local.set({ translite_options_target_tab: 'dictionary' });
  } catch (_) {}
  chrome.runtime.openOptionsPage();
});

studyNowBtn?.addEventListener('click', async () => {
  try {
    await chrome.storage.local.set({ 
      translite_options_target_tab: 'dictionary',
      translite_dictionary_autostart: true
    });
  } catch (_) {}
  chrome.runtime.openOptionsPage();
});

restorePreferences();
