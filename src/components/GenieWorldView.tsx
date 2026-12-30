import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square, Waves, Radio, Eye, HelpCircle, X } from 'lucide-react';
import { SECTORS, TOWER_IMAGE_URL } from '../game/sectors';
import {
  requestGenieToken,
  startGenieWorld,
  type GenieMoveKey,
  type GenieSessionController,
} from '../lib/genieClient';
import { OscilloscopeCanvas } from './OscilloscopeCanvas';
import { TouchPad } from './TouchPad';

const SESSION_CAP_SECONDS = 120;

const KEY_MAP: Record<string, GenieMoveKey> = {
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
};

type ConnectionState = 'IDLE' | 'CONNECTING' | 'LIVE' | 'ENDING' | 'ENDED' | 'ERROR';

interface GenieWorldViewProps {
  sectorIndex: number;
  onSectorChange: (index: number) => void;
}

export function GenieWorldView({ sectorIndex, onSectorChange }: GenieWorldViewProps) {
  const sector = SECTORS[sectorIndex] ?? SECTORS[0];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controllerRef = useRef<GenieSessionController | null>(null);
  const heldKeysRef = useRef<Set<GenieMoveKey>>(new Set());

  const [state, setState] = useState<ConnectionState>('IDLE');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(SESSION_CAP_SECONDS);
  const [colorGrade, setColorGrade] = useState(true);
  const [tunedFreq, setTunedFreq] = useState(sector.genieTargetFreq);
  const [steerStatus, setSteerStatus] = useState<string | null>(null);
  const [steerCooldown, setSteerCooldown] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [lookDirLabel, setLookDirLabel] = useState<string | null>(null);
  const lookDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    touchId: number | null;
    startX: number;
    startY: number;
  }>({ active: false, pointerId: null, touchId: null, startX: 0, startY: 0 });

  useEffect(() => {
    setTunedFreq(sector.genieTargetFreq);
  }, [sector.genieTargetFreq]);

  const setMoveKeyState = useCallback((key: GenieMoveKey, pressed: boolean) => {
    const controller = controllerRef.current;
    if (!controller) return;
    const isHeld = heldKeysRef.current.has(key);
    if (pressed && !isHeld) {
      heldKeysRef.current.add(key);
      void controller.sendKey('key_down', key);
    } else if (!pressed && isHeld) {
      heldKeysRef.current.delete(key);
      void controller.sendKey('key_up', key);
    }
  }, []);

  const handleThumbVector = useCallback(
    (x: number, y: number) => {
      if (state !== 'LIVE') return;
      const deadzone = 0.28;
      setMoveKeyState('key_w', y < -deadzone);
      setMoveKeyState('key_s', y > deadzone);
      setMoveKeyState('key_a', x < -deadzone);
      setMoveKeyState('key_d', x > deadzone);
    },
    [state, setMoveKeyState],
  );

  const releaseLookKeys = useCallback(() => {
    setMoveKeyState('arrow_left', false);
    setMoveKeyState('arrow_right', false);
    setMoveKeyState('arrow_up', false);
    setMoveKeyState('arrow_down', false);
    lookDragRef.current = { active: false, pointerId: null, touchId: null, startX: 0, startY: 0 };
    setLookDirLabel(null);
  }, [setMoveKeyState]);

  const applyLookDrag = useCallback(
    (clientX: number, clientY: number) => {
      const drag = lookDragRef.current;
      if (!drag.active || state !== 'LIVE') return;
      const dx = clientX - drag.startX;
      const dy = clientY - drag.startY;
      const deadzone = 16;
      const lookLeft = dx < -deadzone;
      const lookRight = dx > deadzone;
      const lookUp = dy < -deadzone;
      const lookDown = dy > deadzone;

      setMoveKeyState('arrow_left', lookLeft);
      setMoveKeyState('arrow_right', lookRight);
      setMoveKeyState('arrow_up', lookUp);
      setMoveKeyState('arrow_down', lookDown);

      const parts: string[] = [];
      if (lookLeft) parts.push('Left');
      if (lookRight) parts.push('Right');
      if (lookUp) parts.push('Up');
      if (lookDown) parts.push('Down');
      setLookDirLabel(parts.length > 0 ? `Looking ${parts.join(' ')}` : null);
    },
    [state, setMoveKeyState],
  );

  useEffect(() => {
    if (state !== 'LIVE') {
      releaseLookKeys();
      return;
    }
    const onPointerMove = (e: PointerEvent) => {
      if (!lookDragRef.current.active || lookDragRef.current.pointerId !== e.pointerId) return;
      applyLookDrag(e.clientX, e.clientY);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (!lookDragRef.current.active || lookDragRef.current.pointerId !== e.pointerId) return;
      releaseLookKeys();
    };
    const onTouchMove = (e: TouchEvent) => {
      if (!lookDragRef.current.active || lookDragRef.current.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === lookDragRef.current.touchId) {
          applyLookDrag(t.clientX, t.clientY);
          break;
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!lookDragRef.current.active || lookDragRef.current.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === lookDragRef.current.touchId) {
          releaseLookKeys();
          break;
        }
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('blur', releaseLookKeys);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('blur', releaseLookKeys);
    };
  }, [state, applyLookDrag, releaseLookKeys]);

  const stopSession = useCallback(async (nextState: ConnectionState = 'ENDED') => {
    const controller = controllerRef.current;
    controllerRef.current = null;
    heldKeysRef.current.clear();

    if (controller) {
      setState('ENDING');
      try {
        await controller.stop();
      } catch {
        // Already detached or completed inside controller
      }
    }
    setState((prev) => (prev === 'ERROR' ? prev : nextState));
    setSecondsLeft(SESSION_CAP_SECONDS);
  }, []);

  const startSession = useCallback(async () => {
    if (controllerRef.current || state === 'CONNECTING') return;
    setErrorMsg(null);
    setSteerStatus(null);
    setSecondsLeft(SESSION_CAP_SECONDS);
    setState('CONNECTING');

    try {
      const videoEl = videoRef.current;
      if (!videoEl) throw new Error('Video viewport is not ready.');

      const { interactionId, authToken } = await requestGenieToken();
      const controller = await startGenieWorld(
        videoEl,
        interactionId,
        authToken,
        sector.geniePrompt,
        (message) => {
          setErrorMsg(message);
          setState('ERROR');
        },
        () => {
          controllerRef.current = null;
          heldKeysRef.current.clear();
          setState('ENDED');
          setSecondsLeft(SESSION_CAP_SECONDS);
        },
      );

      controllerRef.current = controller;
      setState('LIVE');
      setSteerStatus('Drag video to look around · Left stick to walk.');
    } catch (err) {
      controllerRef.current = null;
      const message = err instanceof Error ? err.message : 'Unable to launch Genie 4 live world.';
      setErrorMsg(message);
      setState('ERROR');
    }
  }, [sector, state]);

  const triggerSteer = useCallback(
    async (label: string, prompt: string) => {
      const controller = controllerRef.current;
      if (!controller || steerCooldown) return;
      setSteerCooldown(true);
      setSteerStatus(`Sending: ${label}`);
      try {
        const sent = await controller.steerWorld(prompt);
        if (!sent) setSteerStatus('Waiting for 2s pulse cooldown.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        window.setTimeout(() => setSteerCooldown(false), 2000);
      }
    },
    [steerCooldown],
  );

  const handleBroadcast = useCallback(() => {
    const matched = Math.abs(tunedFreq - sector.genieTargetFreq) <= 0.8;
    if (matched) {
      void triggerSteer(`Calm pulse (${tunedFreq.toFixed(1)} MHz)`, sector.genieCalmPrompt);
    } else {
      void triggerSteer(`Static burst (${tunedFreq.toFixed(1)} MHz)`, sector.genieProvokePrompt);
    }
  }, [tunedFreq, sector, triggerSteer]);

  useEffect(() => {
    if (state !== 'LIVE') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void stopSession('ENDED');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [state, stopSession]);

  useEffect(() => {
    if (state !== 'LIVE') return;

    const releaseAll = () => {
      const controller = controllerRef.current;
      if (controller) {
        for (const key of heldKeysRef.current) {
          void controller.sendKey('key_up', key);
        }
      }
      heldKeysRef.current.clear();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const moveKey = KEY_MAP[e.code];
      if (moveKey) {
        e.preventDefault();
        if (e.repeat) return;
        setMoveKeyState(moveKey, true);
        return;
      }
      if (e.repeat) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void triggerSteer('Sonar ping', sector.geniePingPrompt);
      } else if (e.code === 'KeyF') {
        e.preventDefault();
        handleBroadcast();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const moveKey = KEY_MAP[e.code];
      if (moveKey) setMoveKeyState(moveKey, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      releaseAll();
    };
  }, [state, sector.geniePingPrompt, setMoveKeyState, triggerSteer, handleBroadcast]);

  useEffect(() => {
    const onBeforeUnload = () => {
      const controller = controllerRef.current;
      if (controller) {
        controllerRef.current = null;
        void controller.stop();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      const controller = controllerRef.current;
      if (controller) {
        controllerRef.current = null;
        void controller.stop();
      }
    };
  }, []);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isLocked = Math.abs(tunedFreq - sector.genieTargetFreq) <= 0.8;

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-between gap-2 px-2.5 pt-1.5 pb-safe sm:gap-2.5 sm:px-3 sm:pt-2">
      {/* Top Scene Selector */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {SECTORS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              disabled={state === 'LIVE' || state === 'CONNECTING'}
              onClick={() => onSectorChange(idx)}
              className={`min-h-[34px] cursor-pointer rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0 disabled:opacity-50 sm:min-h-[36px] sm:px-3 ${
                sectorIndex === idx
                  ? 'bg-[#38d9c0] text-[#0c0b1d]'
                  : 'bg-[#1e1a3a] text-[#9892bd]'
              }`}
            >
              S{s.index}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] tabular-nums sm:gap-2">
          <button
            type="button"
            onClick={() => setColorGrade((c) => !c)}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-md border border-[#332e5c] bg-[#15132b] px-2 text-[#a78bfa] sm:min-h-[36px] sm:px-2.5"
          >
            <Eye className="h-3.5 w-3.5" />
            {colorGrade ? '1987 Color' : 'Raw'}
          </button>
          <span className="font-semibold text-[#f5b841]">{formatTimer(secondsLeft)}</span>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label="How to play Live Mode"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#15132b] text-[#38d9c0]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Live Video Viewport (touch/drag directly to turn the camera!) */}
      <div className="flex flex-col gap-1.5 sm:gap-2">
        <div className="relative overflow-hidden rounded-xl border-2 border-[#332e5c] bg-[#0c0b1d] p-0.5 shadow-[0_8px_32px_rgba(12,11,29,0.75)] sm:p-1">
          <div
            onPointerDown={(e) => {
              if (state !== 'LIVE') return;
              if (lookDragRef.current.touchId !== null) return;
              e.preventDefault();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // Window listeners handle fallback tracking
              }
              lookDragRef.current = {
                active: true,
                pointerId: e.pointerId,
                touchId: null,
                startX: e.clientX,
                startY: e.clientY,
              };
            }}
            onTouchStart={(e) => {
              if (state !== 'LIVE') return;
              const t = e.changedTouches[0];
              if (!t) return;
              lookDragRef.current = {
                active: true,
                pointerId: null,
                touchId: t.identifier,
                startX: t.clientX,
                startY: t.clientY,
              };
            }}
            style={{ touchAction: state === 'LIVE' ? 'none' : 'auto' }}
            className="game-surface relative aspect-video w-full overflow-hidden rounded-lg bg-[#0c0b1d]"
          >
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className={`pointer-events-none block h-full w-full object-cover ${colorGrade ? 'retro-video-tint' : ''}`}
            />
            {colorGrade && <div className="crt-soft pointer-events-none absolute inset-0" />}

            {state === 'LIVE' && (
              <div className="pointer-events-none absolute top-2 left-2 rounded-md bg-[#0c0b1d]/80 px-2 py-1 text-[10px] font-medium text-[#38d9c0]">
                {lookDirLabel ?? 'Drag screen to look'}
              </div>
            )}

            {showHelp && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0b1d]/85 p-4 backdrop-blur-xs">
                <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl border-2 border-[#f5b841]/60 bg-[#15132b] p-4 text-left shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm text-[#f5b841]">How Live Mode Works</h3>
                    <button
                      type="button"
                      onClick={() => setShowHelp(false)}
                      aria-label="Close help"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-[#f6f1e7]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#9892bd]">
                    Live Mode is a 2-minute first-person explore stream with no lives or score pressure.
                  </p>
                  <ul className="flex flex-col gap-2 text-xs leading-relaxed text-[#f6f1e7]">
                    <li>
                      <span className="font-semibold text-[#38d9c0]">1. Look around:</span> Drag your finger directly across the video screen to turn and tilt the camera.
                    </li>
                    <li>
                      <span className="font-semibold text-[#a78bfa]">2. Walk:</span> Use the left thumbstick to glide forward, back, or sideways down the hallway.
                    </li>
                    <li>
                      <span className="font-semibold text-[#38d9c0]">3. PING:</span> Pulses a soundwave ripple into the scene ahead so you can see the room.
                    </li>
                    <li>
                      <span className="font-semibold text-[#f5b841]">4. Match &amp; TX:</span> Slide the dial to <span className="text-[#a78bfa]">TGT</span> until TX turns <span className="text-[#4de09d]">MATCHED</span>, then tap TX to calm the broadcast.
                    </li>
                  </ul>
                  <button
                    type="button"
                    onClick={() => setShowHelp(false)}
                    className="mt-1 min-h-[44px] w-full cursor-pointer rounded-md bg-[#38d9c0] text-xs font-semibold text-[#0c0b1d]"
                  >
                    Got It
                  </button>
                </div>
              </div>
            )}

            {state !== 'LIVE' && !showHelp && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0c0b1d]/80 p-3.5 text-center">
                <img
                  src={TOWER_IMAGE_URL}
                  alt="Colorful 1987 radio transmission tower"
                  referrerPolicy="no-referrer"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
                <div className="relative z-10 flex max-w-sm flex-col items-center">
                  <p className="text-[10px] font-medium text-[#38d9c0]">First-Person Explore · 2:00 Cap</p>
                  <h2 className="font-display mt-1 text-lg text-[#f5b841] amber-glow-text sm:text-xl">
                    {sector.name}
                  </h2>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#f6f1e7]">
                    Walk the 1987 station in real-time video. Drag the screen to turn the camera, use PING to echo-light rooms, and match <span className="font-semibold text-[#a78bfa]">{sector.genieTargetFreq.toFixed(1)} MHz</span> then tap TX to calm static.
                  </p>

                  {errorMsg && (
                    <div className="mt-2 w-full rounded-md border border-[#ff5c6c] bg-[#1e1a3a]/95 px-2.5 py-1.5 text-[11px] text-[#f6f1e7]">
                      {errorMsg}
                    </div>
                  )}

                  <div className="mt-4">
                    {state === 'CONNECTING' ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] rounded-md bg-[#38d9c0]/60 px-5 text-xs font-semibold text-[#0c0b1d]"
                      >
                        Connecting…
                      </button>
                    ) : state === 'ENDING' ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[44px] rounded-md bg-[#332e5c] px-5 text-xs font-semibold text-[#f6f1e7]"
                      >
                        Closing…
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void startSession()}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-md bg-[#f5b841] px-5 text-xs font-semibold text-[#0c0b1d] active:bg-[#38d9c0]"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {state === 'ENDED' || state === 'ERROR' ? 'Reconnect Stream' : 'Start Live World'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex min-h-[38px] items-center justify-between gap-2 rounded-lg border border-[#332e5c] bg-[#15132b] px-2.5 py-1 text-[11px] sm:px-3">
          <span className="truncate text-[#f6f1e7]">
            {steerStatus ||
              (state === 'LIVE'
                ? 'Drag video to look · Stick to walk · PING / TX'
                : 'Free-roam camera · Use Sonar for full game')}
          </span>
          {state === 'LIVE' && (
            <button
              type="button"
              onClick={() => void stopSession('ENDED')}
              className="inline-flex min-h-[32px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#ff5c6c] bg-[#1e1a3a] px-2.5 text-[11px] font-semibold text-[#ff5c6c]"
            >
              <Square className="h-3 w-3" />
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Frequency Dial Strip */}
      <div className="flex flex-col gap-1.5 rounded-lg border border-[#332e5c] bg-[#15132b] px-3 py-2.5">
        <div className="flex items-center gap-3">
          <div className="shrink-0">
            <div className="font-display text-xl leading-none tabular-nums text-[#f5b841] amber-glow-text">
              {tunedFreq.toFixed(1)}
            </div>
            <div className={`mt-1 text-[10px] font-semibold ${isLocked ? 'text-[#4de09d]' : 'text-[#a78bfa]'}`}>
              {isLocked ? 'MATCHED' : `TGT ${sector.genieTargetFreq.toFixed(1)}`}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <OscilloscopeCanvas
              tunedFreq={tunedFreq}
              targetFreq={sector.genieTargetFreq}
              mood={isLocked ? 'PACIFIED' : 'LOOPING'}
              active={state === 'LIVE'}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTunedFreq((f) => Math.max(88, Number((f - 0.2).toFixed(1))))}
            aria-label="Tune down"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-sm font-bold text-[#f6f1e7]"
          >
            −
          </button>
          <input
            type="range"
            min={88}
            max={108}
            step={0.2}
            value={tunedFreq}
            onChange={(e) => setTunedFreq(parseFloat(e.target.value))}
            className="freq-slider min-w-0 flex-1"
            aria-label="Live world frequency dial"
          />
          <button
            type="button"
            onClick={() => setTunedFreq((f) => Math.min(108, Number((f + 0.2).toFixed(1))))}
            aria-label="Tune up"
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-sm font-bold text-[#f6f1e7]"
          >
            +
          </button>
        </div>
      </div>

      {/* Modern Thumb Deck */}
      <div className="game-surface flex items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[#332e5c] bg-[#15132b] px-3 py-2.5">
        <TouchPad
          onVectorChange={handleThumbVector}
          disabled={state !== 'LIVE'}
          size={112}
        />

        <div className="flex flex-col items-center gap-2 shrink-0">
          {state === 'LIVE' ? (
            <button
              type="button"
              onClick={() => void stopSession('ENDED')}
              className="flex min-h-[42px] min-w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-[#ff5c6c] bg-[#1e1a3a] px-2 text-[10px] font-semibold text-[#ff5c6c]"
            >
              <Square className="h-3.5 w-3.5" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              disabled={state === 'CONNECTING' || state === 'ENDING'}
              onClick={() => void startSession()}
              className="flex min-h-[42px] min-w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg bg-[#f5b841] px-2 text-[10px] font-semibold text-[#0c0b1d] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              Start
            </button>
          )}
        </div>

        <div className="flex items-end gap-2 shrink-0">
          <button
            type="button"
            disabled={state !== 'LIVE' || steerCooldown}
            onPointerDown={(e) => {
              e.preventDefault();
              void triggerSteer('Sonar ping', sector.geniePingPrompt);
            }}
            className="flex h-[58px] w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-2 border-[#38d9c0] bg-[#16313d] text-[#38d9c0] shadow-[0_0_14px_rgba(56,217,192,0.22)] active:scale-95 disabled:opacity-40"
          >
            <Waves className="h-4 w-4" />
            <span className="text-[10px] font-bold tracking-wide">PING</span>
          </button>

          <button
            type="button"
            disabled={state !== 'LIVE' || steerCooldown}
            onPointerDown={(e) => {
              e.preventDefault();
              handleBroadcast();
            }}
            className={`mb-5 flex h-[58px] w-[58px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-2 font-bold shadow-md active:scale-95 disabled:opacity-40 ${
              isLocked
                ? 'border-[#f6f1e7] bg-[#4de09d] text-[#0c0b1d]'
                : 'border-[#f5b841] bg-[#f5b841] text-[#0c0b1d]'
            }`}
          >
            <Radio className="h-4 w-4" />
            <span className="text-[10px] font-bold tracking-wide">TX</span>
          </button>
        </div>
      </div>
    </div>
  );
}
