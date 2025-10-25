import {
  getStoredLanguages,
  setStoredLanguages,
  getProvider,
  PROVIDERS,
  DEFAULT_LANGUAGES,
  DEFAULT_PROVIDER,
  trackTranslationRequest,
  trackSuccessfulTranslation,
  trackFailedTranslation,
  recordTranslationLog
} from '../utils/storage.js';
import { LANGUAGE_OPTIONS } from '../utils/languages.js';

const statusEl = document.getElementById('statusMessage');
const statusDot = document.getElementById('statusDot');
const providerNameEl = document.getElementById('providerName');
const translationOutput = document.getElementById('translationOutput');
const toSelect = document.getElementById('toLanguage');
const closeBtn = document.getElementById('closeModal');

// New state elements
const modalCard = document.getElementById('modalCard');
const loadingState = document.getElementById('loadingState');
const resultState = document.getElementById('resultState');
const errorState = document.getElementById('errorState');
const errorMessage = document.getElementById('errorMessage');
const resendBtn = document.getElementById('resendBtn');
const modalHeader = document.getElementById('modalHeader');
const headerResult = document.getElementById('headerResult');

const HEADER_CHAR_LIMIT = 90;

// Dragging state
let isDragging = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let typewriterTimeout = null;

let currentFrom = DEFAULT_LANGUAGES.from;
let currentTo = DEFAULT_LANGUAGES.to;
let preferencesReady = false;
let shouldAutoTranslate = false;
let currentProvider = PROVIDERS.GEMINI;
let statusResetTimer;
let currentText = '';
let currentSourceUrl = '';
let currentSourceTitle = '';

// Positioning Constants
const ICON_OFFSET = 44;
const OFFSET = 10;

const PROVIDER_LABELS = {
  [PROVIDERS.OPENROUTER]: 'OpenRouter',
  [PROVIDERS.GEMINI]: 'Gemini'
};

const formatProvider = (provider) => PROVIDER_LABELS[provider] || PROVIDER_LABELS[PROVIDERS.OPENROUTER];

function populateLanguageSelects() {
  toSelect.innerHTML = '';

  const toOptions = [...LANGUAGE_OPTIONS];

  toOptions.forEach((label) => {
    const option = document.createElement('option');
    option.value = label;
    option.textContent = label;
    toSelect.appendChild(option);
  });
}

function setStatus(message = '', variant = 'info', { autoReset = true } = {}) {
  if (statusResetTimer) {
    clearTimeout(statusResetTimer);
    statusResetTimer = null;
  }

  statusEl.textContent = message;
  statusEl.className = `status-note${variant === 'error' ? ' error' : ''}`;

  if (message && variant !== 'error' && autoReset) {
    statusResetTimer = setTimeout(() => {
      statusEl.textContent = '';
      statusEl.className = 'status-note';
      statusResetTimer = null;
    }, 2400);
  }
}

function setBusy(isBusy) {
  statusDot.classList.toggle('is-active', isBusy);
}

function setProvider(provider) {
  currentProvider = provider || currentProvider || DEFAULT_PROVIDER;
  providerNameEl.textContent = formatProvider(currentProvider);
  setStatus('', 'info', { autoReset: false });
}

function animateReveal(element) {
  element.classList.remove('revealed');
  void element.offsetWidth;
  element.classList.add('revealed');
}

function typewriteContent(content) {
  // Clear any pending typewriter animations
  if (typewriterTimeout) {
    clearTimeout(typewriterTimeout);
  }
  
  translationOutput.innerHTML = '';
  const lines = content.split('\n');
  let lineIndex = 0;
  
  function addNextLine() {
    if (lineIndex < lines.length) {
      const line = lines[lineIndex];
      const lineEl = document.createElement('div');
      lineEl.className = 'typing-line';
      lineEl.textContent = line || '\u00a0'; // Non-breaking space for empty lines
      translationOutput.appendChild(lineEl);
      
      lineIndex++;
      typewriterTimeout = setTimeout(addNextLine, 500);
    } else {
      // Update modal height after all lines are added
      updateModalHeight();
    }
  }
  
  addNextLine();
}

function shouldShowInHeader(content) {
  // Check if single line and under character limit
  const lines = content.split('\n');
  return lines.length === 1 && content.length <= HEADER_CHAR_LIMIT;
}

function displayResultInHeader(content) {
  headerResult.textContent = content;
  headerResult.classList.add('visible');
  loadingState.classList.add('hidden');
  resultState.classList.remove('visible');
  errorState.classList.remove('visible');
  
  // Adjust modal height for header result
  setTimeout(() => {
      modalCard.style.height = modalHeader.offsetHeight + 'px';
  }, 350);
}

function displayResultInContent(content) {
  headerResult.classList.remove('visible');
  loadingState.classList.add('hidden');
  resultState.classList.add('visible');
  errorState.classList.remove('visible');
  
  // Start typewriter animation
  typewriteContent(content);
}

function updateModalHeight() {
  requestAnimationFrame(() => {
    const headerHeight = modalHeader.offsetHeight;
    const contentHeight = translationOutput.offsetHeight;
    const totalHeight = headerHeight + contentHeight + 48; // 48px for padding
    
    modalCard.style.height = Math.max(60, totalHeight) + 'px';
  });
}

function updateTranslation(content) {
  if (!content) {
    // Show loading state
    loadingState.classList.remove('hidden');
    headerResult.classList.remove('visible');
    resultState.classList.remove('visible');
    errorState.classList.remove('visible');
    
    // Adjust modal height for loading state
    requestAnimationFrame(() => {
      const headerHeight = modalHeader.offsetHeight;
      modalCard.style.height = headerHeight + 'px';
    });
  } else {
    // Transition to result state
    setTimeout(() => {
      if (shouldShowInHeader(content)) {
        displayResultInHeader(content);
      } else {
        displayResultInContent(content);
      }
    }, 300);
  }
}

function setTranslateLoading(isLoading) {
  // No translate button in the new design
}

function sendMessage(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, resolve);
  });
}

async function handleTranslate(autoTriggered = false) {
  const text = currentText.trim();
  if (!text) {
    if (!autoTriggered) {
      setStatus('Please provide text to translate.', 'error', { autoReset: false });
    }
    return;
  }

  updateTranslation('');
  setBusy(true);
  setStatus(
    autoTriggered
      ? `Translating with ${formatProvider(currentProvider)}…`
      : `Translating with ${formatProvider(currentProvider)}…`,
    'info',
    { autoReset: false }
  );
  setTranslateLoading(true);
  
  // Track translation request
  await trackTranslationRequest(text, currentProvider);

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

    if (response.provider) {
      setProvider(response.provider);
    }

    updateTranslation(response.translation);
    setStatus('Translation complete.', 'info');
    try {
      await recordTranslationLog({
        text: currentText,
        translation: response.translation,
        from: currentFrom,
        to: currentTo,
        provider: response.provider || currentProvider,
        sourceUrl: currentSourceUrl,
        sourceTitle: currentSourceTitle
      });
    } catch (_) {}
    
    // Track successful translation
    await trackSuccessfulTranslation(currentProvider);
  } catch (error) {
    setStatus(error.message, 'error', { autoReset: false });
    showErrorState(error.message);
    
    // Track failed translation
    await trackFailedTranslation(currentProvider);
  } finally {
    setBusy(false);
    setTranslateLoading(false);
  }
}

function applyStoredLanguages(languages) {
  const to = languages?.to && toSelect.querySelector(`option[value="${languages.to}"]`)
    ? languages.to
    : DEFAULT_LANGUAGES.to;
  const from = languages?.from || DEFAULT_LANGUAGES.from;
  currentTo = to;
  currentFrom = from;
  toSelect.value = to;
}

async function restorePreferences() {
  populateLanguageSelects();
  const [languages, provider] = await Promise.all([
    getStoredLanguages(),
    getProvider().catch(() => DEFAULT_PROVIDER)
  ]);
  applyStoredLanguages(languages);
  setProvider(provider);
  setStatus('', 'info', { autoReset: false });
  preferencesReady = true;
  triggerAutoTranslate();
}

function persistPreferences() {
  setStoredLanguages({ from: currentFrom, to: currentTo }).catch(() => {
    // Storage errors are non-critical in this context.
  });
}

function closeModal() {
  window.parent.postMessage({ type: 'TRANSLLITE_CLOSE_MODAL' }, '*');
}

function requestAutoTranslate() {
  shouldAutoTranslate = true;
  triggerAutoTranslate();
}

function resetModalToLoadingState() {
  // Clear any pending typewriter animations
  if (typewriterTimeout) {
    clearTimeout(typewriterTimeout);
  }
  
  loadingState.classList.remove('hidden');
  headerResult.classList.remove('visible');
  resultState.classList.remove('visible');
  errorState.classList.remove('visible');
  translationOutput.innerHTML = '';
  headerResult.textContent = '';
  
  // Adjust modal height for loading state
  requestAnimationFrame(() => {
    const headerHeight = modalHeader.offsetHeight;
    modalCard.style.height = headerHeight + 'px';
  });
}

function showErrorState(message) {
  // Clear any pending typewriter animations
  if (typewriterTimeout) {
    clearTimeout(typewriterTimeout);
  }
  
  loadingState.classList.add('hidden');
  headerResult.classList.remove('visible');
  resultState.classList.remove('visible');
  errorState.classList.add('visible');
  errorMessage.textContent = message;
  
  // Adjust modal height for error state
  requestAnimationFrame(() => {
    const contentHeight = errorState.offsetHeight;
    const headerHeight = modalHeader.offsetHeight;
    const totalHeight = headerHeight + contentHeight + 48;
    modalCard.style.height = Math.max(115, totalHeight) + 'px';
  });
}

function triggerAutoTranslate() {
  if (!shouldAutoTranslate || !preferencesReady) {
    return;
  }

  if (!currentText.trim()) {
    return;
  }

  shouldAutoTranslate = false;
  handleTranslate(true);
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || !event.data) {
    return;
  }

  if (event.data.type === 'TRANSLLITE_MODAL_PREFILL') {
    const incoming = event.data.payload?.text || '';
    const incomingPos = event.data.payload?.position || null;
    const incomingUrl = event.data.payload?.sourceUrl || '';
    const incomingTitle = event.data.payload?.sourceTitle || '';
    if (incoming) {
      currentText = incoming;
      currentSourceUrl = incomingUrl;
      currentSourceTitle = incomingTitle;
      setStatus('', 'info', { autoReset: false });
      
      // Always auto-translate when text is provided
      resetModalToLoadingState();
      // Position modal near the provided coordinates (icon)
      if (incomingPos && Number.isFinite(incomingPos.x) && Number.isFinite(incomingPos.y)) {
        requestAnimationFrame(() => {
          try {
            const cardHeight = modalCard.offsetHeight || 60;
            const cardWidth = modalCard.offsetWidth || 60;
            const desiredLeft = Math.max(8, Math.min(window.innerWidth - cardWidth - OFFSET, incomingPos.x + OFFSET));
            const desiredTop = Math.max(8, Math.min(window.innerHeight - cardHeight - ICON_OFFSET - OFFSET, incomingPos.y - ICON_OFFSET));
            modalCard.style.top = `${desiredTop}px`;
            modalCard.style.left = `${desiredLeft}px`;
          } catch (_) {
            // noop positioning errors
          }
        });
      }
      requestAutoTranslate();
    } else {
      // If no text is provided, show error
      showErrorState('No text selected for translation.');
    }
  }
});

// Removed translate button listener - auto translates now
closeBtn.addEventListener('click', closeModal);
resendBtn.addEventListener('click', () => handleTranslate(false));

toSelect.addEventListener('change', (event) => {
  currentTo = event.target.value;
  persistPreferences();
});

// Close when clicking outside the modal card (anywhere in iframe body not within .modal-card)
document.addEventListener('mousedown', (e) => {
  if (!modalCard.contains(e.target)) {
    closeModal();
  }
});

document.addEventListener('touchstart', (e) => {
  if (!modalCard.contains(e.target)) {
    closeModal();
  }
}, { passive: true });

// Draggable modal functionality
modalHeader.addEventListener('mousedown', (e) => {
  isDragging = true;
  modalCard.classList.add('dragging');
  
  const rect = modalCard.parentElement.getBoundingClientRect();
  dragOffsetX = e.clientX - rect.left;
  dragOffsetY = e.clientY - rect.top;
  
  e.preventDefault();
});

document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  
  const newX = e.clientX - dragOffsetX;
  const newY = e.clientY - dragOffsetY;
  
  modalCard.parentElement.style.transform = `translate(${newX}px, ${newY}px)`;
});

document.addEventListener('mouseup', () => {
  if (isDragging) {
    isDragging = false;
    modalCard.classList.remove('dragging');
  }
});


setStatus('', 'info', { autoReset: false });
restorePreferences().then(() => {
  // Initialize with loading state visible
  loadingState.classList.remove('hidden');
  headerResult.classList.remove('visible');
  resultState.classList.remove('visible');
  errorState.classList.remove('visible');
  
  // Adjust modal height for loading state
  requestAnimationFrame(() => {
    const headerHeight = modalHeader.offsetHeight;
    modalCard.style.height = headerHeight + 'px';
  });
});

// Cleanup on unload
window.addEventListener('beforeunload', () => {
  if (typewriterTimeout) {
    clearTimeout(typewriterTimeout);
  }
});

// Initialize error state as hidden
errorState.classList.remove('visible');
headerResult.classList.remove('visible');
