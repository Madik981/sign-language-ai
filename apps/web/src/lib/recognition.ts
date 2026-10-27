/** ML integration contract. The application never manufactures recognition events.
 * Manual text remains a separate source; only a reviewed adapter may emit commits.
 */
export type RecognitionToken = {
  id: string;
  kind: 'letter' | 'word' | 'spelling';
  text: string;
  signId?: string;
  modelVersion: string;
  dictionaryVersion: string;
  startMs: number;
  endMs: number;
};
export type RecognitionEvent =
  | { id: string; type: 'hypothesis'; text: string | null }
  | { id: string; type: 'token_committed'; token: RecognitionToken }
  | { id: string; type: 'word_completed' }
  | { id: string; type: 'correction'; tokenId: string; text: string }
  | { id: string; type: 'delete'; tokenId: string }
  | { id: string; type: 'undo' }
  | { id: string; type: 'mode_changed'; mode: 'letter' | 'word' | 'sentence' }
  | { id: string; type: 'utterance_completed' }
  | { id: string; type: 'unavailable'; reason: string };
type Snapshot = { committed: RecognitionToken[]; spelling: RecognitionToken[]; completed: boolean };
export type RecognitionState = Snapshot & {
  hypothesis: string | null;
  mode: 'letter' | 'word' | 'sentence';
  seen: string[];
  reason: string | null;
  undo: Snapshot[];
};
export const initialRecognitionState: RecognitionState = {
  committed: [],
  spelling: [],
  completed: false,
  hypothesis: null,
  mode: 'word',
  seen: [],
  reason: 'model_not_connected',
  undo: [],
};
export function reduceRecognition(
  state: RecognitionState,
  event: RecognitionEvent,
): RecognitionState {
  if (state.seen.includes(event.id)) return state;
  const next = { ...state, seen: [...state.seen, event.id] };
  const snapshot = () => ({
    committed: state.committed,
    spelling: state.spelling,
    completed: state.completed,
  });
  const remember = () => ({ ...next, undo: [...state.undo.slice(-49), snapshot()] });
  switch (event.type) {
    case 'hypothesis':
      return { ...next, hypothesis: event.text };
    case 'mode_changed':
      return { ...next, mode: event.mode, hypothesis: null };
    case 'unavailable':
      return { ...next, reason: event.reason, hypothesis: null };
    case 'token_committed':
      if (state.completed) return next;
      if (
        state.committed.some((t) => t.id === event.token.id) ||
        state.spelling.some((t) => t.id === event.token.id)
      )
        return next;
      if (event.token.kind !== 'letter' && state.spelling.length)
        return { ...next, reason: 'finish_spelling_first' };
      return {
        ...remember(),
        hypothesis: null,
        reason: null,
        ...(event.token.kind === 'letter'
          ? { spelling: [...state.spelling, event.token] }
          : { committed: [...state.committed, event.token] }),
      };
    case 'word_completed': {
      if (!state.spelling.length || state.completed) return next;
      const first = state.spelling[0],
        last = state.spelling[state.spelling.length - 1];
      const word: RecognitionToken = {
        ...first,
        id: event.id,
        kind: 'spelling',
        text: state.spelling.map((t) => t.text).join(''),
        endMs: last.endMs,
      };
      return {
        ...remember(),
        committed: [...state.committed, word],
        spelling: [],
        reason: null,
        hypothesis: null,
      };
    }
    case 'correction':
      return {
        ...remember(),
        committed: state.committed.map((t) =>
          t.id === event.tokenId ? { ...t, text: event.text } : t,
        ),
        spelling: state.spelling.map((t) =>
          t.id === event.tokenId ? { ...t, text: event.text } : t,
        ),
      };
    case 'delete':
      return {
        ...remember(),
        committed: state.committed.filter((t) => t.id !== event.tokenId),
        spelling: state.spelling.filter((t) => t.id !== event.tokenId),
      };
    case 'undo': {
      const previous = state.undo.at(-1);
      return previous
        ? { ...next, ...previous, undo: state.undo.slice(0, -1), hypothesis: null }
        : next;
    }
    case 'utterance_completed':
      return state.spelling.length
        ? { ...next, reason: 'finish_spelling_first' }
        : { ...remember(), completed: true, hypothesis: null };
  }
}
