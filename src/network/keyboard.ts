export type KeyboardMode = 'letters' | 'symbols' | 'more';
export type ShiftState = 'off' | 'once' | 'caps';

export interface KeyboardState {
  mode: KeyboardMode;
  shift: ShiftState;
}

export type KeyAction =
  | { type: 'char'; char: string }
  | { type: 'backspace' }
  | { type: 'space' }
  | { type: 'shift' }
  | { type: 'mode'; mode: KeyboardMode };

export const MAX_INPUT = 64;

export const LAYOUTS: Record<KeyboardMode, string[]> = {
  letters: ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'],
  symbols: ['1234567890', '-/:;()$&@"', ".,?!'_#%*+", '=<>[]{}'],
  more: ['~`|\\^', '[]{}<>', '#%*+=_', '.,?!\'"'],
};

export const INITIAL_KEYBOARD: KeyboardState = { mode: 'letters', shift: 'off' };

export function displayChar(char: string, state: KeyboardState): string {
  return state.mode === 'letters' && state.shift !== 'off' ? char.toUpperCase() : char;
}

export function pressKey(value: string, state: KeyboardState, action: KeyAction): { value: string; state: KeyboardState } {
  switch (action.type) {
    case 'char': {
      if (value.length >= MAX_INPUT) return { value, state };
      const next = value + displayChar(action.char, state);
      return { value: next, state: state.shift === 'once' ? { ...state, shift: 'off' } : state };
    }
    case 'space':
      return value.length >= MAX_INPUT ? { value, state } : { value: `${value} `, state };
    case 'backspace':
      return { value: value.slice(0, -1), state };
    case 'shift':
      return { value, state: { ...state, shift: state.shift === 'off' ? 'once' : state.shift === 'once' ? 'caps' : 'off' } };
    case 'mode':
      return { value, state: { mode: action.mode, shift: 'off' } };
  }
}

export function typeableCharacters(): Set<string> {
  const chars = new Set<string>([' ']);
  for (const row of Object.values(LAYOUTS).flat()) {
    for (const char of row) {
      chars.add(char);
      chars.add(char.toUpperCase());
    }
  }
  return chars;
}
