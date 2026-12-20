(() => {
  'use strict';

  if (window.__SCROLL_SELECT_EXT_LOADED__) {
    return;
  }
  window.__SCROLL_SELECT_EXT_LOADED__ = true;

  const DEFAULT_SETTINGS = {
    enabled: true,
    disabledHosts: [],
    showIndicator: false,
    suppressClick: true,
  };

  let settings = { ...DEFAULT_SETTINGS };

  const state = {
    isMouseDown: false,
    didScrollExtend: false,
    scrollActivitySeen: false,
    didMovePointer: false,
    clickedInsideSelection: false,
    startedOnLink: false,
    shiftKey: false,
    clickDetail: 1,
    lastX: 0,
    lastY: 0,
    downX: 0,
    downY: 0,
    lastScrollTime: 0,
    prevAnchorNode: null,
    prevAnchorOffset: 0,
    fallbackAnchor: null,
    editableRoot: null,
    fixedRoot: null,
    stickyNavRoot: null,
    rafId: 0,
    wheelGraceTimer: 0,
    suppressClickCleanup: null,
  };

  const CURRENT_HOST = (window.location && window.location.hostname
    ? window.location.hostname
    : ''
  ).toLowerCase();

  // Tags that have their own non-Selection drag/input semantics
  const IGNORED_TAGS = new Set([
    'INPUT',
    'TEXTAREA',
    'SELECT',
    'OPTION',
    'BUTTON',
    'CANVAS',
    'VIDEO',
    'AUDIO',
    'IMG',
    'OBJECT',
    'EMBED',
    'METER',
    'PROGRESS',
  ]);

  const IGNORED_ANCESTOR_SELECTOR =
    'input, textarea, select, option, button, canvas, video, audio, [role="slider"], [role="scrollbar"], [draggable="true"], .monaco-editor, .kix-appview-editor';

  const NON_TEXT_CONTAINER_TAGS = new Set([
    'HTML',
    'HEAD',
    'SCRIPT',
    'STYLE',
    'NOSCRIPT',
    'TEMPLATE',
    'IFRAME',
  ]);

  // ---------------------------------------------------------------------------
  // Settings Sync (supports both Chrome/Edge/Firefox MV3 and standalone test page)
  // ---------------------------------------------------------------------------

  function getStorageArea() {
    if (typeof chrome !== 'undefined' && chrome.storage) {
      return chrome.storage.sync || chrome.storage.local || null;
    }
    return null;
  }

  function applyRawSettings(raw) {
    if (!raw || typeof raw !== 'object') return;
    settings = {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_SETTINGS.enabled,
      disabledHosts: Array.isArray(raw.disabledHosts)
        ? raw.disabledHosts.map((h) => String(h).toLowerCase())
        : DEFAULT_SETTINGS.disabledHosts,
      showIndicator:
        typeof raw.showIndicator === 'boolean'
          ? raw.showIndicator
          : DEFAULT_SETTINGS.showIndicator,
      suppressClick:
        typeof raw.suppressClick === 'boolean'
          ? raw.suppressClick
          : DEFAULT_SETTINGS.suppressClick,
    };

    if (!isEnabledHere()) {
      stopSession(false);
    } else if (!settings.showIndicator) {
      hideHud();
    }
  }

  function loadSettings() {
    const storage = getStorageArea();
    if (!storage) return;
    try {
      storage.get(DEFAULT_SETTINGS, (result) => {
        if (chrome.runtime && chrome.runtime.lastError) return;
        applyRawSettings(result);
      });
    } catch {
      // Fallback safely if extension context was invalidated
    }
  }

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    try {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'sync' && areaName !== 'local') return;
        const patch = { ...settings };
        for (const key of Object.keys(DEFAULT_SETTINGS)) {
          if (changes[key] && 'newValue' in changes[key]) {
            patch[key] = changes[key].newValue;
          }
        }
        applyRawSettings(patch);
      });
    } catch {
      // Ignore if running outside extension runtime
    }
  }

  loadSettings();

  function isEnabledHere() {
    if (!settings.enabled) return false;
    if (CURRENT_HOST && settings.disabledHosts.includes(CURRENT_HOST)) {
      return false;
    }
    return true;
  }

  // ---------------------------------------------------------------------------
  // Optional Floating HUD (isolated in closed Shadow DOM, pointer-events: none)
  // ---------------------------------------------------------------------------

  let hudHost = null;
  let hudLabel = null;

  function ensureHud() {
    if (hudHost && hudHost.isConnected) return;
    if (!document.documentElement) return;

    hudHost = document.createElement('div');
    hudHost.setAttribute('data-scroll-select-hud', 'true');
    hudHost.style.cssText =
      'position:fixed !important;right:16px !important;bottom:16px !important;' +
      'z-index:2147483647 !important;pointer-events:none !important;' +
      'user-select:none !important;-webkit-user-select:none !important;' +
      'opacity:0;transition:opacity 120ms ease !important;';

    const shadow = hudHost.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = `
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 6px 11px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.88);
        color: #f8fafc;
        font: 500 12px/1.2 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        letter-spacing: 0.01em;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22), 0 0 0 1px rgba(148, 163, 184, 0.2);
        backdrop-filter: blur(8px);
      }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #3b82f6;
        box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.28);
      }
    `;
    const pill = document.createElement('div');
    pill.className = 'pill';
    const dot = document.createElement('span');
    dot.className = 'dot';
    hudLabel = document.createElement('span');
    hudLabel.textContent = 'ScrollSelect';

    pill.append(dot, hudLabel);
    shadow.append(style, pill);
    document.documentElement.appendChild(hudHost);
  }

  function getSelectedText(sel, rootNode) {
    const direct = sel ? sel.toString() : '';
    if (direct) return direct;

    // For open Shadow DOM selections in Chromium, getComposedRanges returns the true range
    if (
      sel &&
      rootNode instanceof ShadowRoot &&
      typeof sel.getComposedRanges === 'function'
    ) {
      try {
        const ranges = sel.getComposedRanges({ shadowRoots: [rootNode] });
        if (ranges && ranges[0]) {
          const r = document.createRange();
          r.setStart(ranges[0].startContainer, ranges[0].startOffset);
          r.setEnd(ranges[0].endContainer, ranges[0].endOffset);
          return r.toString();
        }
      } catch {
        // Ignore
      }
    }
    return '';
  }

  function showHud(text) {
    if (!settings.showIndicator) return;
    ensureHud();
    if (!hudHost || !hudLabel) return;
    const trimmed = text.trim();
    const chars = text.length;
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    hudLabel.textContent = `Selecting · ${words} ${words === 1 ? 'word' : 'words'} (${chars} chars)`;
    hudHost.style.opacity = '1';
  }

  function hideHud() {
    if (hudHost) {
      hudHost.style.opacity = '0';
    }
  }

  // ---------------------------------------------------------------------------
  // DOM & Geometry Helpers
  // ---------------------------------------------------------------------------

  function toElement(node) {
    if (!node) return null;
    if (node.nodeType === Node.ELEMENT_NODE) return node;
    return node.parentElement || null;
  }

  function getParentCrossingShadow(el) {
    if (!el) return null;
    if (el.parentElement) return el.parentElement;
    const root = el.getRootNode();
    return root instanceof ShadowRoot ? root.host : null;
  }

  function getComposedTargetElement(event) {
    if (typeof event.composedPath === 'function') {
      const path = event.composedPath();
      for (const item of path) {
        if (item && item.nodeType === Node.ELEMENT_NODE) {
          return item;
        }
      }
    }
    return toElement(event.target);
  }

  function isUserSelectNone(el) {
    let cur = el;
    let depth = 0;
    while (cur && depth < 12) {
      try {
        const cs = window.getComputedStyle(cur);
        const us = cs.userSelect || cs.webkitUserSelect;
        if (us === 'none') return true;
        if (us === 'text' || us === 'all') return false;
      } catch {
        return false;
      }
      cur = cur.parentElement;
      depth++;
    }
    return false;
  }

  function getContentEditableRoot(el) {
    if (!el || !el.isContentEditable) return null;
    let cur = el;
    while (cur.parentElement && cur.parentElement.isContentEditable) {
      cur = cur.parentElement;
    }
    return cur;
  }

  function getFixedAncestor(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      try {
        if (window.getComputedStyle(cur).position === 'fixed') {
          return cur;
        }
      } catch {
        break;
      }
      cur = getParentCrossingShadow(cur);
    }
    return null;
  }

  function getStickyNavAncestor(el) {
    let cur = el;
    while (cur && cur !== document.documentElement) {
      try {
        const pos = window.getComputedStyle(cur).position;
        if (pos === 'sticky') {
          const tag = cur.tagName;
          const role = cur.getAttribute('role');
          if (
            tag === 'HEADER' ||
            tag === 'NAV' ||
            role === 'banner' ||
            role === 'navigation' ||
            role === 'toolbar'
          ) {
            return cur;
          }
        }
      } catch {
        break;
      }
      cur = getParentCrossingShadow(cur);
    }
    return null;
  }

  function isClickOnScrollbar(event, targetEl) {
    const docEl = document.documentElement;
    if (docEl) {
      if (window.innerWidth > docEl.clientWidth && event.clientX >= docEl.clientWidth) {
        return true;
      }
      if (window.innerHeight > docEl.clientHeight && event.clientY >= docEl.clientHeight) {
        return true;
      }
    }

    let cur = targetEl;
    let steps = 0;
    while (cur && cur !== document.documentElement && cur !== document.body && steps < 6) {
      try {
        const cs = window.getComputedStyle(cur);
        const scrollableY =
          cur.scrollHeight > cur.clientHeight &&
          (cs.overflowY === 'auto' || cs.overflowY === 'scroll' || cs.overflowY === 'overlay');
        const scrollableX =
          cur.scrollWidth > cur.clientWidth &&
          (cs.overflowX === 'auto' || cs.overflowX === 'scroll' || cs.overflowX === 'overlay');

        if (scrollableY || scrollableX) {
          const rect = cur.getBoundingClientRect();
          const borderRight = parseFloat(cs.borderRightWidth) || 0;
          const borderBottom = parseFloat(cs.borderBottomWidth) || 0;

          if (scrollableY) {
            const barWidth = cur.offsetWidth - cur.clientWidth - cur.clientLeft - borderRight;
            if (barWidth > 2) {
              const isRtl = cs.direction === 'rtl';
              if (!isRtl && event.clientX >= rect.right - borderRight - barWidth) return true;
              if (isRtl && event.clientX <= rect.left + cur.clientLeft + barWidth) return true;
            }
          }
          if (scrollableX) {
            const barHeight = cur.offsetHeight - cur.clientHeight - cur.clientTop - borderBottom;
            if (barHeight > 2 && event.clientY >= rect.bottom - borderBottom - barHeight) {
              return true;
            }
          }
        }
      } catch {
        break;
      }
      cur = cur.parentElement;
      steps++;
    }
    return false;
  }

  function isPointInsideExistingSelection(x, y) {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
    try {
      const range = sel.getRangeAt(0);
      const rects = range.getClientRects();
      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          return true;
        }
      }
    } catch {
      return false;
    }
    return false;
  }

  function collectShadowRootsAtPoint(x, y) {
    const roots = [];
    const seen = new Set();

    function probe(root) {
      if (!root || typeof root.elementsFromPoint !== 'function') return;
      let els;
      try {
        els = root.elementsFromPoint(x, y);
      } catch {
        return;
      }
      for (const el of els) {
        if (el && el.shadowRoot && !seen.has(el.shadowRoot)) {
          seen.add(el.shadowRoot);
          roots.push(el.shadowRoot);
          probe(el.shadowRoot);
        }
      }
    }

    probe(document);
    return roots;
  }

  function getCaretPoint(x, y) {
    const cx = Math.min(Math.max(x, 1), Math.max(1, window.innerWidth - 2));
    const cy = Math.min(Math.max(y, 1), Math.max(1, window.innerHeight - 2));

    if (typeof document.caretPositionFromPoint === 'function') {
      const shadowRoots = collectShadowRootsAtPoint(cx, cy);
      let pos = null;
      if (shadowRoots.length > 0) {
        try {
          pos = document.caretPositionFromPoint(cx, cy, { shadowRoots });
        } catch {
          pos = document.caretPositionFromPoint(cx, cy);
        }
      } else {
        pos = document.caretPositionFromPoint(cx, cy);
      }
      if (pos && pos.offsetNode) {
        return { node: pos.offsetNode, offset: pos.offset };
      }
    }

    if (typeof document.caretRangeFromPoint === 'function') {
      const range = document.caretRangeFromPoint(cx, cy);
      if (range && range.startContainer) {
        return { node: range.startContainer, offset: range.startOffset };
      }
    }

    return null;
  }

  function getSelectionForNode(node) {
    const root = node.getRootNode();
    if (root instanceof ShadowRoot && typeof root.getSelection === 'function') {
      try {
        const shadowSel = root.getSelection();
        if (shadowSel) return shadowSel;
      } catch {
        // Fall through to window.getSelection()
      }
    }
    return window.getSelection();
  }

  function isValidCaretTarget(caret, x, y) {
    if (!caret || !caret.node || !caret.node.isConnected) return false;
    const { node, offset } = caret;

    if (node.nodeType === Node.ELEMENT_NODE) {
      if (NON_TEXT_CONTAINER_TAGS.has(node.tagName)) return false;
      // Avoid jumping selection back to the very top of <body> on empty margins
      if (
        node === document.body &&
        offset === 0 &&
        (window.scrollY > 40 || y > 80)
      ) {
        return false;
      }
    }

    const el = toElement(node);
    if (!el) return false;

    if (el.hasAttribute && el.hasAttribute('data-scroll-select-hud')) return false;
    if (IGNORED_TAGS.has(el.tagName)) return false;
    if (el.closest && el.closest('input, textarea, select, button, canvas')) return false;
    if (isUserSelectNone(el)) return false;

    const targetFixed = getFixedAncestor(el);
    if (targetFixed !== state.fixedRoot) return false;

    const targetStickyNav = getStickyNavAncestor(el);
    if (targetStickyNav !== state.stickyNavRoot) return false;

    if (state.editableRoot) {
      if (!state.editableRoot.contains(el)) return false;
    }

    return true;
  }

  function shouldTrackMouseDown(event) {
    if (!isEnabledHere()) return false;
    if (event.button !== 0) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;

    const targetEl = getComposedTargetElement(event);
    if (!targetEl) return false;

    if (IGNORED_TAGS.has(targetEl.tagName)) return false;
    if (targetEl.closest && targetEl.closest(IGNORED_ANCESTOR_SELECTOR)) return false;
    if (isUserSelectNone(targetEl)) return false;
    if (isClickOnScrollbar(event, targetEl)) return false;

    return true;
  }

  // ---------------------------------------------------------------------------
  // Core Scroll-to-Select Engine
  // ---------------------------------------------------------------------------

  function extendSelectionToPointer() {
    state.rafId = 0;
    if (!state.isMouseDown || !isEnabledHere()) return;

    const x = state.lastX;
    const y = state.lastY;
    const target = getCaretPoint(x, y);
    if (!isValidCaretTarget(target, x, y)) return;

    const targetRoot = target.node.getRootNode();
    const sel = getSelectionForNode(target.node);
    if (!sel) return;

    const anchor = state.fallbackAnchor;
    const hasMatchingFallback =
      Boolean(anchor && anchor.node && anchor.node.isConnected) &&
      anchor.node.getRootNode() === targetRoot;

    // Open Shadow DOM path:
    // In Chromium, window.getSelection().anchorNode is retargeted to the Light DOM host,
    // so checking sel.anchorNode.getRootNode() fails. Using setBaseAndExtent directly with
    // the real ShadowRoot anchor captured on mousedown works cleanly across all shadow text.
    if (targetRoot instanceof ShadowRoot) {
      if (!hasMatchingFallback) return;
      if (anchor.node === target.node && anchor.offset === target.offset) return;

      try {
        if (typeof sel.setBaseAndExtent === 'function') {
          sel.setBaseAndExtent(anchor.node, anchor.offset, target.node, target.offset);
        } else {
          sel.collapse(anchor.node, anchor.offset);
          sel.extend(target.node, target.offset);
        }
        state.didScrollExtend = true;
        if (settings.showIndicator) {
          const text = getSelectedText(sel, targetRoot);
          if (text) showHud(text);
        }
      } catch {
        // Ignore transient Shadow DOM errors
      }
      return;
    }

    // Light DOM path:
    // On the first scroll frame of a single-click (non-Shift, non-dragged) gesture,
    // ensure the anchor is at our mousedown point if the browser didn't place a caret
    // there (e.g. clicking on an <a href> link, clicking inside an old selection, or
    // when selection was previously empty or left at a stale caret).
    const browserLeftStaleAnchor =
      !state.didMovePointer &&
      !state.shiftKey &&
      state.clickDetail <= 1 &&
      state.prevAnchorNode &&
      sel.anchorNode === state.prevAnchorNode &&
      sel.anchorOffset === state.prevAnchorOffset &&
      hasMatchingFallback &&
      (anchor.node !== sel.anchorNode || anchor.offset !== sel.anchorOffset);

    const needsFallbackAnchor =
      sel.rangeCount === 0 ||
      !sel.anchorNode ||
      !sel.anchorNode.isConnected ||
      (!state.didScrollExtend &&
        !state.didMovePointer &&
        !state.shiftKey &&
        state.clickDetail <= 1 &&
        (state.clickedInsideSelection || state.startedOnLink || browserLeftStaleAnchor));

    if (needsFallbackAnchor) {
      if (!hasMatchingFallback) return;
      state.clickedInsideSelection = false;
      state.startedOnLink = false;
      if (anchor.node === target.node && anchor.offset === target.offset) return;
      try {
        if (typeof sel.setBaseAndExtent === 'function') {
          sel.setBaseAndExtent(anchor.node, anchor.offset, target.node, target.offset);
        } else {
          sel.collapse(anchor.node, anchor.offset);
          sel.extend(target.node, target.offset);
        }
        state.didScrollExtend = true;
        if (settings.showIndicator && !sel.isCollapsed) {
          showHud(sel.toString());
        }
      } catch {
        // Ignore transient DOM errors
      }
      return;
    }

    // Must share the same root
    if (sel.anchorNode.getRootNode() !== targetRoot) {
      return;
    }

    // Skip no-op updates
    if (sel.focusNode === target.node && sel.focusOffset === target.offset) {
      return;
    }

    try {
      sel.extend(target.node, target.offset);
      state.didScrollExtend = true;
      if (settings.showIndicator && !sel.isCollapsed) {
        showHud(sel.toString());
      }
    } catch {
      // Ignore transient DOM mutation errors
    }
  }

  function scheduleExtend() {
    if (!state.isMouseDown || state.rafId) return;
    state.rafId = window.requestAnimationFrame(extendSelectionToPointer);
  }

  function armOneShotClickSuppression() {
    if (state.suppressClickCleanup) {
      state.suppressClickCleanup();
    }

    const onClickCapture = (event) => {
      event.preventDefault();
      event.stopPropagation();
      cleanup();
    };

    const timer = window.setTimeout(cleanup, 150);

    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener('click', onClickCapture, true);
      state.suppressClickCleanup = null;
    }

    window.addEventListener('click', onClickCapture, true);
    state.suppressClickCleanup = cleanup;
  }

  function stopSession(shouldSuppressClick = false) {
    const hadScrollExtend = state.didScrollExtend;

    state.isMouseDown = false;
    state.didScrollExtend = false;
    state.scrollActivitySeen = false;
    state.didMovePointer = false;
    state.clickedInsideSelection = false;
    state.startedOnLink = false;
    state.shiftKey = false;
    state.clickDetail = 1;
    state.prevAnchorNode = null;
    state.prevAnchorOffset = 0;
    state.fallbackAnchor = null;
    state.editableRoot = null;
    state.fixedRoot = null;
    state.stickyNavRoot = null;

    if (state.rafId) {
      window.cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    if (state.wheelGraceTimer) {
      window.clearTimeout(state.wheelGraceTimer);
      state.wheelGraceTimer = 0;
    }

    hideHud();

    if (shouldSuppressClick && hadScrollExtend && settings.suppressClick) {
      armOneShotClickSuppression();
    }
  }

  function isScrollRelevantToPointer(scrollTarget) {
    if (
      scrollTarget === document ||
      scrollTarget === document.documentElement ||
      scrollTarget === document.body ||
      scrollTarget === window
    ) {
      return true;
    }
    if (!(scrollTarget instanceof Element)) return true;

    const rect = scrollTarget.getBoundingClientRect();
    return (
      state.lastX >= rect.left &&
      state.lastX <= rect.right &&
      state.lastY >= rect.top &&
      state.lastY <= rect.bottom
    );
  }

  // ---------------------------------------------------------------------------
  // Event Listeners
  // ---------------------------------------------------------------------------

  function onMouseDown(event) {
    if (state.suppressClickCleanup) {
      state.suppressClickCleanup();
    }

    if (!shouldTrackMouseDown(event)) {
      stopSession(false);
      return;
    }

    const targetEl = getComposedTargetElement(event);
    const sel = window.getSelection();

    state.isMouseDown = true;
    state.didScrollExtend = false;
    state.scrollActivitySeen = false;
    state.didMovePointer = false;
    state.shiftKey = Boolean(event.shiftKey);
    state.clickDetail = event.detail || 1;
    state.clickedInsideSelection =
      !event.shiftKey && isPointInsideExistingSelection(event.clientX, event.clientY);
    state.startedOnLink = Boolean(targetEl.closest && targetEl.closest('a[href]'));
    state.prevAnchorNode = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    state.prevAnchorOffset = sel && sel.rangeCount > 0 ? sel.anchorOffset : 0;
    state.lastX = event.clientX;
    state.lastY = event.clientY;
    state.downX = event.clientX;
    state.downY = event.clientY;
    state.lastScrollTime = 0;
    state.editableRoot = getContentEditableRoot(targetEl);
    state.fixedRoot = getFixedAncestor(targetEl);
    state.stickyNavRoot = getStickyNavAncestor(targetEl);
    state.fallbackAnchor = getCaretPoint(event.clientX, event.clientY);
  }

  function onMouseMove(event) {
    if (!state.isMouseDown) return;

    const dx = Math.abs(event.clientX - state.lastX);
    const dy = Math.abs(event.clientY - state.lastY);
    const movedSignificantly = dx > 2 || dy > 2;

    // Blink dispatches a synthetic post-scroll mousemove at the stationary cursor to
    // refresh :hover state, which can report buttons === 0 after wheel input.
    // Only end the session on buttons === 0 when the pointer genuinely moved.
    if (typeof event.buttons === 'number' && (event.buttons & 1) === 0) {
      if (movedSignificantly && performance.now() - state.lastScrollTime > 120) {
        stopSession(false);
      }
      return;
    }

    if (
      Math.abs(event.clientX - state.downX) > 3 ||
      Math.abs(event.clientY - state.downY) > 3
    ) {
      state.didMovePointer = true;
    }

    state.lastX = event.clientX;
    state.lastY = event.clientY;
  }

  function onWheel(event) {
    if (!state.isMouseDown) return;
    if (event.ctrlKey || event.metaKey) return;

    state.scrollActivitySeen = true;
    state.lastScrollTime = performance.now();

    if (event.clientX || event.clientY) {
      state.lastX = event.clientX;
      state.lastY = event.clientY;
    }

    scheduleExtend();

    if (state.wheelGraceTimer) {
      window.clearTimeout(state.wheelGraceTimer);
    }
    state.wheelGraceTimer = window.setTimeout(() => {
      state.wheelGraceTimer = 0;
      if (state.isMouseDown) {
        scheduleExtend();
      }
    }, 32);
  }

  function onScroll(event) {
    if (!state.isMouseDown) return;
    if (!isScrollRelevantToPointer(event.target)) return;
    state.scrollActivitySeen = true;
    state.lastScrollTime = performance.now();
    scheduleExtend();
  }

  function onMouseUp(event) {
    if (!state.isMouseDown) return;
    if (event.button !== 0) return;

    // One final synchronous snap to exact pointer position on release if scrolling occurred
    if (state.didScrollExtend || state.scrollActivitySeen) {
      if (state.rafId) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
      extendSelectionToPointer();
    }

    stopSession(true);
  }

  function onCancel() {
    if (state.isMouseDown) {
      stopSession(false);
    }
  }

  function onVisibilityChange() {
    if (document.hidden && state.isMouseDown) {
      stopSession(false);
    }
  }

  window.addEventListener('mousedown', onMouseDown, { capture: true, passive: true });
  window.addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
  window.addEventListener('wheel', onWheel, { capture: true, passive: true });
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('mouseup', onMouseUp, { capture: true, passive: true });
  window.addEventListener('dragstart', onCancel, { capture: true, passive: true });
  window.addEventListener('contextmenu', onCancel, { capture: true, passive: true });
  window.addEventListener('blur', onCancel, { passive: true });
  document.addEventListener('visibilitychange', onVisibilityChange, { passive: true });
})();
