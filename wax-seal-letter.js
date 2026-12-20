(function () {
  'use strict';

  if (window.__mlyynWaxSealLoaded) return;
  window.__mlyynWaxSealLoaded = true;

  const STYLE_ID = 'mlyyn-wax-seal-styles';
  const WRAP_ID = 'mlyyn-wax-seal-wrap';
  const SEAL_SRC = '/wax-seal.png';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #${WRAP_ID} {
        margin: 18px auto 8px;
        max-width: 680px;
        width: 100%;
        font-family: 'Plus Jakarta Sans', 'Cairo', system-ui, -apple-system, sans-serif;
        color: #2C221E;
      }

      #${WRAP_ID} * {
        box-sizing: border-box;
      }

      /* Envelope Closed Stage */
      .mlyyn-env-stage {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 18px 10px 10px;
        cursor: pointer;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }

      .mlyyn-env-card {
        position: relative;
        width: min(360px, 100%);
        aspect-ratio: 1.48 / 1;
        background: linear-gradient(160deg, #FAF6F0 0%, #EFE5D8 100%);
        border: 1.5px solid #DCCBB6;
        border-radius: 14px;
        box-shadow: 0 18px 40px rgba(44, 34, 30, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.85);
        overflow: visible;
        transition: transform 0.35s ease, box-shadow 0.35s ease;
      }

      .mlyyn-env-stage:hover .mlyyn-env-card {
        transform: translateY(-4px);
        box-shadow: 0 24px 48px rgba(44, 34, 30, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      }

      .mlyyn-env-pocket {
        position: absolute;
        inset: 0;
        border-radius: 14px;
        overflow: hidden;
        pointer-events: none;
      }

      .mlyyn-env-pocket::before,
      .mlyyn-env-pocket::after {
        content: '';
        position: absolute;
        inset: 0;
      }

      .mlyyn-env-pocket::before {
        background: linear-gradient(135deg, rgba(220, 203, 182, 0.42) 0%, rgba(250, 246, 240, 0.05) 55%);
        clip-path: polygon(0 0, 50% 54%, 0 100%);
      }

      .mlyyn-env-pocket::after {
        background: linear-gradient(225deg, rgba(212, 192, 168, 0.42) 0%, rgba(250, 246, 240, 0.05) 55%);
        clip-path: polygon(100% 0, 50% 54%, 100% 100%);
      }

      .mlyyn-env-flap {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 58%;
        background: linear-gradient(180deg, #F5ECE0 0%, #E7D9C7 100%);
        border-top-left-radius: 14px;
        border-top-right-radius: 14px;
        clip-path: polygon(0 0, 100% 0, 50% 100%);
        transform-origin: top center;
        transition: transform 0.65s cubic-bezier(0.34, 1.25, 0.5, 1);
        z-index: 2;
        filter: drop-shadow(0 6px 8px rgba(44, 34, 30, 0.12));
      }

      .mlyyn-env-seal-btn {
        position: absolute;
        top: 52%;
        left: 50%;
        transform: translate(-50%, -50%);
        z-index: 4;
        width: 96px;
        height: 96px;
        border: none;
        padding: 0;
        background: transparent;
        cursor: pointer;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.3s ease, opacity 0.35s ease;
        filter: drop-shadow(0 8px 14px rgba(44, 34, 30, 0.25));
      }

      .mlyyn-env-stage:hover .mlyyn-env-seal-btn {
        transform: translate(-50%, -50%) scale(1.06);
      }

      .mlyyn-env-seal-btn img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
      }

      .mlyyn-env-seal-fallback {
        width: 78px;
        height: 78px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #9E8A7E, #6B574C 70%, #4E3E36 100%);
        color: #FAF6F0;
        font-family: Georgia, serif;
        font-size: 24px;
        letter-spacing: 1px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid rgba(250, 246, 240, 0.4);
      }

      .mlyyn-env-opening .mlyyn-env-flap {
        transform: rotateX(180deg);
      }

      .mlyyn-env-opening .mlyyn-env-seal-btn {
        opacity: 0;
        transform: translate(-50%, -50%) scale(0.75);
      }

      .mlyyn-env-prompt {
        margin-top: 18px;
        text-align: center;
        line-height: 1.55;
      }

      .mlyyn-env-prompt-ar {
        font-family: 'Cairo', 'Plus Jakarta Sans', sans-serif;
        font-size: 16px;
        font-weight: 700;
        color: #2C221E;
        direction: rtl;
      }

      .mlyyn-env-prompt-en {
        font-size: 14px;
        font-weight: 600;
        color: #6B5A50;
        margin-top: 2px;
      }

      /* Opened Letter Card */
      .mlyyn-letter {
        display: none;
        background: #FAF6F0;
        border: 1.5px solid #DFD0BE;
        border-radius: 18px;
        padding: 20px;
        box-shadow: 0 20px 44px rgba(44, 34, 30, 0.12);
        animation: mlyynLetterReveal 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        text-align: left;
      }

      @keyframes mlyynLetterReveal {
        from {
          opacity: 0;
          transform: translateY(20px) scale(0.98);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }

      .mlyyn-letter-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding-bottom: 12px;
        margin-bottom: 14px;
        border-bottom: 1px dashed #D8C7B4;
        flex-wrap: wrap;
      }

      .mlyyn-letter-brand {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .mlyyn-letter-brand img {
        width: 36px;
        height: 36px;
        object-fit: contain;
      }

      .mlyyn-letter-title-wrap {
        line-height: 1.25;
      }

      .mlyyn-letter-title {
        font-size: 16px;
        font-weight: 700;
        color: #2C221E;
      }

      .mlyyn-letter-sub {
        font-family: 'Cairo', sans-serif;
        font-size: 12.5px;
        color: #6B5A50;
      }

      .mlyyn-close-btn {
        border: 1px solid #D5C3AE;
        background: #F2EAE0;
        color: #2C221E;
        border-radius: 999px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }

      /* Multi-PDF Tabs */
      .mlyyn-tabs {
        display: flex;
        gap: 8px;
        overflow-x: auto;
        padding-bottom: 8px;
        margin-bottom: 12px;
        -webkit-overflow-scrolling: touch;
      }

      .mlyyn-tab {
        flex: 0 0 auto;
        border: 1px solid #D8C7B4;
        background: #F2EAE0;
        color: #3E302A;
        padding: 8px 13px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
        transition: all 0.2s ease;
      }

      .mlyyn-tab.active {
        background: #B85D3B;
        border-color: #B85D3B;
        color: #FAF6F0;
      }

      /* PDF Preview Frame */
      .mlyyn-preview-box {
        position: relative;
        width: 100%;
        height: 430px;
        border-radius: 12px;
        border: 1px solid #DECDBB;
        background: #F2EAE0;
        overflow: hidden;
      }

      .mlyyn-preview-box iframe {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background: #FFFFFF;
      }

      .mlyyn-preview-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 8px;
        font-size: 12px;
        color: #6B5A50;
        flex-wrap: wrap;
      }

      .mlyyn-fullview-link {
        color: #B85D3B;
        font-weight: 700;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }

      /* Action Buttons */
      .mlyyn-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 10px;
        margin-top: 14px;
      }

      .mlyyn-btn-download,
      .mlyyn-btn-all {
        flex: 1 1 180px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        padding: 12px 16px;
        border-radius: 12px;
        font-size: 14px;
        font-weight: 700;
        text-decoration: none;
        cursor: pointer;
        border: none;
        transition: opacity 0.2s ease, transform 0.15s ease;
      }

      .mlyyn-btn-download {
        background: #B85D3B;
        color: #FAF6F0;
      }

      .mlyyn-btn-all {
        background: #5F6F52;
        color: #FAF6F0;
      }

      .mlyyn-btn-download:hover,
      .mlyyn-btn-all:hover {
        opacity: 0.92;
      }

      .mlyyn-btn-download:active,
      .mlyyn-btn-all:active {
        transform: scale(0.985);
      }

      /* Thank-You Note */
      .mlyyn-thankyou {
        margin-top: 18px;
        padding-top: 14px;
        border-top: 1px dashed #D8C7B4;
        text-align: center;
        line-height: 1.6;
      }

      .mlyyn-thankyou-ar {
        font-family: 'Cairo', sans-serif;
        font-size: 15px;
        font-weight: 700;
        color: #2C221E;
        direction: rtl;
      }

      .mlyyn-thankyou-en {
        font-size: 13.5px;
        color: #5C4C42;
        margin-top: 2px;
      }

      /* Dark Mode Support */
      .dark #${WRAP_ID},
      [data-theme="dark"] #${WRAP_ID} {
        color: #F5EFE6;
      }

      .dark #${WRAP_ID} .mlyyn-env-prompt-ar,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-env-prompt-ar {
        color: #F5EFE6;
      }

      .dark #${WRAP_ID} .mlyyn-env-prompt-en,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-env-prompt-en {
        color: #D2C3B4;
      }

      .dark #${WRAP_ID} .mlyyn-letter,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-letter {
        background: #2C221E;
        border-color: #4A3B34;
        color: #F5EFE6;
      }

      .dark #${WRAP_ID} .mlyyn-letter-title,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-letter-title,
      .dark #${WRAP_ID} .mlyyn-thankyou-ar,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-thankyou-ar {
        color: #FAF6F0;
      }

      .dark #${WRAP_ID} .mlyyn-letter-sub,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-letter-sub,
      .dark #${WRAP_ID} .mlyyn-thankyou-en,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-thankyou-en,
      .dark #${WRAP_ID} .mlyyn-preview-bar,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-preview-bar {
        color: #D5C6B8;
      }

      .dark #${WRAP_ID} .mlyyn-tab,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-tab,
      .dark #${WRAP_ID} .mlyyn-close-btn,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-close-btn {
        background: #3B2E29;
        border-color: #56453E;
        color: #F5EFE6;
      }

      .dark #${WRAP_ID} .mlyyn-tab.active,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-tab.active {
        background: #B85D3B;
        border-color: #B85D3B;
        color: #FAF6F0;
      }

      .dark #${WRAP_ID} .mlyyn-preview-box,
      [data-theme="dark"] #${WRAP_ID} .mlyyn-preview-box {
        background: #1F1815;
        border-color: #4A3B34;
      }

      .mlyyn-hidden-raw-links {
        display: none !important;
      }

      @media (max-width: 520px) {
        .mlyyn-preview-box {
          height: 330px;
        }
        .mlyyn-letter {
          padding: 14px;
        }
      }
    
      /* Standalone Wax Seal Modal (for Get Free PDF & instant opens) */
      #mlyyn-wax-modal {
        position: fixed;
        inset: 0;
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 16px;
        background: rgba(24, 18, 15, 0.72);
        backdrop-filter: blur(6px);
      }
      #mlyyn-wax-modal-card {
        position: relative;
        width: 100%;
        max-width: 720px;
        max-height: 92vh;
        overflow-y: auto;
        background: #FAF6F0;
        border: 1px solid #E5D9CC;
        border-radius: 24px;
        padding: 20px 18px 18px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      }
      html.dark #mlyyn-wax-modal-card {
        background: #241D19;
        border-color: #3D312B;
      }
      #mlyyn-wax-modal-close {
        position: sticky;
        top: 0;
        float: right;
        width: 34px;
        height: 34px;
        border-radius: 999px;
        border: 1px solid #E5D9CC;
        background: #FFFFFF;
        color: #2C221E;
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        z-index: 2;
      }
      html.dark #mlyyn-wax-modal-close {
        background: #2B221E;
        border-color: #3D312B;
        color: #F5EFE6;
      }

`;
    document.head.appendChild(style);
  }

  function toInlinePreviewUrl(url) {
    try {
      const parsed = new URL(url, window.location.href);
      parsed.searchParams.delete('download');
      return parsed.toString();
    } catch (_) {
      return url
        .replace(/([?&])download=[^&]*&?/g, function (_, sep) {
          return sep === '?' ? '?' : '';
        })
        .replace(/[?&]$/, '');
    }
  }

  function collectFiles(linksContainer) {
    const anchors = Array.from(linksContainer.querySelectorAll('a[href]'));
    const seen = new Set();
    const files = [];

    anchors.forEach(function (a, idx) {
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref === '#') return;
      if (seen.has(rawHref)) return;
      seen.add(rawHref);

      const rawLabel = (a.textContent || a.getAttribute('aria-label') || a.getAttribute('title') || '').trim();
      const cleanedLabel = rawLabel
        .replace(/^[⬇↓📄🔗\s]+/, '')
        .replace(/\s+/g, ' ')
        .trim();

      files.push({
        label: cleanedLabel || ('PDF ' + (idx + 1)),
        downloadUrl: rawHref,
        previewUrl: toInlinePreviewUrl(rawHref),
        downloadAttr: a.getAttribute('download') || ''
      });
    });

    return files;
  }

  function signatureFor(files) {
    return files.map(function (f) { return f.downloadUrl; }).join('|');
  }

  function makeSealImage(sizeClass) {
    const img = document.createElement('img');
    img.src = SEAL_SRC;
    img.alt = 'ML wax seal';
    img.onerror = function () {
      const fallback = document.createElement('div');
      fallback.className = 'mlyyn-env-seal-fallback';
      fallback.textContent = 'ML';
      if (sizeClass === 'small') {
        fallback.style.width = '34px';
        fallback.style.height = '34px';
        fallback.style.fontSize = '12px';
      }
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    };
    return img;
  }

  function triggerDownload(file) {
    const a = document.createElement('a');
    a.href = file.downloadUrl;
    a.target = '_blank';
    a.rel = 'noopener';
    if (file.downloadAttr) a.setAttribute('download', file.downloadAttr);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function buildEnvelopeUI(files, sig) {
    const wrap = document.createElement('div');
    wrap.id = WRAP_ID;
    wrap.dataset.filesSig = sig;

    let currentIndex = 0;

    // Closed Envelope Stage
    const stage = document.createElement('div');
    stage.className = 'mlyyn-env-stage';
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('aria-label', 'Click to open your letter / اضغط لفتح رسالتك');

    const card = document.createElement('div');
    card.className = 'mlyyn-env-card';

    const pocket = document.createElement('div');
    pocket.className = 'mlyyn-env-pocket';

    const flap = document.createElement('div');
    flap.className = 'mlyyn-env-flap';

    const sealBtn = document.createElement('button');
    sealBtn.type = 'button';
    sealBtn.className = 'mlyyn-env-seal-btn';
    sealBtn.setAttribute('aria-label', 'Open sealed letter');
    sealBtn.appendChild(makeSealImage('large'));

    card.appendChild(pocket);
    card.appendChild(flap);
    card.appendChild(sealBtn);

    const prompt = document.createElement('div');
    prompt.className = 'mlyyn-env-prompt';
    const promptAr = document.createElement('div');
    promptAr.className = 'mlyyn-env-prompt-ar';
    promptAr.textContent = 'اضغط لفتح رسالتك';
    const promptEn = document.createElement('div');
    promptEn.className = 'mlyyn-env-prompt-en';
    promptEn.textContent = 'Click to open your letter';
    prompt.appendChild(promptAr);
    prompt.appendChild(promptEn);

    stage.appendChild(card);
    stage.appendChild(prompt);

    // Opened Letter
    const letter = document.createElement('div');
    letter.className = 'mlyyn-letter';

    const head = document.createElement('div');
    head.className = 'mlyyn-letter-head';

    const brand = document.createElement('div');
    brand.className = 'mlyyn-letter-brand';
    brand.appendChild(makeSealImage('small'));

    const titleWrap = document.createElement('div');
    titleWrap.className = 'mlyyn-letter-title-wrap';
    const title = document.createElement('div');
    title.className = 'mlyyn-letter-title';
    title.textContent = 'Your M.Lyyn Order Is Ready';
    const sub = document.createElement('div');
    sub.className = 'mlyyn-letter-sub';
    sub.textContent = files.length > 1
      ? ('طلبك جاهز · ' + files.length + ' ملفات PDF')
      : 'طلبك جاهز للتحميل';
    titleWrap.appendChild(title);
    titleWrap.appendChild(sub);
    brand.appendChild(titleWrap);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mlyyn-close-btn';
    closeBtn.textContent = 'Close / إغلاق';

    head.appendChild(brand);
    head.appendChild(closeBtn);
    letter.appendChild(head);

    // Bundle Tabs (only for 2+ PDFs)
    const tabButtons = [];
    let tabsBar = null;
    if (files.length > 1) {
      tabsBar = document.createElement('div');
      tabsBar.className = 'mlyyn-tabs';
      files.forEach(function (file, idx) {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'mlyyn-tab' + (idx === 0 ? ' active' : '');
        tab.textContent = (idx + 1) + '. ' + file.label;
        tab.addEventListener('click', function () {
          selectFile(idx);
        });
        tabButtons.push(tab);
        tabsBar.appendChild(tab);
      });
      letter.appendChild(tabsBar);
    }

    // Inline Preview
    const previewBox = document.createElement('div');
    previewBox.className = 'mlyyn-preview-box';
    const iframe = document.createElement('iframe');
    iframe.setAttribute('title', 'PDF preview');
    iframe.setAttribute('loading', 'lazy');
    previewBox.appendChild(iframe);
    letter.appendChild(previewBox);

    const previewBar = document.createElement('div');
    previewBar.className = 'mlyyn-preview-bar';
    const previewHint = document.createElement('span');
    previewHint.textContent = 'معاينة سريعة · Preview';
    const fullView = document.createElement('a');
    fullView.className = 'mlyyn-fullview-link';
    fullView.target = '_blank';
    fullView.rel = 'noopener';
    fullView.textContent = '↗ Full view / عرض كامل';
    previewBar.appendChild(previewHint);
    previewBar.appendChild(fullView);
    letter.appendChild(previewBar);

    // Download Actions
    const actions = document.createElement('div');
    actions.className = 'mlyyn-actions';

    const dlBtn = document.createElement('a');
    dlBtn.className = 'mlyyn-btn-download';
    dlBtn.target = '_blank';
    dlBtn.rel = 'noopener';

    actions.appendChild(dlBtn);

    if (files.length > 1) {
      const dlAllBtn = document.createElement('button');
      dlAllBtn.type = 'button';
      dlAllBtn.className = 'mlyyn-btn-all';
      dlAllBtn.textContent = '⬇ Download All (' + files.length + ') / تحميل الكل';
      dlAllBtn.addEventListener('click', function () {
        files.forEach(function (file, i) {
          setTimeout(function () {
            triggerDownload(file);
          }, i * 500);
        });
      });
      actions.appendChild(dlAllBtn);
    }

    letter.appendChild(actions);

    // Thank-You Note (Arabic + English)
    const thankYou = document.createElement('div');
    thankYou.className = 'mlyyn-thankyou';
    const tyAr = document.createElement('div');
    tyAr.className = 'mlyyn-thankyou-ar';
    tyAr.textContent = 'شكراً لاختيارك M.Lyyn! نتمنى لك سنة مليئة بالتنظيم والإنجاز.';
    const tyEn = document.createElement('div');
    tyEn.className = 'mlyyn-thankyou-en';
    tyEn.textContent = 'Thank you for choosing M.Lyyn! Wishing you an organized, inspired year.';
    thankYou.appendChild(tyAr);
    thankYou.appendChild(tyEn);
    letter.appendChild(thankYou);

    function selectFile(idx) {
      currentIndex = idx;
      const file = files[idx];
      tabButtons.forEach(function (b, i) {
        b.classList.toggle('active', i === idx);
      });
      iframe.src = file.previewUrl;
      fullView.href = file.previewUrl;
      dlBtn.href = file.downloadUrl;
      if (file.downloadAttr) {
        dlBtn.setAttribute('download', file.downloadAttr);
      } else {
        dlBtn.removeAttribute('download');
      }
      dlBtn.innerHTML = '';
      dlBtn.textContent = files.length > 1
        ? ('⬇ Download ' + (idx + 1) + ' / تحميل')
        : '⬇ Download PDF / تحميل الملف';
    }

    function openEnvelope() {
      if (stage.dataset.opening === '1') return;
      stage.dataset.opening = '1';
      card.classList.add('mlyyn-env-opening');
      setTimeout(function () {
        stage.style.display = 'none';
        letter.style.display = 'block';
        selectFile(currentIndex);
      }, 520);
    }

    function closeEnvelope() {
      letter.style.display = 'none';
      stage.style.display = 'flex';
      stage.dataset.opening = '0';
      card.classList.remove('mlyyn-env-opening');
    }

    stage.addEventListener('click', openEnvelope);
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openEnvelope();
      }
    });
    sealBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      openEnvelope();
    });
    closeBtn.addEventListener('click', closeEnvelope);

    wrap.appendChild(stage);
    wrap.appendChild(letter);

    return wrap;
  }

  let observer = null;
  let isSyncing = false;

  function observeTarget(target) {
    if (!observer || !target) return;
    observer.observe(target, {
      childList: true,
      subtree: true
    });
  }

  function sync() {
    if (isSyncing) return;
    const linksContainer = document.getElementById('orderDownloadLinks');
    if (!linksContainer) return;

    isSyncing = true;
    if (observer) observer.disconnect();
    try {
      const files = collectFiles(linksContainer);
      const existing = document.getElementById(WRAP_ID);

      if (files.length === 0) {
        if (existing) existing.remove();
        if (linksContainer.classList.contains('mlyyn-hidden-raw-links')) {
          linksContainer.classList.remove('mlyyn-hidden-raw-links');
        }
        return;
      }

      const sig = signatureFor(files);
      if (existing && existing.dataset.filesSig === sig) {
        if (!linksContainer.classList.contains('mlyyn-hidden-raw-links')) {
          linksContainer.classList.add('mlyyn-hidden-raw-links');
        }
        return;
      }

      injectStyles();
      if (existing) existing.remove();

      const ui = buildEnvelopeUI(files, sig);
      if (!linksContainer.classList.contains('mlyyn-hidden-raw-links')) {
        linksContainer.classList.add('mlyyn-hidden-raw-links');
      }
      linksContainer.parentNode.insertBefore(ui, linksContainer);
    } finally {
      isSyncing = false;
      observeTarget(document.getElementById('orderDownloadLinks') || document.getElementById('orderSuccessBox'));
    }
  }


  function openWaxModalForUrl(rawUrl, labelText) {
    if (!rawUrl) return;
    injectStyles();

    const old = document.getElementById('mlyyn-wax-modal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'mlyyn-wax-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');

    const card = document.createElement('div');
    card.id = 'mlyyn-wax-modal-card';

    const closeBtn = document.createElement('button');
    closeBtn.id = 'mlyyn-wax-modal-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', function () {
      overlay.remove();
    });

    overlay.addEventListener('click', function (ev) {
      if (ev.target === overlay) overlay.remove();
    });

    const files = [{
      label: labelText || 'Your PDF / ملفك',
      downloadUrl: rawUrl,
      previewUrl: toInlinePreviewUrl(rawUrl),
      downloadAttr: ''
    }];
    const ui = buildEnvelopeUI(files, 'modal|' + rawUrl);
    ui.id = 'mlyyn-wax-seal-wrap';

    card.appendChild(closeBtn);
    card.appendChild(ui);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
  }

  function installFreePdfHook() {
    if (window.__mlyynOpenUrlHooked) return;
    const orig = window.openUrlAutomatically;
    if (typeof orig !== 'function') return;
    window.__mlyynOpenUrlHooked = true;

    window.openUrlAutomatically = function (url) {
      if (!url) return;
      // If the paid/cart checkout success box is open (or about to open),
      // let the inline envelope inside #orderSuccessBox handle it without double popup.
      const successBox = document.getElementById('orderSuccessBox');
      const checkoutModal = document.getElementById('cartModal');
      const checkoutVisible = checkoutModal && !checkoutModal.classList.contains('hidden');
      if (checkoutVisible || (successBox && !successBox.classList.contains('hidden'))) {
        return;
      }
      openWaxModalForUrl(url, 'Your Free PDF / ملفك المجاني');
    };
  }

  function init() {
    installFreePdfHook();
    const target = document.getElementById('orderDownloadLinks') || document.getElementById('orderSuccessBox');
    if (!target) return;
    observer = new MutationObserver(function () {
      sync();
    });
    sync();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
