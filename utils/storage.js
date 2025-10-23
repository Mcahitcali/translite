const LANGUAGE_STORAGE_KEY = 'translite_language_preferences';
const API_KEYS_STORAGE_KEY = 'translite_api_keys';
const PROVIDER_STORAGE_KEY = 'translite_provider';
const ANALYTICS_STORAGE_KEY = 'translite_analytics';

export const PROVIDERS = {
  OPENROUTER: 'openrouter',
  GEMINI: 'gemini'
};

export const DEFAULT_PROVIDER = PROVIDERS.OPENROUTER;
export const DEFAULT_LANGUAGES = { from: 'English', to: 'Turkish' };

export const DEFAULT_ANALYTICS = {
  totalCharacters: 0,
  totalWords: 0,
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: {
    [PROVIDERS.OPENROUTER]: 0,
    [PROVIDERS.GEMINI]: 0
  },
  floatingIconClicks: 0,
  providers: {
    [PROVIDERS.OPENROUTER]: {
      requests: 0,
      successful: 0,
      failed: 0
    },
    [PROVIDERS.GEMINI]: {
      requests: 0,
      successful: 0,
      failed: 0
    }
  }
};

/**
 * Fetches persisted language preferences or returns defaults.
 */
export async function getStoredLanguages() {
  const stored = await chrome.storage.local.get([LANGUAGE_STORAGE_KEY]);
  return stored[LANGUAGE_STORAGE_KEY] || DEFAULT_LANGUAGES;
}

/**
 * Persists the chosen language pair.
 */
export async function setStoredLanguages(languages) {
  await chrome.storage.local.set({ [LANGUAGE_STORAGE_KEY]: languages });
}

/**
 * Returns the active AI provider identifier.
 */
export async function getProvider() {
  const stored = await chrome.storage.local.get([PROVIDER_STORAGE_KEY]);
  const provider = stored[PROVIDER_STORAGE_KEY];
  return provider === PROVIDERS.GEMINI ? PROVIDERS.GEMINI : PROVIDERS.OPENROUTER;
}

/**
 * Stores the chosen provider.
 */
export async function setProvider(provider) {
  const next = provider === PROVIDERS.GEMINI ? PROVIDERS.GEMINI : PROVIDERS.OPENROUTER;
  await chrome.storage.local.set({ [PROVIDER_STORAGE_KEY]: next });
}

const normalizeKeys = (value) => {
  if (value && typeof value === 'object') {
    return value;
  }
  return {
    [PROVIDERS.OPENROUTER]: '',
    [PROVIDERS.GEMINI]: ''
  };
};

/**
 * Retrieves the API key for the requested provider.
 */
export async function getApiKey(provider = DEFAULT_PROVIDER) {
  const stored = await chrome.storage.local.get([API_KEYS_STORAGE_KEY]);
  const keys = normalizeKeys(stored[API_KEYS_STORAGE_KEY]);
  const key = keys[provider] || '';
  return key.trim().length > 0 ? key.trim() : null;
}

/**
 * Stores or clears the API key for the requested provider.
 */
export async function setApiKey(provider = DEFAULT_PROVIDER, apiKey) {
  const stored = await chrome.storage.local.get([API_KEYS_STORAGE_KEY]);
  const keys = normalizeKeys(stored[API_KEYS_STORAGE_KEY]);
  keys[provider] = apiKey?.trim() || '';
  await chrome.storage.local.set({ [API_KEYS_STORAGE_KEY]: keys });
}

/**
 * Utility for other parts of the extension to subscribe to API key changes.
 */
export function onApiKeyChanged(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[API_KEYS_STORAGE_KEY]) {
      callback(normalizeKeys(changes[API_KEYS_STORAGE_KEY].newValue || {}));
    }
  });
}

/**
 * Gets current analytics data.
 */
export async function getAnalytics() {
  const stored = await chrome.storage.local.get([ANALYTICS_STORAGE_KEY]);
  const analytics = stored[ANALYTICS_STORAGE_KEY];
  
  if (!analytics) {
    return DEFAULT_ANALYTICS;
  }
  
  // Ensure providers object exists for backward compatibility
  if (!analytics.providers) {
    analytics.providers = {
      [PROVIDERS.OPENROUTER]: { requests: 0, successful: 0, failed: 0 },
      [PROVIDERS.GEMINI]: { requests: 0, successful: 0, failed: 0 }
    };
  }
  
  return analytics;
}

/**
 * Tracks a translation request.
 */
export async function trackTranslationRequest(text, provider) {
  const analytics = await getAnalytics();
  const words = text.trim().split(/\s+/).length;
  
  analytics.totalCharacters += text.length;
  analytics.totalWords += words;
  analytics.totalRequests += 1;
  
  if (analytics.providers[provider]) {
    analytics.providers[provider].requests += 1;
  }
  
  await chrome.storage.local.set({ [ANALYTICS_STORAGE_KEY]: analytics });
}

/**
 * Tracks a successful translation.
 */
export async function trackSuccessfulTranslation(provider) {
  const analytics = await getAnalytics();
  analytics.successfulRequests += 1;
  
  if (analytics.providers[provider]) {
    analytics.providers[provider].successful += 1;
  }
  
  await chrome.storage.local.set({ [ANALYTICS_STORAGE_KEY]: analytics });
}

/**
 * Tracks a failed translation.
 */
export async function trackFailedTranslation(provider) {
  const analytics = await getAnalytics();
  if (!analytics.failedRequests[provider]) {
    analytics.failedRequests[provider] = 0;
  }
  analytics.failedRequests[provider] += 1;
  
  if (analytics.providers[provider]) {
    analytics.providers[provider].failed += 1;
  }
  
  await chrome.storage.local.set({ [ANALYTICS_STORAGE_KEY]: analytics });
}

/**
 * Tracks floating icon clicks.
 */
export async function trackFloatingIconClick() {
  const analytics = await getAnalytics();
  analytics.floatingIconClicks += 1;
  await chrome.storage.local.set({ [ANALYTICS_STORAGE_KEY]: analytics });
}

/**
 * Resets all analytics data.
 */
export async function resetAnalytics() {
  await chrome.storage.local.set({ [ANALYTICS_STORAGE_KEY]: DEFAULT_ANALYTICS });
}
