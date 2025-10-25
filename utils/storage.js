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

const DICTIONARY_STORAGE_KEY = 'translite_dictionary';
const DEFAULT_DICTIONARY = { entries: [] };

function normalizeKeyText(text) {
  if (!text) return '';
  return text.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function buildEntryId(text, to) {
  return `${to}||${normalizeKeyText(text)}`;
}

function parseHost(url) {
  try {
    const u = new URL(url);
    return u.host || '';
  } catch {
    return '';
  }
}

export async function getDictionary() {
  const stored = await chrome.storage.local.get([DICTIONARY_STORAGE_KEY]);
  const dict = stored[DICTIONARY_STORAGE_KEY];
  if (!dict || !Array.isArray(dict.entries)) {
    return { ...DEFAULT_DICTIONARY };
  }
  return dict;
}

async function setDictionary(dict) {
  await chrome.storage.local.set({ [DICTIONARY_STORAGE_KEY]: dict });
}

/**
 * Records (or merges into) a dictionary entry when a translation succeeds.
 * Trim very long fields to avoid exceeding storage limits.
 */
export async function recordTranslationLog({
  text = '',
  translation = '',
  from = '',
  to = '',
  provider = '',
  sourceUrl = '',
  sourceTitle = ''
} = {}) {
  const now = Date.now();
  const safeText = String(text).slice(0, 4000);
  const safeTranslation = String(translation).slice(0, 4000);
  const wordCount = safeText.trim().split(/\s+/).filter(Boolean).length;
  if (safeText.length > 60 || wordCount > 6) {
    return;
  }
  const id = buildEntryId(safeText, to || '');
  const host = parseHost(sourceUrl);

  const dict = await getDictionary();
  const entries = Array.isArray(dict.entries) ? dict.entries : [];
  const index = entries.findIndex((e) => e.id === id);

  if (index >= 0) {
    const existing = entries[index];
    entries[index] = {
      ...existing,
      text: safeText,
      translation: safeTranslation || existing.translation || '',
      from: from || existing.from || '',
      to: to || existing.to || '',
      provider: provider || existing.provider || '',
      sourceUrl: sourceUrl || existing.sourceUrl || '',
      sourceHost: host || existing.sourceHost || '',
      sourceTitle: sourceTitle || existing.sourceTitle || '',
      count: (existing.count || 0) + 1,
      lastSeen: now
    };
  } else {
    const entry = {
      id,
      text: safeText,
      translation: safeTranslation,
      from: from || '',
      to: to || '',
      provider: provider || '',
      sourceUrl: sourceUrl || '',
      sourceHost: host,
      sourceTitle: sourceTitle || '',
      count: 1,
      createdAt: now,
      lastSeen: now,
      starred: false,
      srs: {
        streak: 0,
        correct: 0,
        lastReviewedAt: 0,
        nextReviewAt: 0
      }
    };
    entries.push(entry);
  }

  const MAX_ENTRIES = 2000;
  if (entries.length > MAX_ENTRIES) {
    entries.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    while (entries.length > MAX_ENTRIES) entries.shift();
  }

  await setDictionary({ entries });
}

export async function updateDictionaryEntry(id, updates = {}) {
  const dict = await getDictionary();
  const entries = Array.isArray(dict.entries) ? dict.entries : [];
  const index = entries.findIndex((e) => e.id === id);
  if (index < 0) return;
  entries[index] = { ...entries[index], ...updates };
  await setDictionary({ entries });
}

export async function toggleStarDictionaryEntry(id) {
  const dict = await getDictionary();
  const entries = Array.isArray(dict.entries) ? dict.entries : [];
  const index = entries.findIndex((e) => e.id === id);
  if (index < 0) return;
  const current = entries[index];
  entries[index] = { ...current, starred: !current.starred };
  await setDictionary({ entries });
}

export async function deleteDictionaryEntry(id) {
  const dict = await getDictionary();
  const entries = Array.isArray(dict.entries) ? dict.entries : [];
  const next = entries.filter((e) => e.id !== id);
  await setDictionary({ entries: next });
}

export async function clearDictionary() {
  await setDictionary({ ...DEFAULT_DICTIONARY });
}

export async function importDictionary(data, { merge = true } = {}) {
  const incoming = data && Array.isArray(data.entries) ? data.entries : [];
  if (!merge) {
    await setDictionary({ entries: incoming });
    return;
  }

  const dict = await getDictionary();
  const map = new Map();
  for (const e of (dict.entries || [])) map.set(e.id, e);
  for (const e of incoming) {
    if (!e || !e.id) continue;
    const prev = map.get(e.id);
    if (!prev) {
      map.set(e.id, e);
    } else {
      map.set(e.id, {
        ...prev,
        ...e,
        count: Math.max(prev.count || 0, e.count || 0),
        createdAt: Math.min(prev.createdAt || Date.now(), e.createdAt || Date.now()),
        lastSeen: Math.max(prev.lastSeen || 0, e.lastSeen || 0)
      });
    }
  }
  await setDictionary({ entries: Array.from(map.values()) });
}
