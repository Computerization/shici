import { isEnglish, normalizeWord } from "./words.js";

const satId = "sat-1120";
const dayMs = 86_400_000;
const partOfSpeech = /^(?:adj|adv|v(?:\.?[ti])?|n|prep|pron|conj|int)\.?\s*$/i;
const trailingPartOfSpeech = /\s+(?:adj|adv|v(?:\.?[ti])?|n|prep|pron|conj|int)\.\s*$/i;
let satEntries;

export function readWordbooks(raw) {
  return Array.isArray(raw) ? raw : [{ id: satId, name: "SAT 词汇", source: satId, learned: [] }];
}

export async function bookEntries(book) {
  if (book.source !== satId) return book.entries;
  if (!satEntries) {
    satEntries = fetch(new URL("./assets/sat-1120.json", import.meta.url))
      .then(response => {
        if (!response.ok) throw Error("SAT 词书暂时无法加载，请重试。");
        return response.json();
      })
      .then(entries => entries.map(([word, meaning]) => ({ word, meaning })))
      .catch(error => { satEntries = undefined; throw error; });
  }
  return satEntries;
}

export function parseBookText(text) {
  const entries = new Map();
  const add = (input, gloss = "") => {
    const word = normalizeWord(input.trim().replace(trailingPartOfSpeech, ""));
    if (word.length > 100 || !isEnglish(word)) return;
    const existing = entries.get(word);
    const meaning = gloss.trim().slice(0, 400);
    if (!existing || (!existing.meaning && meaning)) entries.set(word, { word, meaning });
  };
  for (const original of text.normalize("NFKC").split(/\r?\n/)) {
    const line = original.trim().replace(/^\d+[.)、:\s-]+\s*/, "");
    if (!line) continue;
    const cells = line.split(/\t+|\s*[,;，；]\s*/);
    if (cells.length > 1 && /\p{Script=Han}/u.test(cells.slice(1).join(""))) {
      add(cells[0], cells.slice(1).join("；"));
      continue;
    }
    const firstHan = line.search(/\p{Script=Han}/u);
    if (firstHan > 0) {
      const word = line.slice(0, firstHan).replace(/\s+(?:v\.t\.|v\.i\.|adj\.|adv\.|n\.|v\.|prep\.)\s*$/i, "").replace(/[\s,:：—–-]+$/, "");
      add(word, line.slice(firstHan));
    } else {
      for (const cell of cells) {
        if (cell.trim().split(/\s+/).length > 4) continue;
        add(cell);
      }
    }
  }
  return [...entries.values()];
}

function gap(item, previous) {
  return previous ? item.x - previous.x - previous.width : 0;
}

function pageRows(items) {
  const text = items.filter(item => item.str?.trim() && Array.isArray(item.transform)).map(item => ({
    text: item.str.trim(), x: item.transform[4], y: item.transform[5], width: item.width,
  })).sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const item of text) {
    const last = rows.at(-1);
    if (last && Math.abs(last.y - item.y) < 2.8) last.items.push(item);
    else rows.push({ y: item.y, items: [item] });
  }
  return rows.map(row => {
    row.items.sort((a, b) => a.x - b.x);
    const cells = [];
    row.items.forEach((item, index) => {
      const distance = gap(item, row.items[index - 1]);
      const afterRowNumber = cells.length === 1 && /^\d+\.?$/.test(cells[0]) && /^[a-z]/i.test(item.text);
      if (!index || distance > 8 || afterRowNumber) cells.push(item.text);
      else cells[cells.length - 1] += (distance > 1 ? " " : "") + item.text;
    });
    return cells;
  });
}

export async function readBookPdf(file, onPage) {
  const pdf = await import("./assets/pdfjs/pdf.min.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("./assets/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
  const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, disableFontFace: true });
  try {
    const doc = await task.promise;
    const numbered = [];
    const other = [];
    for (let index = 1; index <= doc.numPages; index++) {
      const page = await doc.getPage(index);
      const { items } = await page.getTextContent();
      for (const cells of pageRows(items)) {
        if (/^\d+$/.test(cells[0]) && cells[1]) {
          const meaning = cells.slice(2).find(cell => /\p{Script=Han}/u.test(cell));
          numbered.push(cells[1] + (meaning ? "\t" + meaning : ""));
        } else if (!/^list\s*\d*$/i.test(cells.join("")) && !partOfSpeech.test(cells[0])) {
          const meaning = cells.findIndex(cell => /\p{Script=Han}/u.test(cell));
          if (meaning > 0 && isEnglish(normalizeWord(cells[0]))) other.push(cells[0] + "\t" + cells[meaning]);
          else if (cells.length === 1) other.push(cells[0]);
        }
      }
      page.cleanup();
      onPage(index, doc.numPages);
    }
    return parseBookText((numbered.length ? numbered : other).join("\n"));
  } finally {
    await task.destroy();
  }
}

export function planWordbook(entries, existing, input) {
  const { start, cycle, studyDays, total } = input;
  const first = Date.parse(start + "T00:00:00Z");
  const learned = new Set(existing ?? []);
  const remaining = entries.filter(entry => !learned.has(entry.word));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(first) || new Date(first).toISOString().slice(0, 10) !== start) {
    throw Error("请选择有效的开始日期。");
  }
  if (![cycle, studyDays, total].every(Number.isInteger) || cycle < 1 || cycle > 730 || studyDays < 1 || studyDays > cycle) {
    throw Error("学习天数应介于 1 和总周期之间，总周期最多 730 天。");
  }
  if (total < studyDays || total > remaining.length) {
    throw Error(`本期词数至少等于学习天数，目前还有 ${remaining.length} 个未学词。`);
  }
  const chunks = new Map();
  let offset = 0;
  for (let index = 0; index < studyDays; index++) {
    const day = studyDays === 1 ? 0 : Math.round(index * (cycle - 1) / (studyDays - 1));
    const size = Math.floor(total / studyDays) + Number(index < total % studyDays);
    chunks.set(day, remaining.slice(offset, offset + size).map(entry => entry.word));
    offset += size;
  }
  return {
    start, cycle, studyDays, total,
    days: Array.from({ length: cycle }, (_, index) => ({
      date: new Date(first + index * dayMs).toISOString().slice(0, 10),
      words: chunks.get(index) ?? [],
    })),
  };
}
