# Rules for every translation of the FFBE Companion

The site is a companion (database, calculators, guides) for the mobile RPG Final Fantasy Brave Exvius (FFBE). Readers are players.
Accuracy comes first: a sentence that says something slightly different from the English is an error, even if it reads well.

1. Use the glossary of the language (`glossary.<lang>.md`). It comes from the game's own official texts. Never swap a glossary term for a nicer word.
2. `{0}`, `{1}` are values put in by the code: a number, a name, a date, sometimes a word that is translated separately. Keep every one exactly once. You may move them.
3. `<0>`, `<1>` are elements inside the sentence (a bold number, a link, a button, a picture). Keep every one exactly once. You may move them. `<0>` has no closing tag.
4. Keep as they are: numbers, `7★`, `+3`, `A–Z`, file names, folder names, commands, web addresses, "FFBE", "Exvius Offline", "GitHub", "Docker", "Android", "Firefox", names of people and projects.
5. Keep the punctuation that joins pieces: a text that starts with `· ` or `, ` or `(` or ends with `:` is a piece of a longer line. Use the language's normal form of it (Japanese `：` `、` `（ ）`).
6. Buttons and labels are short. A translation longer than about 1.6 times the English on a button, tab, table heading or menu needs a shorter wording.
7. Address the reader the way the style section of the glossary says, the same way everywhere.
8. Do not add, explain or leave anything out. No emoji, no exclamation marks that the English does not have.
9. If a text is ambiguous, open the source line given in `at` (the files are in `site/app/` and `site/games/ffbe/game.json`) and see how it is used. Do not guess.
10. If a text is not for readers (a code value, a CSS class, a file pattern), give `null`.
