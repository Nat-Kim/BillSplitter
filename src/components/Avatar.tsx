import type { Ref } from 'react';
import { initials } from '../state/assign';
import type { DraftPerson } from '../state/billDraft';

/** Colored initials circle. Decorative: callers always show or announce the name. */
export function Avatar({ person, size = 'md', ref }: { person: DraftPerson; size?: 'sm' | 'md'; ref?: Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className={`avatar avatar--${size} pc-${person.color}`} aria-hidden="true">
      {initials(person.name)}
    </span>
  );
}

/** Up to `max` overlapping avatars, then "+N". */
export function AvatarStack(props: { people: DraftPerson[]; max?: number; avatarRef?: Ref<HTMLSpanElement> }) {
  const { people, max = 4, avatarRef } = props;
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <span className="avatar-stack" aria-hidden="true">
      {shown.map((p) => (
        <Avatar key={p.id} person={p} size="sm" ref={avatarRef} />
      ))}
      {extra > 0 && <span className="avatar avatar--sm avatar--more">+{extra}</span>}
    </span>
  );
}
