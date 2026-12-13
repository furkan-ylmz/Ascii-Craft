import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaAsset, WebcamDeviceInfo } from '../engine/types';

function mapWebcamError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Kamera erişim izni reddedildi. Tarayıcı adres çubuğundan izin verin.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Bağlı bir kamera cihazı bulunamadı.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Kamera şu anda başka bir uygulama tarafından kullanılıyor.';
    }
  }
  return err instanceof Error ? err.message : 'Kamera akışı başlatılamadı.';
}

export interface WebcamHookState {
  webcamStream: MediaStream | null;
  webcamDevices: WebcamDeviceInfo[];
  isStartingWebcam: boolean;
  webcamError: string | null;
  clearWebcamError: () => void;
  startWebcam: (requestedDeviceId?: string) => Promise<MediaAsset | null>;
  stopWebcamTracks: () => void;
}

/**
 * Encapsulates WebRTC camera stream acquisition, device enumeration,
 * cleanup on unmount, and localized error mapping.
 */
export function useWebcam(): WebcamHookState {
  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [webcamDevices, setWebcamDevices] = useState<WebcamDeviceInfo[]>([]);
  const [isStartingWebcam, setIsStartingWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const webcamStreamRef = useRef<MediaStream | null>(null);

  const stopWebcamTracks = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((track) => track.stop());
      webcamStreamRef.current = null;
    }
    setWebcamStream(null);
  }, []);

  const clearWebcamError = useCallback(() => {
    setWebcamError(null);
  }, []);

  useEffect(() => {
    return () => {
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((track) => track.stop());
        webcamStreamRef.current = null;
      }
    };
  }, []);

  const startWebcam = useCallback(
    async (requestedDeviceId?: string): Promise<MediaAsset | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setWebcamError(
          "Tarayıcı WebRTC kamera API'sini desteklemiyor (HTTPS veya localhost gerekir)."
        );
        return null;
      }

      setWebcamError(null);
      setIsStartingWebcam(true);
      stopWebcamTracks();

      try {
        const videoConstraint: MediaTrackConstraints = requestedDeviceId
          ? {
              deviceId: { exact: requestedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });

        webcamStreamRef.current = stream;
        setWebcamStream(stream);

        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings();
        const activeDeviceId = settings?.deviceId ?? requestedDeviceId;

        if (navigator.mediaDevices.enumerateDevices) {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const cameras = allDevices
            .filter((d) => d.kind === 'videoinput')
            .map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `Kamera ${idx + 1}`,
            }));
          setWebcamDevices(cameras);
        }

        return {
          kind: 'webcam',
          name: track?.label || 'Canlı Kamera',
          width: settings?.width,
          height: settings?.height,
          deviceId: activeDeviceId,
        };
      } catch (err) {
        setWebcamError(mapWebcamError(err));
        return null;
      } finally {
        setIsStartingWebcam(false);
      }
    },
    [stopWebcamTracks]
  );

  return {
    webcamStream,
    webcamDevices,
    isStartingWebcam,
    webcamError,
    clearWebcamError,
    startWebcam,
    stopWebcamTracks,
  };
}
