export interface PhilosophyPillar {
  id: string;
  titleEn: string;
  titleMl: string;
  subtitle: string;
  description: string;
  accent: string;
}

export interface CategoryCloud {
  id: string;
  title: string;
  malayalam: string;
  eventCount: number;
  stageNames: string[];
  featuredEvents: string[];
  description: string;
  blobShape: string;
}

export interface StageLiveItem {
  stageNumber: number;
  stageName: string;
  arabicName: string;
  currentEvent: string;
  category: string;
  status: 'LIVE NOW' | 'NEXT UP' | 'JUDGING';
  participantsCount: number;
  nextEvent: string;
  timeSlot: string;
}

export interface CollegeStanding {
  rank: number;
  name: string;
  shortCode: string;
  location: string;
  points: number;
  gold: number;
  silver: number;
  bronze: number;
}

export interface SearchableResult {
  id: string;
  event: string;
  winner: string;
  college: string;
  position: '1st' | '2nd' | '3rd';
  category: string;
  points: number;
}

export interface WishSeed {
  id: string;
  author: string;
  campus: string;
  message: string;
  xPercent: number;
  delay: number;
  duration: number;
}

export const PHILOSOPHY_PILLARS: PhilosophyPillar[] = [
  {
    id: 'simplicity',
    titleEn: 'Simplicity',
    titleMl: 'ലാളിത്യം',
    subtitle: 'Effortless Purity of Expression',
    description:
      'Like the weightless Appuppan Taadi drifting on morning air, true Islamic artistry speaks through clarity, humility, and quiet brilliance—free from noise or ostentation.',
    accent: '#E62E2D',
  },
  {
    id: 'harmony',
    titleEn: 'Harmony',
    titleMl: 'സൗഹാർദ്ദം',
    subtitle: 'Floating Together Without Harm',
    description:
      'Rooted in "Islam Lalitham Sundaram": 25+ affiliated Wafy & Wafiyya campuses converging as one living ecosystem where competition nurtures brotherhood and mutual respect.',
    accent: '#569E26',
  },
  {
    id: 'grace',
    titleEn: 'Artistic Grace',
    titleMl: 'സൗന്ദര്യം',
    subtitle: 'Heritage Meets Contemporary Vision',
    description:
      'Classical Arabic calligraphy, Qira’at, and poetic traditions blossoming into modern stagecraft, digital media, and literary excellence crafted by a new generation of scholars.',
    accent: '#D97706',
  },
];

export const CATEGORY_CLOUDS: CategoryCloud[] = [
  {
    id: 'literature',
    title: 'Literature & Qira’at',
    malayalam: 'സാഹിത്യവും ഖിറാഅത്തും',
    eventCount: 18,
    stageNames: ['Al-Qalam Hall', 'Al-Noor Sanctuary'],
    featuredEvents: [
      'Holy Quran Qira’at',
      'Arabic Essay & Poetry',
      'Malayalam Short Story',
      'Urdu Ghazal Writing',
    ],
    description: 'Sacred recitation, multilingual prose, and poetic craft.',
    blobShape: 'rounded-[48%_52%_58%_42%/44%_56%_44%_56%]',
  },
  {
    id: 'visual-arts',
    title: 'Calligraphy & Visual Arts',
    malayalam: 'കാലിഗ്രാഫിയും ചിത്രകലയും',
    eventCount: 14,
    stageNames: ['Vine Courtyard Gallery', 'Sunlit Studio'],
    featuredEvents: [
      'Thuluth & Naskh Calligraphy',
      'Watercolor Landscape',
      'Botanical Collage',
      'Islamic Geometric Art',
    ],
    description: 'Tactile brushwork, sacred geometry, and visual storytelling.',
    blobShape: 'rounded-[54%_46%_44%_56%/52%_42%_58%_48%]',
  },
  {
    id: 'oratory',
    title: 'Stage & Oratory',
    malayalam: 'പ്രഭാഷണവും വേദിയും',
    eventCount: 15,
    stageNames: ['Main Pandal — Al-Bayan', 'Dune Amphitheatre'],
    featuredEvents: [
      'Arabic & English Elocution',
      'Wafy Debate Championship',
      'Malayalam Mushaira',
      'Extempore Speech',
    ],
    description: 'Eloquent rhetoric, scholarly debate, and commanding presence.',
    blobShape: 'rounded-[44%_56%_50%_50%/56%_46%_54%_44%]',
  },
  {
    id: 'nasheed-media',
    title: 'Cultural Nasheed & Media',
    malayalam: 'നശീദയും മീഡിയയും',
    eventCount: 12,
    stageNames: ['Dune Amphitheatre', 'Al-Qalam Media Lab'],
    featuredEvents: [
      'Group Nasheed & Duff',
      'Mappila Pattu Classical',
      'Documentary Short Film',
      'Editorial Poster Design',
    ],
    description: 'Melodic heritage, rhythm, and contemporary creative media.',
    blobShape: 'rounded-[52%_48%_42%_58%/46%_54%_46%_54%]',
  },
];

export const LIVE_STAGES: StageLiveItem[] = [
  {
    stageNumber: 1,
    stageName: 'Main Pandal',
    arabicName: 'Al-Bayan',
    currentEvent: 'Arabic Extempore Elocution (Senior)',
    category: 'Stage & Oratory',
    status: 'LIVE NOW',
    participantsCount: 28,
    nextEvent: 'State Wafy Debate Finals',
    timeSlot: '09:30 AM — 12:00 PM',
  },
  {
    stageNumber: 2,
    stageName: 'Dune Amphitheatre',
    arabicName: 'Al-Noor',
    currentEvent: 'Group Nasheed & Traditional Duff',
    category: 'Cultural Nasheed & Media',
    status: 'LIVE NOW',
    participantsCount: 16,
    nextEvent: 'Classical Mappila Pattu',
    timeSlot: '10:00 AM — 01:00 PM',
  },
  {
    stageNumber: 3,
    stageName: 'Vine Courtyard',
    arabicName: 'Al-Qalam',
    currentEvent: 'Thuluth Calligraphy Live Canvas',
    category: 'Calligraphy & Visual Arts',
    status: 'JUDGING',
    participantsCount: 34,
    nextEvent: 'Botanical Watercolor',
    timeSlot: '09:00 AM — 11:30 AM',
  },
  {
    stageNumber: 4,
    stageName: 'Sunlit Hall',
    arabicName: 'Al-Funoon',
    currentEvent: 'Holy Quran Qira’at (Hifz & Tartil)',
    category: 'Literature & Qira’at',
    status: 'NEXT UP',
    participantsCount: 42,
    nextEvent: 'Arabic Poetic Composition',
    timeSlot: '11:30 AM — 02:00 PM',
  },
];

export const TOP_STANDINGS: CollegeStanding[] = [
  {
    rank: 1,
    name: 'Darul Huda Wafy Campus, Pang',
    shortCode: 'DHWC',
    location: 'Malappuram',
    points: 428,
    gold: 18,
    silver: 12,
    bronze: 9,
  },
  {
    rank: 2,
    name: 'Madeenathul Uloom Wafy College',
    shortCode: 'MUWC',
    location: 'Pulikkal',
    points: 394,
    gold: 15,
    silver: 14,
    bronze: 11,
  },
  {
    rank: 3,
    name: 'Markaz Al-Wafiyya Academy',
    shortCode: 'MAWA',
    location: 'Kozhikode',
    points: 362,
    gold: 13,
    silver: 11,
    bronze: 14,
  },
];

export const SEARCHABLE_RESULTS: SearchableResult[] = [
  {
    id: 'res-1',
    event: 'Holy Quran Qira’at (Sub-Senior)',
    winner: 'Muhammed Ashfaq K.',
    college: 'Darul Huda Wafy Campus, Pang',
    position: '1st',
    category: 'Literature & Qira’at',
    points: 15,
  },
  {
    id: 'res-2',
    event: 'Arabic Calligraphy — Thuluth',
    winner: 'Abdul Basith P.T.',
    college: 'Madeenathul Uloom Wafy College',
    position: '1st',
    category: 'Calligraphy & Visual Arts',
    points: 15,
  },
  {
    id: 'res-3',
    event: 'English Elocution (Senior)',
    winner: 'Salman Faris V.',
    college: 'Markaz Al-Wafiyya Academy',
    position: '1st',
    category: 'Stage & Oratory',
    points: 15,
  },
  {
    id: 'res-4',
    event: 'Malayalam Essay Writing',
    winner: 'Shibil Rahman M.',
    college: 'Darul Huda Wafy Campus, Pang',
    position: '2nd',
    category: 'Literature & Qira’at',
    points: 10,
  },
  {
    id: 'res-5',
    event: 'Group Nasheed & Duff',
    winner: 'Team Al-Fajr',
    college: 'Madeenathul Uloom Wafy College',
    position: '1st',
    category: 'Cultural Nasheed & Media',
    points: 20,
  },
  {
    id: 'res-6',
    event: 'Islamic Geometric Art',
    winner: 'Fathima Nasrin C.',
    college: 'Markaz Al-Wafiyya Academy',
    position: '2nd',
    category: 'Calligraphy & Visual Arts',
    points: 10,
  },
];

export const INITIAL_WISH_SEEDS: WishSeed[] = [
  {
    id: 'wish-1',
    author: 'Ameen Wafy',
    campus: 'Pang Campus',
    message: 'May this gathering plant seeds of wisdom and gentle beauty in every heart.',
    xPercent: 14,
    delay: 0,
    duration: 18,
  },
  {
    id: 'wish-2',
    author: 'Nafeesa Wafiyya',
    campus: 'Kozhikode',
    message: 'ഇസ്ലാം ലളിതം സുന്ദരം — Peace and light to all participants!',
    xPercent: 36,
    delay: 2.4,
    duration: 21,
  },
  {
    id: 'wish-3',
    author: 'Rashid K.',
    campus: 'Pulikkal',
    message: 'Praying for grace on stage and lifelong brotherhood beyond the results.',
    xPercent: 62,
    delay: 1.1,
    duration: 19,
  },
  {
    id: 'wish-4',
    author: 'Hana Mariyam',
    campus: 'Thrissur',
    message: 'May our art always uplift, heal, and honor the Creator.',
    xPercent: 84,
    delay: 3.5,
    duration: 22,
  },
];

export const PHOTO_GALLERY_URL =
  'https://wafy-fest-faces.wafy-fest-faces.workers.dev/?code=WAFY26';
