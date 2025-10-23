import { getAnalytics, resetAnalytics, PROVIDERS } from '../utils/storage.js';

// Overall stats
const totalCharactersEl = document.getElementById('totalCharacters');
const totalWordsEl = document.getElementById('totalWords');
const totalRequestsEl = document.getElementById('totalRequests');
const successfulRequestsEl = document.getElementById('successfulRequests');
const totalErrorsEl = document.getElementById('totalErrors');
const floatingIconClicksEl = document.getElementById('floatingIconClicks');

// OpenRouter stats
const openrouterRequestsEl = document.getElementById('openrouterRequests');
const openrouterSuccessfulEl = document.getElementById('openrouterSuccessful');
const openrouterErrorsEl = document.getElementById('openrouterErrors');
const openrouterSuccessRateEl = document.getElementById('openrouterSuccessRate');

// Gemini stats
const geminiRequestsEl = document.getElementById('geminiRequests');
const geminiSuccessfulEl = document.getElementById('geminiSuccessful');
const geminiErrorsEl = document.getElementById('geminiErrors');
const geminiSuccessRateEl = document.getElementById('geminiSuccessRate');

const resetButton = document.getElementById('resetAnalytics');

function calculateSuccessRate(successful, total) {
  if (total === 0) return '0%';
  return `${Math.round((successful / total) * 100)}%`;
}

async function loadAnalytics() {
  try {
    const analytics = await getAnalytics();
    
    // Overall stats
    totalCharactersEl.textContent = analytics.totalCharacters.toLocaleString();
    totalWordsEl.textContent = analytics.totalWords.toLocaleString();
    totalRequestsEl.textContent = analytics.totalRequests.toLocaleString();
    successfulRequestsEl.textContent = analytics.successfulRequests.toLocaleString();
    
    const totalErrors = (analytics.failedRequests?.[PROVIDERS.OPENROUTER] || 0) + 
                        (analytics.failedRequests?.[PROVIDERS.GEMINI] || 0);
    totalErrorsEl.textContent = totalErrors.toLocaleString();
    floatingIconClicksEl.textContent = analytics.floatingIconClicks.toLocaleString();
    
    // OpenRouter stats
    const openrouterData = analytics.providers?.[PROVIDERS.OPENROUTER] || { requests: 0, successful: 0, failed: 0 };
    openrouterRequestsEl.textContent = openrouterData.requests.toLocaleString();
    openrouterSuccessfulEl.textContent = openrouterData.successful.toLocaleString();
    openrouterErrorsEl.textContent = openrouterData.failed.toLocaleString();
    openrouterSuccessRateEl.textContent = calculateSuccessRate(openrouterData.successful, openrouterData.requests);
    
    // Gemini stats
    const geminiData = analytics.providers?.[PROVIDERS.GEMINI] || { requests: 0, successful: 0, failed: 0 };
    geminiRequestsEl.textContent = geminiData.requests.toLocaleString();
    geminiSuccessfulEl.textContent = geminiData.successful.toLocaleString();
    geminiErrorsEl.textContent = geminiData.failed.toLocaleString();
    geminiSuccessRateEl.textContent = calculateSuccessRate(geminiData.successful, geminiData.requests);
  } catch (error) {
    // ignore analytics load errors
  }
}

async function handleResetAnalytics() {
  if (confirm('Are you sure you want to reset all analytics data? This action cannot be undone.')) {
    try {
      await resetAnalytics();
      await loadAnalytics();
      const statusEl = document.getElementById('status');
      if (statusEl) {
        statusEl.hidden = false;
        statusEl.textContent = 'Analytics reset successfully.';
        statusEl.className = 'status';
        setTimeout(() => {
          statusEl.hidden = true;
        }, 3000);
      }
    } catch (error) {
      // ignore reset errors
    }
  }
}

resetButton.addEventListener('click', handleResetAnalytics);

// Listen for storage changes to update analytics in real-time
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.translite_analytics) {
    loadAnalytics();
  }
});

// Load analytics on page load
loadAnalytics();
