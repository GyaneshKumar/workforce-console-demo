import React from 'react';
import { PersonProfile } from '../types/console';

interface PersonAvatarProps {
  person: PersonProfile;
  size?: 'sm' | 'md' | 'lg';
}

export const PersonAvatar: React.FC<PersonAvatarProps> = ({ person, size = 'md' }) => {
  const dims =
    size === 'sm'
      ? 'w-7 h-7 text-[13px]'
      : size === 'lg'
        ? 'w-12 h-12 text-[15px]'
        : 'w-9 h-9 text-[13px]';

  return (
    <span
      aria-hidden="true"
      className={`${dims} inline-flex items-center justify-center rounded-full font-medium shrink-0 select-none`}
      style={{
        backgroundColor: 'var(--wc-card)',
        color: 'var(--wc-navy)',
        border: '1px solid var(--wc-border-strong)',
      }}
    >
      {person.initials}
    </span>
  );
};
