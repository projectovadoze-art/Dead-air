import { GoogleGenAI } from '@google/genai';

export type GenieMoveKey =
  | 'key_w'
  | 'key_a'
  | 'key_s'
  | 'key_d'
  | 'arrow_up'
  | 'arrow_down'
  | 'arrow_left'
  | 'arrow_right';

export interface GenieSessionController {
  interactionId: string;
  sendKey: (action: 'key_down' | 'key_up', input: GenieMoveKey) => Promise<void>;
  steerWorld: (text: string) => Promise<boolean>;
  stop: () => Promise<void>;
}

export async function requestGenieToken(): Promise<{ interactionId: string; authToken: string }> {
  const response = await fetch('/api/genie/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });

  const payload = (await response.json().catch(() => ({}))) as {
    interactionId?: string;
    authToken?: string;
    error?: string;
  };

  if (!response.ok || !payload.interactionId || !payload.authToken) {
    throw new Error(payload.error || `Failed to start Genie 4 session (HTTP ${response.status}).`);
  }

  return {
    interactionId: payload.interactionId,
    authToken: payload.authToken,
  };
}

export async function startGenieWorld(
  videoEl: HTMLVideoElement,
  interactionId: string,
  authToken: string,
  worldPrompt: string,
  onError: (message: string) => void,
  onEnded: () => void,
): Promise<GenieSessionController> {
  const clientAi = new GoogleGenAI({
    apiKey: authToken,
    apiVersion: 'v1beta',
  });

  const session = await clientAi.interactions.connect(interactionId, {
    transport: 'webrtc',
  });
  session.transport.setVideoElement(videoEl);

  let closed = false;

  // Always drain server events so safety/quota/setup errors and 120s completion surface properly.
  const ended = (async () => {
    try {
      for await (const event of session.receive()) {
        if (event.event_type === 'error') {
          const message = event.error?.message ?? 'Genie 4 session encountered an error.';
          onError(message);
        } else if (event.event_type === 'interaction.completed') {
          closed = true;
          onEnded();
        }
      }
    } catch (err) {
      if (!closed) {
        onError(err instanceof Error ? err.message : String(err));
      }
    }
  })();

  // Mandatory first event: strict protobuf JSON schema (no "type" field inside world_prompt).
  await session.send({
    event_type: 'world_setup',
    world_prompt: { text: worldPrompt },
  });

  const sendKey = async (action: 'key_down' | 'key_up', input: GenieMoveKey) => {
    if (closed) return;
    await session.send({
      event_type: 'user_action',
      action,
      input,
    });
  };

  // Repeat mid-session prompt impulses 10x at 150ms across planner steps with a 2s cooldown.
  let cooldownUntil = 0;
  const steerWorld = async (text: string): Promise<boolean> => {
    if (closed || Date.now() < cooldownUntil) return false;
    cooldownUntil = Date.now() + 2000;
    for (let i = 0; i < 10; i++) {
      if (closed) break;
      await session.send(text);
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    return true;
  };

  const stop = async () => {
    if (closed) return;
    closed = true;
    try {
      await session.complete();
      await Promise.race([
        ended,
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
    } catch {
      session.detach();
    }
  };

  return {
    interactionId,
    sendKey,
    steerWorld,
    stop,
  };
}
