import { translateWithOpenRouter, fetchOpenRouterUsageExamples } from './utils/openrouter.js';
import { translateWithGemini, fetchGeminiUsageExamples } from './utils/gemini.js';
import { getProvider, PROVIDERS, trackFloatingIconClick } from './utils/storage.js';

/**
 * Creates context menus and any other install-time artifacts.
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translite-translate-selection',
    title: 'Translate selection with Translite',
    contexts: ['selection']
  });
});

/**
 * Promisified wrapper around chrome.tabs.sendMessage for easier async/await use.
 */
const sendMessageToTab = (tabId, message) =>
  new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        reject(lastError);
        return;
      }
      resolve(response);
    });
  });

const PROVIDER_HANDLERS = {
  [PROVIDERS.OPENROUTER]: {
    translate: translateWithOpenRouter,
    examples: fetchOpenRouterUsageExamples
  },
  [PROVIDERS.GEMINI]: {
    translate: translateWithGemini,
    examples: fetchGeminiUsageExamples
  }
};

function getProviderHandlers(provider) {
  return PROVIDER_HANDLERS[provider] || PROVIDER_HANDLERS[PROVIDERS.OPENROUTER];
}

/**
 * When the user triggers the custom context menu, forward the selection to the tab.
 */
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translite-translate-selection' && tab?.id) {
    sendMessageToTab(tab.id, {
      type: 'TRANSLLITE_OPEN_MODAL',
      payload: {
        text: info.selectionText ?? '',
        autoTranslate: true
      }
    }).catch(() => {
      // Content scripts might not be injected yet; ignore errors here.
    });
  }
});

/**
 * Handles runtime messages coming from the content script, modal, or popup.
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const respond = (result) => {
    sendResponse(result);
  };

  if (message?.type === 'TRANSLATE_TEXT') {
    (async () => {
      try {
        const provider = await getProvider();
        const translation = await getProviderHandlers(provider).translate(
          message.text,
          message.fromLang,
          message.toLang
        );
        respond({ ok: true, translation, provider });
      } catch (error) {
        respond({ ok: false, error: error?.message || 'Translation failed.' });
      }
    })();
    return true;
  }

  if (message?.type === 'FETCH_USAGE_EXAMPLES') {
    (async () => {
      try {
        const provider = await getProvider();
        const examples = await getProviderHandlers(provider).examples(message.text);
        respond({ ok: true, examples, provider });
      } catch (error) {
        respond({ ok: false, error: error?.message || 'Unable to load examples.' });
      }
    })();
    return true;
  }

  if (message?.type === 'POPUP_OPEN_MODAL') {
    (async () => {
      try {
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (activeTab?.id) {
          await sendMessageToTab(activeTab.id, {
            type: 'TRANSLLITE_OPEN_MODAL',
            payload: { text: message.text ?? '', autoTranslate: true }
          });
        }
        respond({ ok: true });
      } catch (error) {
        respond({ ok: false, error: error?.message || 'Unable to open modal.' });
      }
    })();
    return true;
  }

  if (message?.type === 'TRACK_FLOATING_ICON_CLICK') {
    (async () => {
      try {
        await trackFloatingIconClick();
        respond({ ok: true });
      } catch (error) {
        respond({ ok: false, error: error?.message || 'Failed to track click.' });
      }
    })();
    return true;
  }

  return false;
});
