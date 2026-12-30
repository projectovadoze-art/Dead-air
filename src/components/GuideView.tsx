interface GuideViewProps {
  onStartSonar: () => void;
  onStartLiveWorld: () => void;
}

const LEGEND_ITEMS = [
  { color: '#38d9c0', label: 'You (sunglasses + teal ring)', detail: 'Drag left stick or drag the screen to walk.' },
  { color: '#ff5c6c', label: 'Red arrow around you', detail: 'Points toward the ON AIR exit box to finish the floor.' },
  { color: '#a78bfa', label: 'Purple figure + number', detail: 'Trapped listener stuck on that MHz pitch (e.g. 92.4).' },
  { color: '#4de09d', label: 'Mint green wave / TX', detail: 'You matched their pitch! Tap TX to calm them safely.' },
  { color: '#f5b841', label: 'Glowing amber cassette', detail: 'Walk over it to collect a hidden 1987 story tape.' },
  { color: '#ff5c6c', label: 'Pulsing red ON AIR box', detail: 'The floor exit tower. Walk onto it to clear the sector.' },
];

export function GuideView({ onStartSonar, onStartLiveWorld }: GuideViewProps) {
  return (
    <div className="mx-auto flex w-full max-w-[680px] flex-col gap-5 pb-safe">
      <section className="border-b border-[#332e5c] pb-4">
        <p className="text-xs font-medium text-[#38d9c0]">WKLY Field Guide · October 26, 1987</p>
        <h1 className="font-display mt-1.5 text-2xl text-[#f5b841]">
          How to Play
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#f6f1e7]">
          You are a radio operator trapped inside WKLY at night. The zombies are real people stuck inside a hypnotic radio loop—you do not fight them with guns, you <span className="font-semibold text-[#4de09d]">calm them by matching their radio frequency</span>.
        </p>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="font-display text-sm text-[#38d9c0]">What Everything On Screen Means</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {LEGEND_ITEMS.map((item) => (
            <div
              key={item.label}
              className="flex items-start gap-2.5 rounded-lg border border-[#332e5c] bg-[#15132b] px-3 py-2.5"
            >
              <span
                className="mt-1 h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#f6f1e7]">{item.label}</div>
                <p className="mt-0.5 text-[11px] leading-snug text-[#9892bd]">{item.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4 border-t border-[#332e5c] pt-4">
        <div>
          <h2 className="text-sm font-semibold text-[#f5b841]">Sonar Mode (Main Game)</h2>
          <ol className="mt-2 flex flex-col gap-1.5 text-xs leading-relaxed text-[#d7d2eb]">
            <li>1. <span className="font-semibold text-[#38d9c0]">Move:</span> Drag the left thumbstick or drag directly on the map. Tap <span className="text-[#a78bfa]">Quiet</span> to sneak softly past angry listeners.</li>
            <li>2. <span className="font-semibold text-[#38d9c0]">Pulse:</span> Tap <span className="text-[#38d9c0]">PING</span> to light up walls, tapes, and listener pitches around you.</li>
            <li>3. <span className="font-semibold text-[#4de09d]">Calm them:</span> Slide the amber MHz dial until the two waves match and TX turns mint green, then tap <span className="text-[#4de09d]">TX</span>. Broadcasting the wrong pitch turns them coral red and costs one heart if they catch you!</li>
            <li>4. <span className="font-semibold text-[#ff5c6c]">Escape:</span> Follow the red arrow orbiting your feet to the pulsing ON AIR box to clear each floor (S1, S2, S3).</li>
          </ol>
        </div>

        <div className="border-t border-[#26224a] pt-4">
          <h2 className="text-sm font-semibold text-[#4de09d]">Live Mode (First-Person Camera)</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#d7d2eb]">
            Live Mode is a <span className="font-semibold text-[#f6f1e7]">2-minute free-roam exploration stream</span> inside the 1987 station—no lives or score pressure.
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-xs leading-relaxed text-[#d7d2eb]">
            <li>• <span className="font-semibold text-[#38d9c0]">Turn camera:</span> Drag your finger directly across the video screen left, right, up, or down to look around.</li>
            <li>• <span className="font-semibold text-[#a78bfa]">Walk:</span> Drag the left thumbstick to glide forward, back, or sideways.</li>
            <li>• <span className="font-semibold text-[#f5b841]">Interact:</span> Tap <span className="text-[#38d9c0]">PING</span> to send a visual sonar ripple through the live hallway. Match the dial to <span className="text-[#a78bfa]">TGT</span> and tap <span className="text-[#4de09d]">TX</span> to calm the broadcast (or trigger wild static if off-pitch!).</li>
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap gap-3 border-t border-[#332e5c] pt-4">
        <button
          type="button"
          onClick={onStartSonar}
          className="min-h-[48px] flex-1 cursor-pointer rounded-md bg-[#38d9c0] px-5 text-xs font-semibold text-[#0c0b1d] active:bg-[#4de09d]"
        >
          Play Sonar Game
        </button>
        <button
          type="button"
          onClick={onStartLiveWorld}
          className="min-h-[48px] flex-1 cursor-pointer rounded-md border border-[#f5b841] bg-[#1e1a3a] px-5 text-xs font-semibold text-[#f5b841] active:bg-[#f5b841] active:text-[#0c0b1d]"
        >
          Open Live Mode
        </button>
      </div>
    </div>
  );
}
