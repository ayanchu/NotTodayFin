"use client";

import { VideoTrack, useLocalParticipant } from "@livekit/components-react";
import { Track } from "livekit-client";

// Reuse the camera track already published by the local LiveKit participant.
// No second getUserMedia call or separate video upload is needed.
export function CameraPreview() {
  const {
    localParticipant,
    cameraTrack,
    isCameraEnabled,
    lastCameraError,
  } = useLocalParticipant();

  if (!isCameraEnabled) {
    return lastCameraError ? (
      <p className="camera-error" role="alert">
        Camera unavailable. Check your browser permissions and try again.
      </p>
    ) : null;
  }

  return (
    <section className="camera-preview" aria-label="Your camera preview">
      {cameraTrack?.track ? (
        <VideoTrack
          trackRef={{
            participant: localParticipant,
            publication: cameraTrack,
            source: Track.Source.Camera,
          }}
          className="camera-preview-video"
          muted
          autoPlay
          playsInline
          aria-label="Your live video"
        />
      ) : (
        <div className="camera-preview-loading" role="status">
          Starting camera…
        </div>
      )}
      <span className="camera-preview-label">
        YOU <span>·</span> {cameraTrack?.track ? "CAMERA ON" : "CONNECTING"}
      </span>
    </section>
  );
}
