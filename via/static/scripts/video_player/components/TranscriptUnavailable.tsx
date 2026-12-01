import { Callout } from '@hypothesis/frontend-shared';

/**
 * Notice shown in place of the transcript when a video does not have one.
 */
export default function TranscriptUnavailable() {
  return (
    <Callout status="notice">
      <h2 className="text-lg">This video has no transcript</h2>
      <p>
        You can still add notes about the video using Page Notes in the
        Hypothesis sidebar.
      </p>
    </Callout>
  );
}
