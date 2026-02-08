import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

let wordSet: Set<string> | null = null;

const VALID_TWO_LETTER_WORDS = new Set([
  "AA", "AB", "AD", "AE", "AG", "AH", "AI", "AL", "AM", "AN",
  "AR", "AS", "AT", "AW", "AX", "AY",
  "BA", "BE", "BI", "BO", "BY",
  "DA", "DE", "DI", "DO",
  "ED", "EF", "EH", "EL", "EM", "EN", "ER", "ES", "ET", "EW", "EX",
  "FA", "FE",
  "GI", "GO",
  "HA", "HE", "HI", "HM", "HO",
  "ID", "IF", "IN", "IS", "IT",
  "JO",
  "KA", "KI",
  "LA", "LI", "LO",
  "MA", "ME", "MI", "MM", "MO", "MU", "MY",
  "NA", "NE", "NO", "NU",
  "OD", "OE", "OF", "OH", "OI", "OK", "OM", "ON", "OP", "OR", "OS", "OW", "OX", "OY",
  "PA", "PE", "PI", "PO",
  "QI",
  "RE",
  "SH", "SI", "SO",
  "TA", "TI", "TO",
  "UH", "UM", "UN", "UP", "US", "UT",
  "WE", "WO",
  "XI", "XU",
  "YA", "YE", "YO", "YW",
  "ZA", "ZO",
]);

const VOWELS = new Set(["A", "E", "I", "O", "U", "Y"]);

function hasVowel(word: string): boolean {
  for (const ch of word) {
    if (VOWELS.has(ch)) return true;
  }
  return false;
}

export function loadDictionary(): Set<string> {
  if (wordSet) return wordSet;
  
  const wordsPath = join(dirname(fileURLToPath(import.meta.url)), "words.txt");
  const content = readFileSync(wordsPath, "utf-8");
  
  const rawWords = content
    .split(/\r?\n/)
    .map(w => w.trim().toUpperCase())
    .filter(w => w.length >= 2 && /^[A-Z]+$/.test(w));

  wordSet = new Set<string>();
  
  for (const word of rawWords) {
    if (word.length === 2) {
      if (VALID_TWO_LETTER_WORDS.has(word)) {
        wordSet.add(word);
      }
    } else {
      if (hasVowel(word)) {
        wordSet.add(word);
      }
    }
  }
  
  console.log(`Dictionary loaded: ${wordSet.size} words`);
  return wordSet;
}

export function isValidWord(word: string): boolean {
  const dict = loadDictionary();
  return dict.has(word.toUpperCase());
}

export function getDictionary(): Set<string> {
  return loadDictionary();
}
