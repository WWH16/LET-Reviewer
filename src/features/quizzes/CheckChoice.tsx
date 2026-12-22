import { useSettings } from '../../db/hooks';
import { saveSettings } from '../../db/repo';
import { Icon } from '../../ui/Icon';

/**
 * When right and wrong show: after each question, or only on the results, as in the LET. It is one setting for every
 * quiz, review and practice, so the quiz page, the first question and Settings all show and change the same choice.
 */
export function CheckChoice() {
  const atEnd = !!useSettings()?.answersAtEnd;
  return (
    <div className="kn-segmented check-choice" role="group" aria-label="When to check answers">
      {(
        [
          [false, 'Check each answer'],
          [true, 'Check at the end'],
        ] as const
      ).map(([end, text]) => (
        <button key={text} type="button" aria-pressed={atEnd === end} onClick={() => saveSettings({ answersAtEnd: end })}>
          {atEnd === end && <Icon name="check" />}
          {text}
        </button>
      ))}
    </div>
  );
}
