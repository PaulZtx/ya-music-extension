(() => {
  const baseStyle = Object.freeze({
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    lineHeight: '1',
    verticalAlign: 'middle',
    transition: 'opacity 0.15s'
  });

  globalThis.YM_DL_BUTTON_CONFIG = Object.freeze({
    states: Object.freeze({
      idle: '⬇️',
      loading: '⏳',
      downloading: '📥',
      success: '✅',
      error: '❌'
    }),
    selectors: Object.freeze({
      trackLink: 'a[href*="/track/"]',
      trackRoots: Object.freeze([
        '[class*="CommonTrack_root"]',
        '[class*="Track_root"]',
        '[class*="SimpleTrack"]'
      ]),
      trackControls: '[class*="CommonControlsBar_controls"], [class*="ControlsBar"], [class*="controls"]',
      trackTitle: '[class*="Meta_title"], [class*="title"]',
      playerBar: '[class*="PlayerBarDesktopWithBackgroundProgressBar_player"]',
      playerMount: '[class*="PlayerBarDesktopWithBackgroundProgressBar_sonata"]',
      playerTitle: '[class*="Meta_title"]',
      playerArtist: '[class*="Meta_artistCaption"]'
    }),
    buttons: Object.freeze({
      trackList: Object.freeze({
        className: 'ym-dl-btn',
        title: ({ trackId }) => `Скачать MP3 (trackId: ${trackId})`,
        opacity: Object.freeze({
          default: '0.6',
          hover: '1'
        }),
        style: Object.freeze({
          ...baseStyle,
          fontSize: '13px',
          padding: '3px 6px',
          borderRadius: '4px',
          opacity: '0.6'
        })
      }),
      playerBar: Object.freeze({
        className: 'ym-dl-btn-player',
        title: () => 'Скачать текущий трек',
        opacity: Object.freeze({
          default: '0.7',
          hover: '1'
        }),
        style: Object.freeze({
          ...baseStyle,
          fontSize: '16px',
          padding: '4px 8px',
          opacity: '0.7'
        })
      })
    })
  });
})();
