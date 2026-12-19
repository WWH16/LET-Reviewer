import { Icon } from './Icon';
import { btn } from './btn';

export interface ChoiceItem {
  key: string;
  text: string;
}

interface Props {
  name: string;
  /** Id of the element holding the question stem. It labels the group. */
  labelledBy: string;
  describedBy?: string;
  lang?: string;
  choices: ChoiceItem[];
  value: string | null;
  onChange?: (key: string) => void;
  /** After "Check answer": radios are disabled and the answer is revealed. */
  locked?: boolean;
  correct?: string | null;
  disabled?: boolean;
  eliminated?: ReadonlySet<string>;
  onToggleEliminate?: (key: string) => void;
}

/**
 * Answer choices as a native radio group inside a fieldset (a11y C1).
 * Arrow keys, "B, 2 of 4", and the checked state come from the browser.
 * Results are shown with icons and words as well as color (a11y C2).
 */
export function ChoiceGroup(p: Props) {
  return (
    <fieldset className="kn-answers" aria-labelledby={p.labelledBy} aria-describedby={p.describedBy} lang={p.lang}>
      <div className="kn-answer-grid answers">
        {p.choices.map((c) => {
          const checked = p.value === c.key;
          const isCorrect = !!p.locked && p.correct === c.key;
          const isWrong = !!p.locked && checked && p.correct !== c.key;
          const isEliminated = !!p.eliminated?.has(c.key);
          return (
            <div className="answer-row" key={c.key}>
              {/* The chosen answer keeps Kiln's selected look, which is also its wrong look; the right one turns green. */}
              <label
                className={isEliminated ? 'kn-answer is-eliminated' : 'kn-answer'}
                data-selected={checked && !isCorrect}
                data-outcome={isCorrect ? 'correct' : isWrong ? 'wrong' : undefined}
              >
                <input
                  type="radio"
                  name={p.name}
                  value={c.key}
                  checked={checked}
                  disabled={p.locked || p.disabled}
                  onChange={() => p.onChange?.(c.key)}
                />
                <span className="kn-answer__radio" aria-hidden="true" />
                <span className="answer-key">
                  {c.key}
                  <span className="sr-only">.</span>
                </span>
                <span className="answer-text">
                  {c.text}
                  {isCorrect && (
                    <span className="answer-note is-pass">
                      <Icon name="check" /> {checked ? 'Your answer, correct' : 'Correct answer'}
                    </span>
                  )}
                  {isWrong && (
                    <span className="answer-note">
                      <Icon name="cross" /> Your answer
                    </span>
                  )}
                  {isEliminated && !isCorrect && <span className="answer-note">Eliminated</span>}
                </span>
              </label>
              {p.onToggleEliminate && !p.locked && (
                <button
                  type="button"
                  className={`${btn.quiet} icon-btn eliminate`}
                  aria-pressed={isEliminated}
                  aria-label={`Eliminate choice ${c.key}`}
                  data-tip={`Eliminate choice ${c.key}`}
                  onClick={() => p.onToggleEliminate?.(c.key)}
                >
                  <Icon name="strike" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
