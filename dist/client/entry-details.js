import { mnemonicFor } from "./mnemonics.js";

export function renderEntryDetails(entry, safe, definitions = []) {
  const { root, sound, related, note } = mnemonicFor(entry);
  const aids = root || sound || related.length || note;
  const seen = new Set();
  const glosses = [];
  for (const [label, text] of definitions) {
    if (!text) continue;
    const key = text.normalize("NFKC").replace(/\s+/g, "");
    if (seen.has(key)) continue;
    seen.add(key);
    glosses.push(`<div class="entry-definition"><h3>${safe(label)}</h3><p class="meaning-list">${safe(text)}</p></div>`);
  }
  return `
    ${entry.lemma && entry.lemma !== entry.word ? `<p class="panel-message">词形原形 · ${safe(entry.lemma)}</p>` : ""}
    ${glosses.length ? glosses.join("") : `<p class="meaning-list">${safe(entry.meaning)}</p>`}
    ${entry.example ? `<p class="example-sentence" lang="en">${safe(entry.example)}</p>` : ""}
    <section class="memory-aids" aria-label="辅助记忆">
      <div class="aid-heading"><h3>辅助记忆</h3><button class="text-button" type="button" data-entry-note="${safe(entry.word)}">${note ? "编辑助记" : "写一条助记"}</button></div>
      ${aids ? `<dl class="aid-list">
        ${root ? `<div class="aid-row"><dt>词根构词</dt><dd>${safe(root)}</dd></div>` : ""}
        ${sound ? `<div class="aid-row"><dt>谐音联想</dt><dd>${safe(sound)} <small>· 发音以朗读为准</small></dd></div>` : ""}
        ${related.length ? `<div class="aid-row"><dt>关联词</dt><dd class="aid-links">${related.map(word => `<button class="inline-term" type="button" data-related-word="${safe(word)}">${safe(word)}</button>`).join("")}</dd></div>` : ""}
        ${note ? `<div class="aid-row"><dt>我的助记</dt><dd>${safe(note)}</dd></div>` : ""}
      </dl>` : '<p class="muted">可以把你想到的词根、画面或联想记在这里。</p>'}
    </section>`;
}
