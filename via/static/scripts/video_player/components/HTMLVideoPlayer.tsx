import { AspectRatio } from '@hypothesis/frontend-shared';
import { useEffect, useMemo, useRef } from 'preact/hooks';

import type { TranscriptData } from '../utils/transcript';
import { transcriptToVTT } from '../utils/transcript';

/**
 * Common props for different video player components.
 */
export type VideoPlayerProps = {
  /**
   * Whether the video is playing or paused.
   *
   * Note that even if this is set to `true` when the component is mounted, the
   * browser may prevent automatic playback of the video until the user has
   * interacted with the page.
   */
  play?: boolean;

  /**
   * Current play time of the video, expressed as a number of seconds since
   * the start.
   */
  time?: number;

  /**
   * Callback invoked at a regular interval (eg. 1 second) when the timestamp
   * of the video changes.
   */
  onTimeChanged?: (timestamp: number) => void;

  /**
   * Callback invoked when the playing/paused state of the video changes.
   */
  onPlayingChanged?: (playing: boolean) => void;
};

export type HTMLVideoPlayerProps = VideoPlayerProps & {
  /**
   * URL for video. Must be in a format supported by the browser's
   * `<video>` element.
   */
  videoURL: string;

  /**
   * Transcript for video.
   *
   * This is used to generate a caption `<track>` for the video.
   */
  transcript?: TranscriptData;

  /**
   * Whether to enable download controls for the video.
   *
   * Defaults to true.
   */
  allowDownload?: boolean;

  /**
   * Whether captions are shown over the video.
   *
   * Defaults to true.
   */
  captions?: boolean;

  /**
   * Callback invoked when captions are shown or hidden, including via the
   * browser's native controls.
   */
  onCaptionsChanged?: (visible: boolean) => void;
};

/**
 * Video player built on the browser's native `<video>` element.
 */
export default function HTMLVideoPlayer({
  allowDownload,
  captions = true,
  videoURL,
  transcript,
  play = false,
  time,
  onCaptionsChanged,
  onTimeChanged,
  onPlayingChanged,
}: HTMLVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Play/pause video when `play` prop changes.
  useEffect(() => {
    const video = videoRef.current!;
    if (play) {
      video.play();
    } else {
      video.pause();
    }
  }, [play]);

  // Seek video when `time` prop is out of sync with current play time by
  // more than some threshold.
  useEffect(() => {
    if (time === undefined) {
      return;
    }

    const video = videoRef.current!;
    const delta = Math.abs(video.currentTime - time);
    if (delta < 1.0) {
      return;
    }
    video.currentTime = time;
  }, [time]);

  // Show/hide captions when `captions` prop changes.
  useEffect(() => {
    const track = videoRef.current!.textTracks[0];
    if ((track.mode === 'showing') !== captions) {
      track.mode = captions ? 'showing' : 'hidden';
    }
  }, [captions]);

  // Report caption visibility changes, eg. from the browser's native controls.
  useEffect(() => {
    const tracks = videoRef.current!.textTracks;
    const listener = () => onCaptionsChanged?.(tracks[0].mode === 'showing');
    tracks.addEventListener('change', listener);
    return () => tracks.removeEventListener('change', listener);
  }, [onCaptionsChanged]);

  // Caption track as a WebVTT blob URL. It must have a loadable `src` from
  // the first render, or Chrome's native controls hide the captions toggle.
  // Hence the URL is created in the memo rather than an effect, and revoked
  // in the cleanup below.
  const captionsURL = useMemo(() => {
    const vtt = transcriptToVTT(transcript ?? { segments: [] });
    return URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
  }, [transcript]);
  useEffect(() => {
    return () => URL.revokeObjectURL(captionsURL);
  }, [captionsURL]);

  const controlsList = !allowDownload ? 'nodownload' : undefined;

  return (
    <AspectRatio>
      <video
        ref={videoRef}
        controls
        // Disable UI controls to download videos if requested. This is only
        // a "soft" block since the video URL can easily be obtained via
        // developer tools.
        controlsList={controlsList}
        onContextMenu={e => {
          if (!allowDownload) {
            e.preventDefault();
          }
        }}
        src={videoURL}
        onTimeUpdate={event => {
          const video = event.target as HTMLVideoElement;
          onTimeChanged?.(video.currentTime);
        }}
        onPlay={() => onPlayingChanged?.(true)}
        onPause={() => onPlayingChanged?.(false)}
      >
        <track default kind="captions" label="Captions" src={captionsURL} />
      </video>
    </AspectRatio>
  );
}
