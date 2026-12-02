import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { speak, stopSpeech } from "@/lib/game/speech";

type PendingResponse = { resolve: (response: Response) => void };

const audioInstances: Array<{ play: ReturnType<typeof vi.fn>; pause: ReturnType<typeof vi.fn>; addEventListener: ReturnType<typeof vi.fn> }> = [];
let pending: PendingResponse[];

function audioResponse(): Response {
  return { ok: true, blob: async () => new Blob(["audio"], { type: "audio/mpeg" }) } as Response;
}

beforeEach(() => {
  pending = [];
  audioInstances.length = 0;
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => pending.push({ resolve }))));
  vi.stubGlobal("Audio", class {
    play = vi.fn(async () => {});
    pause = vi.fn();
    addEventListener = vi.fn();
    constructor() { audioInstances.push(this); }
  });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:test-audio") });
});

afterEach(() => {
  stopSpeech();
  vi.unstubAllGlobals();
});

describe("speech playback", () => {
  it("plays only the newest request when the same clue is started twice while loading", async () => {
    const first = speak("ABCD", "secret", "10 poäng: dubbeltest");
    const second = speak("ABCD", "secret", "10 poäng: dubbeltest");
    expect(pending).toHaveLength(1);

    pending[0]?.resolve(audioResponse());
    await Promise.all([first, second]);

    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0]?.play).toHaveBeenCalledTimes(1);
  });

  it("does not play a download that finishes after speech was stopped", async () => {
    const playback = speak("ABCD", "secret", "8 poäng: paustest");
    stopSpeech();
    pending[0]?.resolve(audioResponse());
    await playback;

    expect(audioInstances).toHaveLength(0);
  });

  it("ignores an older clue that finishes after the newest clue started", async () => {
    const older = speak("ABCD", "secret", "10 poäng: äldre ledtråd");
    const newer = speak("ABCD", "secret", "8 poäng: ny ledtråd");
    pending[1]?.resolve(audioResponse());
    await newer;
    pending[0]?.resolve(audioResponse());
    await older;

    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0]?.play).toHaveBeenCalledTimes(1);
  });
});
