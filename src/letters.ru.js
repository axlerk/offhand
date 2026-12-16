// Russian letter deck. weight is the penalty for a letter left in hand:
// the easier a letter is to start a word with, the more it costs.
// Letters that rarely or never start a word (Ё, Й, Ъ, Ы, Ь) are left out.
(function (root) {
  'use strict';
  const letters = [
    { letter: 'П', weight: 3, count: 9 },
    { letter: 'С', weight: 3, count: 9 },
    { letter: 'К', weight: 3, count: 9 },
    { letter: 'В', weight: 3, count: 7 },
    { letter: 'М', weight: 3, count: 7 },
    { letter: 'Н', weight: 3, count: 6 },
    { letter: 'Б', weight: 3, count: 6 },
    { letter: 'Т', weight: 3, count: 6 },
    { letter: 'Р', weight: 3, count: 6 },
    { letter: 'Д', weight: 3, count: 6 },
    { letter: 'О', weight: 2, count: 5, vowel: true },
    { letter: 'А', weight: 2, count: 5, vowel: true },
    { letter: 'Г', weight: 2, count: 5 },
    { letter: 'Л', weight: 2, count: 5 },
    { letter: 'З', weight: 2, count: 4 },
    { letter: 'Ш', weight: 2, count: 3 },
    { letter: 'Ч', weight: 2, count: 3 },
    { letter: 'Х', weight: 2, count: 3 },
    { letter: 'Ф', weight: 2, count: 3 },
    { letter: 'И', weight: 2, count: 3, vowel: true },
    { letter: 'У', weight: 2, count: 3, vowel: true },
    { letter: 'Ж', weight: 1, count: 2 },
    { letter: 'Е', weight: 1, count: 2, vowel: true },
    { letter: 'Э', weight: 1, count: 2, vowel: true },
    { letter: 'Я', weight: 1, count: 2, vowel: true },
    { letter: 'Ц', weight: 1, count: 2 },
    { letter: 'Ю', weight: 1, count: 1, vowel: true },
    { letter: 'Щ', weight: 1, count: 1 },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = letters;
  else root.NavskidkuLetters = letters;
})(typeof self !== 'undefined' ? self : this);
