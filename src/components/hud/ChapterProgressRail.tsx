import { Eye, EyeOff, Star } from 'lucide-react';
import { GIFT_CONFIG } from '../../config/giftConfig';

export type StoryChapterNumber = 1 | 2 | 3 | 4 | 5;

const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const;

interface ChapterProgressRailProps {
  currentChapter: StoryChapterNumber;
  maxUnlockedChapter: StoryChapterNumber;
  hudHidden: boolean;
  constellationActive: boolean;
  onSelectChapter: (chapter: StoryChapterNumber) => void;
  onToggleHudHidden: () => void;
  onToggleConstellation: () => void;
}

/**
 * Minimalist top-center chapter indicator, "Chòm sao ký ức ⭐" toggle, & pure-3D peek button.
 */
export function ChapterProgressRail({
  currentChapter,
  maxUnlockedChapter,
  hudHidden,
  constellationActive,
  onSelectChapter,
  onToggleHudHidden,
  onToggleConstellation,
}: ChapterProgressRailProps) {
  const chapters = GIFT_CONFIG.story.chapterLabels;

  return (
    <div className="pointer-events-auto fixed left-1/2 top-6 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-200/20 bg-[#100A14]/55 px-3.5 py-1.5 backdrop-blur-xl shadow-2xl">
      <nav aria-label="Các chương truyện" className="flex items-center gap-1">
        {chapters.map((item) => {
          const step = item.step as StoryChapterNumber;
          const active = step === currentChapter;
          const unlocked = step <= maxUnlockedChapter;
          return (
            <button
              key={step}
              type="button"
              disabled={!unlocked}
              title={item.title}
              onClick={() => onSelectChapter(step)}
              className={[
                'flex h-6 items-center gap-1.5 rounded-full px-2.5 font-sans text-[11px] transition-all',
                active
                  ? 'border border-[#E5B96F]/55 bg-[#E5B96F]/20 font-semibold text-[#FFF7F1]'
                  : unlocked
                    ? 'cursor-pointer text-[#FFF7F1]/65 hover:text-[#E5B96F]'
                    : 'cursor-not-allowed text-[#FFF7F1]/25',
              ].join(' ')}
            >
              <span className="font-serif text-xs text-[#E5B96F]">{ROMAN[step - 1]}</span>
              {active && <span className="hidden sm:inline">{item.title}</span>}
            </button>
          );
        })}
      </nav>

      {(maxUnlockedChapter > 1 || currentChapter > 1 || constellationActive) && (
        <>
          <span className="h-3.5 w-px bg-amber-200/20" />
          <button
            type="button"
            onClick={onToggleConstellation}
            aria-pressed={constellationActive}
            title="Mở Vũ Trụ Kỷ Niệm của Hổ Con"
            className={[
              'flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 font-sans text-[11px] font-medium transition-all',
              constellationActive
                ? 'border border-[#E5B96F]/60 bg-[#E5B96F]/22 text-[#FFF7F1] shadow-[0_0_16px_rgba(229,185,111,0.3)]'
                : 'text-[#E5B96F]/90 hover:text-[#FFF7F1]',
            ].join(' ')}
          >
            <Star className={constellationActive ? 'h-3 w-3 fill-[#E5B96F] text-[#E5B96F]' : 'h-3 w-3'} />
            <span className="whitespace-nowrap">Chòm sao ký ức ⭐</span>
          </button>
        </>
      )}

      {currentChapter > 1 && !constellationActive && (
        <>
          <span className="h-3.5 w-px bg-amber-200/20" />
          <button
            type="button"
            onClick={onToggleHudHidden}
            title={hudHidden ? 'Hiện khung truyện' : 'Ẩn khung truyện để ngắm 3D'}
            className="flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 font-sans text-[11px] text-[#E5B96F]/90 transition-colors hover:text-[#FFF7F1]"
          >
            {hudHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span className="hidden md:inline">{hudHidden ? 'Hiện truyện' : 'Ngắm 3D'}</span>
          </button>
        </>
      )}
    </div>
  );
}
