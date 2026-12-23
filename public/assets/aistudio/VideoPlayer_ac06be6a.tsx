import { useEffect, useRef, useState } from "react";
import { AlertCircle, LoaderCircle, Play, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  buildWidevineLicenseUrl,
  parseVideoSource,
  SAMPLE_VIDEO_API_URL,
  WIDEVINE_ROBUSTNESS,
} from "@/lib/video-playback";

type PlaybackStatus = "loading" | "ready" | "playing" | "error" | "unsupported";

const STATUS_LABELS: Record<PlaybackStatus, string> = {
  loading: "Loading source",
  ready: "Ready to play",
  playing: "Playing",
  error: "Playback error",
  unsupported: "Not supported",
};

export function VideoPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<PlaybackStatus>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    let disposePlayer = () => {};

    const preparePlayer = async () => {
      setStatus("loading");
      setErrorMessage(null);

      try {
        const response = await fetch(SAMPLE_VIDEO_API_URL, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });

        if (!response.ok) throw new Error("source-request");

        const source = parseVideoSource(await response.json());
        if (!source) throw new Error("source-response");

        const { default: shaka } = await import("shaka-player");
        if (cancelled) return;

        shaka.polyfill.installAll();
        if (!shaka.Player.isBrowserSupported()) {
          setStatus("unsupported");
          setErrorMessage("Widevine playback is not supported in this browser. Try a current Chrome or Edge browser.");
          return;
        }

        const video = videoRef.current;
        if (!video) return;

        const player = new shaka.Player(video);
        disposePlayer = () => {
          void player.destroy();
        };

        player.addEventListener("error", () => {
          if (cancelled) return;
          setStatus("error");
          setErrorMessage(
            "The protected stream could not be played. Check the authorized manifest and Widevine license access, then retry.",
          );
        });

        player.configure({
          drm: {
            servers: {
              "com.widevine.alpha": buildWidevineLicenseUrl(source.token),
            },
            advanced: {
              "com.widevine.alpha": {
                videoRobustness: [WIDEVINE_ROBUSTNESS],
                audioRobustness: [WIDEVINE_ROBUSTNESS],
              },
            },
          },
        });

        await player.attach(video);
        await player.load(source.manifestUrl);
        if (!cancelled) setStatus("ready");
      } catch (error) {
        if (cancelled || controller.signal.aborted) return;

        setStatus("error");
        setErrorMessage(
          error instanceof Error && error.message === "source-request"
            ? "The sample video source could not be reached. Check the connection and try again."
            : error instanceof Error && error.message === "source-response"
              ? "The sample source did not return a usable DASH manifest and license token."
              : "The protected stream could not be prepared. Check the source and Widevine license access, then retry.",
        );
      }
    };

    void preparePlayer();

    return () => {
      cancelled = true;
      controller.abort();
      disposePlayer();
    };
  }, [loadAttempt]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const handlePlaying = () => setStatus("playing");
    const handlePause = () => {
      setStatus((current) => (current === "playing" ? "ready" : current));
    };
    const handleEnded = () => setStatus("ready");

    video.addEventListener("playing", handlePlaying);
    video.addEventListener("pause", handlePause);
    video.addEventListener("ended", handleEnded);

    return () => {
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("ended", handleEnded);
    };
  }, []);

  const startPlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    void video.play().catch(() => {
      setStatus("error");
      setErrorMessage("Playback could not start. Use the video controls to try again.");
    });
  };

  const retry = () => setLoadAttempt((attempt) => attempt + 1);

  return (
    <div className="player-page">
      <div className="player-frame">
        <header className="player-header">
          <div className="player-brand">
            <span className="player-brand-mark" aria-hidden="true">
              <Play size={16} fill="currentColor" />
            </span>
            <span className="player-brand-name">Learn Player</span>
            <span className="player-brand-divider" aria-hidden="true" />
            <span className="player-brand-edition">Sample 01</span>
          </div>
          <div className="player-status" data-state={status} role="status" aria-live="polite">
            <span className="player-status-dot" aria-hidden="true" />
            <span>{STATUS_LABELS[status]}</span>
          </div>
        </header>

        <main>
          <section className="player-intro" aria-labelledby="player-title">
            <div>
              <p className="player-kicker">Course stream / NextToppers</p>
              <h1 className="player-title" id="player-title">
                Sample lesson
              </h1>
            </div>
            <p className="player-intro-note">DASH video <span aria-hidden="true">·</span> Widevine</p>
          </section>

          <section className="player-stage" aria-label="Video player">
            <video
              ref={videoRef}
              className="player-video"
              aria-label="NextToppers sample lesson"
              controls
              crossOrigin="anonymous"
              playsInline
              preload="metadata"
            />

            {status === "loading" && (
              <div className="player-overlay" aria-live="polite">
                <LoaderCircle className="player-overlay-icon player-spin" size={27} aria-hidden="true" />
                <span>Preparing the lesson</span>
              </div>
            )}

            {status === "ready" && (
              <div className="player-ready-action">
                <Button className="player-play-button" size="lg" onClick={startPlayback}>
                  <Play size={18} fill="currentColor" aria-hidden="true" />
                  Play lesson
                </Button>
              </div>
            )}

            {(status === "error" || status === "unsupported") && (
              <div className="player-overlay player-error-overlay" role="alert">
                <AlertCircle className="player-overlay-icon" size={27} aria-hidden="true" />
                <p className="player-error-message">{errorMessage}</p>
                {status === "error" && (
                  <Button variant="outline" size="sm" onClick={retry}>
                    <RefreshCw size={15} aria-hidden="true" />
                    Try again
                  </Button>
                )}
              </div>
            )}
          </section>

          <footer className="player-footer">
            <p className="player-protection-note">
              <ShieldCheck size={17} aria-hidden="true" />
              <span>Widevine protected playback</span>
            </p>
            <p className="player-format-note">MPD <span aria-hidden="true">/</span> 16:9</p>
          </footer>
        </main>
      </div>
    </div>
  );
}