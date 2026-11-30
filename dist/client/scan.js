import { isEnglish, normalizeWord } from "./words.js";

const assets = new URL("assets/ocr/", import.meta.url);
let scriptRequest;

function loadEngine() {
  if (!scriptRequest) {
    scriptRequest = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("tesseract.min.js", assets);
      script.onload = () => resolve(window.Tesseract);
      script.onerror = () => {
        script.remove();
        scriptRequest = undefined;
        reject(new Error("OCR 组件加载失败"));
      };
      document.head.append(script);
    });
  }
  return scriptRequest;
}

export async function prepareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const scale = Math.min(1.75, Math.max(0.1, 2000 / longest), 2500 / longest);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function pixelReader(canvas) {
  const { width, height } = canvas;
  const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
  return (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return [255, 0];
    const i = (Math.floor(y) * width + Math.floor(x)) * 4;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b);
    return [0.2126 * r + 0.7152 * g + 0.0722 * b, max - Math.min(r, g, b)];
  };
}

function isHighlight(read, box) {
  const { x0, x1, y0, y1 } = box;
  const h = y1 - y0;
  const w = x1 - x0;
  if (w < 5 || h < 5) return false;
  let marked = 0, background = 0, columns = 0;
  for (let col = 0; col < 14; col++) {
    let hits = 0;
    const x = x0 + w * (col + 0.5) / 14;
    for (let row = 0; row < 8; row++) {
      const [light, chroma] = read(x, y0 + h * (row + 0.5) / 8);
      if (light > 97 && chroma >= 24) hits++;
      const [outsideLight, outsideChroma] = read(x, y0 - h * (.32 + row / 17));
      if (outsideLight > 97 && outsideChroma >= 24) background++;
    }
    marked += hits;
    if (hits >= 3) columns++;
  }
  return columns >= 9 && marked >= 40 && marked - background >= 25;
}

function isUnderline(read, box, lineBottom) {
  const { x0, x1, y0, y1 } = box;
  const h = y1 - y0;
  const w = x1 - x0;
  if (w < 5 || h < 5) return false;
  const start = Math.round(Math.max(y0 + h * .87, Math.min(y1 - 1, lineBottom - h * .14)));
  const stop = Math.ceil(y1 + Math.max(3, h * .43));
  const stride = Math.max(1, Math.floor(w / 42));
  for (let y = start; y <= stop; y++) {
    let count = 0, run = 0, longest = 0, contrast = 0, distance = 0;
    for (let x = x0; x < x1; x += stride) {
      count++;
      const [light, chroma] = read(x, y);
      const [below, belowChroma] = read(x, y + Math.max(2, Math.round(h * .18)));
      const [above, aboveChroma] = read(x, y - Math.max(2, Math.round(h * .19)));
      const edge = Math.min(below, above) - light;
      const colorEdge = chroma - Math.max(belowChroma, aboveChroma);
      if (edge > 30 || colorEdge > 27) {
        run++;
        contrast++;
        longest = Math.max(longest, run);
      } else {
        distance++;
        if (distance > 2) run = 0;
        continue;
      }
      distance = 0;
    }
    if (contrast / count >= .72 && longest / count >= .61) return true;
  }
  return false;
}

function readWords(blocks, read) {
  const entries = new Map();
  for (const block of blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        for (const item of line.words ?? []) {
          const word = normalizeWord(item.text.replace(/^[^a-z]+|[^a-z0-9]+$/gi, ""));
          if (!isEnglish(word) || item.confidence < 38 || !item.bbox) continue;
          const box = item.bbox;
          const highlight = isHighlight(read, box);
          const underline = !highlight && isUnderline(read, box, line.bbox?.y1 ?? box.y1);
          const kind = highlight ? "highlight" : underline ? "underline" : "";
          const entry = entries.get(word) ?? { word, kind: "", boxes: [] };
          if (kind) entry.kind = kind;
          entry.boxes.push({ ...box, kind });
          entries.set(word, entry);
        }
      }
    }
  }
  return [...entries.values()].sort((a, b) => Number(Boolean(b.kind)) - Number(Boolean(a.kind)));
}

export async function recognizeWords(canvas, onProgress) {
  const tesseract = await loadEngine();
  const worker = await tesseract.createWorker("eng", 1, {
    workerBlobURL: false,
    workerPath: new URL("worker.min.js", assets).href,
    corePath: assets.href.replace(/\/$/, ""),
    langPath: assets.href.replace(/\/$/, ""),
    logger: message => onProgress(message.status, message.progress),
  });
  try {
    const read = pixelReader(canvas);
    const first = await worker.recognize(canvas, {}, { text: true, blocks: true });
    let words = readWords(first.data.blocks, read);
    if (words.length < 2) {
      await worker.setParameters({ tessedit_pageseg_mode: tesseract.PSM.SPARSE_TEXT });
      const retry = await worker.recognize(canvas, {}, { text: true, blocks: true });
      const extra = readWords(retry.data.blocks, read);
      if (extra.length > words.length) words = extra;
    }
    return words;
  } finally {
    await worker.terminate();
  }
}

export function drawPreview(original, target, entries, selected) {
  target.width = original.width;
  target.height = original.height;
  const ctx = target.getContext("2d");
  ctx.drawImage(original, 0, 0);
  ctx.lineWidth = Math.max(2, target.width / 500);
  for (const entry of entries) {
    for (const { x0, y0, x1, y1, kind } of entry.boxes) {
      if (!kind && entry.word !== selected) continue;
      ctx.strokeStyle = entry.word === selected ? "#2b7756" : kind === "highlight" ? "#b28418" : "#8062a0";
      ctx.strokeRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    }
  }
}
