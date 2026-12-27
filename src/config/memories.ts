import { COUPLE_PHOTO_URL, PREBAKED_DEPTH_URL } from './giftConfig';

export type MemoryStarKind = 'photo' | 'letter' | 'capsule' | 'custom';
export type ProceduralMemoryTheme = 'first-met' | 'official-handhold' | 'christmas-promise';

export interface MemoryStar {
  id: string;
  dateLabel: string;
  title: string;
  story: string;
  kind: MemoryStarKind;
  /** Optional photo URL for 3D Volumetric AI Depth Hologram reconstruction. */
  photoUrl?: string;
  /** Optional pre-baked grayscale depth PNG URL for 0ms startup. */
  prebakedDepthUrl?: string;
  /** Graceful procedural memory artwork used if an external photo file is not yet placed on disk. */
  proceduralTheme?: ProceduralMemoryTheme;
  /** ISO-8601 timestamp; when set in the future, the star renders as an icy-lavender Time Capsule. */
  unlockAt?: string;
  /** Position along the 3D golden constellation arc (radians, radius, world Y). */
  arcAngle: number;
  arcRadius: number;
  arcHeight: number;
}

export const INITIAL_MEMORIES: readonly MemoryStar[] = [
  {
    id: 'star-0103',
    dateLabel: '01/03',
    title: 'Ngày thế giới có thêm hình bóng em',
    story:
      'Khoảnh khắc đầu tiên ánh mắt mình chạm nhau giữa những ngày đầu tháng Ba. Từ hôm ấy, mọi điều bình dị quanh anh bỗng có thêm một người để nhớ.',
    kind: 'photo',
    photoUrl: '/memories/01-03.jpg',
    prebakedDepthUrl: '/memories/01-03-depth.png',
    proceduralTheme: 'first-met',
    arcAngle: -1.18,
    arcRadius: 11.4,
    arcHeight: 1.1,
  },
  {
    id: 'star-2708',
    dateLabel: '27/08',
    title: 'Ngày chính thức nắm tay — Hổ con của anh',
    story:
      'Ngày tụi mình thôi giữ khoảng cách ngập ngừng để chính thức gọi nhau là thương, là nhà, là bình yên sau những chiều dài mỏi mệt.',
    kind: 'photo',
    photoUrl: COUPLE_PHOTO_URL,
    prebakedDepthUrl: PREBAKED_DEPTH_URL || undefined,
    proceduralTheme: 'official-handhold',
    arcAngle: -0.56,
    arcRadius: 11.8,
    arcHeight: 3.1,
  },
  {
    id: 'star-2512',
    dateLabel: '25/12',
    title: 'Đêm Giáng sinh bình yên đầu tiên',
    story:
      'Lời hứa đêm Noel đầu tiên bên Hổ con: “Anh sẽ không cãi, anh sẽ nghe em nói, và anh sẽ cố gắng giữ sự bình yên của tụi mình thật bền vững.”',
    kind: 'letter',
    photoUrl: '/memories/25-12.jpg',
    prebakedDepthUrl: '/memories/25-12-depth.png',
    proceduralTheme: 'christmas-promise',
    arcAngle: 0.08,
    arcRadius: 12.0,
    arcHeight: 4.5,
  },
  {
    id: 'star-valentine-2027',
    dateLabel: '14/02/2027',
    title: 'Món quà Valentine đang ngủ đông',
    story:
      'Một lời nhắn ngọt ngào dành riêng cho mùa Valentine đầu tiên của tụi mình đang được cất giữ giữa những tinh thể băng ngân hà.',
    kind: 'capsule',
    unlockAt: '2027-02-14T00:00:00+07:00',
    arcAngle: 0.72,
    arcRadius: 11.7,
    arcHeight: 2.9,
  },
  {
    id: 'star-anniversary-2027',
    dateLabel: '27/08/2027',
    title: 'Chòm sao kỷ niệm 1 năm',
    story:
      'Tròn 365 ngày nắm tay Hổ con đi qua bốn mùa — ngôi sao rực rỡ nhất đang chờ tụi mình cùng mở khóa.',
    kind: 'capsule',
    unlockAt: '2027-08-27T00:00:00+07:00',
    arcAngle: 1.32,
    arcRadius: 11.3,
    arcHeight: 0.9,
  },
];

/** Returns true when a MemoryStar has no future time-capsule lock. */
export function isMemoryStarUnlocked(star: MemoryStar, nowMs = Date.now()): boolean {
  if (!star.unlockAt) return true;
  const target = Date.parse(star.unlockAt);
  return Number.isNaN(target) ? true : nowMs >= target;
}

/** Computes remaining days & hours until a Time-Capsule star unlocks. */
export function getTimeCapsuleCountdown(
  unlockAt: string,
  nowMs = Date.now(),
): { unlocked: boolean; days: number; hours: number; minutes: number } {
  const target = Date.parse(unlockAt);
  if (Number.isNaN(target) || nowMs >= target) {
    return { unlocked: true, days: 0, hours: 0, minutes: 0 };
  }
  const totalMinutes = Math.max(1, Math.ceil((target - nowMs) / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return { unlocked: false, days, hours, minutes };
}
