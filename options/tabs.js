const navItems = document.querySelectorAll('.nav-item');
const tabContents = document.querySelectorAll('.tab-content');

navItems.forEach((item) => {
  item.addEventListener('click', () => {
    const tabName = item.getAttribute('data-tab');

    // Remove active class from all nav items and contents
    navItems.forEach((nav) => nav.classList.remove('active'));
    tabContents.forEach((content) => content.classList.remove('active'));

    // Add active class to clicked nav item and corresponding content
    item.classList.add('active');
    document.getElementById(`${tabName}-tab`).classList.add('active');

    // Save tab preference
    localStorage.setItem('translite_active_tab', tabName);
  });
});

// Restore tab preference on page load
const savedTab = localStorage.getItem('translite_active_tab') || 'settings';
const savedItem = document.querySelector(`.nav-item[data-tab="${savedTab}"]`);
if (savedItem) {
  savedItem.click();
}
