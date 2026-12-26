"use client";

import * as React from "react";
import { Volume2, Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface AudioPlayerProps {
  src: string;
  title?: string;
  className?: string;
}

export function AudioPlayer({ src, title = "Luyện nghe bài học", className }: AudioPlayerProps) {
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [currentTime, setCurrentTime] = React.useState(0);
  const [duration, setDuration] = React.useState(0);

  function togglePlay() {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play();
      setIsPlaying(true);
    }
  }

  function handleTimeUpdate() {
    if (!audioRef.current) return;
    setCurrentTime(audioRef.current.currentTime);
  }

  function handleLoadedMetadata() {
    if (!audioRef.current) return;
    setDuration(audioRef.current.duration);
  }

  function handleSeek(e: React.ChangeEvent<HTMLInputElement>) {
    const time = Number(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  }

  function handleEnded() {
    setIsPlaying(false);
    setCurrentTime(0);
  }

  function formatTime(seconds: number): string {
    if (isNaN(seconds) || seconds === 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-4 rounded-lg bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-5",
        className,
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="none"
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
      />

      <div className="flex items-center gap-3">
        <Button
          type="button"
          size="icon"
          onClick={togglePlay}
          aria-label={isPlaying ? "Tạm dừng audio" : "Phát audio"}
          className="size-14 shrink-0 rounded-full"
        >
          {isPlaying ? (
            <Pause className="size-6 fill-current" aria-hidden />
          ) : (
            <Play className="ml-1 size-6 fill-current" aria-hidden />
          )}
        </Button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5 truncate font-display text-[17px] font-bold text-text">
            <Volume2 className="size-5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
            <span className="truncate">{title}</span>
          </div>
          <div className="tabular text-body-sm text-text-muted">
            {formatTime(currentTime)} / {formatTime(duration)}
          </div>
        </div>
      </div>

      <div className="flex flex-1 items-center gap-2">
        <input
          type="range"
          min={0}
          max={duration || 100}
          value={currentTime}
          onChange={handleSeek}
          className="h-3 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-primary"
          aria-label="Thanh tiến độ phát âm thanh"
        />
      </div>
    </div>
  );
}
