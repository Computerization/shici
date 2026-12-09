const curated = {
  serendipity: {
    phonetic: "ˌserənˈdɪpəti",
    meaning: "n. 意外的好运；偶然发现好事的机缘",
    example: "Finding that little bookshop was pure serendipity.",
    aliases: ["不期而遇的幸运", "偶然的幸运", "意外之喜", "机缘巧合", "偶然发现美好事物"],
  },
  resilient: {
    phonetic: "rɪˈzɪliənt",
    meaning: "adj. 有韧性的；能从挫折中恢复的；有弹性的",
    example: "She stayed resilient through a difficult year.",
    aliases: ["坚韧", "抗挫折能力强", "适应力强", "恢复力强", "抗压能力强", "复原力强"],
  },
  ephemeral: {
    phonetic: "ɪˈfemərəl",
    meaning: "adj. 短暂的；转瞬即逝的",
    example: "The morning mist was beautiful but ephemeral.",
    aliases: ["昙花一现", "稍纵即逝", "持续时间很短"],
  },
  meticulous: {
    phonetic: "məˈtɪkjələs",
    meaning: "adj. 一丝不苟的；非常细心的",
    example: "She kept meticulous notes during the experiment.",
    aliases: ["细致", "细致入微", "严谨细致"],
  },
};

const equivalent = [
  ["坚韧", "有韧性", "坚忍", "韧性强"],
  ["有弹性", "富有弹性", "弹性好"],
  ["恢复力强", "复原力强", "容易恢复", "能恢复", "能够恢复", "可以恢复"],
  ["短暂", "转瞬即逝", "稍纵即逝", "短促", "昙花一现"],
  ["细致", "细心", "仔细", "一丝不苟", "精细周密"],
  ["快乐", "愉快", "高兴", "开心", "欢喜"],
  ["忧伤", "悲伤", "难过", "伤心", "悲哀"],
  ["迅速", "快速", "飞快", "急速"],
  ["平静", "安静", "宁静", "静谧"],
  ["大量", "许多", "很多", "众多"],
  ["巨大", "庞大", "硕大"],
  ["微小", "细小", "很小"],
  ["容易", "简单", "轻易"],
  ["困难", "艰难", "不容易", "费劲"],
  ["勇敢", "英勇", "无畏", "有勇气"],
  ["聪明", "机智", "聪慧", "有智慧"],
  ["美丽", "漂亮", "好看", "美观"],
  ["帮助", "协助", "帮忙"],
  ["提升", "提高", "改善", "改进"],
  ["重要", "要紧", "重大的"],
  ["必要", "必需", "不可缺少", "不可或缺"],
  ["谨慎", "慎重", "审慎", "小心"],
  ["好奇", "有好奇心", "求知欲强"],
  ["含糊", "模糊", "不明确", "含混", "模棱两可"],
  ["普遍存在", "无处不在", "到处都有", "随处可见"],
  ["感激", "感谢", "感恩"],
  ["希望", "期望", "盼望"],
  ["开始", "起始", "开端", "起头"],
  ["结束", "终结", "终止", "完结"],
  ["同意", "赞同", "认可"],
  ["拒绝", "回绝", "谢绝"],
  ["获得", "取得", "得到"],
  ["决定", "作出决定", "下定决心"],
  ["解释", "说明", "阐释", "讲解"],
  ["描述", "描绘", "形容"],
  ["发现", "发觉", "察觉"],
  ["坚持", "持续下去", "不放弃"],
  ["缓解", "减轻", "纾解"],
  ["不可避免", "无法避免", "必然"],
  ["罕见", "少见", "稀有", "不常见"],
  ["慷慨", "大方", "不吝啬"],
  ["勤奋", "勤劳", "勤勉", "用功"],
  ["充足", "足够", "充分", "充裕"],
  ["可靠", "可信赖", "可依靠", "值得信赖"],
  ["保持", "维持", "保有"],
  ["扩大", "扩展", "扩张"],
  ["减少", "降低", "缩减"],
  ["精确", "准确", "精准"],
  ["适应", "适应环境"],
  ["启发", "启迪", "启示"],
  ["持久", "长久", "长期持续"],
  ["精力充沛", "活力充足", "有活力"],
];

const shards = new Map();
const synonymIndex = new Map(equivalent.flatMap(group => group.map(term => [normalizeMeaning(term), normalizeMeaning(group[0])])));

export function normalizeWord(text) {
  return text.normalize("NFKC").trim().toLowerCase().replace(/[‘’]/g, "'").replace(/[‐‑–—]/g, "-").replace(/\s+/g, " ");
}

export const isEnglish = word => /^[a-z][a-z0-9]*(?:[-' ./][a-z0-9]+)*$/.test(word);

function getShard(word) {
  const bucket = word.slice(0, 2).replace(/[^a-z].*$/, "");
  if (!shards.has(bucket)) {
    const request = fetch(new URL(`dictionary/${bucket}.gz`, import.meta.url))
      .then(async response => {
        if (response.status === 404) return {};
        if (!response.ok) throw new Error("无法读取词典");
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
          const decoded = new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
          return new Response(decoded).json();
        }
        return JSON.parse(new TextDecoder().decode(bytes));
      })
      .catch(error => { shards.delete(bucket); throw error; });
    shards.set(bucket, request);
  }
  return shards.get(bucket);
}

function parseEntry(word, raw) {
  const [meaning, phonetic, lemma] = raw;
  return { word, meaning, phonetic, lemma, aliases: [] };
}

function baseForms(word) {
  const forms = [];
  if (word.length > 4) {
    forms.push(word.replace(/ies$/, "y"), word.replace(/ied$/, "y"), word.replace(/ves$/, "f"));
    for (const ending of ["ing", "ed", "er", "est"]) {
      if (!word.endsWith(ending)) continue;
      const base = word.slice(0, -ending.length);
      forms.push(base, base + "e", base.replace(/(.)\1$/, "$1"));
    }
  }
  if (word.length > 3) forms.push(word.replace(/es$/, ""), word.replace(/s$/, ""));
  return [...new Set(forms)].filter(form => form !== word && form.length > 2);
}

export async function searchWord(word) {
  if (Object.hasOwn(curated, word)) return { word, ...curated[word] };
  const shard = await getShard(word);
  if (Object.hasOwn(shard, word)) return parseEntry(word, shard[word]);
  for (const form of baseForms(word)) {
    if (Object.hasOwn(curated, form)) return { word, lemma: form, ...curated[form] };
    const candidates = await getShard(form);
    if (Object.hasOwn(candidates, form)) return { ...parseEntry(form, candidates[form]), word, lemma: form };
  }
  return null;
}

function normalizeMeaning(text) {
  return text.normalize("NFKC")
    .replace(/\([^)]*\)|\[[^\]]*\]|【[^】]*】/g, "")
    .replace(/^(?:(?:n|v|vt|vi|adj|adv|prep|pron|conj|int|num|abbr|art|aux|pl)\.\s*)+/i, "")
    .replace(/^[…\.]+|[\s。.!！？?]/g, "")
    .replace(/^意思是|^指的是|^表示|^意思为/g, "")
    .replace(/^(?:很|特别|非常)(?=.{2,}$)/, "")
    .replace(/(?:的样子|的状态|的特点|的)$/, "");
}

export function meaningParts(text) {
  return text.split(/[\n;；、,，/／]+/).map(term => term.trim()).filter(Boolean);
}

export function gradeAnswer(answer, entry) {
  const understood = term => {
    const normalized = normalizeMeaning(term);
    return synonymIndex.get(normalized) || normalized;
  };
  const expected = new Set(meaningParts(entry.meaning).concat(entry.aliases ?? []).map(understood).filter(Boolean));
  return meaningParts(answer).some(part => /\p{Script=Han}/u.test(part) && expected.has(understood(part)));
}
