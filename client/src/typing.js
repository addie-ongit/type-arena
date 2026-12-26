const SKIPPED_CHAR = "\u200B";

export function wordSpans(text) {
  return [...text.matchAll(/\S+/g)].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
    word: match[0],
  }));
}

export function skipToNextWord(typed, passage) {
  const words = wordSpans(passage);
  const currentWordIndex = words.findIndex(
    ({ start, end }) => typed.length >= start && typed.length < end,
  );
  const nextWordIndex = currentWordIndex >= 0
    ? currentWordIndex + 1
    : words.findIndex(({ start }) => start >= typed.length);
  const nextWord = words[nextWordIndex];
  if (!nextWord) return null;

  const skipped = passage.slice(typed.length, nextWord.start).replace(/\S/g, SKIPPED_CHAR);
  return typed + skipped;
}

export function wrongCharsInCurrentWord(typed, passage) {
  if (!typed || /\s/.test(typed[typed.length - 1])) return 0;

  const typedWords = wordSpans(typed);
  const passageWords = wordSpans(passage);
  const typedWordIndex = typedWords.findIndex(
    ({ start, end }) => typed.length - 1 >= start && typed.length - 1 < end,
  );
  if (typedWordIndex < 0) return 0;

  const typedWord = typedWords[typedWordIndex];
  const passageWord = passageWords[typedWordIndex];
  if (!passageWord) return typedWord.word.length;

  return [...typedWord.word].reduce((wrong, ch, offset) => (
    wrong + (passageWord.word[offset] !== ch ? 1 : 0)
  ), 0);
}

export function isTypedCharCorrect(typed, passage, typedIndex) {
  if (typed[typedIndex] === undefined) return false;

  const typedWords = wordSpans(typed);
  const passageWords = wordSpans(passage);
  const typedWordIndex = typedWords.findIndex(
    ({ start, end }) => typedIndex >= start && typedIndex < end,
  );

  if (typedWordIndex < 0) return /\s/.test(typed[typedIndex]);

  const passageWord = passageWords[typedWordIndex];
  if (!passageWord) return false;

  const typedWord = typedWords[typedWordIndex];
  const offset = typedIndex - typedWord.start;
  return typedWord.word[offset] === passageWord.word[offset];
}

export function isPassageCharCorrect(typed, passage, passageIndex) {
  if (passageIndex >= typed.length) return false;
  if (/\s/.test(passage[passageIndex])) return true;

  const passageWords = wordSpans(passage);
  const typedWords = wordSpans(typed);
  const passageWordIndex = passageWords.findIndex(
    ({ start, end }) => passageIndex >= start && passageIndex < end,
  );

  if (passageWordIndex < 0) return typed[passageIndex] === passage[passageIndex];

  const passageWord = passageWords[passageWordIndex];
  const typedWord = typedWords[passageWordIndex];
  if (!typedWord) return false;

  const offset = passageIndex - passageWord.start;
  return typedWord.word[offset] === passageWord.word[offset];
}
