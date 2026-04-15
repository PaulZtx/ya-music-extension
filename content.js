(() => {
  const buttonModule = globalThis.YM_DL_BUTTON_CONFIG;
  if (!buttonModule) {
    console.error('[YM-DL] Конфигурация кнопок не загружена');
    return;
  }

  const { buttons: BUTTONS, selectors: SELECTORS, states: BUTTON_STATES } = buttonModule;

  // --- Скачивание по trackId ---
  async function downloadTrack(trackId, title, btn) {
    const origText = btn.textContent;
    btn.textContent = BUTTON_STATES.loading;
    btn.disabled = true;

    try {
      // Шаг 1: получаем download-info
      const infoRes = await fetch(`https://api.music.yandex.ru/tracks/${trackId}/download-info`, {
        credentials: 'include'
      });
      if (!infoRes.ok) throw new Error(`download-info вернул ${infoRes.status}`);
      const infoData = await infoRes.json();

      // Берём лучшее качество MP3
      const variants = infoData.result || [];
      if (!variants.length) throw new Error('Нет вариантов для скачивания');

      // Сортируем по битрейту, берём максимальный
      variants.sort((a, b) => b.bitrateInKbps - a.bitrateInKbps);
      const best = variants[0];
      console.log('[YM-DL] Качество:', best.codec, best.bitrateInKbps + 'kbps');

      // Шаг 2: получаем XML с прямой ссылкой
      const xmlRes = await fetch(best.downloadInfoUrl);
      const xmlText = await xmlRes.text();
      const parser = new DOMParser();
      const xml = parser.parseFromString(xmlText, 'text/xml');

      const host = xml.querySelector('host')?.textContent;
      const path = xml.querySelector('path')?.textContent;
      const ts = xml.querySelector('ts')?.textContent;
      const s = xml.querySelector('s')?.textContent;

      if (!host || !path || !ts || !s) throw new Error('Не удалось распарсить XML');

      const directUrl = `https://${host}/get-mp3/${s}/${ts}${path}`;

      // Шаг 3: скачиваем через blob
      btn.textContent = BUTTON_STATES.downloading;
      const audioRes = await fetch(directUrl);
      if (!audioRes.ok) throw new Error(`Ошибка скачивания: ${audioRes.status}`);

      const blob = await audioRes.blob();
      console.log('[YM-DL] Скачано:', (blob.size / 1024 / 1024).toFixed(2), 'МБ');

      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const safeTitle = (title || trackId).replace(/[\/\\?%*:|"<>]/g, '_');
      a.download = `${safeTitle}.mp3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);

      btn.textContent = BUTTON_STATES.success;
      setTimeout(() => {
        btn.textContent = origText;
        btn.disabled = false;
      }, 3000);

    } catch (err) {
      console.error('[YM-DL]', err);
      btn.textContent = BUTTON_STATES.error;
      btn.disabled = false;
      setTimeout(() => { btn.textContent = origText; }, 3000);
      alert('Ошибка: ' + err.message);
    }
  }

  // --- UI ---
  function applyButtonStyle(btn, buttonConfig) {
    Object.assign(btn.style, buttonConfig.style);
  }

  function bindButtonHover(btn, buttonConfig) {
    btn.addEventListener('mouseenter', () => {
      if (!btn.disabled) btn.style.opacity = buttonConfig.opacity.hover;
    });
    btn.addEventListener('mouseleave', () => {
      if (!btn.disabled) btn.style.opacity = buttonConfig.opacity.default;
    });
  }

  function resolveButtonTitle(buttonConfig, payload) {
    return typeof buttonConfig.title === 'function'
      ? buttonConfig.title(payload)
      : buttonConfig.title;
  }

  function createDownloadButton(buttonConfig, initialPayload, resolvePayload) {
    const btn = document.createElement('button');
    btn.className = buttonConfig.className;
    btn.textContent = BUTTON_STATES.idle;
    btn.type = 'button';
    btn.title = resolveButtonTitle(buttonConfig, initialPayload);
    applyButtonStyle(btn, buttonConfig);
    bindButtonHover(btn, buttonConfig);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      const payload = resolvePayload ? resolvePayload() : initialPayload;
      if (!payload?.trackId) return;
      downloadTrack(payload.trackId, payload.title, btn);
    });
    return btn;
  }

  // --- Извлекаем trackId разными способами ---
  function extractTrackId(track) {
    // 1. Ссылка внутри трека
    const link = track.querySelector(SELECTORS.trackLink);
    if (link) {
      const m = link.href.match(/\/track\/(\d+)/);
      if (m) return m[1];
    }

    // 2. data-атрибуты
    const dataEl = track.closest('[data-track-id]') || track.querySelector('[data-track-id]');
    if (dataEl) return dataEl.dataset.trackId;

    // 3. aria-label на родителе, иногда содержит ID в data-intersection-property-id
    // Ищем в соседних элементах
    const propId = track.closest('[data-intersection-property-id]');
    if (propId) {
      // "_r_421_" — не trackId, но можно попробовать найти ID в URL страницы
    }

    return null;
  }

  function extractTitle(track) {
    const label = track.getAttribute('aria-label');
    if (label) return label;
    const titleEl = track.querySelector(SELECTORS.trackTitle);
    return titleEl?.textContent?.trim() || null;
  }

  function getPlayerPayload(playerBar) {
    const trackLink = playerBar.querySelector(SELECTORS.trackLink);
    const match = trackLink?.href.match(/\/track\/(\d+)/);
    if (!match) return null;

    const title = [
      playerBar.querySelector(SELECTORS.playerTitle)?.textContent?.trim(),
      playerBar.querySelector(SELECTORS.playerArtist)?.textContent?.trim()
    ].filter(Boolean).join(' — ');

    return { trackId: match[1], title };
  }

  function injectPlayerBarButton() {
    const buttonConfig = BUTTONS.playerBar;
    const playerBar = document.querySelector(SELECTORS.playerBar);
    if (!playerBar || playerBar.querySelector(`.${buttonConfig.className}`)) return;

    const initialPayload = getPlayerPayload(playerBar);
    if (!initialPayload?.trackId) return;

    const mountPoint = playerBar.querySelector(SELECTORS.playerMount);
    if (!mountPoint) return;

    const btn = createDownloadButton(
      buttonConfig,
      initialPayload,
      () => getPlayerPayload(playerBar) || initialPayload
    );
    mountPoint.appendChild(btn);
  }

  function injectTrackListButtons() {
    let count = 0;
    const buttonConfig = BUTTONS.trackList;

    SELECTORS.trackRoots.forEach(sel => {
      document.querySelectorAll(sel).forEach(track => {
        if (track.querySelector(`.${buttonConfig.className}`)) return;

        const trackId = extractTrackId(track);
        if (!trackId) return; // без ID кнопку не добавляем

        const bar = track.querySelector(SELECTORS.trackControls);
        if (!bar) return;

        const title = extractTitle(track);
        const btn = createDownloadButton(buttonConfig, { trackId, title });
        bar.insertBefore(btn, bar.lastElementChild);
        count++;
      });
    });

    return count;
  }

  function injectButtons() {
    const count = injectTrackListButtons();
    injectPlayerBarButton();
    if (count > 0) console.log('[YM-DL] Добавлено кнопок:', count);
  }

  function start() {
    injectButtons();
    let t = null;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(injectButtons, 300);
    }).observe(document.body, { childList: true, subtree: true });
  }

  document.body ? start() : document.addEventListener('DOMContentLoaded', start);
  console.log('[YM-DL] Загружено');
})();
