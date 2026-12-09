import { isEnglish, normalizeWord } from "./words.js";

const themes = {
  charcoal: "Claude 炭夜",
  ivory: "Claude 暖纸",
  ocean: "深海石板",
  plum: "暮色烟紫",
};
const avatars = [
  { id: "cat", name: "翻书猫", cost: 0 },
  { id: "panda", name: "竹林小熊猫", cost: 0 },
  { id: "chinchilla", name: "蘑菇龙猫", cost: 0 },
  { id: "duck", name: "雨帽鸭", cost: 0 },
  { id: "alpaca", name: "针织羊驼", cost: 0 },
  { id: "raccoon", name: "浣熊侦探", cost: 0 },
  { id: "whale", name: "鲸船长", cost: 30 },
  { id: "owl", name: "夜读鸮", cost: 35, legacyCost: 6 },
  { id: "rabbit", name: "围巾兔", cost: 50, legacyCost: 12 },
  { id: "dormouse", name: "月帽睡鼠", cost: 60 },
  { id: "fox", name: "追星狐", cost: 70, legacyCost: 18, animated: true },
  { id: "axolotl", name: "粉鳃蝾螈", cost: 85 },
  { id: "frog", name: "池塘蛙", cost: 95 },
  { id: "penguin", name: "耳罩企鹅", cost: 110 },
  { id: "wolf", name: "霜原狼", cost: 130 },
  { id: "fennec", name: "沙丘耳廓狐", cost: 150 },
  { id: "koi", name: "鎏金锦鲤", cost: 170, animated: true },
  { id: "dragon", name: "烛火小龙", cost: 195 },
  { id: "cloud", name: "晚霞云灵", cost: 220, animated: true },
  { id: "leopard", name: "雪岭豹", cost: 260 },
];
const frames = [
  { id: "plain", name: "无挂件", cost: 0 },
  { id: "ember", name: "余火", cost: 25, legacyCost: 5 },
  { id: "mist", name: "山雾", cost: 35, legacyCost: 15 },
  { id: "sakura", name: "枝头樱", cost: 45 },
  { id: "stamp", name: "远方来信", cost: 55 },
  { id: "orbit", name: "星轨", cost: 65, legacyCost: 10, animated: true },
  { id: "diving", name: "深潜舷窗", cost: 75 },
  { id: "library", name: "夜间书房", cost: 90 },
  { id: "forest", name: "林地秘语", cost: 105 },
  { id: "frost", name: "初雪晶环", cost: 125 },
  { id: "moon", name: "月下灯笼", cost: 145, animated: true },
  { id: "arcade", name: "霓虹街机", cost: 175, animated: true },
  { id: "aurora", name: "极光缎带", cost: 210, animated: true },
];
const items = [...avatars, ...frames];
const tabs = { portraits: "头像", frames: "头像挂件", themes: "背景主题" };

export function readAppearance(stored, words, books) {
  const earned = stored
    ? (Array.isArray(stored.credited) ? stored.credited : [])
    : [...words.filter(entry => entry?.correct > 0).map(entry => entry.word),
       ...books.flatMap(book => book.learned)];
  const credited = [...new Set(earned.filter(word => typeof word === "string")
    .map(normalizeWord).filter(word => word.length <= 100 && isEnglish(word)))];
  const storedItems = stored?.owned;
  const owned = {};
  for (const item of items) {
    if (Array.isArray(storedItems) && item.legacyCost && storedItems.includes(item.id)) {
      owned[item.id] = item.legacyCost;
    } else if (!Array.isArray(storedItems) && storedItems && Object.hasOwn(storedItems, item.id)) {
      const paid = storedItems[item.id];
      if (item.cost && (paid === item.cost || (item.legacyCost && paid === item.legacyCost))) owned[item.id] = paid;
    }
  }
  return {
    theme: Object.hasOwn(themes, stored?.theme) ? stored.theme : "charcoal",
    avatar: avatars.find(item => item.id === stored?.avatar && unlocked(owned, item))?.id ?? "cat",
    frame: frames.find(item => item.id === stored?.frame && unlocked(owned, item))?.id ?? "plain",
    credited,
    owned,
  };
}

export function availablePoints(appearance) {
  const spent = Object.values(appearance.owned).reduce((sum, paid) => sum + paid, 0);
  return Math.max(0, appearance.credited.length - spent);
}

export function creditWord(appearance, input) {
  const word = normalizeWord(input);
  if (word.length > 100 || !isEnglish(word) || appearance.credited.includes(word)) return appearance;
  return { ...appearance, credited: [...appearance.credited, word] };
}

function unlocked(owned, item) {
  return item.cost === 0 || Object.hasOwn(owned, item.id);
}

export function equipItem(appearance, id) {
  const item = items.find(item => item.id === id);
  if (!item) return null;
  const slot = avatars.includes(item) ? "avatar" : "frame";
  if (unlocked(appearance.owned, item)) return { ...appearance, [slot]: id };
  if (availablePoints(appearance) < item.cost) return null;
  return { ...appearance, [slot]: id, owned: { ...appearance.owned, [id]: item.cost } };
}

function avatarMarkup(avatar, frame) {
  return `<span aria-hidden="true" class="avatar" data-avatar="${avatar}" data-frame="${frame}"><span class="avatar-portrait"></span></span>`;
}

export function mountWardrobe(panel, dialog, getAppearance, saveAppearance) {
  const balance = document.querySelector("#wardrobe-points");
  const preview = dialog.querySelector("#wardrobe-preview");
  const heading = dialog.querySelector("h2");
  const description = dialog.querySelector("#wardrobe-description");
  const apply = dialog.querySelector("#wardrobe-apply");
  let selected;
  let tab = "portraits";

  function itemCard(item, slot, appearance) {
    const isAvatar = slot === "avatar";
    const equipped = appearance[slot] === item.id;
    const status = equipped ? "使用中" : !item.cost ? "免费" : unlocked(appearance.owned, item) ? "已拥有" : `${item.cost} 积分`;
    return `<button type="button" class="look-card" data-look-item="${item.id}" aria-label="预览${item.name}，${status}">
      <span class="look-art ${isAvatar ? "portrait-art" : "frame-art"}" data-art="${item.id}">
        ${isAvatar ? "" : avatarMarkup(appearance.avatar, item.id)}
        ${item.animated ? '<span class="motion-tag">动态</span>' : ""}
      </span>
      <span class="look-label"><strong>${item.name}</strong><small${equipped ? ' class="equipped"' : ""}>${status}</small></span>
    </button>`;
  }

  function render() {
    const appearance = getAppearance();
    balance.textContent = availablePoints(appearance);
    let content;
    if (tab === "themes") {
      content = `<section class="look-section" aria-label="背景主题">
        <div class="look-grid">${Object.entries(themes).map(([id, name]) => `
          <button type="button" class="look-card" data-look-theme="${id}" aria-pressed="${appearance.theme === id}">
            <span class="look-art theme-art" data-swatch="${id}" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="look-label"><strong>${name}</strong>${appearance.theme === id ? '<small class="equipped">使用中</small>' : ""}</span>
          </button>`).join("")}</div>
      </section>`;
    } else if (tab === "portraits") {
      content = `
        <section class="look-section" aria-labelledby="free-avatars-title">
          <h2 id="free-avatars-title">免费头像</h2>
          <div class="look-grid portrait-grid">${avatars.filter(item => !item.cost).map(item => itemCard(item, "avatar", appearance)).join("")}</div>
        </section>
        <section class="look-section" aria-labelledby="reward-avatars-title">
          <h2 id="reward-avatars-title">积分头像</h2>
          <div class="look-grid portrait-grid">${avatars.filter(item => item.cost).map(item => itemCard(item, "avatar", appearance)).join("")}</div>
        </section>`;
    } else {
      content = `<section class="look-section" aria-label="头像挂件">
        <div class="look-grid frame-grid">${frames.map(item => itemCard(item, "frame", appearance)).join("")}</div>
      </section>`;
    }
    panel.innerHTML = `<div class="look-tabs" role="group" aria-label="装扮类别">
      ${Object.entries(tabs).map(([id, label]) => `<button type="button" data-look-tab="${id}" aria-pressed="${tab === id}">${label}</button>`).join("")}
    </div>${content}`;
    if (dialog.open) showSelection();
  }

  function showSelection() {
    const appearance = getAppearance();
    const isAvatar = avatars.includes(selected);
    const equipped = appearance[isAvatar ? "avatar" : "frame"] === selected.id;
    const owned = unlocked(appearance.owned, selected);
    const missing = Math.max(0, selected.cost - availablePoints(appearance));
    heading.textContent = selected.name;
    preview.innerHTML = avatarMarkup(isAvatar ? selected.id : appearance.avatar, isAvatar ? appearance.frame : selected.id);
    description.textContent = equipped ? "正在使用" : !selected.cost ? "免费使用" : owned ? "已拥有" : `${selected.cost} 积分${missing ? ` · 还差 ${missing} 积分` : ""}`;
    apply.hidden = equipped;
    apply.disabled = !owned && missing > 0;
    apply.textContent = owned ? "使用" : "兑换并使用";
  }

  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const category = button.dataset.lookTab;
    if (category) {
      if (category === tab) return;
      tab = category;
      render();
      panel.querySelector(`[data-look-tab="${tab}"]`).focus();
      return;
    }
    const theme = button.dataset.lookTheme;
    if (theme) {
      const appearance = getAppearance();
      if (theme !== appearance.theme && saveAppearance({ ...appearance, theme })) {
        render();
        panel.querySelector(`[data-look-theme="${theme}"]`).focus();
      }
      return;
    }
    selected = items.find(item => item.id === button.dataset.lookItem);
    if (selected) {
      showSelection();
      dialog.showModal();
    }
  });
  apply.addEventListener("click", () => {
    const next = equipItem(getAppearance(), selected.id);
    if (next && saveAppearance(next)) {
      dialog.close();
      render();
      panel.querySelector(`[data-look-item="${selected.id}"]`).focus();
    } else if (next) {
      description.textContent = "浏览器无法保存装扮，请释放空间后重试。";
    }
  });
  return render;
}
