import { useRef, useCallback } from "react";

function pickMimeType(): string {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return "";
}

export function useRecorder(onChunk: (data: ArrayBuffer) => void) {
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const start = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    streamRef.current = stream;
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;
    recorder.start();
  }, []);

  // Recording without a timeslice means MediaRecorder fires a single
  // dataavailable event on stop() containing the whole turn as one
  // self-contained, valid WebM blob (correct header + all clusters).
  // Periodic timesliced chunks can produce fragments some STT backends
  // fail to reassemble reliably, so we favor correctness here. The audio
  // is still sent to the backend immediately once the user's turn ends,
  // not batched for the entire call. stop() resolves only after the
  // final blob has been handed to onChunk, so callers can safely send
  // END_TURN right after awaiting it without a race.
  const stop = useCallback((): Promise<void> => {
    return new Promise((resolve) => {
      const recorder = recorderRef.current;
      const stream = streamRef.current;
      recorderRef.current = null;
      streamRef.current = null;

      if (!recorder) {
        resolve();
        return;
      }

      recorder.ondataavailable = async (e) => {
        if (e.data && e.data.size > 0) {
          const buf = await e.data.arrayBuffer();
          onChunk(buf);
        }
        stream?.getTracks().forEach((t) => t.stop());
        resolve();
      };
      recorder.stop();
    });
  }, [onChunk]);

  return { start, stop };
}
