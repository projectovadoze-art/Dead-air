export type AppView = 'TITLE' | 'SONAR' | 'LIVE_WORLD' | 'LOGS' | 'GUIDE';

export type SonarGameStatus = 'PLAYING' | 'SECTOR_CLEAR' | 'GAME_OVER' | 'VICTORY';

export type ListenerMood = 'LOOPING' | 'PACIFIED' | 'AGITATED';

export type WavePattern = 'sine' | 'pulse' | 'jagged';

export interface GridPoint {
  x: number;
  y: number;
}

export interface ListenerDef {
  id: string;
  name: string;
  role: string;
  frequency: number;
  pattern: WavePattern;
  spawn: GridPoint;
  patrol: GridPoint[];
  whisper: string;
  loopPhrase: string;
}

export interface TapeLogDef {
  id: string;
  code: string;
  title: string;
  timestamp: string;
  location: GridPoint;
  speaker: string;
  transcript: string;
}

export interface SectorDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  frequencyHint: number;
  grid: string[];
  playerSpawn: GridPoint;
  transmitterPos: GridPoint;
  listeners: ListenerDef[];
  logs: TapeLogDef[];
  geniePrompt: string;
  genieTargetFreq: number;
  genieCalmPrompt: string;
  genieProvokePrompt: string;
  geniePingPrompt: string;
}

export interface ListenerRuntime extends ListenerDef {
  x: number;
  y: number;
  patrolIndex: number;
  patrolDir: 1 | -1;
  mood: ListenerMood;
  moodTimer: number;
  emitTimer: number;
  targetX: number;
  targetY: number;
  alertness: number;
}

export interface Ripple {
  id: number;
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  alpha: number;
  kind: 'player_ping' | 'footstep' | 'broadcast_match' | 'broadcast_miss' | 'listener_loop' | 'listener_agitated' | 'listener_calm' | 'transmitter' | 'log';
  thickness: number;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  bright: boolean;
}

export interface GameSnapshot {
  status: SonarGameStatus;
  sectorIndex: number;
  sectorName: string;
  composure: number;
  maxComposure: number;
  tunedFreq: number;
  signalStrength: number;
  nearestListenerFreq: number | null;
  nearestListenerName: string | null;
  nearestListenerDist: number | null;
  nearestListenerMood: ListenerMood | null;
  pacifiedCount: number;
  totalListeners: number;
  collectedLogIds: string[];
  totalLogsInSector: number;
  allLogsCount: number;
  pingCooldown: number;
  broadcastCooldown: number;
  sneaking: boolean;
  activeMessage: {
    speaker: string;
    text: string;
    tone: 'calm' | 'warning' | 'log' | 'system';
  } | null;
  score: number;
  totalPacifiedRun: number;
}
