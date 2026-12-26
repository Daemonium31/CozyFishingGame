/**
 * Which stations exist and where they sit on the dial. Each city has its own dial, so one frequency can be two stations.
 * Names, frequencies and formats are real, from Wikipedia (read on 27 December 2026). `live` is the station's number in the
 * Radio Browser directory, for playing its real stream. The songs and styles are made up: the game plays those when live is off.
 */
export const CITIES = ['Jakarta', 'Yogyakarta'] as const;
export const REGIONS = [...CITIES, 'New York', 'Tokyo', 'Oslo', 'Manila', 'Glasgow'] as const;
/** What the regions were called in older saves. */
export const RENAMED: Record<string, Region> = { Indonesia: 'Jakarta', America: 'New York', Japan: 'Tokyo', Norway: 'Oslo', Philippines: 'Manila', Scotland: 'Glasgow' };
export type Region = (typeof REGIONS)[number];
export interface Dial { on: boolean; region: Region; fm: number; volume: number; /** Play the real broadcast when there is one. */ live: boolean }
/** Lowest and highest frequency. Japan uses a lower part of the air than the others. */
export const band = (region: Region): [number, number] => (region === 'Tokyo' ? [76, 95] : [87.5, 108]);

export type Voice = 'pluck' | 'bell' | 'gong' | 'keys' | 'flute' | 'pipes' | 'synth' | 'guitar' | 'twang';
export interface Style {
  /** Beats per minute, and how late the off-beats fall (0 straight, 0.3 swung). */ bpm: number; swing?: number;
  /** Frequency of the home note. */ root: number;
  /** The scale, in semitones above the home note. */ scale: number[];
  /** One chord for each bar, as a step of the scale. */ chords: number[];
  lead: Voice; comp: Voice; /** When the chords sound, in sixteenths of a bar. */ strum: number[];
  bass: number[]; kick?: number[]; snare?: number[]; hat?: number[];
  /** How busy the melody is, 0 to 1. */ busy: number; /** A held note underneath. */ drone?: boolean; pad?: boolean;
}
export interface Station { region: Region; fm: number; name: string; kind: string; songs: string[]; style: Style; live?: string }

const MAJOR = [0, 2, 4, 5, 7, 9, 11], MINOR = [0, 2, 3, 5, 7, 8, 10], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10], PELOG = [0, 1, 3, 6, 7, 8, 10];
const EIGHTHS = [0, 2, 4, 6, 8, 10, 12, 14];

/** Sounds the stations share. */
const POP: Style = { bpm: 118, root: 247, scale: MAJOR, chords: [0, 4, 5, 3], lead: 'synth', comp: 'keys', strum: [0, 3, 6, 10, 12], bass: [0, 3, 6, 8, 11, 14], kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], busy: 0.65, pad: true };
const MELLOW: Style = { bpm: 84, root: 220, scale: MAJOR, chords: [0, 5, 3, 4], lead: 'flute', comp: 'guitar', strum: [0, 3, 6, 8, 11, 14], bass: [0, 7, 8], kick: [0, 7, 8], snare: [4, 12], hat: EIGHTHS, busy: 0.45, pad: true };
const DANGDUT: Style = { bpm: 112, root: 233, scale: MINOR, chords: [0, 0, 3, 4], lead: 'flute', comp: 'guitar', strum: [2, 6, 10, 14], bass: [0, 6, 8, 14], kick: [0, 3, 8, 11], snare: [6, 14], hat: EIGHTHS, busy: 0.65 };
const CAMPURSARI: Style = { bpm: 76, root: 196, scale: PELOG, chords: [0, 0, 4, 0], lead: 'bell', comp: 'bell', strum: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 8], kick: [6, 14], busy: 0.7 };
const ROCK: Style = { bpm: 126, root: 196, scale: MIXO, chords: [0, 6, 3, 0], lead: 'twang', comp: 'guitar', strum: EIGHTHS, bass: EIGHTHS, kick: [0, 8, 10], snare: [4, 12], hat: EIGHTHS, busy: 0.6 };

const JAZZ: Style = { bpm: 92, swing: 0.3, root: 233, scale: DORIAN, chords: [1, 4, 0, 5], lead: 'keys', comp: 'keys', strum: [0, 6, 11], bass: [0, 4, 8, 12], hat: [0, 4, 6, 8, 12, 14], busy: 0.5 };
const LOFI: Style = { bpm: 88, swing: 0.22, root: 208, scale: DORIAN, chords: [0, 3, 6, 4], lead: 'keys', comp: 'keys', strum: [0, 7], bass: [0, 7, 10], kick: [0, 7, 10], snare: [4, 12], hat: EIGHTHS, busy: 0.35, pad: true };
const CLASSICAL: Style = { bpm: 72, root: 196, scale: MAJOR, chords: [0, 3, 4, 0], lead: 'flute', comp: 'pluck', strum: [0, 2, 4, 6, 8, 10, 12, 14], bass: [0, 8], busy: 0.55 };
const LATIN: Style = { bpm: 104, root: 220, scale: MINOR, chords: [0, 3, 4, 0], lead: 'guitar', comp: 'guitar', strum: [0, 3, 6, 8, 11, 14], bass: [0, 6, 12], kick: [0, 8], hat: EIGHTHS, busy: 0.7 };
const PIPES: Style = { bpm: 96, root: 233, scale: MIXO, chords: [0, 3, 0, 6], lead: 'pipes', comp: 'guitar', strum: [0, 6, 8, 14], bass: [0, 8], busy: 0.8, drone: true };

export const STATIONS: Station[] = [
  { region: 'Jakarta', fm: 88, name: 'Mustang FM', kind: 'Top 40', songs: ['Macet Lagi', 'Lampu Merah Kuning', 'Jumat Jam Lima'], style: { ...POP, bpm: 132, root: 233 }, live: 'ccc4ab84-4c72-46df-a123-56d1a1b5b572' },
  { region: 'Jakarta', fm: 95.1, name: 'Kis FM', kind: 'Hits for grown-ups', songs: ['Kopi Terakhir', 'Lantai Dua Puluh', 'Kereta Malam'], style: { ...MELLOW, bpm: 96, root: 233 } },
  { region: 'Jakarta', fm: 97.1, name: 'RDI FM', kind: 'Dangdut', songs: ['Bakso Jam Dua', 'Angkot Biru', 'Goyang Tipis'], style: { ...DANGDUT, bpm: 112, root: 233 } },
  { region: 'Jakarta', fm: 98.7, name: 'Gen FM', kind: 'Indonesian pop', songs: ['Pesan Belum Dibaca', 'Hujan di Halte', 'Senyum Kasir'], style: { ...POP, bpm: 104, root: 220 }, live: 'eb1d559c-dd70-4688-a6a2-48b2fd45f64d' },
  { region: 'Jakarta', fm: 99.1, name: 'Delta FM', kind: 'Easy evening hits', songs: ['Hujan di Teras', 'Pulang Pelan-Pelan', 'Jendela Taksi'], style: { ...MELLOW, bpm: 84, root: 220 }, live: '3c71fe54-9bd4-43dc-85d2-cff2d2269a5e' },
  { region: 'Jakarta', fm: 99.9, name: 'Z Radio', kind: 'Top 40', songs: ['Zigzag', 'Naik Eskalator', 'Baterai Satu Persen'], style: { ...POP, bpm: 124, root: 262 }, live: '42530e90-3821-4cae-8eaf-710ee017de64' },
  { region: 'Jakarta', fm: 101, name: 'Jak FM', kind: 'City hits', songs: ['Sore di Sudirman', 'Payung Pinjaman', 'Es Teh Manis'], style: { ...MELLOW, bpm: 108, root: 247 }, live: '77e8af14-cb58-4bb2-95f2-d4bdcaf6af4b' },
  { region: 'Jakarta', fm: 102.2, name: 'Prambors FM', kind: 'Top 40, young and loud', songs: ['Bolos Sebentar', 'Sepatu Baru', 'Nada Dering'], style: { ...POP, bpm: 128, root: 247 }, live: '183223f7-bd0e-4789-aa92-8945b6921e87' },
  { region: 'Jakarta', fm: 105.8, name: 'Most Radio', kind: 'Classic hits, rock and R&B', songs: ['Kaset Kusut', 'Jaket Bapak', 'Gitar Pinjam'], style: { ...ROCK, bpm: 118, root: 196 } },
  { region: 'Yogyakarta', fm: 89.1, name: 'Radio Bantul', kind: 'Campursari', songs: ['Gudeg Yu Siti', 'Sepeda Onthel', 'Angin Parangtritis'], style: { ...CAMPURSARI, bpm: 80, root: 208 } },
  { region: 'Yogyakarta', fm: 95.4, name: 'Yasika FM', kind: 'Hits for grown-ups', songs: ['Lesehan Berdua', 'Tugu Jam Tujuh', 'Becak Pelan'], style: { ...MELLOW, bpm: 92, root: 208 }, live: '6f9632df-88fe-414e-a8cd-12b78609bbd7' },
  { region: 'Yogyakarta', fm: 95.8, name: 'Prambors FM Yogyakarta', kind: 'Top 40', songs: ['Anak Kos', 'Burjo Tengah Malam', 'Skripsi Bab Satu'], style: { ...POP, bpm: 126, root: 262 } },
  { region: 'Yogyakarta', fm: 98.6, name: 'GCD FM', kind: 'Hits from Gunungkidul', songs: ['Belalang Goreng', 'Jalan Wonosari', 'Pantai Sepi'], style: { ...MELLOW, bpm: 98, root: 220 }, live: 'f75ef254-ed34-4f1b-b3ae-2273ec596e4b' },
  { region: 'Yogyakarta', fm: 99.9, name: 'Swadesi Adhiloka FM', kind: 'Javanese culture and campursari', songs: ['Embun di Sawah', 'Langkah Kancil', 'Bulan Kembar'], style: { ...CAMPURSARI, bpm: 66, root: 185 } },
  { region: 'Yogyakarta', fm: 101.7, name: 'Swaragama FM', kind: 'Top 40 from the campus', songs: ['Telat Kuliah', 'Bundaran Pagi', 'Pinjam Catatan'], style: { ...POP, bpm: 114, root: 233 } },
  { region: 'Yogyakarta', fm: 102.5, name: 'RRI Pro 2 Yogyakarta', kind: 'Top 40 from public radio', songs: ['Halo Jogja', 'Sinyal Penuh', 'Kos Lantai Tiga'], style: { ...POP, bpm: 120, root: 220 }, live: 'e2a759be-eb65-4303-80f0-114a956098ba' },
  { region: 'Yogyakarta', fm: 103.7, name: 'Delta FM Yogyakarta', kind: 'Easy hits', songs: ['Senja Malioboro', 'Kopi Joss', 'Surat dari Kaliurang'], style: { ...MELLOW, bpm: 86, root: 196 } },
  { region: 'Yogyakarta', fm: 105.3, name: 'VOKS Radio Jogja', kind: 'Hits for grown-ups', songs: ['Minyak Hangat', 'Pagar Biru', 'Sore di Godean'], style: { ...MELLOW, bpm: 102, root: 233 }, live: '81024caf-d1b8-4f71-a064-159902d68c7a' },
  { region: 'Yogyakarta', fm: 106.1, name: 'Geronimo FM', kind: 'Dangdut and Top 40', songs: ['Goyang Angkringan', 'Sego Kucing', 'Klakson Andong'], style: { ...DANGDUT, bpm: 120, root: 220 }, live: 'e733140d-01f9-4798-b66f-34dab367e0f8' },
  { region: 'New York', fm: 88.3, name: 'WBGO', kind: 'Jazz', songs: ['Two Sugars', 'Last Train, No Hurry', 'Neon Rain'], style: { ...JAZZ, bpm: 92, root: 233 }, live: '3487079b-91b1-4fb8-b315-c4150e705b7a' },
  { region: 'New York', fm: 89.9, name: 'WKCR', kind: 'Jazz and more, from Columbia University', songs: ['Stairwell Sax', 'Library Fines', 'Uptown Local'], style: { ...JAZZ, bpm: 128, root: 208 }, live: '1eb16f11-4aa1-4ca3-a376-137a2afe0c42' },
  { region: 'New York', fm: 90.7, name: 'WFUV', kind: 'Singer-songwriters and indie', songs: ['Gravel and Gold', 'Fire Escape Garden', 'Pie at Mile Nine'], style: { ...ROCK, bpm: 104, root: 220 }, live: 'dedd26db-3215-4de4-8941-64d473ebaa5e' },
  { region: 'New York', fm: 97.1, name: 'Hot 97', kind: 'Hip-hop and R&B', songs: ['Corner Store', 'Hydrant Summer', 'Token Booth'], style: { ...LOFI, bpm: 90, root: 196 }, live: 'a6381986-1c6e-400f-a57e-0bce3ccc1214' },
  { region: 'New York', fm: 100.3, name: 'Z100', kind: 'Top 40', songs: ['Rooftop Season', 'Cab Light On', 'Extra Cheese'], style: { ...POP, bpm: 122, root: 247 }, live: '35d36481-14cc-4c6d-a7b1-bf0e607be1f1' },
  { region: 'New York', fm: 105.9, name: 'WQXR', kind: 'Classical', songs: ['Morning in the Park', 'Waltz for a Pigeon', 'Snow on the Bridge'], style: { ...CLASSICAL, bpm: 72, root: 196 }, live: 'a2bd7f10-4831-416a-939c-729be46ec76a' },
  { region: 'Tokyo', fm: 80, name: 'Tokyo FM', kind: 'J-pop and talk', songs: ['Expressway Blue', 'Vending Machine Moon', 'Friday Umbrella'], style: { ...POP, bpm: 108, root: 247 } },
  { region: 'Tokyo', fm: 81.3, name: 'J-Wave', kind: 'City music', songs: ['Platform Nine', 'Melon Soda', 'Skytree Weather'], style: { ...MELLOW, bpm: 106, root: 233 } },
  { region: 'Tokyo', fm: 82.5, name: 'NHK-FM', kind: 'Classical and folk', songs: ['Moss After Rain', 'Paper Lantern', 'Seven Stones'], style: { ...CLASSICAL, bpm: 60, root: 220 } },
  { region: 'Tokyo', fm: 83.4, name: 'FM Setagaya', kind: 'Neighbourhood radio', songs: ['Level Crossing', 'Coin Laundry', 'Tamagawa Breeze'], style: { ...LOFI, bpm: 78, root: 220 }, live: '1e054608-8472-4535-a9b5-f36c6282b958' },
  { region: 'Tokyo', fm: 89.7, name: 'InterFM', kind: 'Rock and world music', songs: ['Level One Noodles', 'Last Train Home', 'Neon Kanji'], style: { ...ROCK, bpm: 122, root: 208 } },
  { region: 'Oslo', fm: 99.3, name: 'Radio Nova', kind: 'Student radio', songs: ['Wool Socks', 'Seventh Waffle', 'Exam in Fog'], style: { ...ROCK, bpm: 116, root: 196 }, live: 'c1368af2-ceb8-11e9-8502-52543be04c81' },
  { region: 'Oslo', fm: 101.1, name: 'Radio Riks', kind: 'Easy favourites', songs: ['Blue Hour', 'Kettle On', 'Ferry to Nesodden'], style: { ...MELLOW, bpm: 88, root: 196 } },
  { region: 'Oslo', fm: 104.8, name: 'The Beat', kind: 'Hip-hop and R&B', songs: ['Tram Twelve', 'Snowed In (Happily)', 'Harbour Lights'], style: { ...LOFI, bpm: 92, root: 208 }, live: '9db8f4b3-4053-4a44-b0e9-fd96cc45c13a' },
  { region: 'Oslo', fm: 105.8, name: 'Radio Latin-Amerika', kind: 'Latin', songs: ['Sol i Januar', 'Baile på Isen', 'Varm Vind'], style: { ...LATIN, bpm: 104, root: 220 } },
  { region: 'Oslo', fm: 106.8, name: 'Radio Metro', kind: 'Hits', songs: ['Green, Then Gone', 'Lars Lost a Boot', 'Night Bus'], style: { ...POP, bpm: 118, root: 233 } },
  { region: 'Manila', fm: 89.9, name: 'Magic 89.9', kind: 'Top 40 and Filipino pop', songs: ['Halo-Halo Heart', 'Para Po!', 'Island Traffic'], style: { ...POP, bpm: 122, root: 247 }, live: 'a1ff8715-1c2d-4862-9f0a-ff2c5bd03993' },
  { region: 'Manila', fm: 90.7, name: 'Love Radio', kind: 'Filipino favourites', songs: ['Isang Kanta Lang', 'Merienda Tayo', 'Tricycle Ride'], style: { ...MELLOW, bpm: 100, root: 220 }, live: 'd8259066-a7b8-443f-a219-b1aa1c3c93f5' },
  { region: 'Manila', fm: 92.3, name: '92.3 FMR', kind: 'Filipino hits', songs: ['Ulan sa EDSA', 'Taho sa Umaga', 'Payong Pula'], style: { ...POP, bpm: 112, root: 233 }, live: 'fff43f76-b085-469a-8982-cd18a69fe1b5' },
  { region: 'Manila', fm: 93.1, name: 'Monster RX 93.1', kind: 'Top 40', songs: ['Bawal Umidlip', 'Late Again', 'Mall Hours'], style: { ...POP, bpm: 126, root: 262 } },
  { region: 'Manila', fm: 94.7, name: 'Mellow 94.7', kind: 'Soft hits', songs: ['Bintana Mo', 'Low Tide', 'Slow Escalator'], style: { ...MELLOW, bpm: 82, root: 196 }, live: '76645586-387e-49e0-a291-549fea7ace5a' },
  { region: 'Manila', fm: 96.3, name: 'Easy Rock', kind: 'Soft hits', songs: ['Sa Ilalim ng Bituin', 'Boat Coming In', 'Sunday Rice'], style: { ...MELLOW, bpm: 78, root: 208 }, live: '349828f2-1822-487f-8b40-ec1b860ec687' },
  { region: 'Manila', fm: 102.7, name: 'Star FM', kind: 'Filipino favourites', songs: ['Jeepney Star', 'Kanto Karaoke', 'Bilog ang Buwan'], style: { ...POP, bpm: 116, root: 220 }, live: '2d10bb8c-aa98-48a3-824d-1d311cd73002' },
  { region: 'Manila', fm: 107.5, name: 'Wish 107.5', kind: 'Soft hits and live singers', songs: ['Hiling', 'Bus na Asul', 'Isa Pang Kanta'], style: { ...MELLOW, bpm: 90, root: 233 } },
  { region: 'Glasgow', fm: 95, name: 'Celtic Music Radio', kind: 'Folk and Celtic', songs: ['Heather in Fog', 'Strip the Kettle', 'Mind Your Toes'], style: { ...PIPES, bpm: 96, root: 233 }, live: '39e5d255-c3ad-4f81-9957-a1ceb59a3488' },
  { region: 'Glasgow', fm: 100.3, name: 'Heart Scotland', kind: 'Hits for grown-ups', songs: ['The Long Way Doon', 'Umbrella for Two', 'Sunday Ferry'], style: { ...MELLOW, bpm: 104, root: 220 }, live: '918b6360-1354-11e9-a80b-52543be04c81' },
  { region: 'Glasgow', fm: 102.5, name: 'Clyde 1', kind: 'Top 40', songs: ['Subway Circle', 'Chips at Midnight', 'Taps Aff'], style: { ...POP, bpm: 120, root: 233 }, live: '8e97bb19-929c-4a9e-bcb6-7c4f5d714125' },
  { region: 'Glasgow', fm: 105.2, name: 'Smooth Scotland', kind: 'Soft hits', songs: ['Nessie Sleeps', 'Grey on Grey', 'Lighthouse, Off'], style: { ...MELLOW, bpm: 80, root: 196 }, live: 'd4acbecd-39ed-4f49-8206-d190076412a7' },
  { region: 'Glasgow', fm: 106.1, name: 'Capital Scotland', kind: 'Top 40', songs: ['Isla Wins Again', 'Big Yellow Crane', 'Rain Dance (Again)'], style: { ...POP, bpm: 126, root: 247 }, live: '53993547-1354-11e9-a80b-52543be04c81' },
];

/** The nearest station, and how clearly it comes through: 1 on the spot, 0 from half a step away. */
export function tuned({ region, fm }: Dial) {
  const station = STATIONS.filter((s) => s.region === region).reduce((a, b) => (Math.abs(b.fm - fm) < Math.abs(a.fm - fm) ? b : a));
  return { station, clear: Math.min(1, Math.max(0, 1.14 - Math.abs(station.fm - fm) * 2.5)) };
}
/** The next station up or down the dial, going round at the ends. */
export function seek(region: Region, fm: number, way: 1 | -1) {
  const all = STATIONS.filter((s) => s.region === region).map((s) => s.fm).sort((a, b) => (a - b) * way);
  return all.find((f) => (f - fm) * way > 0.05) ?? all[0];
}
