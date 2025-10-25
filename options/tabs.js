const navItems = document.querySelectorAll('.nav-item');
const tabContents = document.querySelectorAll('.tab-content');

function activateTab(tabName) {
  const item = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
  const content = document.getElementById(`${tabName}-tab`);
  if (!item || !content) return;
  navItems.forEach((nav) => nav.classList.remove('active'));
  tabContents.forEach((c) => c.classList.remove('active'));
  item.classList.add('active');
  content.classList.add('active');
  localStorage.setItem('translite_active_tab', tabName);
  try { history.replaceState(null, '', `#${tabName}`); } catch (_) {}
}

navItems.forEach((item) => {
  item.addEventListener('click', () => {
    const tabName = item.getAttribute('data-tab');
    activateTab(tabName);
  });
});

async function restoreInitialTab() {
  let target = (location.hash || '').replace('#', '');
  if (!target) {
    try {
      const stored = await chrome.storage.local.get(['translite_options_target_tab']);
      if (stored.translite_options_target_tab) {
        target = stored.translite_options_target_tab;
        await chrome.storage.local.remove(['translite_options_target_tab']);
      }
    } catch (_) {}
  }
  if (!target) {
    target = localStorage.getItem('translite_active_tab') || 'settings';
  }
  activateTab(target);
}

restoreInitialTab();
