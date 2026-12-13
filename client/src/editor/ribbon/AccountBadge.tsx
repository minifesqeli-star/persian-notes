/**
 * AvatarBadge — the small presence dot used beside every user avatar.
 * Green = connected to the server, red = offline. Single visual system
 * across the settings page and the editor's AccountChip.
 */
export function AvatarBadge({ online, className = '' }: { online: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`absolute rounded-full ring-2 ring-white dark:ring-surface-2 ${className} ${online ? 'bg-accent-600' : 'bg-[#ff5b4f]'}`}
    />
  );
}
