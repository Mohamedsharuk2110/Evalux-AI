import React, { useState, useRef, useEffect, useCallback } from "react";

interface VideoSplashProps {
  onComplete: () => void;
  videoSrc?: string;
  fallbackTimeoutMs?: number;
}

export const VideoSplash: React.FC<VideoSplashProps> = ({
  onComplete,
  videoSrc = "/intro.mp4",
  fallbackTimeoutMs = 4500,
}) => {
  const [isExiting, setIsExiting] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTermination = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);

    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    // Allow CSS transition to execute fully before unmounting
    setTimeout(() => {
      onComplete();
    }, 600);
  }, [isExiting, onComplete]);

  useEffect(() => {
    // Attempt programmatic autoplay with error catching
    if (videoRef.current) {
      videoRef.current.play().catch(() => {
        // Fallback if browser blocks unmuted playback
        handleTermination();
      });
    }

    // Failsafe timer
    timerRef.current = setTimeout(() => {
      handleTermination();
    }, fallbackTimeoutMs);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [handleTermination, fallbackTimeoutMs]);

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#020617] overflow-hidden transition-all duration-600 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        isExiting
          ? "opacity-0 scale-105 pointer-events-none"
          : "opacity-100 scale-100"
      }`}
    >
      {/* Ambient Depth Glow */}
      <div className="absolute w-[36rem] h-[36rem] bg-cyan-500/10 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Video Viewport Container */}
      <div className="relative flex items-center justify-center w-full h-full max-w-5xl max-h-[85vh] p-4">
        <video
          ref={videoRef}
          src={videoSrc}
          autoPlay
          muted
          playsInline
          preload="auto"
          onEnded={handleTermination}
          onError={handleTermination}
          className="w-full h-full object-contain rounded-2xl drop-shadow-[0_0_40px_rgba(0,245,255,0.25)]"
        />
      </div>

      {/* Manual Override / Skip Control */}
      <button
        type="button"
        onClick={handleTermination}
        className="absolute bottom-8 right-8 z-50 px-4 py-1.5 text-xs font-semibold tracking-wide text-slate-300 hover:text-white bg-slate-900/60 hover:bg-slate-800/80 border border-slate-700/60 rounded-full backdrop-blur-md transition-all shadow-lg active:scale-95 cursor-pointer"
      >
        Skip Intro ✕
      </button>
    </div>
  );
};

export default VideoSplash;
