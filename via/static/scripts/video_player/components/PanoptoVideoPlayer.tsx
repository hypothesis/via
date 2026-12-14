import { AspectRatio, useStableCallback } from '@hypothesis/frontend-shared';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

import type { EmbedApi } from '../utils/panopto';
import { loadPanoptoEmbedApi, PlayerState } from '../utils/panopto';
import type { VideoPlayerProps } from './HTMLVideoPlayer';

/**
 * Id of the container that Panopto's library puts its iframe into.
 *
 * It doubles as the `embedApiId` that identifies this player in the messages
 * the embed sends, so it has to be unique on the page. Via only ever shows
 * one video at a time.
 */
const CONTAINER_ID = 'panopto-video-player';

/** Seek if the requested time is further than this from the current time. */
const SEEK_THRESHOLD = 1.0;

export type PanoptoVideoPlayerProps = VideoPlayerProps & {
  /**
   * URL of the Panopto embed for this video, as Panopto's API reports it.
   */
  embedURL: string;
};

/**
 * Component that wraps Panopto's iframe embed.
 *
 * Panopto has no URL that a `<video>` element can play, so playback happens
 * inside its own player, which we drive through the library it publishes for
 * the purpose. See `../utils/panopto`.
 */
export default function PanoptoVideoPlayer({
  embedURL,
  onPlayingChanged,
  onTimeChanged,
  play = false,
  time,
}: PanoptoVideoPlayerProps) {
  const [loadError, setLoadError] = useState<string | null>(null);
  const player = useRef<EmbedApi | null>(null);

  const [playerReady, setPlayerReady] = useState(false);

  const [serverName, sessionId] = useMemo(() => {
    const embed = new URL(embedURL);
    return [embed.host, embed.searchParams.get('id') ?? ''];
  }, [embedURL]);

  const onTimeChangedCallback = useStableCallback(onTimeChanged ?? (() => {}));
  const onPlayingChangedCallback = useStableCallback(
    onPlayingChanged ?? (() => {}),
  );

  useEffect(() => {
    let cancelled = false;

    loadPanoptoEmbedApi()
      .then(EmbedApi => {
        if (cancelled) {
          return;
        }

        const embedApi = new EmbedApi(CONTAINER_ID, {
          serverName,
          sessionId,
          width: '100%',
          height: '100%',
          videoParams: {
            interactivity: 'none',
            showtitle: 'false',
          },
          events: {
            // The embed sits on a splash screen until it is asked to load.
            onIframeReady: () => embedApi.loadVideo(),

            onStateChange: state => {
              onTimeChangedCallback(embedApi.getCurrentTime() ?? 0);
              onPlayingChangedCallback(state === PlayerState.Playing);
            },

            onError: error => setLoadError(error || 'unknown'),

            onLoginShown: () => setLoadError('login-required'),
          },
        });

        player.current = embedApi;
        setPlayerReady(true);
      })
      .catch(err => {
        console.error('Error loading video:', err);
        setLoadError('load-failed');
      });

    return () => {
      cancelled = true;
    };
  }, [onPlayingChangedCallback, onTimeChangedCallback, serverName, sessionId]);

  // Play/pause video when `play` prop changes.
  useEffect(() => {
    if (play) {
      player.current?.playVideo();
    } else {
      player.current?.pauseVideo();
    }
  }, [play, playerReady]);

  // Seek video when `time` prop is out of sync with current play time by
  // more than some threshold.
  useEffect(() => {
    const currentTime = player.current?.getCurrentTime();
    if (currentTime === undefined || typeof time !== 'number') {
      return;
    }
    if (Math.abs(currentTime - time) < SEEK_THRESHOLD) {
      return;
    }
    player.current?.seekTo(time);
  }, [time]);

  return (
    <AspectRatio>
      <div id={CONTAINER_ID} data-testid="panopto-container" />
      {loadError === 'login-required' && (
        <p data-testid="login-error">
          <b>
            Sign in to Panopto in another tab, then reload this page to watch
            the video.
          </b>
        </p>
      )}
      {loadError && loadError !== 'login-required' && (
        <p data-testid="load-error">
          <b>There was an error loading this video. Try reloading the page.</b>
        </p>
      )}
    </AspectRatio>
  );
}
