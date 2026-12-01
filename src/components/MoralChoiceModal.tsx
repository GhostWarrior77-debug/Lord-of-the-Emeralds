import { useEffect } from 'react';
import type { MoralChoiceOption, MoralDilemma } from '../game/types';

interface MoralChoiceModalProps {
  dilemma: MoralDilemma;
  onChoose: (option: MoralChoiceOption) => void;
}

export function MoralChoiceModal({ dilemma, onChoose }: MoralChoiceModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Digit1') {
        onChoose(dilemma.options[0]);
      } else if (e.code === 'Digit2') {
        onChoose(dilemma.options[1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dilemma, onChoose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dilemma.shrineTitle}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-xl rounded-md bg-[#111622] p-7 text-[#f3efe6] shadow-2xl ring-1 ring-white/15">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span>Trial of {dilemma.principle}</span>
          <span style={{ color: dilemma.emeraldColor }} className="font-semibold">
            {dilemma.emeraldName}
          </span>
        </div>

        <h2 className="font-display text-2xl font-bold text-white">{dilemma.shrineTitle}</h2>
        <p className="mt-1 text-xs font-medium text-amber-300/90">{dilemma.speaker}</p>

        <p className="mt-4 text-sm leading-relaxed text-slate-200">{dilemma.prompt}</p>

        <div className="mt-6 flex flex-col gap-3">
          {dilemma.options.map((opt, idx) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChoose(opt)}
              className="group cursor-pointer rounded-md border border-slate-700 bg-[#182032] p-4 text-left transition-colors duration-150 hover:border-amber-400 hover:bg-[#1d273d] focus-visible:outline-2 focus-visible:outline-amber-400"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-sm font-bold text-white group-hover:text-amber-300">
                  [{idx + 1}] {opt.label}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">{opt.subtext}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
