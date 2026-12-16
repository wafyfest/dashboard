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

export const PHOTO_GALLERY_URL =
  'https://wafy-fest-faces.wafy-fest-faces.workers.dev/?code=WAFY26';
