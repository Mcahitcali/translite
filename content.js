(function () {
  if (window.__transliteInitialized) {
    return;
  }
  window.__transliteInitialized = true;

  const extensionOrigin = new URL(chrome.runtime.getURL('')).origin;
  const overlayId = 'translite-modal-overlay';
  const iconId = 'translite-floating-icon';

  let floatingIcon;
  let overlay;
  let modalFrame;
  let lastSelectionText = '';
  let pendingMessage = null;

  /**
   * Lazily creates the floating action icon.
   */
  function getFloatingIcon() {
    if (floatingIcon) {
      return floatingIcon;
    }

    floatingIcon = document.createElement('button');
    floatingIcon.id = iconId;
    floatingIcon.type = 'button';
    floatingIcon.title = 'Translate selection with Translite';
    floatingIcon.setAttribute('aria-label', 'Translate with Translite');
    // Use extension icon image with an <img> for reliable rendering
    const iconUrl = chrome.runtime.getURL('assets/icon-48.png');
    floatingIcon.textContent = '';
    Object.assign(floatingIcon.style, {
      position: 'absolute',
      zIndex: '2147483647',
      width: '44px',
      height: '44px',
      padding: '0',
      borderRadius: '50%',
      background: '#ffffff',
      color: 'transparent',
      display: 'none',
      cursor: 'pointer',
      boxShadow: '0 10px 20px rgba(15, 23, 42, 0.25)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backdropFilter: 'blur(6px)',
      transition: 'transform .15s ease, box-shadow .2s ease, background .2s ease, border-color .2s ease'
    });

    const img = document.createElement('img');
    img.src = iconUrl;
    img.alt = 'Translite';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'contain';
    img.style.objectPosition = 'center';
    img.style.objectOrigin = 'center';
    img.style.objectClip = 'content-box';
    img.style.borderRadius = '50%';
    img.style.display = 'block';
    img.style.pointerEvents = 'none';
    floatingIcon.appendChild(img);

    // Hover/active effects
    floatingIcon.addEventListener('mouseenter', () => {
      floatingIcon.style.transform = 'translateY(-2px) scale(1.03)';
      floatingIcon.style.boxShadow = '0 14px 24px rgba(15, 23, 42, 0.33)';
    });
    floatingIcon.addEventListener('mouseleave', () => {
      floatingIcon.style.transform = 'none';
      floatingIcon.style.boxShadow = '0 10px 20px rgba(15, 23, 42, 0.25)';
    });

    floatingIcon.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!lastSelectionText.trim()) {
        hideFloatingIcon();
        return;
      }
      
      // Track floating icon click via background script
      chrome.runtime.sendMessage({ type: 'TRACK_FLOATING_ICON_CLICK' });
      
      // Determine icon position relative to viewport
      const rect = floatingIcon.getBoundingClientRect();
      const position = { x: Math.round(rect.left), y: Math.round(rect.bottom) };

      showModal(lastSelectionText, { autoTranslate: true, position });
    });

    document.body.appendChild(floatingIcon);
    return floatingIcon;
  }

  function hideFloatingIcon() {
    if (floatingIcon) {
      floatingIcon.style.display = 'none';
    }
  }

  /**
   * Creates the overlay iframe container on demand.
   */
  function ensureOverlay() {
    if (overlay) {
      return overlay;
    }

    overlay = document.createElement('div');
    overlay.id = overlayId;
    Object.assign(overlay.style, {
      position: 'fixed',
      inset: '0',
      zIndex: '2147483647',
      backgroundColor: 'transparent',
      display: 'none',
      alignItems: 'center',
      justifyContent: 'center'
    });

    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) {
        closeModal();
      }
    });

    modalFrame = document.createElement('iframe');
    modalFrame.src = chrome.runtime.getURL('modal/modal.html');
    modalFrame.style.border = 'none';
    modalFrame.style.width = '100vw';
    modalFrame.style.height = '100vh';
    modalFrame.setAttribute('allow', 'clipboard-read; clipboard-write');

    modalFrame.addEventListener('load', () => {
      modalFrame.dataset.ready = 'true';
      if (pendingMessage) {
        modalFrame.contentWindow.postMessage(pendingMessage, extensionOrigin);
        pendingMessage = null;
      }
    });

    overlay.appendChild(modalFrame);
    document.body.appendChild(overlay);
    return overlay;
  }

  /**
   * Sends a prefill message to the modal iframe once it is ready.
   */
  function sendModalPrefill(text, options = {}) {
    const message = {
      type: 'TRANSLLITE_MODAL_PREFILL',
      payload: {
        text,
        autoTranslate: Boolean(options.autoTranslate),
        position: options.position || null,
        sourceUrl: window.location.href,
        sourceTitle: document.title
      }
    };

    if (modalFrame?.contentWindow && modalFrame.dataset.ready === 'true') {
      modalFrame.contentWindow.postMessage(message, extensionOrigin);
    } else {
      pendingMessage = message;
    }
  }

  function showModal(text, options = {}) {
    ensureOverlay();
    hideFloatingIcon();
    overlay.style.display = 'flex';
    sendModalPrefill(text, options);
  }

  function closeModal() {
    if (overlay) {
      overlay.style.display = 'none';
    }
  }

  /**
   * Monitors selections to position the floating icon.
   */
  function handleMouseUp(event) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      hideFloatingIcon();
      lastSelectionText = '';
      return;
    }

    const text = selection.toString().trim();
    if (!text) {
      hideFloatingIcon();
      lastSelectionText = '';
      return;
    }

    let rect;
    try {
      rect = selection.getRangeAt(0).getBoundingClientRect();
    } catch (error) {
      hideFloatingIcon();
      lastSelectionText = '';
      return;
    }

    lastSelectionText = text;
    const icon = getFloatingIcon();
    icon.style.display = 'block';
    const iconWidth = icon.offsetWidth || 36;
    const top = window.scrollY + rect.bottom + 8;
    const left = window.scrollX + rect.right - iconWidth;

    icon.style.top = `${top}px`;
    icon.style.left = `${Math.max(left, window.scrollX)}px`;
  }

  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      hideFloatingIcon();
      closeModal();
    }
  });
  document.addEventListener('scroll', () => {
    hideFloatingIcon();
  }, { passive: true });
  document.addEventListener('mousedown', (event) => {
    if (floatingIcon && !floatingIcon.contains(event.target)) {
      hideFloatingIcon();
    }
  });

  /**
   * Reacts to modal messages posted via window.postMessage.
   */
  window.addEventListener('message', (event) => {
    if (event.origin !== extensionOrigin || !event.data) {
      return;
    }

    if (event.data.type === 'TRANSLLITE_CLOSE_MODAL') {
      closeModal();
    }
  });

  /**
   * Allows the background script (context menus, popup) to request modal display.
   */
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type === 'TRANSLLITE_OPEN_MODAL') {
      const incomingText = message.payload?.text || window.getSelection()?.toString() || '';
      if (incomingText.trim()) {
        lastSelectionText = incomingText.trim();
        const autoTranslate = Boolean(message.payload?.autoTranslate);
        showModal(lastSelectionText, { autoTranslate });
      }
    }
  });
})();
