import React, { useState } from 'react';

interface AvatarProps {
  src?: string | null;
  alias: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeMap = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const Avatar: React.FC<AvatarProps> = ({ src, alias, size = 'md', className = '' }) => {
  const [imgError, setImgError] = useState(false);
  const initials = (alias || 'PC')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={alias}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeMap[size]} rounded-full object-cover border border-violet-200/80 dark:border-violet-800/80 shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={alias}
      className={`${sizeMap[size]} rounded-full bg-gradient-to-br from-violet-200 via-purple-100 to-sky-200 dark:from-violet-800 dark:via-violet-900 dark:to-sky-900 text-violet-900 dark:text-violet-100 font-display font-bold flex items-center justify-center border border-violet-200/80 dark:border-violet-700/70 shrink-0 select-none ${className}`}
    >
      {initials || 'PC'}
    </div>
  );
};
