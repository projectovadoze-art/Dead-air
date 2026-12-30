import { useCallback, useEffect, useRef, useState } from 'react';
import { Radio, RotateCcw, ArrowRight, Waves, Footprints, HelpCircle, X } from 'lucide-react';
import { SECTORS } from '../game/sectors';
import { audioEngine } from '../game/audioEngine';
import type {
  FloatingCallout,
  GameSnapshot,
  ListenerRuntime,
  Ripple,
  SectorDef,
  SonarGameStatus,
} from '../game/types';
import { OscilloscopeCanvas } from './OscilloscopeCanvas';
import { TouchPad } from './TouchPad';

const GRID_W = 24;
const GRID_H = 14;
const TILE = 28; // Chunky colorful pixel tiles with smooth scrolling camera!
const VIEW_W = 392; // 14 tiles wide view
const VIEW_H = 252; // 9 tiles tall view

const MIN_FREQ = 88.0;
const MAX_FREQ = 108.0;
const LOCK_TOLERANCE = 0.8;

interface SectorTheme {
  voidBg: string;
  floorA: string;
  floorB: string;
  wallTop: string;
  wallFace: string;
  wallEdge: string;
  wallTrim: string;
  glassMain: string;
  glassShine: string;
  ambientGlow: string;
}

const SECTOR_THEMES: SectorTheme[] = [
  // 1: Studio B Lobby — Warm walnut + teal glass + midnight indigo
  {
    voidBg: '#0c0b1d',
    floorA: '#171530',
    floorB: '#1c1a3a',
    wallTop: '#5e3d4f',
    wallFace: '#3a2639',
    wallEdge: '#f5b841',
    wallTrim: '#2a1c2e',
    glassMain: '#38d9c0',
    glassShine: '#b6fff3',
    ambientGlow: 'rgba(56, 217, 192, 0.22)',
  },
  // 2: Tape Archive — Steel slate + lavender racks + amber sconces
  {
    voidBg: '#0a0e1f',
    floorA: '#131b33',
    floorB: '#172240',
    wallTop: '#3e4e7a',
    wallFace: '#253152',
    wallEdge: '#a78bfa',
    wallTrim: '#f5b841',
    glassMain: '#63d2ff',
    glassShine: '#d6f4ff',
    ambientGlow: 'rgba(167, 139, 250, 0.22)',
  },
  // 3: Transmission Tower — Starry twilight blue + crimson steel + electric cyan
  {
    voidBg: '#090b1a',
    floorA: '#171d36',
    floorB: '#1f2545',
    wallTop: '#4a4e73',
    wallFace: '#2c304f',
    wallEdge: '#ff5c6c',
    wallTrim: '#38d9c0',
    glassMain: '#4de09d',
    glassShine: '#d9ffed',
    ambientGlow: 'rgba(255, 92, 108, 0.2)',
  },
];

const LISTENER_PALETTES = [
  { coat: '#a78bfa', shade: '#6d54c7', phones: '#f5b841' },
  { coat: '#38b6ff', shade: '#2272a8', phones: '#ff7a8a' },
  { coat: '#f5b841', shade: '#b57b1b', phones: '#38d9c0' },
];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SonarGameProps {
  sectorIndex: number;
  onSectorChange: (index: number) => void;
  collectedLogIds: string[];
  onCollectLog: (logId: string) => void;
  onOpenLogs: () => void;
  onOpenLiveWorld: () => void;
}

function isSolidTile(sector: SectorDef, gx: number, gy: number): boolean {
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  if (ix < 0 || ix >= GRID_W || iy < 0 || iy >= GRID_H) return true;
  const ch = sector.grid[iy][ix];
  return ch === '#' || ch === '=';
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createInitialListeners(sector: SectorDef): ListenerRuntime[] {
  return sector.listeners.map((def, idx) => ({
    ...def,
    x: def.spawn.x,
    y: def.spawn.y,
    patrolIndex: 0,
    patrolDir: 1,
    mood: 'LOOPING',
    moodTimer: 0,
    emitTimer: 0.7 + idx * 0.55,
    targetX: def.spawn.x,
    targetY: def.spawn.y,
    alertness: 0,
  }));
}

export function SonarGame({
  sectorIndex,
  onSectorChange,
  collectedLogIds,
  onCollectLog,
  onOpenLogs,
  onOpenLiveWorld,
}: SonarGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sector = SECTORS[sectorIndex] ?? SECTORS[0];
  const [sneakToggle, setSneakToggle] = useState(false);
  const [showHelp, setShowHelp] = useState(() => {
    try {
      return window.localStorage.getItem('dead-air-sonar-seen-help-v1') !== '1';
    } catch {
      return true;
    }
  });
  const dismissHelp = useCallback(() => {
    setShowHelp(false);
    audioEngine.unlock();
    try {
      window.localStorage.setItem('dead-air-sonar-seen-help-v1', '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => ({
    status: 'PLAYING',
    sectorIndex,
    sectorName: sector.name,
    composure: 3,
    maxComposure: 3,
    tunedFreq: Number((sector.frequencyHint - 1.2).toFixed(1)),
    signalStrength: 0,
    nearestListenerFreq: null,
    nearestListenerName: null,
    nearestListenerDist: null,
    nearestListenerMood: null,
    pacifiedCount: 0,
    totalListeners: sector.listeners.length,
    collectedLogIds,
    totalLogsInSector: sector.logs.length,
    allLogsCount: SECTORS.reduce((acc, s) => acc + s.logs.length, 0),
    pingCooldown: 0,
    broadcastCooldown: 0,
    sneaking: false,
    activeMessage: {
      speaker: 'Station Note',
      text: 'Drag the left stick to glide through WKLY. Tap PING to light the rooms, match MHz, tap TX to calm.',
      tone: 'system',
    },
    score: 0,
    totalPacifiedRun: 0,
  }));

  const simRef = useRef({
    status: 'PLAYING' as SonarGameStatus,
    sectorIndex,
    playerX: sector.playerSpawn.x,
    playerY: sector.playerSpawn.y,
    velX: 0,
    velY: 0,
    facingX: 1,
    walkPhase: 0,
    squash: 1,
    camX: sector.playerSpawn.x * TILE,
    camY: sector.playerSpawn.y * TILE,
    composure: 3,
    invulnTimer: 0,
    tunedFreq: Math.max(MIN_FREQ, Number((sector.frequencyHint - 1.2).toFixed(1))),
    pingCooldown: 0,
    broadcastCooldown: 0,
    stepTimer: 0,
    hitstopTimer: 0,
    score: 0,
    totalPacifiedRun: 0,
    listeners: createInitialListeners(sector),
    ripples: [] as Ripple[],
    callouts: [] as FloatingCallout[],
    particles: [] as Particle[],
    tileLight: new Float32Array(GRID_W * GRID_H),
    logLight: new Map<string, number>(),
    txLight: 0.65,
    nextId: 1,
    activeMessage: {
      speaker: 'Station Note',
      text: 'Drag the left stick to glide through WKLY. Tap PING to light the rooms, match MHz, tap TX to calm.',
      tone: 'system' as 'calm' | 'warning' | 'log' | 'system',
    } as GameSnapshot['activeMessage'],
    messageTimer: 6.5,
    shakeTimer: 0,
    shakeMag: 0,
    lastUiSync: 0,
    collectedSet: new Set<string>(collectedLogIds),
    sneakToggle: false,
  });

  const keysRef = useRef<Set<string>>(new Set());
  const thumbMoveRef = useRef({ x: 0, y: 0 });
  const canvasDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    moved: boolean;
    vx: number;
    vy: number;
  }>({ active: false, startX: 0, startY: 0, moved: false, vx: 0, vy: 0 });
  const onCollectLogRef = useRef(onCollectLog);
  onCollectLogRef.current = onCollectLog;

  useEffect(() => {
    simRef.current.collectedSet = new Set(collectedLogIds);
  }, [collectedLogIds]);

  useEffect(() => {
    simRef.current.sneakToggle = sneakToggle;
  }, [sneakToggle]);

  const emitRipple = useCallback(
    (
      x: number,
      y: number,
      maxRadius: number,
      speed: number,
      kind: Ripple['kind'],
      thickness = 2,
    ) => {
      const sim = simRef.current;
      sim.ripples.push({
        id: sim.nextId++,
        x,
        y,
        radius: 0.25,
        maxRadius,
        speed,
        alpha: 1,
        kind,
        thickness,
      });
    },
    [],
  );

  const spawnBurst = useCallback(
    (x: number, y: number, count: number, color: string, speed = 2.6, size = 3) => {
      const sim = simRef.current;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
        const spd = speed * (0.45 + Math.random() * 0.85);
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          size,
          color,
        });
      }
    },
    [],
  );

  const addCallout = useCallback((x: number, y: number, text: string, bright = true) => {
    const sim = simRef.current;
    sim.callouts.push({
      id: sim.nextId++,
      x,
      y,
      text,
      life: 1.7,
      maxLife: 1.7,
      bright,
    });
  }, []);

  const resetSector = useCallback(
    (idx: number, keepScore = false) => {
      const nextSector = SECTORS[idx] ?? SECTORS[0];
      const sim = simRef.current;
      sim.status = 'PLAYING';
      sim.sectorIndex = idx;
      sim.playerX = nextSector.playerSpawn.x;
      sim.playerY = nextSector.playerSpawn.y;
      sim.velX = 0;
      sim.velY = 0;
      sim.camX = nextSector.playerSpawn.x * TILE;
      sim.camY = nextSector.playerSpawn.y * TILE;
      sim.composure = 3;
      sim.invulnTimer = 0;
      sim.tunedFreq = Math.max(MIN_FREQ, Math.min(MAX_FREQ, Number((nextSector.frequencyHint - 1.2).toFixed(1))));
      sim.pingCooldown = 0;
      sim.broadcastCooldown = 0;
      sim.stepTimer = 0;
      sim.hitstopTimer = 0;
      if (!keepScore) {
        sim.score = 0;
        sim.totalPacifiedRun = 0;
      }
      sim.listeners = createInitialListeners(nextSector);
      sim.ripples = [];
      sim.callouts = [];
      sim.particles = [];
      sim.tileLight.fill(0);
      sim.logLight.clear();
      sim.txLight = 0.75;
      sim.activeMessage = {
        speaker: `Sector ${nextSector.index}`,
        text: `${nextSector.name}. Reach the red ON AIR exit beacon.`,
        tone: 'system',
      };
      sim.messageTimer = 5.5;
      sim.shakeTimer = 0;

      emitRipple(sim.playerX, sim.playerY, 7.6, 10.5, 'player_ping', 2);
      spawnBurst(sim.playerX, sim.playerY, 10, '#38d9c0', 1.8, 2);
      audioEngine.playPing();
    },
    [emitRipple, spawnBurst],
  );

  useEffect(() => {
    if (simRef.current.sectorIndex !== sectorIndex) {
      resetSector(sectorIndex, false);
    }
  }, [sectorIndex, resetSector]);

  const triggerPing = useCallback(() => {
    const sim = simRef.current;
    if (sim.status !== 'PLAYING' || sim.pingCooldown > 0) return;
    audioEngine.unlock();
    sim.pingCooldown = 0.95;
    sim.squash = 1.22;
    sim.shakeTimer = 0.1;
    sim.shakeMag = 2.2;
    emitRipple(sim.playerX, sim.playerY, 10.2, 13.0, 'player_ping', 2);
    spawnBurst(sim.playerX, sim.playerY, 12, '#38d9c0', 2.4, 2);
    audioEngine.playPing();

    for (const listener of sim.listeners) {
      if (listener.mood !== 'PACIFIED' && dist(sim.playerX, sim.playerY, listener.x, listener.y) < 5.5) {
        listener.targetX = sim.playerX;
        listener.targetY = sim.playerY;
        listener.alertness = Math.min(1, listener.alertness + 0.32);
        addCallout(listener.x, listener.y - 0.95, `${listener.frequency.toFixed(1)}`, true);
      }
    }
  }, [emitRipple, spawnBurst, addCallout]);

  const triggerBroadcast = useCallback(() => {
    const sim = simRef.current;
    if (sim.status !== 'PLAYING' || sim.broadcastCooldown > 0) return;
    audioEngine.unlock();
    sim.broadcastCooldown = 1.05;
    sim.squash = 0.8;

    let hitAny = false;
    let provokedAny = false;

    for (const listener of sim.listeners) {
      const d = dist(sim.playerX, sim.playerY, listener.x, listener.y);
      if (d <= 6.8) {
        const delta = Math.abs(sim.tunedFreq - listener.frequency);
        if (delta <= LOCK_TOLERANCE) {
          hitAny = true;
          const newlyPacified = listener.mood !== 'PACIFIED';
          listener.mood = 'PACIFIED';
          listener.moodTimer = 26;
          listener.alertness = 0;
          emitRipple(listener.x, listener.y, 4.8, 7.2, 'listener_calm', 2);
          spawnBurst(listener.x, listener.y, 18, '#4de09d', 3.1, 3);
          spawnBurst(listener.x, listener.y, 10, '#f5b841', 2.2, 2);
          addCallout(listener.x, listener.y - 1.05, 'CALM!', true);
          if (newlyPacified) {
            sim.score += 250;
            sim.totalPacifiedRun += 1;
          }
          sim.activeMessage = {
            speaker: `${listener.name} · ${listener.frequency.toFixed(1)} MHz`,
            text: listener.whisper,
            tone: 'calm',
          };
          sim.messageTimer = 7.0;
        } else {
          provokedAny = true;
          listener.mood = 'AGITATED';
          listener.moodTimer = 6.0;
          listener.targetX = sim.playerX;
          listener.targetY = sim.playerY;
          listener.alertness = 1;
          emitRipple(listener.x, listener.y, 5.4, 11.2, 'listener_agitated', 2);
          spawnBurst(listener.x, listener.y, 14, '#ff5c6c', 3.2, 3);
          addCallout(listener.x, listener.y - 1.05, 'STATIC!', true);
          sim.activeMessage = {
            speaker: `${listener.name} · Off Pitch`,
            text: `Dial closer to ${listener.frequency.toFixed(1)} MHz before sending TX.`,
            tone: 'warning',
          };
          sim.messageTimer = 4.2;
        }
      }
    }

    if (hitAny) {
      sim.hitstopTimer = 0.045;
      sim.shakeTimer = 0.16;
      sim.shakeMag = 3.2;
      emitRipple(sim.playerX, sim.playerY, 7.2, 10.2, 'broadcast_match', 2);
      audioEngine.playPacifyChord();
    } else if (provokedAny) {
      sim.hitstopTimer = 0.04;
      sim.shakeTimer = 0.25;
      sim.shakeMag = 4.5;
      emitRipple(sim.playerX, sim.playerY, 6.2, 12.5, 'broadcast_miss', 2);
      audioEngine.playProvokeBurst();
    } else {
      emitRipple(sim.playerX, sim.playerY, 6.0, 9.6, 'player_ping', 1);
      spawnBurst(sim.playerX, sim.playerY, 8, '#f5b841', 1.8, 2);
      audioEngine.playDialClick();
      sim.activeMessage = {
        speaker: 'Transmitter',
        text: `No listener in range at ${sim.tunedFreq.toFixed(1)} MHz.`,
        tone: 'system',
      };
      sim.messageTimer = 2.6;
    }
  }, [emitRipple, spawnBurst, addCallout]);

  const adjustFrequency = useCallback((delta: number) => {
    const sim = simRef.current;
    const next = Math.max(MIN_FREQ, Math.min(MAX_FREQ, Number((sim.tunedFreq + delta).toFixed(1))));
    if (next !== sim.tunedFreq) {
      sim.tunedFreq = next;
      audioEngine.unlock();
      audioEngine.playDialClick();
      setSnapshot((prev) => ({ ...prev, tunedFreq: next }));
    }
  }, []);

  const setFrequencyDirect = useCallback((val: number) => {
    const sim = simRef.current;
    const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, Number(val.toFixed(1))));
    sim.tunedFreq = clamped;
    audioEngine.unlock();
    setSnapshot((prev) => ({ ...prev, tunedFreq: clamped }));
  }, []);

  const handleThumbVector = useCallback((x: number, y: number) => {
    thumbMoveRef.current = { x, y };
    if (x !== 0 || y !== 0) {
      audioEngine.unlock();
    }
  }, []);

  // Optional keyboard fallback (silent)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      audioEngine.unlock();
      keysRef.current.add(code);
      if (!e.repeat) {
        if (code === 'Space') triggerPing();
        else if (code === 'KeyF' || code === 'Enter') triggerBroadcast();
        else if (code === 'KeyQ') adjustFrequency(-0.4);
        else if (code === 'KeyE') adjustFrequency(0.4);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keysRef.current.delete(e.code);
    const onBlur = () => {
      keysRef.current.clear();
      thumbMoveRef.current = { x: 0, y: 0 };
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [triggerPing, triggerBroadcast, adjustFrequency]);

  useEffect(() => {
    emitRipple(simRef.current.playerX, simRef.current.playerY, 7.6, 10.5, 'player_ping', 2);
    return () => audioEngine.silenceAll();
  }, [emitRipple]);

  // 2026-fluid 60fps simulation + colorful pixel render loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const sim = simRef.current;
      const curSector = SECTORS[sim.sectorIndex] ?? SECTORS[0];
      const theme = SECTOR_THEMES[sim.sectorIndex] ?? SECTOR_THEMES[0];
      const keys = keysRef.current;

      // Crisp hitstop freeze frame on big harmonic impacts
      if (sim.hitstopTimer > 0) {
        sim.hitstopTimer = Math.max(0, sim.hitstopTimer - rawDt);
        rafId = window.requestAnimationFrame(loop);
        return;
      }

      const dt = rawDt;
      sim.pingCooldown = Math.max(0, sim.pingCooldown - dt);
      sim.broadcastCooldown = Math.max(0, sim.broadcastCooldown - dt);
      sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
      sim.shakeTimer = Math.max(0, sim.shakeTimer - dt);
      sim.squash += (1 - sim.squash) * Math.min(1, dt * 14);
      if (sim.messageTimer > 0) sim.messageTimer = Math.max(0, sim.messageTimer - dt);

      if (keys.has('KeyQ')) {
        sim.tunedFreq = Math.max(MIN_FREQ, Number((sim.tunedFreq - dt * 3.8).toFixed(2)));
      } else if (keys.has('KeyE')) {
        sim.tunedFreq = Math.min(MAX_FREQ, Number((sim.tunedFreq + dt * 3.8).toFixed(2)));
      }

      const sneaking = sim.sneakToggle || keys.has('ShiftLeft') || keys.has('ShiftRight');

      if (sim.status === 'PLAYING') {
        let tx = thumbMoveRef.current.x + canvasDragRef.current.vx;
        let ty = thumbMoveRef.current.y + canvasDragRef.current.vy;
        if (keys.has('KeyW') || keys.has('ArrowUp')) ty -= 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) ty += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) tx -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) tx += 1;

        const mag = Math.hypot(tx, ty);
        const maxSpeed = sneaking ? 2.6 : 4.85;
        let desiredVx = 0;
        let desiredVy = 0;
        if (mag > 0.04) {
          const clampMag = Math.min(1, mag);
          desiredVx = (tx / mag) * maxSpeed * clampMag;
          desiredVy = (ty / mag) * maxSpeed * clampMag;
          if (Math.abs(desiredVx) > 0.2) sim.facingX = desiredVx > 0 ? 1 : -1;
        }

        // Smooth acceleration & damped inertia (2026 game feel!)
        const accel = mag > 0.04 ? 15 : 18;
        sim.velX += (desiredVx - sim.velX) * Math.min(1, dt * accel);
        sim.velY += (desiredVy - sim.velY) * Math.min(1, dt * accel);

        const speedNow = Math.hypot(sim.velX, sim.velY);
        if (speedNow > 0.08) {
          sim.walkPhase += dt * (sneaking ? 7.5 : 13.0);
          const nx = sim.playerX + sim.velX * dt;
          const ny = sim.playerY + sim.velY * dt;
          const rad = 0.28;

          const canX =
            !isSolidTile(curSector, nx - rad, sim.playerY - rad) &&
            !isSolidTile(curSector, nx + rad, sim.playerY - rad) &&
            !isSolidTile(curSector, nx - rad, sim.playerY + rad) &&
            !isSolidTile(curSector, nx + rad, sim.playerY + rad);
          if (canX) sim.playerX = nx;
          else sim.velX *= 0.2;

          const canY =
            !isSolidTile(curSector, sim.playerX - rad, ny - rad) &&
            !isSolidTile(curSector, sim.playerX + rad, ny - rad) &&
            !isSolidTile(curSector, sim.playerX - rad, ny + rad) &&
            !isSolidTile(curSector, sim.playerX + rad, ny + rad);
          if (canY) sim.playerY = ny;
          else sim.velY *= 0.2;

          sim.stepTimer -= dt;
          if (sim.stepTimer <= 0) {
            sim.stepTimer = sneaking ? 0.5 : 0.29;
            emitRipple(
              sim.playerX,
              sim.playerY,
              sneaking ? 2.8 : 4.8,
              sneaking ? 6.2 : 9.8,
              'footstep',
              1,
            );
            spawnBurst(sim.playerX, sim.playerY + 0.28, sneaking ? 2 : 4, '#f6f1e7', 0.85, 2);
            audioEngine.playFootstep(sneaking);
            if (!sneaking) {
              for (const listener of sim.listeners) {
                if (listener.mood !== 'PACIFIED' && dist(sim.playerX, sim.playerY, listener.x, listener.y) < 3.6) {
                  listener.targetX = sim.playerX;
                  listener.targetY = sim.playerY;
                }
              }
            }
          }
        } else {
          sim.walkPhase *= 0.9;
        }

        // Tape Log pickups
        for (const log of curSector.logs) {
          if (!sim.collectedSet.has(log.id) && dist(sim.playerX, sim.playerY, log.location.x, log.location.y) < 0.95) {
            sim.collectedSet.add(log.id);
            sim.score += 150;
            onCollectLogRef.current(log.id);
            audioEngine.playLogPickup();
            emitRipple(log.location.x, log.location.y, 4.8, 8.6, 'log', 2);
            spawnBurst(log.location.x, log.location.y, 14, '#f5b841', 2.8, 3);
            addCallout(log.location.x, log.location.y - 0.9, 'TAPE +150', true);
            sim.activeMessage = {
              speaker: `${log.code} · ${log.title}`,
              text: log.transcript.slice(0, 118) + (log.transcript.length > 118 ? '…' : ''),
              tone: 'log',
            };
            sim.messageTimer = 7.5;
          }
        }

        // Transmitter exit
        if (dist(sim.playerX, sim.playerY, curSector.transmitterPos.x, curSector.transmitterPos.y) < 0.95) {
          sim.score += 500;
          audioEngine.playSectorClear();
          emitRipple(curSector.transmitterPos.x, curSector.transmitterPos.y, 12, 12, 'broadcast_match', 2);
          spawnBurst(curSector.transmitterPos.x, curSector.transmitterPos.y, 26, '#f5b841', 3.6, 3);
          if (sim.sectorIndex >= SECTORS.length - 1) {
            sim.status = 'VICTORY';
            sim.activeMessage = {
              speaker: 'Tower Cleared',
              text: 'The carrier wave dissolves into dawn light.',
              tone: 'calm',
            };
          } else {
            sim.status = 'SECTOR_CLEAR';
            sim.activeMessage = {
              speaker: 'ON AIR Cut',
              text: `${curSector.name} calmed.`,
              tone: 'calm',
            };
          }
          sim.messageTimer = 20;
        }

        // Listeners
        for (const l of sim.listeners) {
          if (l.mood === 'PACIFIED') {
            l.moodTimer -= dt;
            l.emitTimer -= dt;
            if (l.emitTimer <= 0) {
              l.emitTimer = 2.4;
              emitRipple(l.x, l.y, 2.5, 3.8, 'listener_calm', 1);
            }
            if (l.moodTimer <= 0) l.mood = 'LOOPING';
            continue;
          }

          let moveGoalX = l.patrol[l.patrolIndex].x;
          let moveGoalY = l.patrol[l.patrolIndex].y;
          let speed = 1.1;

          if (l.mood === 'AGITATED') {
            l.moodTimer -= dt;
            moveGoalX = sim.playerX;
            moveGoalY = sim.playerY;
            speed = 2.1;
            if (l.moodTimer <= 0) {
              l.mood = 'LOOPING';
              l.alertness = 0.2;
            }
          } else if (dist(l.x, l.y, l.targetX, l.targetY) > 0.6 && l.alertness > 0.25) {
            moveGoalX = l.targetX;
            moveGoalY = l.targetY;
            speed = 1.35;
            l.alertness = Math.max(0, l.alertness - dt * 0.14);
          } else if (dist(l.x, l.y, moveGoalX, moveGoalY) < 0.25) {
            l.patrolIndex = (l.patrolIndex + 1) % l.patrol.length;
          }

          const dx = moveGoalX - l.x;
          const dy = moveGoalY - l.y;
          const dGoal = Math.hypot(dx, dy);
          if (dGoal > 0.05) {
            const vx = (dx / dGoal) * speed * dt;
            const vy = (dy / dGoal) * speed * dt;
            if (!isSolidTile(curSector, l.x + vx, l.y)) l.x += vx;
            if (!isSolidTile(curSector, l.x, l.y + vy)) l.y += vy;
          }

          l.emitTimer -= dt;
          if (l.emitTimer <= 0) {
            l.emitTimer = l.mood === 'AGITATED' ? 0.65 : 1.75;
            emitRipple(
              l.x,
              l.y,
              l.mood === 'AGITATED' ? 4.8 : 4.2,
              l.mood === 'AGITATED' ? 9.8 : 5.6,
              l.mood === 'AGITATED' ? 'listener_agitated' : 'listener_loop',
              l.mood === 'AGITATED' ? 2 : 1,
            );
          }

          if (dist(sim.playerX, sim.playerY, l.x, l.y) < 0.72 && sim.invulnTimer <= 0) {
            sim.composure = Math.max(0, sim.composure - 1);
            sim.invulnTimer = 2.0;
            sim.hitstopTimer = 0.05;
            sim.shakeTimer = 0.3;
            sim.shakeMag = 5.5;
            spawnBurst(sim.playerX, sim.playerY, 16, '#ff5c6c', 3.4, 3);
            audioEngine.playHit();
            emitRipple(l.x, l.y, 4.5, 11, 'listener_agitated', 2);
            if (sim.composure <= 0) {
              sim.status = 'GAME_OVER';
              sim.activeMessage = {
                speaker: 'Signal Lost',
                text: 'Static overwhelmed your headphones. Tap Retry to tune back in.',
                tone: 'warning',
              };
              sim.messageTimer = 20;
            } else {
              sim.activeMessage = {
                speaker: 'Feedback Spike',
                text: `${l.name} brushed past. Match ${l.frequency.toFixed(1)} MHz and tap TX.`,
                tone: 'warning',
              };
              sim.messageTimer = 4.2;
            }
          }
        }
      }

      // Smooth damped camera with subtle movement look-ahead!
      const lookAheadX = sim.velX * 8;
      const lookAheadY = sim.velY * 8;
      const targetCamX = clamp(sim.playerX * TILE + lookAheadX, VIEW_W / 2, GRID_W * TILE - VIEW_W / 2);
      const targetCamY = clamp(sim.playerY * TILE + lookAheadY, VIEW_H / 2, GRID_H * TILE - VIEW_H / 2);
      sim.camX += (targetCamX - sim.camX) * Math.min(1, dt * 8.5);
      sim.camY += (targetCamY - sim.camY) * Math.min(1, dt * 8.5);

      sim.txLight = Math.max(0.45, sim.txLight - dt * 0.35);
      if (Math.random() < dt * 0.65) {
        emitRipple(curSector.transmitterPos.x, curSector.transmitterPos.y, 4.8, 5.8, 'transmitter', 1);
      }

      for (let i = 0; i < sim.tileLight.length; i++) {
        sim.tileLight[i] = Math.max(0.46, sim.tileLight[i] - dt * 0.25); // Crisp colorful visibility while waves flash brighter
      }
      for (const [lid, val] of sim.logLight.entries()) {
        sim.logLight.set(lid, Math.max(0.55, val - dt * 0.25));
      }

      const nextRipples: Ripple[] = [];
      for (const r of sim.ripples) {
        const prevR = r.radius;
        r.radius += r.speed * dt;
        r.alpha = Math.max(0, 1 - r.radius / r.maxRadius);

        const minX = Math.max(0, Math.floor(r.x - r.radius - 0.5));
        const maxX = Math.min(GRID_W - 1, Math.ceil(r.x + r.radius + 0.5));
        const minY = Math.max(0, Math.floor(r.y - r.radius - 0.5));
        const maxY = Math.min(GRID_H - 1, Math.ceil(r.y + r.radius + 0.5));

        for (let gy = minY; gy <= maxY; gy++) {
          for (let gx = minX; gx <= maxX; gx++) {
            const d = dist(r.x, r.y, gx + 0.5, gy + 0.5);
            if (d >= prevR - 0.7 && d <= r.radius + 0.7) {
              const idx = gy * GRID_W + gx;
              const boost =
                r.kind === 'player_ping' || r.kind === 'broadcast_match'
                  ? 1.0
                  : r.kind === 'footstep'
                  ? 0.78
                  : r.kind === 'listener_agitated'
                  ? 0.9
                  : 0.6;
              sim.tileLight[idx] = Math.max(sim.tileLight[idx], boost * Math.max(0.35, r.alpha));
            }
          }
        }

        for (const log of curSector.logs) {
          const ld = dist(r.x, r.y, log.location.x, log.location.y);
          if (ld >= prevR - 0.8 && ld <= r.radius + 0.8) {
            sim.logLight.set(log.id, 1.0);
          }
        }
        const txDist = dist(r.x, r.y, curSector.transmitterPos.x, curSector.transmitterPos.y);
        if (txDist >= prevR - 0.9 && txDist <= r.radius + 0.9) {
          sim.txLight = 1.0;
        }

        if (r.radius < r.maxRadius) nextRipples.push(r);
      }
      sim.ripples = nextRipples;

      // Update particles
      const nextParticles: Particle[] = [];
      for (const p of sim.particles) {
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        if (p.life > 0) nextParticles.push(p);
      }
      sim.particles = nextParticles;

      sim.callouts = sim.callouts
        .map((c) => ({ ...c, y: c.y - dt * 0.52, life: c.life - dt }))
        .filter((c) => c.life > 0);

      let nearest: ListenerRuntime | null = null;
      let nearestDist = Infinity;
      for (const l of sim.listeners) {
        const d = dist(sim.playerX, sim.playerY, l.x, l.y);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = l;
        }
      }

      const freqDelta = nearest ? Math.abs(sim.tunedFreq - nearest.frequency) : 20;
      const signalStrength = nearest ? Math.max(0, 1 - freqDelta / 3.8) : 0;
      const pan = nearest ? (nearest.x - sim.playerX) / 8 : 0;
      const inDanger = sim.composure <= 1 || sim.listeners.some((l) => l.mood === 'AGITATED');
      audioEngine.updateRadioBed(
        sim.status === 'PLAYING',
        signalStrength,
        pan,
        nearestDist,
        nearest ? sim.tunedFreq - nearest.frequency : 0,
        inDanger,
      );

      // Render vibrant colorful 2026 8-bit world with smooth scrolling camera!
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.fillStyle = theme.voidBg;
          ctx.fillRect(0, 0, VIEW_W, VIEW_H);

          const shakeX = sim.shakeTimer > 0 ? (Math.random() - 0.5) * sim.shakeMag : 0;
          const shakeY = sim.shakeTimer > 0 ? (Math.random() - 0.5) * sim.shakeMag : 0;
          const offsetX = Math.round(VIEW_W / 2 - sim.camX + shakeX);
          const offsetY = Math.round(VIEW_H / 2 - sim.camY + shakeY);
          ctx.translate(offsetX, offsetY);

          // Draw tiles
          for (let gy = 0; gy < GRID_H; gy++) {
            for (let gx = 0; gx < GRID_W; gx++) {
              const ch = curSector.grid[gy][gx];
              const px = gx * TILE;
              const py = gy * TILE;
              const lit = sim.tileLight[gy * GRID_W + gx];
              const playerProx = Math.max(0, 1 - dist(sim.playerX, sim.playerY, gx + 0.5, gy + 0.5) / 4.2) * 0.8;
              const light = clamp(Math.max(lit, playerProx), 0.44, 1);

              if (ch === '#') {
                ctx.globalAlpha = light;
                // 3D-feel top/face wall bevel (classic colorful 8-bit depth!)
                ctx.fillStyle = theme.wallFace;
                ctx.fillRect(px, py + 12, TILE, TILE - 12);
                ctx.fillStyle = theme.wallTop;
                ctx.fillRect(px, py, TILE, 14);
                // Top rim highlight
                ctx.fillStyle = light > 0.62 ? theme.wallEdge : '#49427d';
                ctx.fillRect(px, py, TILE, 2);
                // Subtle colorful studio rack / panel accent
                if ((gx + gy) % 3 === 0) {
                  ctx.fillStyle = theme.wallTrim;
                  ctx.fillRect(px + 5, py + 17, 18, 5);
                  if (light > 0.6) {
                    ctx.fillStyle = (gx % 2 === 0) ? '#38d9c0' : '#f5b841';
                    ctx.fillRect(px + 7, py + 19, 3, 2);
                    ctx.fillStyle = '#ff5c6c';
                    ctx.fillRect(px + 13, py + 19, 2, 2);
                  }
                }
                ctx.globalAlpha = 1;
              } else if (ch === '=') {
                // Glowing acoustic studio window
                ctx.globalAlpha = Math.max(0.28, light);
                ctx.fillStyle = theme.floorA;
                ctx.fillRect(px, py, TILE, TILE);
                ctx.fillStyle = '#2d2852';
                ctx.fillRect(px, py + 9, TILE, 10);
                ctx.fillStyle = theme.glassMain;
                ctx.fillRect(px + 1, py + 11, TILE - 2, 6);
                ctx.fillStyle = theme.glassShine;
                ctx.fillRect(px + 4, py + 12, 6, 2);
                ctx.fillRect(px + 16, py + 14, 5, 1);
                ctx.globalAlpha = 1;
              } else {
                // Checkerboard vintage radio station linoleum floor
                ctx.globalAlpha = clamp(light * 0.95, 0.22, 1);
                ctx.fillStyle = (gx + gy) % 2 === 0 ? theme.floorA : theme.floorB;
                ctx.fillRect(px, py, TILE, TILE);
                if (light > 0.55) {
                  ctx.fillStyle = 'rgba(246, 241, 231, 0.04)';
                  ctx.fillRect(px + 2, py + 2, 3, 3);
                }
                ctx.globalAlpha = 1;
              }
            }
          }

          // Soft ambient lantern glow beneath the player
          const pScreenX = sim.playerX * TILE;
          const pScreenY = sim.playerY * TILE;
          const playerGlow = ctx.createRadialGradient(pScreenX, pScreenY, 4, pScreenX, pScreenY, 96);
          playerGlow.addColorStop(0, theme.ambientGlow);
          playerGlow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = playerGlow;
          ctx.fillRect(pScreenX - 96, pScreenY - 96, 192, 192);

          // Draw Cassette Tape Logs (warm amber glowing reels!)
          for (const log of curSector.logs) {
            if (sim.collectedSet.has(log.id)) continue;
            const lx = Math.round(log.location.x * TILE);
            const ly = Math.round(log.location.y * TILE + Math.sin(now * 0.006) * 2.5);
            const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
            glow.addColorStop(0, 'rgba(245, 184, 65, 0.4)');
            glow.addColorStop(1, 'rgba(245, 184, 65, 0)');
            ctx.fillStyle = glow;
            ctx.fillRect(lx - 26, ly - 26, 52, 52);

            ctx.fillStyle = '#0c0b1d';
            ctx.fillRect(lx - 9, ly - 5, 18, 12);
            ctx.fillStyle = '#f5b841';
            ctx.fillRect(lx - 8, ly - 6, 16, 11);
            ctx.fillStyle = '#f6f1e7';
            ctx.fillRect(lx - 6, ly - 4, 12, 3);
            ctx.fillStyle = '#1e1a3a';
            ctx.fillRect(lx - 5, ly, 3, 3);
            ctx.fillRect(lx + 2, ly, 3, 3);
            if (dist(sim.playerX, sim.playerY, log.location.x, log.location.y) < 4.5) {
              ctx.fillStyle = '#f5b841';
              ctx.font = 'bold 7px monospace';
              ctx.textAlign = 'center';
              ctx.fillText('TAPE', lx, ly - 9);
            }
          }

          // Draw ON AIR / TX Exit Beacon
          {
            const tx = Math.round(curSector.transmitterPos.x * TILE);
            const ty = Math.round(curSector.transmitterPos.y * TILE);
            const pulse = 0.75 + Math.sin(now * 0.009) * 0.25;
            const txGlow = ctx.createRadialGradient(tx, ty, 3, tx, ty, 44);
            txGlow.addColorStop(0, `rgba(255, 92, 108, ${0.48 * pulse})`);
            txGlow.addColorStop(1, 'rgba(255, 92, 108, 0)');
            ctx.fillStyle = txGlow;
            ctx.fillRect(tx - 44, ty - 44, 88, 88);

            ctx.fillStyle = '#2e223d';
            ctx.fillRect(tx - 11, ty - 11, 22, 22);
            ctx.fillStyle = pulse > 0.78 ? '#ff5c6c' : '#d63e4f';
            ctx.fillRect(tx - 9, ty - 9, 18, 18);
            ctx.fillStyle = '#f6f1e7';
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('TX', tx, ty + 3);
            ctx.fillStyle = '#ff9ea7';
            ctx.font = 'bold 7px monospace';
            ctx.fillText('ON AIR', tx, ty - 14);
          }

          // Draw colorful glowing echolocation wave rings
          for (const r of sim.ripples) {
            const cx = r.x * TILE;
            const cy = r.y * TILE;
            const radPx = r.radius * TILE;
            const strokeColor =
              r.kind === 'player_ping'
                ? '#38d9c0'
                : r.kind === 'broadcast_match' || r.kind === 'listener_calm'
                ? '#4de09d'
                : r.kind === 'listener_agitated' || r.kind === 'broadcast_miss'
                ? '#ff5c6c'
                : r.kind === 'transmitter'
                ? '#ff7a8a'
                : r.kind === 'log'
                ? '#f5b841'
                : r.kind === 'footstep'
                ? 'rgba(246, 241, 231, 0.75)'
                : '#a78bfa';

            ctx.save();
            ctx.globalAlpha = r.alpha * (r.kind === 'footstep' ? 0.6 : 0.92);
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = r.thickness + 1.2;
            ctx.beginPath();
            if (r.kind === 'listener_agitated' || r.kind === 'broadcast_miss') {
              const pts = 32;
              for (let i = 0; i <= pts; i++) {
                const a = (i / pts) * Math.PI * 2;
                const jag = Math.sin(a * 11 + now * 0.02) * 3.5;
                const px = cx + Math.cos(a) * (radPx + jag);
                const py = cy + Math.sin(a) * (radPx + jag);
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
            } else {
              ctx.arc(cx, cy, radPx, 0, Math.PI * 2);
            }
            ctx.stroke();
            ctx.restore();
          }

          // Draw Listeners (distinct colorful 1987 sprites + glowing headphones)
          for (let i = 0; i < sim.listeners.length; i++) {
            const l = sim.listeners[i];
            const pal = LISTENER_PALETTES[i % LISTENER_PALETTES.length];
            const lx = Math.round(l.x * TILE);
            const ly = Math.round(l.y * TILE);
            const bob = l.mood === 'PACIFIED' ? 2 : Math.round(Math.sin(now * 0.008 + l.frequency) * 2);

            // Ground shadow
            ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
            ctx.beginPath();
            ctx.ellipse(lx, ly + 10, 8, 3, 0, 0, Math.PI * 2);
            ctx.fill();

            // Aura glow
            const auraColor =
              l.mood === 'PACIFIED'
                ? 'rgba(77, 224, 157, 0.32)'
                : l.mood === 'AGITATED'
                ? 'rgba(255, 92, 108, 0.42)'
                : 'rgba(167, 139, 250, 0.25)';
            const lGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 24);
            lGlow.addColorStop(0, auraColor);
            lGlow.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = lGlow;
            ctx.fillRect(lx - 24, ly - 24, 48, 48);

            // Coat / body
            ctx.fillStyle = l.mood === 'AGITATED' ? '#ff5c6c' : pal.coat;
            ctx.fillRect(lx - 6, ly - 1 + bob, 12, l.mood === 'PACIFIED' ? 7 : 10);
            ctx.fillStyle = pal.shade;
            ctx.fillRect(lx - 6, ly + 5 + bob, 12, l.mood === 'PACIFIED' ? 1 : 4);

            // Head
            ctx.fillStyle = '#f2cfa9';
            ctx.fillRect(lx - 4, ly - 8 + bob, 8, 7);

            // Chunky colorful headphones
            ctx.fillStyle = pal.phones;
            ctx.fillRect(lx - 6, ly - 10 + bob, 12, 2);
            ctx.fillRect(lx - 7, ly - 8 + bob, 3, 5);
            ctx.fillRect(lx + 4, ly - 8 + bob, 3, 5);

            // Eyes
            ctx.fillStyle = '#0c0b1d';
            if (l.mood === 'PACIFIED') {
              ctx.fillRect(lx - 3, ly - 5 + bob, 2, 1);
              ctx.fillRect(lx + 1, ly - 5 + bob, 2, 1);
            } else {
              ctx.fillRect(lx - 3, ly - 5 + bob, 2, 2);
              ctx.fillRect(lx + 1, ly - 5 + bob, 2, 2);
            }

            // Crisp floating frequency badge (clamped inside top edge of viewport)
            const tag = l.mood === 'PACIFIED' ? 'CALM' : `${l.frequency.toFixed(1)}`;
            const badgeX = clamp(lx - 14, -offsetX + 2, VIEW_W - offsetX - 30);
            const badgeY = clamp(ly - 22 + bob, -offsetY + 2, VIEW_H - offsetY - 12);
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(12, 11, 29, 0.85)';
            ctx.fillRect(badgeX, badgeY, 28, 10);
            ctx.fillStyle =
              l.mood === 'PACIFIED'
                ? '#4de09d'
                : l.mood === 'AGITATED'
                ? '#ff5c6c'
                : '#f6f1e7';
            ctx.fillText(tag, badgeX + 14, badgeY + 8);
          }

          // Draw Player (stylized 1987 radio tuner with chunky headphones + RETRO SUNGLASSES!)
          {
            const px = Math.round(sim.playerX * TILE);
            const py = Math.round(sim.playerY * TILE);
            const blinkSkip = sim.invulnTimer > 0 && Math.floor(now / 80) % 2 === 0;
            const stride = Math.sin(sim.walkPhase) * 2.5;
            const bob = Math.abs(Math.sin(sim.walkPhase)) * -2;
            const ringPulse = 1 + Math.sin(now * 0.008) * 0.1;

            if (!blinkSkip) {
              // Bright unmistakable electric-teal floor ring so player pops immediately
              ctx.save();
              ctx.strokeStyle = 'rgba(56, 217, 192, 0.85)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.ellipse(px, py + 12, 13 * ringPulse, 5.5 * ringPulse, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();

              // Ground shadow
              ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
              ctx.beginPath();
              ctx.ellipse(px, py + 12, 11, 4.5, 0, 0, Math.PI * 2);
              ctx.fill();

              ctx.save();
              ctx.translate(px, py + 10);
              ctx.scale(1.3 * (2 - sim.squash) * sim.facingX, 1.3 * sim.squash);
              ctx.translate(0, -10 + bob);

              // Legs / sneakers
              ctx.fillStyle = '#263859';
              ctx.fillRect(-5, 6 + stride * 0.4, 4, 5);
              ctx.fillRect(1, 6 - stride * 0.4, 4, 5);
              ctx.fillStyle = '#f6f1e7';
              ctx.fillRect(-5, 10 + stride * 0.4, 5, 2);
              ctx.fillRect(1, 10 - stride * 0.4, 5, 2);

              // 1987 denim jacket & coral flannel shirt
              ctx.fillStyle = '#3c8ce7';
              ctx.fillRect(-6, -2, 12, 9);
              ctx.fillStyle = '#1e5aa8';
              ctx.fillRect(-6, 5, 12, 2);
              ctx.fillStyle = '#ff5c6c';
              ctx.fillRect(-2, -1, 4, 7);

              // Portable amber tuner pack on hip
              ctx.fillStyle = '#f5b841';
              ctx.fillRect(4, 1, 5, 6);
              ctx.fillStyle = '#38d9c0';
              ctx.fillRect(5, 2, 3, 2);

              // Radio antenna with glowing teal tip
              ctx.fillStyle = '#d4d0e8';
              ctx.fillRect(6, -12, 1.5, 13);
              ctx.fillStyle = '#38d9c0';
              ctx.fillRect(5, -14, 3, 3);

              // Head + brown hair + orange headphones
              ctx.fillStyle = '#f5cfa5';
              ctx.fillRect(-4, -9, 8, 7);
              ctx.fillStyle = '#75462b';
              ctx.fillRect(-5, -12, 10, 4);
              ctx.fillRect(-5, -9, 2, 3);
              ctx.fillStyle = '#ff7b38';
              ctx.fillRect(-6, -11, 12, 2);
              ctx.fillRect(-7, -9, 3, 5);
              ctx.fillRect(4, -9, 3, 5);

              // Iconic 1987 Wayfarer SUNGLASSES with glossy teal lens glint!
              ctx.fillStyle = '#07060f';
              ctx.fillRect(-4, -7, 9, 2); // bold frame brow bar
              ctx.fillRect(-3, -6, 3, 3); // left lens
              ctx.fillRect(1, -6, 4, 3);  // right lens
              ctx.fillStyle = '#38d9c0';
              ctx.fillRect(-2, -6, 1, 1); // left lens shine
              ctx.fillRect(2, -6, 1, 1);  // right lens shine
              ctx.fillStyle = '#f6f1e7';
              ctx.fillRect(3, -5, 1, 1);  // crisp highlight glint

              ctx.restore();
            }
          }

          // Draw particles (dust puffs, mint/amber calm bursts, coral sparks!)
          for (const p of sim.particles) {
            ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x * TILE), Math.round(p.y * TILE), p.size, p.size);
          }
          ctx.globalAlpha = 1;

          // Floating callouts
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          for (const c of sim.callouts) {
            ctx.globalAlpha = clamp(c.life / c.maxLife, 0, 1);
            ctx.fillStyle = '#0c0b1d';
            ctx.fillText(c.text, Math.round(c.x * TILE) + 1, Math.round(c.y * TILE) + 1);
            ctx.fillStyle = c.bright ? '#f5b841' : '#f6f1e7';
            ctx.fillText(c.text, Math.round(c.x * TILE), Math.round(c.y * TILE));
          }
          ctx.globalAlpha = 1;

          // Off-screen TX beacon directional arrow chevron orbiting near player!
          {
            const txScreenX = curSector.transmitterPos.x * TILE + offsetX;
            const txScreenY = curSector.transmitterPos.y * TILE + offsetY;
            if (txScreenX < 16 || txScreenX > VIEW_W - 16 || txScreenY < 16 || txScreenY > VIEW_H - 16) {
              const ang = Math.atan2(
                curSector.transmitterPos.y - sim.playerY,
                curSector.transmitterPos.x - sim.playerX,
              );
              const arrowR = 28;
              const ax = pScreenX + Math.cos(ang) * arrowR;
              const ay = pScreenY + Math.sin(ang) * arrowR;
              ctx.save();
              ctx.translate(ax, ay);
              ctx.rotate(ang);
              ctx.fillStyle = '#ff5c6c';
              ctx.beginPath();
              ctx.moveTo(6, 0);
              ctx.lineTo(-4, -4);
              ctx.lineTo(-2, 0);
              ctx.lineTo(-4, 4);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }
          }

          ctx.restore();
        }
      }

      if (now - sim.lastUiSync > 70) {
        sim.lastUiSync = now;
        const pacifiedCount = sim.listeners.filter((l) => l.mood === 'PACIFIED').length;
        setSnapshot({
          status: sim.status,
          sectorIndex: sim.sectorIndex,
          sectorName: curSector.name,
          composure: sim.composure,
          maxComposure: 3,
          tunedFreq: Number(sim.tunedFreq.toFixed(1)),
          signalStrength,
          nearestListenerFreq: nearest ? nearest.frequency : null,
          nearestListenerName: nearest ? nearest.name : null,
          nearestListenerDist: nearest ? Number(nearestDist.toFixed(1)) : null,
          nearestListenerMood: nearest ? nearest.mood : null,
          pacifiedCount,
          totalListeners: sim.listeners.length,
          collectedLogIds: Array.from(sim.collectedSet),
          totalLogsInSector: curSector.logs.length,
          allLogsCount: SECTORS.reduce((acc, s) => acc + s.logs.length, 0),
          pingCooldown: Number(sim.pingCooldown.toFixed(1)),
          broadcastCooldown: Number(sim.broadcastCooldown.toFixed(1)),
          sneaking,
          activeMessage: sim.messageTimer > 0 ? sim.activeMessage : null,
          score: sim.score,
          totalPacifiedRun: sim.totalPacifiedRun,
        });
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(rafId);
      audioEngine.silenceAll();
    };
  }, [emitRipple, spawnBurst, addCallout]);

  const isLocked =
    snapshot.nearestListenerFreq !== null &&
    Math.abs(snapshot.tunedFreq - snapshot.nearestListenerFreq) <= LOCK_TOLERANCE;

  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-between gap-1.5 px-2.5 pt-1.5 pb-safe sm:gap-2.5 sm:px-3 sm:pt-2">
      {/* Compact Sector & Composure Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {SECTORS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                onSectorChange(idx);
                resetSector(idx, false);
              }}
              className={`min-h-[32px] cursor-pointer rounded-md px-2.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors sm:min-h-[36px] sm:px-3 ${
                sectorIndex === idx
                  ? 'bg-[#38d9c0] text-[#0c0b1d]'
                  : 'bg-[#1e1a3a] text-[#9892bd]'
              }`}
            >
              S{s.index}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] tabular-nums text-[#f6f1e7]">
          <div className="flex items-center gap-1" aria-label={`Composure ${snapshot.composure} of ${snapshot.maxComposure}`}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2.5 w-3.5 rounded-xs ${i < snapshot.composure ? 'bg-[#ff5c6c]' : 'bg-[#2a244f]'}`}
              />
            ))}
          </div>
          <span aria-hidden="true" className="text-[#6f68a6]">·</span>
          <span className="font-semibold text-[#f5b841]">{snapshot.score}</span>
          <button
            type="button"
            onClick={() => setShowHelp(true)}
            aria-label="How to play"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#15132b] text-[#38d9c0]"
          >
            <HelpCircle className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Smooth Scrolling Colorful 8-Bit Viewport */}
      <div className="flex flex-col gap-1.5 sm:gap-2">
        <div className="relative overflow-hidden rounded-xl border-2 border-[#332e5c] bg-[#0c0b1d] p-0.5 shadow-[0_8px_32px_rgba(12,11,29,0.75)] sm:p-1">
          <div className="relative aspect-[392/252] w-full overflow-hidden rounded-lg bg-[#0c0b1d]">
            <canvas
              ref={canvasRef}
              width={VIEW_W}
              height={VIEW_H}
              onPointerDown={(e) => {
                e.preventDefault();
                audioEngine.unlock();
                canvasDragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  moved: false,
                  vx: 0,
                  vy: 0,
                };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture errors in restricted iframes
                }
              }}
              onPointerMove={(e) => {
                const drag = canvasDragRef.current;
                if (!drag.active) return;
                const dx = e.clientX - drag.startX;
                const dy = e.clientY - drag.startY;
                const d = Math.hypot(dx, dy);
                if (d > 10) {
                  drag.moved = true;
                  const mag = Math.min(1, d / 44);
                  drag.vx = (dx / d) * mag;
                  drag.vy = (dy / d) * mag;
                }
              }}
              onPointerUp={(e) => {
                const drag = canvasDragRef.current;
                if (!drag.active) return;
                const wasTap = !drag.moved;
                canvasDragRef.current = { active: false, startX: 0, startY: 0, moved: false, vx: 0, vy: 0 };
                try {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                } catch {
                  // Ignore
                }
                if (wasTap) triggerPing();
              }}
              onPointerCancel={() => {
                canvasDragRef.current = { active: false, startX: 0, startY: 0, moved: false, vx: 0, vy: 0 };
              }}
              className="game-surface pixel-canvas block h-full w-full"
              aria-label="Dead Air colorful 8-bit screen. Drag to move your character or tap to ping."
            />
            <div className="crt-soft pointer-events-none absolute inset-0" />

            {showHelp && snapshot.status === 'PLAYING' && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c0b1d]/85 p-4 backdrop-blur-xs">
                <div className="flex w-full max-w-sm flex-col gap-3 rounded-xl border-2 border-[#38d9c0]/60 bg-[#15132b] p-4 text-left shadow-2xl">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm text-[#f5b841]">How To Play (Dead Air)</h2>
                    <button
                      type="button"
                      onClick={dismissHelp}
                      aria-label="Close how to play"
                      className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-[#f6f1e7]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-col gap-2.5 text-xs leading-relaxed text-[#f6f1e7]">
                    <div className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#38d9c0]" />
                      <p>
                        <span className="font-semibold text-[#38d9c0]">Move &amp; Ping:</span> Drag the left stick (or drag the screen) to walk. Tap <span className="font-semibold text-[#38d9c0]">PING</span> to light up dark rooms with soundwaves.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#a78bfa]" />
                      <p>
                        <span className="font-semibold text-[#a78bfa]">Calm People:</span> Each listener shows a pitch (like <span className="text-[#f5b841]">92.4</span>). Slide the amber dial until TX turns <span className="font-semibold text-[#4de09d]">mint green</span>, then tap TX to calm them! Wrong pitch angers them.
                      </p>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-[#ff5c6c]" />
                      <p>
                        <span className="font-semibold text-[#ff5c6c]">Goal:</span> Grab glowing <span className="text-[#f5b841]">amber tapes</span> for story logs, follow the <span className="text-[#ff5c6c]">red arrow</span>, and reach the pulsing <span className="text-[#ff5c6c]">ON AIR</span> box to beat the floor!
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={dismissHelp}
                    className="mt-1 min-h-[44px] w-full cursor-pointer rounded-md bg-[#38d9c0] text-xs font-semibold text-[#0c0b1d] active:bg-[#4de09d]"
                  >
                    Got It — Play!
                  </button>
                </div>
              </div>
            )}

            {snapshot.status !== 'PLAYING' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0c0b1d]/88 p-4 text-center">
                <p className="text-[11px] font-medium text-[#38d9c0]">
                  {snapshot.status === 'VICTORY'
                    ? 'Transmission Silenced'
                    : snapshot.status === 'SECTOR_CLEAR'
                    ? `Sector ${sectorIndex + 1} Cleared`
                    : 'Signal Overwhelmed'}
                </p>
                <h2 className="font-display mt-1.5 text-xl text-[#f5b841]">
                  {snapshot.status === 'VICTORY'
                    ? 'Dead Air Restored'
                    : snapshot.status === 'SECTOR_CLEAR'
                    ? 'ON AIR Cut'
                    : 'Static Lockout'}
                </h2>
                <p className="mt-1.5 max-w-xs text-[11px] leading-relaxed text-[#f6f1e7]">
                  {snapshot.status === 'VICTORY'
                    ? `Score ${snapshot.score} · ${snapshot.collectedLogIds.length}/${snapshot.allLogsCount} tapes decoded.`
                    : snapshot.status === 'SECTOR_CLEAR'
                    ? `Score ${snapshot.score}. Ready for the next floor.`
                    : 'Match the listener pitch before sending TX.'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  {snapshot.status === 'SECTOR_CLEAR' && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx = (sectorIndex + 1) % SECTORS.length;
                        onSectorChange(nextIdx);
                        resetSector(nextIdx, true);
                      }}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md bg-[#4de09d] px-4 text-xs font-semibold text-[#0c0b1d]"
                    >
                      Next Floor
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => resetSector(snapshot.status === 'VICTORY' ? 0 : sectorIndex, false)}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-md border border-[#38d9c0] bg-[#1e1a3a] px-4 text-xs font-semibold text-[#f6f1e7]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {snapshot.status === 'VICTORY' ? 'Play Again' : 'Retry'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenLiveWorld}
                    className="inline-flex min-h-[44px] cursor-pointer items-center rounded-md border border-[#332e5c] bg-[#15132b] px-3.5 text-xs text-[#a78bfa]"
                  >
                    Live World
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Story / Event Strip */}
        <div className="flex min-h-[38px] items-center justify-between gap-2 rounded-lg border border-[#332e5c] bg-[#15132b] px-2.5 py-1 sm:min-h-[44px] sm:px-3 sm:py-1.5">
          <div className="min-w-0 flex-1">
            {snapshot.activeMessage ? (
              <>
                <div
                  className={`truncate text-[10px] font-semibold ${
                    snapshot.activeMessage.tone === 'calm'
                      ? 'text-[#4de09d]'
                      : snapshot.activeMessage.tone === 'warning'
                      ? 'text-[#ff5c6c]'
                      : snapshot.activeMessage.tone === 'log'
                      ? 'text-[#f5b841]'
                      : 'text-[#38d9c0]'
                  }`}
                >
                  {snapshot.activeMessage.speaker}
                </div>
                <p className="line-clamp-1 text-[11px] leading-snug text-[#f6f1e7] sm:line-clamp-2">
                  {snapshot.activeMessage.text}
                </p>
              </>
            ) : isLocked && snapshot.nearestListenerMood !== 'PACIFIED' ? (
              <p className="truncate text-[11px] font-semibold text-[#4de09d]">
                MATCHED! Tap mint TX button to calm {snapshot.nearestListenerName ?? 'listener'}!
              </p>
            ) : snapshot.nearestListenerFreq !== null &&
              snapshot.nearestListenerMood !== 'PACIFIED' &&
              snapshot.nearestListenerDist !== null &&
              snapshot.nearestListenerDist < 7.5 ? (
              <p className="truncate text-[11px] text-[#f6f1e7]">
                Slide dial to <span className="font-semibold text-[#f5b841]">{snapshot.nearestListenerFreq.toFixed(1)}</span>, then tap TX to calm!
              </p>
            ) : (
              <p className="truncate text-[11px] text-[#9892bd]">
                Follow red arrow to ON AIR · Calm {snapshot.pacifiedCount}/{snapshot.totalListeners}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenLogs}
            className="min-h-[30px] shrink-0 cursor-pointer px-1 text-[11px] font-medium text-[#f5b841] hover:underline"
          >
            Logs {snapshot.collectedLogIds.length}/{snapshot.allLogsCount}
          </button>
        </div>
      </div>

      {/* Colorful Analog Frequency Tuner Bar */}
      <div className="flex flex-col gap-1 rounded-lg border border-[#332e5c] bg-[#15132b] px-2.5 py-1.5 sm:gap-1.5 sm:px-3 sm:py-2">
        <div className="flex items-center gap-2.5">
          <div className="shrink-0">
            <div className="font-display text-lg leading-none tabular-nums text-[#f5b841] amber-glow-text sm:text-xl">
              {snapshot.tunedFreq.toFixed(1)}
            </div>
            <div
              className={`mt-0.5 text-[10px] font-semibold ${
                isLocked ? 'text-[#4de09d]' : 'text-[#a78bfa]'
              }`}
            >
              {isLocked
                ? 'LOCKED'
                : snapshot.nearestListenerFreq !== null && snapshot.nearestListenerDist !== null && snapshot.nearestListenerDist < 10
                ? `NEAR ${snapshot.nearestListenerFreq.toFixed(1)}`
                : 'MHZ'}
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <OscilloscopeCanvas
              tunedFreq={snapshot.tunedFreq}
              targetFreq={snapshot.nearestListenerDist !== null && snapshot.nearestListenerDist < 8.5 ? snapshot.nearestListenerFreq : null}
              mood={snapshot.nearestListenerMood}
              active={snapshot.status === 'PLAYING'}
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => adjustFrequency(-0.2)}
            aria-label="Tune down"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-sm font-bold text-[#f6f1e7] active:bg-[#38d9c0] active:text-[#0c0b1d] sm:h-10 sm:w-10"
          >
            −
          </button>
          <input
            type="range"
            min={MIN_FREQ}
            max={MAX_FREQ}
            step={0.2}
            value={snapshot.tunedFreq}
            onChange={(e) => setFrequencyDirect(parseFloat(e.target.value))}
            className="freq-slider min-w-0 flex-1"
            aria-label="Frequency dial"
          />
          <button
            type="button"
            onClick={() => adjustFrequency(0.2)}
            aria-label="Tune up"
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#332e5c] bg-[#1e1a3a] text-sm font-bold text-[#f6f1e7] active:bg-[#38d9c0] active:text-[#0c0b1d] sm:h-10 sm:w-10"
          >
            +
          </button>
        </div>
      </div>

      {/* Modern 2026 Phone Thumb Deck */}
      <div className="game-surface flex items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[#332e5c] bg-[#15132b] px-2.5 py-2 sm:px-3.5 sm:py-2.5">
        <TouchPad
          onVectorChange={handleThumbVector}
          disabled={snapshot.status !== 'PLAYING'}
          size={108}
        />

        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSneakToggle((s) => !s)}
            className={`flex min-h-[38px] min-w-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
              sneakToggle
                ? 'border-[#a78bfa] bg-[#a78bfa] text-[#0c0b1d]'
                : 'border-[#332e5c] bg-[#1e1a3a] text-[#9892bd]'
            }`}
          >
            <Footprints className="h-3.5 w-3.5" />
            {sneakToggle ? 'Quiet' : 'Walk'}
          </button>
          <button
            type="button"
            onClick={() => resetSector(sectorIndex, false)}
            aria-label="Reset sector"
            className="flex min-h-[38px] min-w-[54px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-[#332e5c] bg-[#0c0b1d] px-1.5 py-1 text-[10px] text-[#9892bd] active:text-[#f6f1e7]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        <div className="flex shrink-0 items-end gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerPing();
            }}
            disabled={snapshot.status !== 'PLAYING'}
            className={`flex h-[56px] w-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-2 border-[#38d9c0] bg-[#16313d] text-[#38d9c0] shadow-[0_0_14px_rgba(56,217,192,0.22)] active:scale-95 active:bg-[#38d9c0] active:text-[#0c0b1d] disabled:opacity-40 sm:h-[60px] sm:w-[60px] ${
              snapshot.pingCooldown > 0 ? 'opacity-60' : ''
            }`}
          >
            <Waves className="h-4 w-4" />
            <span className="text-[10px] font-bold tracking-wide">PING</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerBroadcast();
            }}
            disabled={snapshot.status !== 'PLAYING'}
            className={`mb-4 flex h-[56px] w-[56px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-2 font-bold shadow-md active:scale-95 disabled:opacity-40 sm:mb-5 sm:h-[60px] sm:w-[60px] ${
              isLocked
                ? 'border-[#f6f1e7] bg-[#4de09d] text-[#0c0b1d] shadow-[0_0_22px_rgba(77,224,157,0.55)]'
                : 'border-[#f5b841] bg-[#f5b841] text-[#0c0b1d] shadow-[0_0_14px_rgba(245,184,65,0.3)]'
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
