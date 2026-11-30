import { isEnglish, normalizeWord } from "./words.js";

const themes = {
  charcoal: "炭黑",
  ocean: "深海蓝",
  plum: "烟紫",
  ivory: "雾白",
};
const avatars = [
  { id: "cat", name: "翻书猫", cost: 0 },
  { id: "owl", name: "夜读鸮", cost: 6 },
  { id: "rabbit", name: "围巾兔", cost: 12 },
  { id: "fox", name: "追星狐", cost: 18, animated: true },
];
const frames = [
  { id: "plain", name: "原始头像", cost: 0 },
  { id: "ember", name: "余火", cost: 5 },
  { id: "orbit", name: "星轨", cost: 10, animated: true },
  { id: "mist", name: "山雾", cost: 15 },
];
const items = [...avatars, ...frames];

export function readAppearance(stored, words, books) {
  const earned = stored
    ? (Array.isArray(stored.credited) ? stored.credited : [])
    : [...words.filter(entry => entry?.correct > 0).map(entry => entry.word),
       ...books.flatMap(book => book.learned)];
  const credited = [...new Set(earned.filter(word => typeof word === "string")
    .map(normalizeWord).filter(word => word.length <= 100 && isEnglish(word)))];
  const owned = Array.isArray(stored?.owned) ? stored.owned : [];
  const unlocked = items.filter(item => !item.cost || owned.includes(item.id));
  return {
    theme: Object.hasOwn(themes, stored?.theme) ? stored.theme : "charcoal",
    avatar: avatars.find(item => item.id === stored?.avatar && unlocked.includes(item))?.id ?? "cat",
    frame: frames.find(item => item.id === stored?.frame && unlocked.includes(item))?.id ?? "plain",
    credited,
    owned: unlocked.filter(item => item.cost).map(item => item.id),
  };
}

export function availablePoints(appearance) {
  const spent = items.reduce((sum, item) => sum + (appearance.owned.includes(item.id) ? item.cost : 0), 0);
  return Math.max(0, appearance.credited.length - spent);
}

export function creditWord(appearance, input) {
  const word = normalizeWord(input);
  if (word.length > 100 || !isEnglish(word) || appearance.credited.includes(word)) return appearance;
  return { ...appearance, credited: [...appearance.credited, word] };
}

function unlocked(appearance, item) {
  return item.cost === 0 || appearance.owned.includes(item.id);
}

export function equipItem(appearance, id) {
  const item = items.find(item => item.id === id);
  if (!item) return null;
  const slot = avatars.includes(item) ? "avatar" : "frame";
  if (unlocked(appearance, item)) return { ...appearance, [slot]: id };
  if (availablePoints(appearance) < item.cost) return null;
  return { ...appearance, [slot]: id, owned: [...appearance.owned, id] };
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

  function itemCard(item, slot, appearance) {
    const isAvatar = slot === "avatar";
    const equipped = appearance[slot] === item.id;
    const status = equipped ? "使用中" : unlocked(appearance, item) ? "已拥有" : `${item.cost} 积分`;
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
    panel.innerHTML = `
      <section class="look-section" aria-labelledby="themes-title">
        <h2 id="themes-title">背景主题</h2>
        <div class="look-grid">${Object.entries(themes).map(([id, name]) => `
          <button type="button" class="look-card" data-look-theme="${id}" aria-pressed="${appearance.theme === id}">
            <span class="look-art theme-art" data-swatch="${id}" aria-hidden="true"><i></i><i></i><i></i></span>
            <span class="look-label"><strong>${name}</strong>${appearance.theme === id ? '<small class="equipped">使用中</small>' : ""}</span>
          </button>`).join("")}</div>
      </section>
      <section class="look-section" aria-labelledby="avatars-title">
        <h2 id="avatars-title">头像</h2>
        <div class="look-grid">${avatars.map(item => itemCard(item, "avatar", appearance)).join("")}</div>
      </section>
      <section class="look-section" aria-labelledby="frames-title">
        <h2 id="frames-title">头像挂件</h2>
        <div class="look-grid">${frames.map(item => itemCard(item, "frame", appearance)).join("")}</div>
      </section>`;
    if (dialog.open) showSelection();
  }

  function showSelection() {
    const appearance = getAppearance();
    const isAvatar = avatars.includes(selected);
    const equipped = appearance[isAvatar ? "avatar" : "frame"] === selected.id;
    const owned = unlocked(appearance, selected);
    const missing = Math.max(0, selected.cost - availablePoints(appearance));
    heading.textContent = selected.name;
    preview.innerHTML = avatarMarkup(isAvatar ? selected.id : appearance.avatar, isAvatar ? appearance.frame : selected.id);
    description.textContent = equipped ? "正在使用" : owned ? "已拥有" : `${selected.cost} 积分${missing ? ` · 还差 ${missing} 积分` : ""}`;
    apply.hidden = equipped;
    apply.disabled = !owned && missing > 0;
    apply.textContent = owned ? "使用" : "兑换并使用";
  }

  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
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
