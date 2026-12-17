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
      'Rooted in "Islam Lalitham Sundaram": 55+ affiliated Wafy Wafiyya campuses converging as one living ecosystem where competition nurtures brotherhood and mutual respect.',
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
    id: 'aliya',
    title: 'Aliya',
    malayalam: 'ആലിയ',
    eventCount: 35,
    stageNames: ['On-Stage & Off-Stage Events'],
    featuredEvents: [
      'Holy Quran Qira’at',
      'Arabic Essay & Poetry',
      'Malayalam Elocution',
      'Wafy Debate Championship',
    ],
    description: 'Senior collegiate competitions in classical Arabic, oratory, research, and fine arts.',
    blobShape: 'rounded-[48%_52%_58%_42%/44%_56%_44%_56%]',
  },
  {
    id: 'thamheediyya',
    title: 'Thamheediyya',
    malayalam: 'തംഹീദിയ്യ',
    eventCount: 28,
    stageNames: ['On-Stage & Off-Stage Events'],
    featuredEvents: [
      'Thuluth & Naskh Calligraphy',
      'Arabic & English Elocution',
      'Malayalam Short Story',
      'Watercolor Landscape',
    ],
    description: 'Higher-secondary scholarly debates, multilingual prose, calligraphy, and stagecraft.',
    blobShape: 'rounded-[54%_46%_44%_56%/52%_42%_58%_48%]',
  },
  {
    id: 'foundation',
    title: 'Foundation',
    malayalam: 'ഫൗണ്ടേഷൻ',
    eventCount: 24,
    stageNames: ['On-Stage & Off-Stage Events'],
    featuredEvents: [
      'Hifz & Qira’at',
      'Urdu Ghazal Writing',
      'Extempore Speech',
      'Islamic Geometric Art',
    ],
    description: 'Emerging talent across Qira’at, poetry, storytelling, and foundational arts.',
    blobShape: 'rounded-[44%_56%_50%_50%/56%_46%_54%_44%]',
  },
  {
    id: 'general-special',
    title: 'General & Special',
    malayalam: 'ജനറൽ & സ്പെഷ്യൽ',
    eventCount: 6,
    stageNames: ['On-Stage & Off-Stage Events'],
    featuredEvents: [
      'Group Nasheed & Duff',
      'Mappila Pattu Classical',
      'Documentary Short Film',
      'Editorial Poster Design',
    ],
    description: 'Open inter-campus team showcases, group nasheed, and special category competitions.',
    blobShape: 'rounded-[52%_48%_42%_58%/46%_54%_46%_54%]',
  },
];

export const PHOTO_GALLERY_URL =
  'https://wafy-fest-faces.wafy-fest-faces.workers.dev/?code=WAFY26';
