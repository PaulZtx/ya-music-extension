(() => {
  // --- Получаем trackId из DOM элемента ---
  function getTrackIdFromEl(el) {
    // Яндекс хранит trackId в data-intersection-property-id типа "_r_421_"
    // Но реальный ID трека можно найти в ссылках внутри элемента
    const link = el.querySelector('a[href*="/track/"]');
    if (link) {
      const m = link.href.match(/\/track\/(\d+)/);
      if (m) return m[1];
    }
    // Или в data-атрибутах
    const withData = el.querySelector('[data-track-id]');
    if (withData) return withData.dataset.trackId;

    return null;
  }

  // --- Скачивание по trackId ---
  async function downloadTrack(trackId, title, btn) {
    const origText = btn.textContent;
    btn.textContent = '⏳';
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
      btn.textContent = '📥';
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

      btn.textContent = '✅';
      setTimeout(() => { btn.textContent = '⬇️'; btn.disabled = false; }, 3000);

    } catch (err) {
      console.error('[YM-DL]', err);
      btn.textContent = '❌';
      btn.disabled = false;
      setTimeout(() => { btn.textContent = origText; }, 3000);
      alert('Ошибка: ' + err.message);
    }
  }

  // --- UI ---
  function styleBtn(btn) {
    btn.style.cssText = `
      background: none;
      border: none;
      cursor: pointer;
      font-size: 13px;
      padding: 3px 6px;
      border-radius: 4px;
      line-height: 1;
      opacity: 0.6;
      transition: opacity 0.15s;
      vertical-align: middle;
    `;
  }

  function makeBtn(trackId, title) {
    const btn = document.createElement('button');
    btn.className = 'ym-dl-btn';
    btn.textContent = '⬇️';
    btn.type = 'button';
    btn.title = `Скачать MP3 (trackId: ${trackId})`;
    styleBtn(btn);

    btn.addEventListener('mouseenter', () => { if (!btn.disabled) btn.style.opacity = '1'; });
    btn.addEventListener('mouseleave', () => { if (!btn.disabled) btn.style.opacity = '0.6'; });
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      downloadTrack(trackId, title, btn);
    });
    return btn;
  }

  // --- Извлекаем trackId разными способами ---
  function extractTrackId(track) {
    // 1. Ссылка внутри трека
    const link = track.querySelector('a[href*="/track/"]');
    if (link) {
      const m = link.href.match(/\/track\/(\d+)/);
      if (m) return m[1];
    }

    // 2. data-атрибуты
    const dataEl = track.closest('[data-track-id]') || track.querySelector('[data-track-id]');
    if (dataEl) return dataEl.dataset.trackId;

    // 3. aria-label на родителе — иногда содержит ID в data-intersection-property-id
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
    const titleEl = track.querySelector('[class*="Meta_title"], [class*="title"]');
    return titleEl?.textContent?.trim() || null;
  }

  function injectButtons() {
    let count = 0;
    const selectors = [
      '[class*="CommonTrack_root"]',
      '[class*="Track_root"]',
      '[class*="SimpleTrack"]',
    ];

    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(track => {
        if (track.querySelector('.ym-dl-btn')) return;

        const trackId = extractTrackId(track);
        if (!trackId) return; // без ID кнопку не добавляем

        const bar = track.querySelector(
          '[class*="CommonControlsBar_controls"], [class*="ControlsBar"], [class*="controls"]'
        );
        if (!bar) return;

        const title = extractTitle(track);
        bar.insertBefore(makeBtn(trackId, title), bar.lastElementChild);
        count++;
      });
    });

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
  console.log('[YM-DL] Загружено ✓');
})();
