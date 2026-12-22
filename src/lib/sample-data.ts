// Static category & mood metadata for WaveLibrary, plus demo track fixtures used only by unit tests (filter-tracks.test.ts).
// Live public pages render published, rights-confirmed Supabase tracks exclusively.
import type { Category, Track } from "./types";

export const CATEGORY_COVERS = {
  cinematic: "/images/covers/cinematic.jpg",
  ambient: "/images/covers/ambient.jpg",
  "lo-fi": "/images/covers/lo-fi.jpg",
  electronic: "/images/covers/electronic.jpg",
  piano: "/images/covers/piano.jpg",
  classical: "/images/covers/classical.jpg",
  orchestral: "/images/covers/orchestral.jpg",
  "hip-hop": "/images/covers/hip-hop.svg",
  acoustic: "/images/covers/acoustic.jpg",
  corporate: "/images/covers/corporate.svg",
  rock: "/images/covers/rock.svg",
  horror: "/images/covers/horror.jpg",
  "nature-sounds": "/images/covers/nature-sounds.svg",
  meditation: "/images/covers/meditation.jpg",
} as const;

const audio = (n: number) => `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${n}.mp3`;

export const tracks: Track[] = [
  { id: "1", slug: "first-light-over-the-valley", title: "First Light Over the Valley", artist: "Elias North", genre: "Cinematic", categorySlug: "cinematic", description: "A rising cinematic theme that builds from quiet strings to a full, hopeful climax.", tags: ["trailer", "adventure", "inspiring"], mood: "Inspiring", instruments: ["Strings", "Brass", "Percussion"], durationSec: 214, bpm: 90, downloads: 25100, plays: 88400, source: "original", coverUrl: CATEGORY_COVERS.cinematic, audioUrl: audio(1), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-11" },
  { id: "2", slug: "echoes-of-tomorrow", title: "Echoes of Tomorrow", artist: "Model Seven", genre: "Cinematic", categorySlug: "cinematic", description: "A futuristic score blending soft synth pulses with airy strings.", tags: ["sci-fi", "technology", "intro"], mood: "Mysterious", instruments: ["Synth", "Strings"], durationSec: 198, bpm: 84, downloads: 13400, plays: 61200, source: "ai", coverUrl: CATEGORY_COVERS.cinematic, license: "WaveLibrary Free License", addedAt: "2026-12-04" },
  { id: "3", slug: "blue-hour-tide", title: "Blue Hour Tide", artist: "Coastline", genre: "Ambient", categorySlug: "ambient", description: "Gentle waves of pads and sparse piano for calm, reflective moments.", tags: ["relaxing", "background", "ocean"], mood: "Relaxing", instruments: ["Piano", "Pads"], durationSec: 205, bpm: 70, downloads: 30500, plays: 142000, source: "ai", coverUrl: CATEGORY_COVERS.ambient, audioUrl: audio(2), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-03" },
  { id: "4", slug: "drifting-signals", title: "Drifting Signals", artist: "Aria Volt", genre: "Ambient", categorySlug: "ambient", description: "Slow-moving electronic textures for focus and atmosphere.", tags: ["space", "focus", "texture"], mood: "Mysterious", instruments: ["Synth", "Pads"], durationSec: 246, bpm: 65, downloads: 8700, plays: 39500, source: "ai", coverUrl: CATEGORY_COVERS.electronic, license: "WaveLibrary Free License", addedAt: "2026-11-28" },
  { id: "5", slug: "midnight-study-session", title: "Midnight Study Session", artist: "Lumen Beats", genre: "Lo-fi", categorySlug: "lo-fi", description: "Dusty keys and a soft beat for late-night focus.", tags: ["study", "chill", "vlog"], mood: "Relaxing", instruments: ["Keys", "Drums", "Bass"], durationSec: 152, bpm: 78, downloads: 41200, plays: 97300, source: "original", coverUrl: CATEGORY_COVERS["lo-fi"], audioUrl: audio(3), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-08" },
  { id: "6", slug: "rainy-window-tapes", title: "Rainy Window Tapes", artist: "Lumen Beats", genre: "Lo-fi", categorySlug: "lo-fi", description: "Mellow lo-fi with tape warmth and rain-soaked guitar.", tags: ["rain", "cozy", "background"], mood: "Sad", instruments: ["Guitar", "Drums"], durationSec: 138, bpm: 74, downloads: 19800, plays: 120500, source: "ai", coverUrl: CATEGORY_COVERS["lo-fi"], license: "WaveLibrary Free License", addedAt: "2026-12-02" },
  { id: "7", slug: "neon-pulse", title: "Neon Pulse", artist: "Aria Volt", genre: "Electronic", categorySlug: "electronic", description: "A punchy electronic track with bright synth leads for energetic edits.", tags: ["dance", "workout", "tech"], mood: "Energetic", instruments: ["Synth", "Drums"], durationSec: 186, bpm: 124, downloads: 18400, plays: 156800, source: "ai", coverUrl: CATEGORY_COVERS.electronic, audioUrl: audio(4), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-10" },
  { id: "8", slug: "grid-runner", title: "Grid Runner", artist: "Synthetica", genre: "Electronic", categorySlug: "electronic", description: "Retro synthwave with a driving bassline and neon-soaked melody.", tags: ["synthwave", "retro", "gaming"], mood: "Happy", instruments: ["Synth", "Bass"], durationSec: 198, bpm: 110, downloads: 15300, plays: 47900, source: "ai", coverUrl: CATEGORY_COVERS.electronic, license: "WaveLibrary Free License", addedAt: "2026-12-06" },
  { id: "9", slug: "solo-in-the-hall", title: "Solo in the Hall", artist: "Mira Sato", genre: "Piano", categorySlug: "piano", description: "An intimate solo piano piece recorded in a resonant hall.", tags: ["emotional", "solo", "wedding"], mood: "Emotional", instruments: ["Piano"], durationSec: 241, bpm: 66, downloads: 9800, plays: 73100, source: "original", coverUrl: CATEGORY_COVERS.piano, audioUrl: audio(5), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-07" },
  { id: "10", slug: "letters-unsent", title: "Letters Unsent", artist: "Mira Sato", genre: "Piano", categorySlug: "piano", description: "Tender piano and cello for heartfelt storytelling.", tags: ["sad", "memories", "documentary"], mood: "Sad", instruments: ["Piano", "Cello"], durationSec: 183, bpm: 72, downloads: 14600, plays: 52600, source: "original", coverUrl: CATEGORY_COVERS.piano, license: "WaveLibrary Free License", addedAt: "2026-11-30" },
  { id: "11", slug: "candlelight-sonata", title: "Candlelight Sonata", artist: "Clara Vinter", genre: "Classical", categorySlug: "classical", description: "A graceful violin and piano duet in classical style.", tags: ["elegant", "baroque", "period"], mood: "Romantic", instruments: ["Violin", "Piano"], durationSec: 227, bpm: 68, downloads: 7200, plays: 28400, source: "licensed", coverUrl: CATEGORY_COVERS.classical, license: "WaveLibrary Free License", addedAt: "2026-11-26" },
  { id: "12", slug: "rise-of-the-titans", title: "Rise of the Titans", artist: "Elias North", genre: "Orchestral", categorySlug: "orchestral", description: "Massive orchestral hits and choir for heroic moments.", tags: ["battle", "trailer", "heroic"], mood: "Inspiring", instruments: ["Orchestra", "Choir", "Percussion"], durationSec: 232, bpm: 100, downloads: 21900, plays: 110200, source: "original", coverUrl: CATEGORY_COVERS.orchestral, license: "WaveLibrary Free License", addedAt: "2026-12-09" },
  { id: "13", slug: "concrete-sunset", title: "Concrete Sunset", artist: "Kofi Blaze", genre: "Hip-hop", categorySlug: "hip-hop", description: "Boom-bap drums with a warm sampled groove.", tags: ["urban", "street", "beat"], mood: "Energetic", instruments: ["Drums", "Bass", "Samples"], durationSec: 164, bpm: 88, downloads: 17600, plays: 84700, source: "original", coverUrl: CATEGORY_COVERS["hip-hop"], audioUrl: audio(6), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-05" },
  { id: "14", slug: "morning-strings", title: "Morning Strings", artist: "Jonah Reed", genre: "Acoustic", categorySlug: "acoustic", description: "Bright fingerpicked guitar for sunny, feel-good videos.", tags: ["folk", "travel", "positive"], mood: "Happy", instruments: ["Guitar"], durationSec: 167, bpm: 96, downloads: 22700, plays: 66900, source: "original", coverUrl: CATEGORY_COVERS.acoustic, audioUrl: audio(7), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-12-05" },
  { id: "15", slug: "forward-together", title: "Forward Together", artist: "Brightline Studio", genre: "Corporate", categorySlug: "corporate", description: "Clean, motivating corporate track for presentations and ads.", tags: ["business", "presentation", "motivational"], mood: "Inspiring", instruments: ["Piano", "Guitar", "Drums"], durationSec: 145, bpm: 115, downloads: 26300, plays: 58300, source: "ai", coverUrl: CATEGORY_COVERS.corporate, license: "WaveLibrary Free License", addedAt: "2026-12-01" },
  { id: "16", slug: "overdrive-highway", title: "Overdrive Highway", artist: "The Low Fuses", genre: "Rock", categorySlug: "rock", description: "Gritty guitars and pounding drums for high-energy action.", tags: ["sports", "action", "road-trip"], mood: "Energetic", instruments: ["Electric Guitar", "Drums", "Bass"], durationSec: 176, bpm: 140, downloads: 12100, plays: 91500, source: "licensed", coverUrl: CATEGORY_COVERS.rock, audioUrl: audio(8), demoAudio: true, license: "WaveLibrary Free License", addedAt: "2026-11-27" },
  { id: "17", slug: "whispers-in-the-attic", title: "Whispers in the Attic", artist: "Hollow Pines", genre: "Horror", categorySlug: "horror", description: "Creeping strings and unsettling textures for suspense.", tags: ["scary", "suspense", "halloween"], mood: "Dark", instruments: ["Strings", "Sound Design"], durationSec: 198, bpm: 60, downloads: 9300, plays: 44100, source: "ai", coverUrl: CATEGORY_COVERS.horror, license: "WaveLibrary Free License", addedAt: "2026-11-29" },
  { id: "18", slug: "rainforest-morning", title: "Rainforest Morning", artist: "Field Notes", genre: "Nature Sounds", categorySlug: "nature-sounds", description: "Birdsong and a distant waterfall recorded at dawn.", tags: ["birds", "water", "relax"], mood: "Relaxing", instruments: ["Field Recording"], durationSec: 300, bpm: 0, downloads: 16800, plays: 131700, source: "licensed", coverUrl: CATEGORY_COVERS["nature-sounds"], license: "WaveLibrary Free License", addedAt: "2026-11-25" },
  { id: "19", slug: "still-water-breath", title: "Still Water Breath", artist: "Inner Bloom", genre: "Meditation", categorySlug: "meditation", description: "Slow drones and singing bowls for meditation and sleep.", tags: ["yoga", "sleep", "mindfulness"], mood: "Relaxing", instruments: ["Singing Bowls", "Pads"], durationSec: 360, bpm: 50, downloads: 23400, plays: 79800, source: "ai", coverUrl: CATEGORY_COVERS.meditation, license: "WaveLibrary Free License", addedAt: "2026-12-11" },
];

const count = (slug: string) => tracks.filter((t) => t.categorySlug === slug).length;

export const categories: Category[] = [
  { slug: "cinematic", name: "Cinematic", description: "Sweeping scores for trailers and film", trackCount: count("cinematic"), coverUrl: CATEGORY_COVERS.cinematic },
  { slug: "ambient", name: "Ambient", description: "Atmospheres and evolving textures", trackCount: count("ambient"), coverUrl: CATEGORY_COVERS.ambient },
  { slug: "lo-fi", name: "Lo-fi", description: "Laid-back beats to study and focus", trackCount: count("lo-fi"), coverUrl: CATEGORY_COVERS["lo-fi"] },
  { slug: "electronic", name: "Electronic", description: "Pulsing synths and driving rhythms", trackCount: count("electronic"), coverUrl: CATEGORY_COVERS.electronic },
  { slug: "piano", name: "Piano", description: "Intimate solo and layered piano", trackCount: count("piano"), coverUrl: CATEGORY_COVERS.piano },
  { slug: "classical", name: "Classical", description: "Timeless chamber and solo works", trackCount: count("classical"), coverUrl: CATEGORY_COVERS.classical },
  { slug: "orchestral", name: "Orchestral", description: "Full orchestra power and emotion", trackCount: count("orchestral"), coverUrl: CATEGORY_COVERS.orchestral },
  { slug: "hip-hop", name: "Hip-hop", description: "Boom-bap, trap and chill beats", trackCount: count("hip-hop"), coverUrl: CATEGORY_COVERS["hip-hop"] },
  { slug: "acoustic", name: "Acoustic", description: "Warm, organic, unplugged sounds", trackCount: count("acoustic"), coverUrl: CATEGORY_COVERS.acoustic },
  { slug: "corporate", name: "Corporate", description: "Upbeat, clean music for brands", trackCount: count("corporate"), coverUrl: CATEGORY_COVERS.corporate },
  { slug: "rock", name: "Rock", description: "Guitars, grit and big drums", trackCount: count("rock"), coverUrl: CATEGORY_COVERS.rock },
  { slug: "horror", name: "Horror", description: "Dark tension and suspense", trackCount: count("horror"), coverUrl: CATEGORY_COVERS.horror },
  { slug: "nature-sounds", name: "Nature Sounds", description: "Forests, rain, rivers and wildlife", trackCount: count("nature-sounds"), coverUrl: CATEGORY_COVERS["nature-sounds"] },
  { slug: "meditation", name: "Meditation", description: "Slow, healing calm for mindfulness", trackCount: count("meditation"), coverUrl: CATEGORY_COVERS.meditation },
];

export const moods = ["Happy", "Sad", "Dark", "Relaxing", "Energetic", "Romantic", "Inspiring", "Mysterious", "Emotional"] as const;
