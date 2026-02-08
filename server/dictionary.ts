import { readFileSync } from "fs";
import { join } from "path";

let wordSet: Set<string> | null = null;

export function loadDictionary(): Set<string> {
  if (wordSet) return wordSet;
  
  const wordsPath = join(process.cwd(), "server", "words.txt");
  const content = readFileSync(wordsPath, "utf-8");
  wordSet = new Set(
    content
      .split(/\r?\n/)
      .map(w => w.trim().toUpperCase())
      .filter(w => w.length >= 2)
  );
  
  console.log(`Dictionary loaded: ${wordSet.size} words (TWL06)`);
  return wordSet;
}

export function isValidWord(word: string): boolean {
  const dict = loadDictionary();
  return dict.has(word.toUpperCase());
}

export function getDictionary(): Set<string> {
  return loadDictionary();
}
