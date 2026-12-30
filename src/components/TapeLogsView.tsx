import { SECTORS, OPENING_SCRIPT, TOWER_IMAGE_URL } from '../game/sectors';

interface TapeLogsViewProps {
  collectedLogIds: string[];
  onPlaySonar: () => void;
}

export function TapeLogsView({ collectedLogIds, onPlaySonar }: TapeLogsViewProps) {
  const allLogs = SECTORS.flatMap((sector) =>
    sector.logs.map((log) => ({
      ...log,
      sectorIndex: sector.index,
      sectorName: sector.name,
      unlocked: collectedLogIds.includes(log.id),
    })),
  );

  const unlockedCount = allLogs.filter((l) => l.unlocked).length;

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-8 pb-safe">
      <section className="grid grid-cols-1 gap-6 border-b border-[#332e5c] pb-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-stretch">
        <div className="flex flex-col justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#38d9c0]">WKLY Archive · October 26, 1987</p>
            <h1 className="font-display mt-2 text-2xl tracking-wide text-[#f5b841] sm:text-3xl">
              Opening Script
            </h1>
          </div>

          <div className="flex flex-col gap-4">
            {OPENING_SCRIPT.map((line) => (
              <div key={line.cue} className="border-t border-[#26224a] pt-3">
                <div className="flex items-center gap-2 text-xs text-[#9892bd]">
                  <span className="tabular-nums text-[#f5b841]">{line.cue}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#a78bfa]">{line.speaker}</span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#f6f1e7]">
                  {line.text}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border-2 border-[#332e5c] bg-[#15132b]">
          <img
            src={TOWER_IMAGE_URL}
            alt="Colorful 1987 rooftop radio tower radiating teal, amber, and coral soundwaves"
            referrerPolicy="no-referrer"
            className="h-full min-h-[240px] w-full object-cover"
          />
          <div className="crt-soft absolute inset-0" />
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-xl text-[#f6f1e7]">Broadcast Tape Logs</h2>
            <p className="mt-1 text-xs text-[#9892bd]">
              Walk over glowing amber cassettes inside each sector to decode the recordings.
            </p>
          </div>
          <span className="text-xs font-medium tabular-nums text-[#f5b841]">
            {unlockedCount} of {allLogs.length} decoded
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {allLogs.map((log) => (
            <article
              key={log.id}
              className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                log.unlocked
                  ? 'border-[#f5b841] bg-[#15132b]'
                  : 'border-[#26224a] bg-[#110f24]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#9892bd]">
                  <span className="tabular-nums text-[#38d9c0]">
                    {log.code} · Sector {log.sectorIndex}
                  </span>
                  <span className={log.unlocked ? 'text-[#4de09d]' : 'text-[#6f68a6]'}>
                    {log.unlocked ? 'Decoded' : 'Locked'}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-[#f6f1e7]">
                  {log.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#d7d2eb]">
                  {log.unlocked
                    ? log.transcript
                    : `Hidden inside ${log.sectorName}. Explore with the thumbstick and pick up the cassette reel.`}
                </p>
              </div>
              <div className="border-t border-[#26224a] pt-2 text-[11px] text-[#9892bd]">
                {log.timestamp} · {log.speaker}
              </div>
            </article>
          ))}
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={onPlaySonar}
            className="min-h-[48px] cursor-pointer rounded-md bg-[#38d9c0] px-6 text-xs font-semibold text-[#0c0b1d] active:bg-[#f5b841]"
          >
            Return to Game
          </button>
        </div>
      </section>
    </div>
  );
}
