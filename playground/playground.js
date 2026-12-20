(() => {
  'use strict';

  const statsEl = document.getElementById('selection-stats');
  const copyBtn = document.getElementById('btn-copy');
  const clearBtn = document.getElementById('btn-clear');
  const testLink = document.getElementById('test-link');
  const clickWarning = document.getElementById('click-warning');
  const shadowHost = document.getElementById('shadow-host');

  function createShadowParagraph(lead, parts) {
    const p = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = lead;
    p.appendChild(strong);
    for (const part of parts) {
      if (typeof part === 'string') {
        p.appendChild(document.createTextNode(part));
      } else {
        const el = document.createElement(part.tag);
        el.textContent = part.text;
        p.appendChild(el);
      }
    }
    return p;
  }

  // Populate Open Shadow DOM test box using safe DOM APIs (zero innerHTML)
  if (shadowHost) {
    const shadow = shadowHost.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      .box {
        height: 160px;
        overflow-y: auto;
        padding: 14px 18px;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        background: rgba(148, 163, 184, 0.08);
        line-height: 1.65;
        font-size: 15px;
      }
      p { margin: 0 0 12px; }
    `;
    const box = document.createElement('div');
    box.className = 'box';
    box.append(
      createShadowParagraph('Shadow DOM Paragraph 1: ', [
        'This text lives inside an open ShadowRoot, separate from the light DOM tree.',
      ]),
      createShadowParagraph('Shadow DOM Paragraph 2: ', [
        'ScrollSelect passes discovered shadow roots into ',
        { tag: 'code', text: 'document.caretPositionFromPoint' },
        ' so selection works seamlessly here too.',
      ]),
      createShadowParagraph('Shadow DOM Paragraph 3: ', [
        'Hold left-click on Paragraph 1 and scroll down to test Shadow DOM selection extension.',
      ]),
      createShadowParagraph('Shadow DOM Paragraph 4: ', [
        'End of open Shadow DOM test block.',
      ])
    );
    shadow.append(style, box);
  }

  function getSelectedTextIncludingShadow() {
    const sel = window.getSelection();
    if (!sel) return '';
    const direct = sel.toString();
    if (direct) return direct;
    if (
      shadowHost &&
      shadowHost.shadowRoot &&
      typeof sel.getComposedRanges === 'function'
    ) {
      try {
        const ranges = sel.getComposedRanges({ shadowRoots: [shadowHost.shadowRoot] });
        if (ranges && ranges[0]) {
          const r = document.createRange();
          r.setStart(ranges[0].startContainer, ranges[0].startOffset);
          r.setEnd(ranges[0].endContainer, ranges[0].endOffset);
          return r.toString();
        }
      } catch {
        // Ignore transient range errors
      }
    }
    return '';
  }

  function updateStats() {
    const text = getSelectedTextIncludingShadow();
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    statsEl.textContent = `${words} ${words === 1 ? 'word' : 'words'} (${text.length} chars)`;
  }

  document.addEventListener('selectionchange', updateStats);

  copyBtn.addEventListener('click', async () => {
    const text = getSelectedTextIncludingShadow();
    if (!text) return;
    const prev = copyBtn.textContent;
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = 'Copied!';
    } catch {
      copyBtn.textContent = 'Press Ctrl+C';
    }
    window.setTimeout(() => {
      copyBtn.textContent = prev;
    }, 1200);
  });

  clearBtn.addEventListener('click', () => {
    window.getSelection()?.removeAllRanges();
    updateStats();
  });

  testLink.addEventListener('click', (e) => {
    e.preventDefault();
    clickWarning.style.display = 'block';
    window.setTimeout(() => {
      clickWarning.style.display = 'none';
    }, 2500);
  });
})();
