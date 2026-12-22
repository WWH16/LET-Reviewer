import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { failureText, saveError } from './saveError';

const full = new Dexie.QuotaExceededError('The storage is full');

describe('saveError', () => {
  it('says to free some space when the storage is full', () => {
    expect(saveError(full)).toBe('Could not save your last change. Free some space on this device, then try again.');
  });

  // Dexie wraps the reason: an aborted transaction in `inner`, a failed change of many rows in `failures`.
  it('finds a full storage inside the errors that wrap it', () => {
    const wrapped = [new Dexie.AbortError('Transaction aborted', full), new Dexie.ModifyError('Error modifying objects', [full]), new Dexie.BulkError('1 of 2 failed', { 1: full })];
    for (const e of wrapped) expect(saveError(e)).toMatch(/Free some space/);
  });

  it('says to reload for any other failure', () => {
    expect(saveError(new Dexie.DatabaseClosedError('Database has been closed'))).toBe('Could not save your last change. Reload the app, then try again.');
    expect(saveError(undefined)).toMatch(/Reload the app/);
  });

  it('names what was not saved', () => {
    expect(saveError(full, 'this answer')).toBe('Could not save this answer. Free some space on this device, then try again.');
  });
});

describe('failureText', () => {
  it('speaks for the database’s own errors', () => {
    expect(failureText(full)).toBe(saveError(full));
    expect(failureText(new Dexie.ModifyError('Error modifying objects', [full]))).toBe(saveError(full));
  });

  // A skipped view transition also rejects with an AbortError, and nothing failed to save there.
  it('says nothing about any other failure', () => {
    expect(failureText(new DOMException('Transition was skipped', 'AbortError'))).toBeNull();
    expect(failureText(new TypeError('Failed to fetch'))).toBeNull();
    expect(failureText(undefined)).toBeNull();
  });
});
