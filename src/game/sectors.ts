import type { SectorDef } from './types';

export const COVER_IMAGE_URL = '/src/assets/images/dead_air_87_cover_1798640237662.jpg';
export const TOWER_IMAGE_URL = '/src/assets/images/dead_air_87_tower_1798640240020.jpg';

export const OPENING_SCRIPT = [
  {
    cue: '00:00 · Cold Open',
    speaker: 'Tape Narration',
    text: 'October 26, 1987. 03:17 AM. Station WKLY went off the dial during the midnight weather report. The tower kept transmitting anyway.',
  },
  {
    cue: '00:12 · Signal Anomaly',
    speaker: 'Chief Engineer (Ret.)',
    text: 'It is not dead air. It is a carrier wave tuned right inside the inner ear. Everyone in the hallways stopped answering their names and started repeating the broadcast.',
  },
  {
    cue: '00:26 · Operator Brief',
    speaker: 'Night Relief Desk',
    text: 'Your eyes cannot read the dark down here. Ping the walls, listen for their pitch, and match the dial before you press Transmit. They are not monsters—they are stuck on a loop.',
  },
];

// Legend for sector grid strings (24 x 14):
// '#' = Concrete Wall (blocks movement, echoes sharply)
// '=' = Acoustic Glass (blocks movement, weakly visible)
// '.' = Floor
export const SECTORS: SectorDef[] = [
  {
    id: 'studio-b',
    index: 1,
    name: 'Studio B Lobby',
    subtitle: 'Ground Floor · Two looping listeners',
    frequencyHint: 92.4,
    grid: [
      '########################',
      '#........#.............#',
      '#..###...#..###...###..#',
      '#..#.....=..#.......#..#',
      '#..#..#..#..#..###..#..#',
      '#.....#........#.......#',
      '####..#..#####.#..######',
      '#.....=..#...#.#.......#',
      '#..#.....#...=....#.#..#',
      '#..####..#...#.#..#.#..#',
      '#..............#.......#',
      '#..###..####...###..#..#',
      '#...................#..#',
      '########################',
    ],
    playerSpawn: { x: 2.5, y: 10.5 },
    transmitterPos: { x: 21.5, y: 1.5 },
    listeners: [
      {
        id: 'l-maya',
        name: 'Maya Chen',
        role: 'Overnight News Reader',
        frequency: 92.4,
        pattern: 'sine',
        spawn: { x: 7.5, y: 5.5 },
        patrol: [
          { x: 7.5, y: 5.5 },
          { x: 11.5, y: 5.5 },
          { x: 11.5, y: 10.5 },
          { x: 7.5, y: 10.5 },
        ],
        loopPhrase: '...clear skies turning to... clear skies...',
        whisper: '"Thank you. For a second, the weather stopped repeating. Keep walking east—Arthur is by the console."',
      },
      {
        id: 'l-arthur',
        name: 'Arthur Cole',
        role: 'Lobby Security Guard',
        frequency: 99.6,
        pattern: 'pulse',
        spawn: { x: 18.5, y: 5.5 },
        patrol: [
          { x: 16.5, y: 5.5 },
          { x: 21.5, y: 5.5 },
          { x: 21.5, y: 10.5 },
          { x: 17.5, y: 10.5 },
        ],
        loopPhrase: '...check the latch at three... check the latch...',
        whisper: '"I can hear the door buzzer again instead of the tone. The relay switch is upstairs. Go."',
      },
    ],
    logs: [
      {
        id: 'log-01',
        code: 'TAPE-01A',
        title: 'Midnight Sign-Off',
        timestamp: '03:17 AM · Studio B',
        location: { x: 5.5, y: 3.5 },
        speaker: 'Maya Chen',
        transcript:
          'We tried to kill the main breaker when the test tone locked in at ninety-two point four. The bulbs went out, the room went black, and the microphone stayed live. If anyone finds this cassette, do not shout at us. We only wake up when someone matches our pitch.',
      },
      {
        id: 'log-02',
        code: 'TAPE-01B',
        title: 'Guard Desk Memo',
        timestamp: '03:42 AM · East Desk',
        location: { x: 13.5, y: 8.5 },
        speaker: 'Arthur Cole',
        transcript:
          'The lobby lights blew out at once. Funny thing—the station tuner girl is blind and she is the only one who did not freeze when the green oscilloscope flashed. She kept counting footsteps off the tile walls.',
      },
    ],
    genieTargetFreq: 92.4,
    geniePrompt:
      'Continuous first-person POV gliding smoothly forward down a darkened colorful 1987 analog radio station lobby corridor at night. Deep indigo shadows are broken by warm amber desk lamps, glowing red ON AIR studio signs, and a chunky handheld teal-and-amber frequency tuner held in the foreground. Circular electric-teal echolocation rings pulse outward from the radio, illuminating wood-paneled walls, aqua-lit studio glass, teal linoleum tiles, and a silhouetted person wearing oversized orange headphones. Physical contact Foley only: soft sneakers on linoleum, plastic switch clicks, gentle glass taps. No music, no soundtrack, no narration.',
    geniePingPrompt:
      'A brilliant expanding electric-teal echolocation wave pulses down the 1987 radio hallway, flashing warm amber rim light across wood trim, red ON AIR signage, and glass booths with crisp echoing metallic taps.',
    genieCalmPrompt:
      'The handheld radio emits a soft glowing mint-and-amber wave ring. The silhouetted person wearing orange headphones relaxes peacefully and steps aside into the indigo glow, clearing the hallway.',
    genieProvokePrompt:
      'The handheld radio sparks with a jagged coral-red static flash. The silhouetted listener turns abruptly toward the camera with a sharp sneaker scuff and harsh switch snap.',
  },
  {
    id: 'tape-archive',
    index: 2,
    name: 'Tape Archive',
    subtitle: 'Sub-Level · Three looping listeners',
    frequencyHint: 96.8,
    grid: [
      '########################',
      '#........#...#.........#',
      '#..####..#...#..####...#',
      '#..#..#..=...#..#..#...#',
      '#..#..#..#...=..#..#...#',
      '#.....#..#......#......#',
      '####..#..####...####..##',
      '#........#...#.........#',
      '#..####..=...#..###.#..#',
      '#..#.....#...#..#...#..#',
      '#..#..#..#...#..#.#.#..#',
      '#.....#......#....#....#',
      '#..#..####...###..#.#..#',
      '########################',
    ],
    playerSpawn: { x: 2.5, y: 5.5 },
    transmitterPos: { x: 22.5, y: 12.5 },
    listeners: [
      {
        id: 'l-nina',
        name: 'Nina Ortiz',
        role: 'Tape Archivist',
        frequency: 96.8,
        pattern: 'sine',
        spawn: { x: 5.5, y: 7.5 },
        patrol: [
          { x: 2.5, y: 7.5 },
          { x: 7.5, y: 7.5 },
          { x: 7.5, y: 11.5 },
          { x: 5.5, y: 7.5 },
        ],
        loopPhrase: '...shelf four reel twelve... shelf four...',
        whisper: '"The magnetic dust smells like rain when the static clears. Do not play reel twelve out loud."',
      },
      {
        id: 'l-devon',
        name: 'Devon Brooks',
        role: 'Foley Technician',
        frequency: 102.2,
        pattern: 'jagged',
        spawn: { x: 13.5, y: 5.5 },
        patrol: [
          { x: 13.5, y: 1.5 },
          { x: 13.5, y: 5.5 },
          { x: 15.5, y: 11.5 },
          { x: 13.5, y: 5.5 },
        ],
        loopPhrase: '...slate take six... slate take six...',
        whisper: '"I kept stomping to check the acoustics. Your footsteps are quieter than mine. Head south to the vault door."',
      },
      {
        id: 'l-harold',
        name: 'Harold Price',
        role: 'Night Janitor',
        frequency: 89.6,
        pattern: 'pulse',
        spawn: { x: 20.5, y: 5.5 },
        patrol: [
          { x: 17.5, y: 1.5 },
          { x: 21.5, y: 1.5 },
          { x: 21.5, y: 7.5 },
          { x: 17.5, y: 7.5 },
        ],
        loopPhrase: '...mop the corridor... mop the corridor...',
        whisper: '"Somebody locked the roof ladder from inside the booth. Thank you for turning the dial down."',
      },
    ],
    logs: [
      {
        id: 'log-03',
        code: 'TAPE-02A',
        title: 'Reel Twelve Warning',
        timestamp: '04:05 AM · Archive Vault',
        location: { x: 10.5, y: 1.5 },
        speaker: 'Nina Ortiz',
        transcript:
          'This sub-level holds twenty years of dead-air calibration reels. Around midnight someone spliced a feedback loop between the basement playback deck and the rooftop transmitter. Every time the reel spins past the splice, the pitch rises.',
      },
      {
        id: 'log-04',
        code: 'TAPE-02B',
        title: 'Foley Room Note',
        timestamp: '04:19 AM · Booth 3',
        location: { x: 19.5, y: 10.5 },
        speaker: 'Devon Brooks',
        transcript:
          'Hold Shift—I mean, walk on the heels of your shoes. When people sprint past the metal shelving racks, the clatter triggers the loop harder and draws everyone toward the sound.',
      },
    ],
    genieTargetFreq: 96.8,
    geniePrompt:
      'Continuous first-person POV moving smoothly through a moody colorful 1987 magnetic tape archive basement at night. Rows of steel shelves hold retro orange, teal, and lavender reel-to-reel tape boxes lit by warm amber emergency bulbs against deep midnight blue shadows. The player carries a glowing amber-and-teal portable radio dial in the lower foreground pulsing crisp electric-teal sonar ripples down the aisle. Physical Foley only: light footsteps on concrete, faint aluminum rack clicks, dry tape reel ticks. No music, no soundtrack, no narration.',
    geniePingPrompt:
      'A crisp electric-teal radar ripple sweeps down the tape archive aisle, brightly edging tall metal shelving racks, colorful reel canisters, and amber ceiling sconces with echoing room taps.',
    genieCalmPrompt:
      'A serene mint-and-lavender ripple drifts from the handheld radio along the shelves. A figure holding coiled audio cable lowers their head peacefully and steps back out of the aisle.',
    genieProvokePrompt:
      'A jagged coral-red static burst flares from the radio across the metal racks, rattling the tape reels as a silhouette turns sharply toward the camera.',
  },
  {
    id: 'transmission-tower',
    index: 3,
    name: 'Transmission Tower',
    subtitle: 'Roof Deck · Three looping listeners',
    frequencyHint: 105.4,
    grid: [
      '########################',
      '#....#............#....#',
      '#.##.#..###..###..#.##.#',
      '#....=..#......#..=....#',
      '####.#..#..##..#..#.####',
      '#....#.....##.....#....#',
      '#..###..########..###..#',
      '#.......#......#.......#',
      '#..###..=..##..=..###..#',
      '#..#.#..#..##..#..#.#..#',
      '#..#.#..#......#..#.#..#',
      '#..#....####.####...#..#',
      '#......................#',
      '########################',
    ],
    playerSpawn: { x: 11.5, y: 12.5 },
    transmitterPos: { x: 11.5, y: 1.5 },
    listeners: [
      {
        id: 'l-clara',
        name: 'Clara Vance',
        role: 'Morning Producer',
        frequency: 105.4,
        pattern: 'sine',
        spawn: { x: 5.5, y: 10.5 },
        patrol: [
          { x: 1.5, y: 12.5 },
          { x: 1.5, y: 7.5 },
          { x: 6.5, y: 7.5 },
          { x: 5.5, y: 10.5 },
        ],
        loopPhrase: '...stand by for the cue... stand by...',
        whisper: '"You made it to the roof. Cut the main master array north of the catwalk before dawn."',
      },
      {
        id: 'l-eli',
        name: 'Eli Navarro',
        role: 'Broadcast Engineer',
        frequency: 94.2,
        pattern: 'pulse',
        spawn: { x: 17.5, y: 10.5 },
        patrol: [
          { x: 22.5, y: 12.5 },
          { x: 22.5, y: 7.5 },
          { x: 17.5, y: 7.5 },
          { x: 17.5, y: 10.5 },
        ],
        loopPhrase: '...carrier phase drifting... carrier phase...',
        whisper: '"My hands stopped shaking once you matched the pitch. Flip the switch for all of us."',
      },
      {
        id: 'l-director',
        name: 'Station Director',
        role: 'Program Host',
        frequency: 100.8,
        pattern: 'jagged',
        spawn: { x: 11.5, y: 3.5 },
        patrol: [
          { x: 7.5, y: 1.5 },
          { x: 15.5, y: 1.5 },
          { x: 15.5, y: 5.5 },
          { x: 7.5, y: 5.5 },
        ],
        loopPhrase: '...good evening listeners... we are still on air...',
        whisper: '"We only wanted nobody to ever feel alone at three in the morning. Shut it down. Let it be quiet."',
      },
    ],
    logs: [
      {
        id: 'log-05',
        code: 'TAPE-03A',
        title: 'Roof Array Final Log',
        timestamp: '04:51 AM · Tower Catwalk',
        location: { x: 11.5, y: 7.5 },
        speaker: 'Station Director',
        transcript:
          'I left the carrier unlocked because silence scared me more than static. Now the whole block walks inside the booth waiting for a voice that never pauses. If you reach the northern TX console, pull the feed.',
      },
    ],
    genieTargetFreq: 105.4,
    geniePrompt:
      'Continuous first-person POV gliding carefully along a colorful 1987 rooftop radio transmission tower catwalk beneath a starry midnight indigo sky and glowing city skyline. Steel girders catch warm amber lights, coral-red beacon flashes, and drifting lavender twilight mist. In the lower foreground, a handheld teal-and-amber radio sends out bright expanding sonar waves across wet steel grating toward the main beacon ahead. Physical Foley only: light boots on grated steel, gentle wind across cables, crisp switch clicks. No music, no soundtrack, no narration.',
    geniePingPrompt:
      'A brilliant electric-teal and amber sonar wave ripples outward over the rooftop catwalk, brightly lighting the steel antenna lattice, red warning beacons, and distant twilight skyline.',
    genieCalmPrompt:
      'A calm mint harmonic ripple floats across the catwalk. Figures near the tower railings soften and turn quietly toward the glowing city lights below.',
    genieProvokePrompt:
      'A jagged coral-red static flash bursts from the radio across the steel frame, rattling the metal grating as a shadowed silhouette steps abruptly closer.',
  },
];
