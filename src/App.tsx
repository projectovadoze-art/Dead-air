/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { COVER_IMAGE_URL, OPENING_SCRIPT, SECTORS } from './game/sectors';
import { audioEngine } from './game/audioEngine';
import type { AppView } from './game/types';
import { SonarGame } from './components/SonarGame';
import { GenieWorldView } from './components/GenieWorldView';
import { TapeLogsView } from './components/TapeLogsView';
import { GuideView } from './components/GuideView';

const LOGS_STORAGE_KEY = 'dead-air-1988-logs-v1';

function loadSavedLogs(): string[] {
  try {
    const raw = window.localStorage.getItem(LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('TITLE');
  const [sectorIndex, setSectorIndex] = useState(0);
  const [collectedLogIds, setCollectedLogIds] = useState<string[]>(() => loadSavedLogs());
  const [audioEnabled, setAudioEnabled] = useState(true);

  useEffect(() => {
    try {
      window.localStorage.setItem(LOGS_STORAGE_KEY, JSON.stringify(collectedLogIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [collectedLogIds]);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioEngine.setEnabled(next);
      return next;
    });
  }, []);

  const handleCollectLog = useCallback((logId: string) => {
    setCollectedLogIds((prev) => (prev.includes(logId) ? prev : [...prev, logId]));
  }, []);

  const startSonarPlay = useCallback(() => {
    audioEngine.unlock();
    setView('SONAR');
  }, []);

  const startLiveWorld = useCallback(() => {
    audioEngine.silenceAll();
    setView('LIVE_WORLD');
  }, []);

  const isGameActive = view === 'SONAR' || view === 'LIVE_WORLD';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#0c0b1d] text-[#f6f1e7]">
      {/* Sleek Mobile-First Header */}
      <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-3 border-b border-[#332e5c] bg-[#0c0b1d]/95 px-3 backdrop-blur-sm sm:px-5">
        <button
          type="button"
          onClick={() => {
            audioEngine.silenceAll();
            setView('TITLE');
          }}
          className="font-display cursor-pointer text-sm tracking-wide text-[#f5b841] whitespace-nowrap shrink-0"
        >
          Dead Air
        </button>

        <nav className="flex items-center gap-3 overflow-x-auto text-[11px] font-medium text-[#9892bd] sm:gap-5 sm:text-xs" aria-label="Primary navigation">
          <button
            type="button"
            onClick={startSonarPlay}
            className={`min-h-[40px] cursor-pointer border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'SONAR' ? 'border-[#38d9c0] text-[#38d9c0]' : 'border-transparent hover:text-[#f6f1e7]'
            }`}
          >
            Sonar
          </button>
          <button
            type="button"
            onClick={startLiveWorld}
            className={`min-h-[40px] cursor-pointer border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'LIVE_WORLD' ? 'border-[#f5b841] text-[#f5b841]' : 'border-transparent hover:text-[#f6f1e7]'
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.silenceAll();
              setView('LOGS');
            }}
            className={`min-h-[40px] cursor-pointer border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'LOGS' ? 'border-[#a78bfa] text-[#a78bfa]' : 'border-transparent hover:text-[#f6f1e7]'
            }`}
          >
            Logs
          </button>
          <button
            type="button"
            onClick={() => {
              audioEngine.silenceAll();
              setView('GUIDE');
            }}
            className={`min-h-[40px] cursor-pointer border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              view === 'GUIDE' ? 'border-[#4de09d] text-[#4de09d]' : 'border-transparent hover:text-[#f6f1e7]'
            }`}
          >
            Guide
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          {view === 'SONAR' ? (
            <button
              type="button"
              onClick={handleToggleAudio}
              aria-label={audioEnabled ? 'Mute' : 'Unmute'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#15132b] text-[#38d9c0]"
            >
              {audioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          ) : (
            <button
              type="button"
              onClick={startSonarPlay}
              className="min-h-[34px] cursor-pointer rounded-md bg-[#38d9c0] px-3.5 text-[11px] font-semibold text-[#0c0b1d] active:bg-[#4de09d] whitespace-nowrap shrink-0"
            >
              Play
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className={`flex flex-1 flex-col ${isGameActive ? 'justify-between' : 'px-4 py-5 sm:px-6'}`}>
        {view === 'TITLE' && (
          <div className="mx-auto flex w-full max-w-[960px] flex-col gap-6 pb-safe">
            <section className="grid grid-cols-1 gap-6 md:grid-cols-[0.95fr_1.05fr] md:items-stretch">
              <div className="relative overflow-hidden rounded-xl border-2 border-[#332e5c] bg-[#15132b] shadow-[0_12px_40px_rgba(12,11,29,0.8)] md:order-2">
                <img
                  src={COVER_IMAGE_URL}
                  alt="Vibrant 1987 pixel-art radio operator wearing orange headphones tuning an electric teal oscilloscope"
                  referrerPolicy="no-referrer"
                  className="aspect-[16/10] h-full w-full object-cover md:aspect-auto"
                />
                <div className="crt-soft absolute inset-0" />
              </div>

              <div className="flex flex-col justify-center gap-4 md:order-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#9892bd]">
                  <span className="font-medium text-[#f5b841]">October 26, 1987</span>
                  <span aria-hidden="true">·</span>
                  <span>Station WKLY</span>
                  <span aria-hidden="true">·</span>
                  <span>Mobile 8-Bit</span>
                </div>

                <h1 className="font-display text-3xl leading-tight tracking-wide text-[#38d9c0] teal-glow-text sm:text-5xl">
                  Dead Air
                </h1>

                <p className="text-xs leading-relaxed text-[#f6f1e7] sm:text-sm">
                  Glide through a darkened 1987 radio station with silky modern touch movement. Pulse teal soundwaves through the rooms, match each listener frequency to calm them, and shut down the runaway ON AIR beacon.
                </p>

                <div className="mt-1 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={startSonarPlay}
                    className="min-h-[48px] flex-1 cursor-pointer rounded-md bg-[#38d9c0] px-5 text-xs font-semibold text-[#0c0b1d] shadow-[0_0_20px_rgba(56,217,192,0.3)] active:bg-[#4de09d] whitespace-nowrap shrink-0"
                  >
                    Play Sonar Map
                  </button>
                  <button
                    type="button"
                    onClick={startLiveWorld}
                    className="min-h-[48px] flex-1 cursor-pointer rounded-md border border-[#f5b841] bg-[#1e1a3a] px-5 text-xs font-semibold text-[#f5b841] active:bg-[#f5b841] active:text-[#0c0b1d] whitespace-nowrap shrink-0"
                  >
                    Enter Live World
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-[#332e5c] pt-4 text-xs">
                  <div>
                    <div className="font-display text-base tabular-nums text-[#f5b841]">
                      {SECTORS.length}
                    </div>
                    <div className="text-[11px] text-[#9892bd]">Sectors</div>
                  </div>
                  <div>
                    <div className="font-display text-base tabular-nums text-[#38d9c0]">
                      88–108
                    </div>
                    <div className="text-[11px] text-[#9892bd]">MHz Dial</div>
                  </div>
                  <div>
                    <div className="font-display text-base tabular-nums text-[#a78bfa]">
                      {collectedLogIds.length}/{SECTORS.reduce((a, s) => a + s.logs.length, 0)}
                    </div>
                    <div className="text-[11px] text-[#9892bd]">Tapes</div>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-4 border-t border-[#332e5c] pt-5 md:grid-cols-3">
              {OPENING_SCRIPT.map((entry) => (
                <div key={entry.cue} className="flex flex-col gap-1.5">
                  <div className="text-[11px] text-[#9892bd]">
                    <span className="text-[#f5b841]">{entry.cue}</span> · <span className="text-[#a78bfa]">{entry.speaker}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-[#d7d2eb]">{entry.text}</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {view === 'SONAR' && (
          <SonarGame
            sectorIndex={sectorIndex}
            onSectorChange={setSectorIndex}
            collectedLogIds={collectedLogIds}
            onCollectLog={handleCollectLog}
            onOpenLogs={() => {
              audioEngine.silenceAll();
              setView('LOGS');
            }}
            onOpenLiveWorld={startLiveWorld}
          />
        )}

        {view === 'LIVE_WORLD' && (
          <GenieWorldView
            sectorIndex={sectorIndex}
            onSectorChange={setSectorIndex}
          />
        )}

        {view === 'LOGS' && (
          <TapeLogsView
            collectedLogIds={collectedLogIds}
            onPlaySonar={startSonarPlay}
          />
        )}

        {view === 'GUIDE' && (
          <GuideView
            onStartSonar={startSonarPlay}
            onStartLiveWorld={startLiveWorld}
          />
        )}
      </main>
    </div>
  );
}
