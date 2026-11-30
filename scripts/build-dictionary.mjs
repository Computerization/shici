import { createReadStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createInterface } from "node:readline";
import { gzipSync } from "node:zlib";
import { isEnglish, normalizeWord } from "../dist/client/words.js";

const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/build-dictionary.mjs path-to-ecdict.csv");

function csvFields(line) {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^",]*))/g)]
    .map(match => match[1]?.replace(/""/g, '"') ?? match[2]);
}

const shards = new Map();
const lines = createInterface({ input: createReadStream(source, { encoding: "utf8" }), crlfDelay: Infinity });
let count = 0;
for await (const line of lines) {
  const [rawWord, phonetic, , translation, , , , , , , exchange] = csvFields(line);
  const word = normalizeWord(rawWord ?? "");
  if (!isEnglish(word) || word.length > 100 || !/\p{Script=Han}/u.test(translation ?? "")) continue;
  const bucket = word.slice(0, 2).replace(/[^a-z].*$/, "");
  if (!shards.has(bucket)) shards.set(bucket, Object.create(null));
  const shard = shards.get(bucket);
  const lemma = normalizeWord(exchange?.match(/(?:^|\/)0:([^/]+)/)?.[1] ?? "");
  const meaning = translation.replace(/\\n/g, "\n").replace(/\n\[(?:网络|例句)\].*$/gm, "").trim();
  if (!meaning || Object.hasOwn(shard, word)) continue;
  shard[word] = lemma && isEnglish(lemma) && lemma !== word ? [meaning, phonetic, lemma] : [meaning, phonetic];
  count++;
}

if (count < 10000) throw new Error(`Only ${count} entries read. Confirm that the source CSV is complete.`);
const destination = new URL("../dist/client/dictionary/", import.meta.url);
await mkdir(destination, { recursive: true });
for (const [bucket, entries] of shards) {
  await writeFile(new URL(`${bucket}.gz`, destination), gzipSync(JSON.stringify(entries), { level: 9 }));
}
console.log(`Prepared ${count} entries in ${shards.size} dictionary files.`);
