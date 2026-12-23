import { categoryEmoji } from './icons';

/** A category's emoji. Decorative: the name is always written beside it. */
export function CategoryIcon({ icon, className }: { icon: string; className?: string }) {
  return (
    <span className={className ? `emoji ${className}` : 'emoji'} aria-hidden="true">
      {categoryEmoji(icon)}
    </span>
  );
}
