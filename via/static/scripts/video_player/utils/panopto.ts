/**
 * Loader and types for Panopto's Embed API.
 * See https://support.panopto.com/s/article/Learn-About-Panopto-Embed-API.
 */

/** Playback state reported by {@link EmbedApi.getState}. */
export const PlayerState = {
  Ended: 0,
  Playing: 1,
  Paused: 2,
} as const;

export type PanoptoPlayerState = (typeof PlayerState)[keyof typeof PlayerState];

export type EmbedApiEvents = {
  /** The iframe has loaded. The video is not loaded until `loadVideo` is called. */
  onIframeReady?: () => void;
  /** The embed has reported its state for the first time. */
  onReady?: () => void;
  /** Playback state or position changed. */
  onStateChange?: (state: PanoptoPlayerState) => void;
  onError?: (error: string) => void;
  /** The viewer is not signed in, so the embed is showing a login form. */
  onLoginShown?: () => void;
};

export type EmbedApiOptions = {
  serverName: string;
  sessionId: string;
  width: string;
  height: string;
  /** Extra query params for the embed URL, eg. `interactivity`. */
  videoParams?: Record<string, string>;
  events?: EmbedApiEvents;
};

export type EmbedApi = {
  playVideo(): void;
  pauseVideo(): void;
  loadVideo(): void;
  seekTo(seconds: number): void;
  getCurrentTime(): number | undefined;
  getDuration(): number | undefined;
  getIsPaused(): boolean | undefined;
  getState(): PanoptoPlayerState;
};

export type EmbedApiConstructor = new (
  containerId: string,
  options: EmbedApiOptions,
) => EmbedApi;

declare global {
  interface Window {
    EmbedApi?: EmbedApiConstructor;
  }
}

/**
 * Load Panopto's Embed API and return its `EmbedApi` constructor.
 *
 * The script defines `EmbedApi` as a global, so a second call after it has
 * loaded resolves immediately.
 */
export async function loadPanoptoEmbedApi(
  scriptSrc = 'https://developers.panopto.com/scripts/embedapi.min.js',
): Promise<EmbedApiConstructor> {
  if (window.EmbedApi) {
    return window.EmbedApi;
  }

  const scriptEl = document.createElement('script');
  scriptEl.src = scriptSrc;

  return new Promise<EmbedApiConstructor>((resolve, reject) => {
    scriptEl.addEventListener('load', () => {
      if (window.EmbedApi) {
        resolve(window.EmbedApi);
      } else {
        reject(new Error('Panopto Embed API did not load'));
      }
    });
    scriptEl.addEventListener('error', () =>
      reject(new Error('Panopto Embed API failed to load')),
    );
    document.body.append(scriptEl);
  });
}
