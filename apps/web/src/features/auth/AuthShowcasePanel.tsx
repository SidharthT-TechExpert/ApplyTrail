import { CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

const LOGIN_SLIDES = [
  {
    title: 'Track Your Job Applications Effortlessly',
    subtitle: 'Keep all your applications, status updates, and interview progress in one place.',
  },
  {
    title: 'Never Miss an Interview or Follow-Up',
    subtitle: 'Automated reminders, round prep notes, and permanent status history in every stage.',
  },
  {
    title: 'Turn Applications Into Actionable Insights',
    subtitle: 'Measure response rates, interview conversions, and source effectiveness cleanly.',
  },
] as const;

const SIGNUP_HIGHLIGHTS = [
  'Track all your job applications',
  'Update status and progress',
  'Monitor your interview pipeline',
] as const;

export function AuthShowcasePanel({ mode }: { mode: 'login' | 'register' }) {
  const [slideIndex, setSlideIndex] = useState(0);
  const currentSlide = LOGIN_SLIDES[slideIndex] ?? LOGIN_SLIDES[0];

  const handleSlideKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSlideIndex((idx + 1) % LOGIN_SLIDES.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSlideIndex((idx - 1 + LOGIN_SLIDES.length) % LOGIN_SLIDES.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setSlideIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setSlideIndex(LOGIN_SLIDES.length - 1);
    }
  };

  return (
    <div className="hidden flex-col items-center justify-center bg-gradient-to-br from-[#F4F3FF] via-[#F0EEFE] to-[#E9E6FD] p-8 text-center dark:from-[#191B2C] dark:via-[#171928] dark:to-[#131522] md:flex md:p-10">
      {mode === 'login' ? (
        <>
          <div className="relative mb-7 w-full max-w-[230px]" aria-hidden="true">
            <svg viewBox="0 0 240 190" fill="none" className="h-auto w-full drop-shadow-sm">
              <circle cx="120" cy="94" r="78" fill="#E3DFFD" fillOpacity="0.65" />
              <ellipse cx="48" cy="144" rx="18" ry="8" fill="#86EFAC" fillOpacity="0.7" />
              <path d="M52 146C40 132 34 116 42 104C52 114 58 128 52 146Z" fill="#6EE7B7" />
              <path d="M56 146C58 128 66 116 74 112C74 126 66 138 56 146Z" fill="#34D399" />

              <rect x="48" y="34" width="136" height="106" rx="14" fill="#6D5CE7" />
              <rect x="56" y="42" width="120" height="90" rx="9" fill="#FFFFFF" />
              <circle cx="116" cy="38" r="2" fill="#C4B5FD" />

              <rect x="68" y="56" width="14" height="14" rx="4" fill="#DDD6FE" />
              <path
                d="M71.5 63L74 65.5L78.5 60.5"
                stroke="#5B46E5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="90" y="60" width="70" height="6" rx="3" fill="#E5E7EB" />

              <rect x="68" y="80" width="14" height="14" rx="4" fill="#DDD6FE" />
              <path
                d="M71.5 87L74 89.5L78.5 84.5"
                stroke="#5B46E5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="90" y="84" width="58" height="6" rx="3" fill="#E5E7EB" />

              <rect x="68" y="104" width="14" height="14" rx="4" fill="#DDD6FE" />
              <path
                d="M71.5 111L74 113.5L78.5 108.5"
                stroke="#5B46E5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="90" y="108" width="64" height="6" rx="3" fill="#E5E7EB" />

              <rect x="138" y="96" width="56" height="44" rx="9" fill="#5B46E5" />
              <path
                d="M156 96V91C156 88.8 157.8 87 160 87H172C174.2 87 176 88.8 176 91V96"
                stroke="#4338CA"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <rect x="138" y="110" width="56" height="4" fill="#4338CA" fillOpacity="0.45" />
              <rect x="162" y="108" width="8" height="8" rx="2" fill="#E0E7FF" />
            </svg>
          </div>

          <div
            id="auth-showcase-panel"
            role="tabpanel"
            aria-labelledby={`auth-showcase-tab-${slideIndex}`}
            className="flex flex-col items-center"
          >
            <h2 className="max-w-xs text-lg font-bold tracking-tight text-foreground">
              {currentSlide.title}
            </h2>
            <p className="mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {currentSlide.subtitle}
            </p>
          </div>

          <div
            className="mt-5 flex items-center gap-1"
            role="tablist"
            aria-label="Product highlights"
          >
            {LOGIN_SLIDES.map((slide, idx) => (
              <button
                key={slide.title}
                id={`auth-showcase-tab-${idx}`}
                type="button"
                role="tab"
                tabIndex={slideIndex === idx ? 0 : -1}
                aria-selected={slideIndex === idx}
                aria-controls="auth-showcase-panel"
                aria-label={`Highlight ${idx + 1}: ${slide.title}`}
                onClick={() => setSlideIndex(idx)}
                onKeyDown={(e) => handleSlideKeyDown(e, idx)}
                className="flex h-6 min-w-6 items-center justify-center rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-2 rounded-full transition-all',
                    slideIndex === idx ? 'w-5 bg-primary' : 'w-2 bg-primary/30 hover:bg-primary/55',
                  )}
                />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="relative mb-7 w-full max-w-[230px]" aria-hidden="true">
            <svg viewBox="0 0 240 190" fill="none" className="h-auto w-full drop-shadow-sm">
              <circle cx="116" cy="92" r="76" fill="#E3DFFD" fillOpacity="0.65" />

              <rect x="46" y="28" width="104" height="132" rx="14" fill="#A78BFA" />
              <rect x="54" y="36" width="88" height="116" rx="9" fill="#FFFFFF" />
              <rect x="82" y="22" width="32" height="14" rx="5" fill="#5B46E5" />

              <rect x="64" y="54" width="14" height="14" rx="4" fill="#34D399" />
              <path
                d="M67.5 61L70 63.5L74.5 58.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="84" y="58" width="46" height="6" rx="3" fill="#E5E7EB" />

              <rect x="64" y="80" width="14" height="14" rx="4" fill="#34D399" />
              <path
                d="M67.5 87L70 89.5L74.5 84.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="84" y="84" width="42" height="6" rx="3" fill="#E5E7EB" />

              <rect x="64" y="106" width="14" height="14" rx="4" fill="#34D399" />
              <path
                d="M67.5 113L70 115.5L74.5 110.5"
                stroke="#FFFFFF"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="84" y="110" width="48" height="6" rx="3" fill="#E5E7EB" />

              <circle cx="154" cy="116" r="38" fill="#6D5CE7" />
              <circle cx="154" cy="116" r="27" fill="#FFFFFF" />
              <circle cx="154" cy="116" r="16" fill="#7C3AED" />
              <circle cx="154" cy="116" r="6" fill="#FFFFFF" />

              <path d="M196 76L158 113" stroke="#3730A3" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M188 70L202 69L196 83L188 70Z" fill="#5B46E5" />
            </svg>
          </div>

          <h2 className="max-w-xs text-lg font-bold tracking-tight text-foreground">
            Stay Organized, Get Hired Faster
          </h2>

          <ul className="mt-5 space-y-2.5 text-left text-xs font-medium text-foreground/90">
            {SIGNUP_HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
