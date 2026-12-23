import { useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { useQuestionMap, useSettings } from '../../db/hooks';
import { getSettings, saveSettings } from '../../db/repo';
import { PARTS, partsFor } from '../../domain/let-config';
import { counts } from '../../domain/quiz';
import { subjectId, subjectsOf } from '../../domain/subjects';
import type { Area, Subject } from '../../domain/types';
import { btn } from '../../ui/btn';
import { leaveRow } from '../../ui/focus';
import { useAnnounce } from '../../ui/Status';
import { FieldError, describedBy } from '../../ui/FieldError';
import { MajorHint } from '../settings/MajorHint';
import { Page } from '../../ui/Page';

/**
 * Her subjects in each part, one step from Quizzes. Renaming keeps the id, so quizzes stay attached; a subject that
 * still has questions cannot be removed.
 */
export function Subjects() {
  const s = useSettings();
  const qmap = useQuestionMap();
  const crumbs = [{ to: '/quizzes', label: 'Quizzes' }];
  if (!s || !qmap) return <Page title="Subjects" crumbs={crumbs}>{null}</Page>;

  const live = [...qmap.values()].filter(counts);
  const save = (area: Area, list: Subject[]) => saveSettings({ subjects: { ...s.subjects, [area]: list } });

  return (
    <Page title="Subjects" wide crumbs={crumbs}>
      <p className="muted">
        Name the subjects in each part. Quizzes, mock exams and Stats all follow this list.
      </p>
      <MajorHint level={s.level} />
      {/* The parts pair up on wide screens. */}
      <div className="halves">
      {partsFor(s.level).map((area) => {
        const list = subjectsOf(area, s.subjects, live);
        return (
          <section key={area} className="tile" aria-labelledby={`sj-${area}`}>
            <h2 id={`sj-${area}`}>
              {PARTS[area].name}
              {area === 'Major' && s.major ? `: ${s.major}` : ''}
            </h2>
            <NameList
              id={`sj-${area}`}
              word="subject"
              items={list}
              used={(x) => live.filter((q) => q.area === area && q.subarea === x.id).length}
              onChange={(next) => save(area, next)}
              onRestore={async (x, at) => {
                // Undo puts it back where it was, in the list as it is now.
                const now = subjectsOf(area, (await getSettings()).subjects, live);
                if (!now.some((y) => y.id === x.id)) save(area, [...now.slice(0, at), x, ...now.slice(at)]);
              }}
            />
          </section>
        );
      })}
      </div>
    </Page>
  );
}

/**
 * One list of names, read as plain rows: each name with its count, Rename and Remove. Rename opens a field on
 * that row only (Enter saves, Escape cancels). Remove takes an unused name off at once, with Undo; a name still
 * in use says why it stays.
 */
function NameList({
  id,
  word,
  items,
  used,
  onChange,
  onRestore,
}: {
  id: string;
  word: string;
  items: Subject[];
  used: (x: Subject) => number;
  onChange: (next: Subject[]) => void;
  onRestore: (x: Subject, at: number) => void;
}) {
  const announce = useAnnounce();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  /** What is wrong with one row, shown under it: a rename that clashes, or a name that cannot go yet. */
  const [error, setError] = useState<{ row: string; text: string } | null>(null);
  const [addError, setAddError] = useState('');
  /** Spoken, not shown: the new row is in sight, and a message would cover the box she types the next one in. */
  const [added, setAdded] = useState('');
  const taken = (name: string, except?: string) => items.some((x) => x.id !== except && x.name.toLowerCase() === name.toLowerCase());
  const newId = `${id}-new`;

  const add = (e: FormEvent) => {
    e.preventDefault();
    const name = draft.trim();
    const problem = !name ? `Type a name for the new ${word}.` : taken(name) ? `${name} is already here.` : '';
    if (problem) {
      setAddError(problem);
      document.getElementById(newId)?.focus();
      return;
    }
    setAddError('');
    setDraft('');
    onChange([...items, { id: subjectId(name, new Set(items.map((x) => x.id))), name }]);
    setAdded(`${name} added`);
  };
  const remove = (x: Subject, n: number, button: HTMLElement) => {
    if (n > 0) return setError({ row: x.id, text: `${x.name} still has ${n} question${n === 1 ? '' : 's'}. Remove its quizzes first.` });
    setError(null);
    setAdded('');
    leaveRow(button);
    const at = items.findIndex((y) => y.id === x.id);
    onChange(items.filter((y) => y.id !== x.id));
    announce(`${x.name} removed`, () => onRestore(x, at));
  };
  /** Ends a rename and puts focus back on that subject's Rename button, once its row is live again. */
  const close = (sid: string) => {
    flushSync(() => setEditing(null));
    document.getElementById(`${id}-rename-${sid}`)?.focus();
  };
  const rename = (e: FormEvent<HTMLFormElement>, x: Subject) => {
    e.preventDefault();
    const clean = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    if (clean && clean !== x.name && taken(clean, x.id)) return setError({ row: x.id, text: `${clean} is already here.` });
    setError(null);
    close(x.id);
    if (clean && clean !== x.name) onChange(items.map((y) => (y.id === x.id ? { ...y, name: clean } : y)));
  };

  return (
    <div className="stack">
      {items.length === 0 && <p className="caption">No {word}s yet.</p>}
      {items.length > 0 && (
        <ul className="list">
          {items.map((x) => {
            const n = used(x);
            const row = `${id}-${x.id}`;
            const wrong = error?.row === x.id ? error.text : '';
            return (
              <li key={x.id} className="name-cell">
                {/* The row stays in the cell, hidden, under its rename field: the cell keeps its height, so no row moves. */}
                <div className="spread name-row" inert={editing === x.id}>
                  <span className="stack-sm">
                    <span className="setting-name">{x.name}</span>
                    <span className="caption">{n ? `${n} question${n === 1 ? '' : 's'}` : 'No quizzes yet'}</span>
                  </span>
                  <span className="row">
                    <button type="button" id={`${id}-rename-${x.id}`} className={`${btn.quiet} kn-btn--sm`} aria-label={`Rename ${x.name}`} onClick={() => (setError(null), setEditing(x.id))}>
                      Rename
                    </button>
                    <button type="button" className={`${btn.quiet} kn-btn--sm`} aria-label={`Remove ${x.name}`} onClick={(e) => remove(x, n, e.currentTarget)}>
                      Remove
                    </button>
                  </span>
                </div>
                {editing === x.id && (
                  <form className="spread name-row" onSubmit={(e) => rename(e, x)}>
                    <input
                      className="kn-input"
                      name="name"
                      type="text"
                      aria-label={`New name for ${x.name}`}
                      aria-invalid={!!wrong}
                      aria-describedby={describedBy(row, wrong)}
                      defaultValue={x.name}
                      onInput={() => setError(null)}
                      autoFocus
                      onKeyDown={(e) => e.key === 'Escape' && close(x.id)}
                    />
                    <span className="row">
                      <button type="submit" className={btn.secondary}>
                        Save
                      </button>
                      <button type="button" className={btn.quiet} onClick={() => close(x.id)}>
                        Cancel
                      </button>
                    </span>
                  </form>
                )}
                <FieldError input={row} text={wrong} alert />
              </li>
            );
          })}
        </ul>
      )}
      <form className="kn-field" onSubmit={add} noValidate>
        <label htmlFor={newId}>New {word}</label>
        <div className="row add-row">
          <input
            className="kn-input"
            id={newId}
            type="text"
            aria-invalid={!!addError}
            aria-describedby={describedBy(newId, addError)}
            value={draft}
            onChange={(e) => (setDraft(e.target.value), setAddError(''), setAdded(''))}
            onBlur={() => {
              const name = draft.trim();
              if (name && taken(name)) setAddError(`${name} is already here.`);
            }}
          />
          <button type="submit" className={btn.secondary}>
            Add {word}
          </button>
        </div>
        <FieldError input={newId} text={addError} />
        <span className="sr-only" role="status">
          {added}
        </span>
      </form>
    </div>
  );
}
