(() => {
  'use strict';

  const DEFAULT_SETTINGS = {
    enabled: true,
    disabledHosts: [],
    showIndicator: false,
    suppressClick: true,
  };

  const storage =
    typeof chrome !== 'undefined' && chrome.storage
      ? chrome.storage.sync || chrome.storage.local
      : null;

  const toggleEnabled = document.getElementById('toggle-enabled');
  const toggleSite = document.getElementById('toggle-site');
  const toggleSuppressClick = document.getElementById('toggle-suppress-click');
  const toggleIndicator = document.getElementById('toggle-indicator');
  const currentHostEl = document.getElementById('current-host');
  const siteSection = document.getElementById('site-section');
  const optionsSection = document.querySelector('.options');
  const openPlaygroundBtn = document.getElementById('open-playground');
  const disabledBar = document.getElementById('disabled-bar');
  const disabledCountEl = document.getElementById('disabled-count');
  const resetDisabledBtn = document.getElementById('reset-disabled');
  const extVersionEl = document.getElementById('ext-version');

  let currentHost = '';
  let currentSettings = { ...DEFAULT_SETTINGS };

  function render() {
    toggleEnabled.checked = currentSettings.enabled;
    toggleSuppressClick.checked = currentSettings.suppressClick;
    toggleIndicator.checked = currentSettings.showIndicator;

    optionsSection.classList.toggle('disabled', !currentSettings.enabled);

    const disabledTotal = currentSettings.disabledHosts.length;
    if (disabledTotal > 0 && currentSettings.enabled) {
      disabledCountEl.textContent =
        disabledTotal === 1
          ? 'Disabled on 1 site'
          : `Disabled on ${disabledTotal} sites`;
      disabledBar.hidden = false;
    } else {
      disabledBar.hidden = true;
    }

    if (!currentHost) {
      currentHostEl.textContent = 'Not available on browser internal pages';
      toggleSite.checked = false;
      toggleSite.disabled = true;
      siteSection.classList.toggle('disabled', !currentSettings.enabled || disabledTotal === 0);
    } else {
      currentHostEl.textContent = currentHost;
      toggleSite.disabled = !currentSettings.enabled;
      const isHostDisabled = currentSettings.disabledHosts.includes(currentHost);
      toggleSite.checked = !isHostDisabled;
      siteSection.classList.toggle('disabled', !currentSettings.enabled);
    }
  }

  function save(partial) {
    currentSettings = { ...currentSettings, ...partial };
    render();
    if (storage) {
      storage.set(partial);
    }
  }

  function init() {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getManifest) {
      const manifest = chrome.runtime.getManifest();
      if (manifest && manifest.version) {
        extVersionEl.textContent = `v${manifest.version}`;
      }
    }

    if (storage) {
      storage.get(DEFAULT_SETTINGS, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        currentSettings = {
          enabled: typeof result.enabled === 'boolean' ? result.enabled : true,
          disabledHosts: Array.isArray(result.disabledHosts)
            ? result.disabledHosts.map((h) => String(h).toLowerCase())
            : [],
          showIndicator: Boolean(result.showIndicator),
          suppressClick: typeof result.suppressClick === 'boolean' ? result.suppressClick : true,
        };
        render();
      });
    } else {
      render();
    }

    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if ((chrome.runtime && chrome.runtime.lastError) || !tabs || !tabs[0] || !tabs[0].url) {
          currentHost = '';
          render();
          return;
        }
        try {
          const url = new URL(tabs[0].url);
          if (url.protocol === 'http:' || url.protocol === 'https:') {
            currentHost = url.hostname.toLowerCase();
          } else {
            currentHost = '';
          }
        } catch {
          currentHost = '';
        }
        render();
      });
    }
  }

  toggleEnabled.addEventListener('change', () => {
    save({ enabled: toggleEnabled.checked });
  });

  toggleSite.addEventListener('change', () => {
    if (!currentHost) return;
    const set = new Set(currentSettings.disabledHosts);
    if (toggleSite.checked) {
      set.delete(currentHost);
    } else {
      set.add(currentHost);
    }
    save({ disabledHosts: Array.from(set).sort() });
  });

  resetDisabledBtn.addEventListener('click', () => {
    save({ disabledHosts: [] });
  });

  toggleSuppressClick.addEventListener('change', () => {
    save({ suppressClick: toggleSuppressClick.checked });
  });

  toggleIndicator.addEventListener('change', () => {
    save({ showIndicator: toggleIndicator.checked });
  });

  openPlaygroundBtn.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.tabs) {
      const url = chrome.runtime.getURL('playground/playground.html');
      chrome.tabs.create({ url });
      window.close();
    }
  });

  init();
})();
