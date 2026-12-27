export type QualityPresetKey = 'eco' | 'balanced' | 'high' | 'ultra';

export interface ParticleQualityPreset {
  id: QualityPresetKey;
  label: string;
  shortLabel: string;
  description: string;
  /** Total primary stardust particles (tree + ornaments + base ring + apex star) — ONE draw call. */
  particleCount: number;
  /** Portion of `particleCount` reserved for the shimmering apex star cluster. */
  apexStarCount: number;
  /** Lightweight deep-space background stars (separate draw call). */
  ambientStarCount: number;
  /** Number of soft volumetric nebula sprites in the far background. */
  nebulaCount: number;
  maxPixelRatio: number;
  bloomScale: number;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
}

export interface MilestoneCounterConfig {
  id: string;
  days: number;
  unitLabel: string;
  dateRange: string;
  caption: string;
}

export const MESSENGER_URL = 'https://m.me/Mhonlazy';

/**
 * Replace with a real hosted URL or a local asset under `/public/images/couple.jpg`
 */
export const COUPLE_PHOTO_URL = '/images/couple-placeholder.jpg';

/** Optional pre-baked grayscale depth PNG (e.g. '/memories/couple-depth.png') for 0ms AI startup. */
export const PREBAKED_DEPTH_URL = '';

/** Optional recorded voice reading the Christmas letter (e.g. '/audio/voice-letter.mp3'). */
export const VOICE_LETTER_URL = '';

/** Optional Discord / webhook endpoint for silent wish delivery. */
export const WISH_WEBHOOK_URL = '';

/** Optional background music MP3 URL (e.g. '/audio/christmas-music-box.mp3'). */
export const CUSTOM_AUDIO_URL = '';

/** Optional Supabase Realtime credentials for 2-person co-presence (Twin Golden Star). */
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
export const CO_PRESENCE_ROOM = 'galactic-christmas-ho-con';

export const GIFT_CONFIG = {
  title: 'Galactic Christmas Novella',
  recipient: {
    name: 'Duyên',
    nickname: 'Hổ con',
    greeting: 'Giáng sinh an lành, Hổ con của anh',
  },
  dates: {
    christmasYear: 2026,
    christmasEveIso: '2026-12-24T20:00:00+07:00',
    specialDateLabel: '25 · 12 · Giáng Sinh An Lành',
  },
  links: {
    messengerUrl: MESSENGER_URL,
    couplePhotoUrl: COUPLE_PHOTO_URL,
    voiceLetterUrl: VOICE_LETTER_URL,
    wishWebhookUrl: WISH_WEBHOOK_URL,
    customAudioUrl: CUSTOM_AUDIO_URL,
  },
  audio: {
    customMp3Url: CUSTOM_AUDIO_URL,
    voiceLetterUrl: VOICE_LETTER_URL,
    defaultVolume: 0.55,
  },
  story: {
    chapterLabels: [
      { step: 1, title: 'Ổ Khóa Thiên Hà' },
      { step: 2, title: 'Những Dấu Mốc Bình Yên' },
      { step: 3, title: 'Tâm Thư Đêm Giáng Sinh' },
      { step: 4, title: 'Hộp Điều Ước Giữa Thiên Hà' },
      { step: 5, title: 'Giáng Sinh An Lành' },
    ],
    chapter1: {
      eyebrow: 'Chương I · Ổ Khóa Thiên Hà',
      prompt: 'Em có suy nghĩ gì về anh?',
      subtext: 'Chạm nhẹ vào một quả châu Giáng sinh để mở khóa dải ngân hà đêm nay…',
      teaseOption: 'Ghéc anh',
      loveOption: 'Yêu anh',
      unlockedToast: 'Biết ngay là Hổ con thương anh mà ✨',
    },
    chapter2: {
      eyebrow: 'Chương II · Những Dấu Mốc Bình Yên',
      heading: 'Hành trình của tụi mình',
      milestones: [
        {
          id: 'met',
          days: 299,
          unitLabel: 'ngày',
          dateRange: '01/03 – 25/12',
          caption: 'Từ ngày thế giới của anh bắt đầu có thêm hình bóng em.',
        },
        {
          id: 'official',
          days: 120,
          unitLabel: 'ngày',
          dateRange: '27/08 – 25/12',
          caption: 'Những ngày chính thức nắm tay, gọi nhau là bình yên.',
        },
      ] satisfies MilestoneCounterConfig[],
      polaroidCaption: 'Duyên · Hổ con của anh',
      hologramButtonIdle: 'Biến ảnh thành thiên hà 3D ✨',
      hologramButtonActive: 'Quay lại cây thông ánh sáng ✨',
      hologramHint: 'Kéo chuột xoay nhẹ để ngắm bức chân dung bụi sao 3D từ mọi góc độ.',
      nextButton: 'Mở bức thư anh viết →',
    },
    chapter3: {
      eyebrow: 'Chương III · Tâm Thư Đêm Giáng Sinh',
      envelopeTitle: 'Gửi Duyên — Hổ con bé nhỏ của anh',
      envelopeHint: 'Chạm vào dấu sáp trái tim để mở phong thư đêm đông',
      voicePillIdle: 'Nghe giọng anh đọc thư 🎙️',
      voicePillPlaying: 'Đang phát giọng anh đọc thư…',
      salutation: 'Gửi Duyên — Hổ con của anh,',
      paragraphs: [
        'Đêm Giáng sinh ngoài trời vốn se lạnh, nhưng từ ngày có em bước vào, mùa đông trong anh lại hóa thành mùa dịu dàng và ấm áp nhất trong năm. Giữa muôn vàn ánh đèn rực rỡ ngoài kia, điều làm anh thấy an lòng nhất vẫn là nghĩ về em — cô gái nhỏ hay cười mà anh thương gọi là Hổ con.',
        '299 ngày kể từ khoảnh khắc thế giới của anh bắt đầu có thêm hình bóng em, và 120 ngày tụi mình chính thức nắm tay nhau đi qua những vui buồn thường nhật. Chặng đường ấy dạy anh hiểu rằng thương một người không cần những điều phô trương ồn ào, mà là học cách dịu giọng lại, lắng nghe sâu hơn và trân trọng từng phút giây bình dị bên nhau.',
        'Anh thương nhất những buổi tối sau cả ngày dài mỏi mệt, hai đứa vẫn chọn ngồi lại cạnh nhau, chọn một cuộc trò chuyện bình tĩnh và ấm áp thay vì để những giận hờn thoáng qua làm phai đi sự dịu dàng. Ở bên em, anh học được cách trưởng thành hơn trong từng lời nói và từng sự quan tâm nhỏ bé.',
        'Mùa Noel năm nay, anh chúc Hổ con của anh mỗi tối đều đặt lưng xuống với một giấc ngủ thật sâu, thật ngoan; chúc mỗi sớm mai em thức dậy đều thấy lòng nhẹ tênh, đôi mắt luôn trong veo và rạng rỡ như ánh sao trên đỉnh cây thông đêm nay.',
      ],
      promiseLabel: 'Lời hứa đêm Giáng sinh',
      promiseText:
        'Anh sẽ không cãi, anh sẽ nghe em nói, và anh sẽ cố gắng giữ sự bình yên của tụi mình thật bền vững.',
      signOff: 'Thương em rất nhiều — Giáng sinh an lành nhé, Hổ con.',
      nextButton: 'Đến Hộp Điều Ước Noel →',
    },
    chapter4: {
      eyebrow: 'Chương IV · Hộp Điều Ước Giữa Thiên Hà',
      heading: 'Gửi một điều ước lên ngôi sao đỉnh thông',
      description:
        'Viết lại điều em mong ước đêm nay, để sao chổi vàng mang điều ước ấy bay thẳng lên đỉnh cây thông ngân hà.',
      placeholder: 'Viết điều ước nhỏ của Hổ con vào đây nhé…',
      quickChips: [
        'Mãi bình yên bên nhau',
        'Đi ăn thật ngon cùng anh',
        'Anh luôn nghe lời hổ con',
      ],
      launchButton: 'Thả điều ước lên trời ✨',
      launchingLabel: 'Đang phóng sao chổi điều ước…',
      micBlowPill: 'Hoặc thổi vào Micro để phóng điều ước 🌬️',
      replyTitle: 'Ngôi sao đã giữ trọn điều ước của Hổ con ✨',
      replyBody:
        'Ánh sao trên đỉnh thông vừa bừng sáng rồi đó. Dù điều ước của em là gì, anh cũng sẽ âm thầm đứng về phía em để biến nó thành hiện thực.',
      nextButton: 'Mở trang cuối cùng →',
    },
    chapter5: {
      eyebrow: 'Chương V · Giáng Sinh An Lành',
      heading: 'Giáng Sinh An Lành, Hổ Con',
      blessing:
        'Cảm ơn Duyên vì đã đến và làm mùa đông của anh trở nên thật dịu dàng. Mong từng mùa Giáng sinh sau này, người nắm tay em đi dưới ánh đèn ấm áp vẫn luôn là anh.',
      wishCardLabel: 'Điều ước đêm Noel của Hổ con',
      defaultWishFallback: 'Một mùa đông thật ấm áp, bình yên và ngập tràn tiếng cười bên nhau.',
      messengerCta: 'Nhắn cho anh trên Messenger 💌',
      copyWishButton: 'Sao chép điều ước',
      copiedWishLabel: 'Đã sao chép điều ước ✓',
      replayButton: 'Đọc lại từ đầu',
    },
  },
  qualityPresets: {
    eco: {
      id: 'eco',
      label: 'Eco 30K',
      shortLabel: 'Eco',
      description: '30k hạt sao · Siêu nhẹ',
      particleCount: 30_000,
      apexStarCount: 1_400,
      ambientStarCount: 10_000,
      nebulaCount: 8,
      maxPixelRatio: 1.25,
      bloomScale: 0.5,
      bloomStrength: 0.68,
      bloomRadius: 0.44,
      bloomThreshold: 0.28,
    },
    balanced: {
      id: 'balanced',
      label: 'Balanced 60K',
      shortLabel: 'Balanced',
      description: '60k hạt sao · Cân bằng mượt mà',
      particleCount: 60_000,
      apexStarCount: 2_200,
      ambientStarCount: 12_000,
      nebulaCount: 11,
      maxPixelRatio: 1.5,
      bloomScale: 0.65,
      bloomStrength: 0.74,
      bloomRadius: 0.48,
      bloomThreshold: 0.26,
    },
    high: {
      id: 'high',
      label: 'High 110K',
      shortLabel: 'High',
      description: '110k hạt sao · Điện ảnh 60fps',
      particleCount: 110_000,
      apexStarCount: 3_000,
      ambientStarCount: 15_000,
      nebulaCount: 14,
      maxPixelRatio: 1.75,
      bloomScale: 0.75,
      bloomStrength: 0.78,
      bloomRadius: 0.52,
      bloomThreshold: 0.24,
    },
    ultra: {
      id: 'ultra',
      label: 'Ultra 180K',
      shortLabel: 'Ultra',
      description: '180k hạt sao · GPU mạnh',
      particleCount: 180_000,
      apexStarCount: 3_800,
      ambientStarCount: 15_000,
      nebulaCount: 18,
      maxPixelRatio: 1.75,
      bloomScale: 0.85,
      bloomStrength: 0.82,
      bloomRadius: 0.54,
      bloomThreshold: 0.22,
    },
  } satisfies Record<QualityPresetKey, ParticleQualityPreset>,
  defaultQuality: 'high' as QualityPresetKey,
} as const;
