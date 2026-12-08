import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PersonAvatar } from '../components/PersonAvatar';
import { PEOPLE } from '../data/mockData';
import { PersonProfile } from '../types/console';

interface SignInPageProps {
  currentUser: PersonProfile;
  onSelectUser: (person: PersonProfile) => void;
}

export const SignInPage: React.FC<SignInPageProps> = ({ currentUser, onSelectUser }) => {
  return (
    <div className="space-y-5">
      <div className="wc-card p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 sm:gap-5">
        <div className="space-y-1 max-w-2xl min-w-0">
          <h2 className="font-display text-[28px] font-medium leading-tight">
            Who is signing in?
          </h2>
          <p className="text-[15px] leading-relaxed wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
            Choose an operational person profile to preview how Workforce Console scopes cases, approvals, and oversight controls. No passwords required.
          </p>
        </div>
        <div
          className="px-4 py-2 text-[13px] font-medium wc-control max-w-full wc-wrap-anywhere"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-border)',
            color: 'var(--wc-navy)',
          }}
        >
          Signed in now: <span className="font-semibold">{currentUser.name}</span> ({currentUser.role})
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {PEOPLE.map((person) => {
          const isCurrent = person.id === currentUser.id;
          return (
            <article
              key={person.id}
              className="wc-card p-5 sm:p-6 flex flex-col justify-between gap-5 transition-colors min-w-0"
              style={{
                borderColor: isCurrent ? 'var(--wc-primary)' : 'var(--wc-border)',
                borderWidth: isCurrent ? '2px' : '1px',
              }}
            >
              <div className="space-y-4 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PersonAvatar person={person} size="lg" />
                    <div className="min-w-0">
                      <h3 className="font-display text-[20px] font-medium leading-snug truncate">
                        {person.name}
                      </h3>
                      <div className="text-[13px] font-medium wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                        {person.role.toLowerCase() === 'admin'
                          ? 'Admin, can edit workflows'
                          : person.role}{' '}
                        · {person.scope}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5 pt-1 text-[15px] leading-relaxed">
                  <div className="wc-tile-blue p-3.5 min-w-0">
                    <div className="text-[13px] font-medium mb-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                      Sees
                    </div>
                    <p className="wc-wrap-anywhere" style={{ color: 'var(--wc-navy)' }}>{person.sees}</p>
                  </div>
                  <div className="wc-tile-green p-3.5 min-w-0">
                    <div className="text-[13px] font-medium mb-0.5" style={{ color: 'var(--wc-navy-muted)' }}>
                      Does
                    </div>
                    <p className="wc-wrap-anywhere" style={{ color: 'var(--wc-navy)' }}>{person.does}</p>
                  </div>
                </div>
              </div>

              <div
                className="pt-4 flex flex-wrap items-center justify-between gap-2"
                style={{ borderTop: '1px solid var(--wc-border)' }}
              >
                <span className="text-[13px] wc-wrap-anywhere" style={{ color: 'var(--wc-navy-muted)' }}>
                  {isCurrent ? `Active session · ${person.accessLevel}` : person.accessLevel}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectUser(person)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium cursor-pointer transition-colors shrink-0 ${
                    isCurrent ? 'wc-btn-outline' : 'wc-btn-primary'
                  }`}
                >
                  <span>{isCurrent ? 'Continue as ' + person.name.split(' ')[0] : 'Sign in'}</span>
                  <ArrowRight size={18} />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
