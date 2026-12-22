/** "1 question", "3 questions". */
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : word.endsWith('z') ? 'zes' : 's'}`;
