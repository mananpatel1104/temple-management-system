import { templeContentPreview } from '@config/env';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@app/providers/LanguageProvider';
import { LibraryCategoryIcon } from '@modules/library/components/LibraryCategoryIcon';
import type { LibraryCategoryConfig } from '@modules/library/types/library.types';

interface LibraryCategoryCardProps {
  category: LibraryCategoryConfig;
}

/**
 * A single Library Home Screen category row (SRS 9.3). Every category is
 * tappable — even 'coming-soon' ones — and navigates to its
 * `/library/:categoryId` detail route, which is responsible for showing
 * the right "not ready yet" state (SRS 9.18 Error Handling) rather than
 * disabling the row. That keeps the Home Screen itself unchanged as each
 * category gains real content in later tasks (SRS 9.2).
 *
 * Sized and spaced for elderly devotees (SRS 9.1/9.3, 24.19
 * Accessibility): large icon, minimum 44px touch target
 * (enforced globally in globals.css), generous text size.
 */
export function LibraryCategoryCard({ category }: LibraryCategoryCardProps) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const isComingSoon = !templeContentPreview && category.status === 'coming-soon';

  return (
    <button
      type="button"
      onClick={() => navigate(`/library/${category.path}`)}
      className="ssm-tile min-h-[106px] w-full p-3"
    >
      <span className="ssm-tile-icon shrink-0">
        <LibraryCategoryIcon name={category.icon} />
      </span>
      <span className="break-words leading-snug text-app-base">{t(category.titleKey)}</span>
      {isComingSoon&&<span className="text-app-sm text-text-secondary">{t('common.soon')}</span>}
    </button>
  );
}
