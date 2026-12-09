import { isEnglish, normalizeWord } from "./words.js";
import { prepareImage } from "./scan.js";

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
const customAvatarItem = { id: "custom", name: "我的照片", cost: 0 };
const tabs = { portraits: "头像", frames: "头像挂件", themes: "背景与壁纸" };

const dataImagePattern = /^data:image\/(?:webp|jpeg);base64,[a-z0-9+/=]+$/i;
const avatarMaxBytes = 50_000;
const wallpaperMaxBytes = 520_000;

export function isCustomAvatar(value) {
  return typeof value === "string" && dataImagePattern.test(value) && value.length <= avatarMaxBytes;
}

export function isCustomWallpaper(value) {
  return typeof value === "string" && dataImagePattern.test(value) && value.length <= wallpaperMaxBytes;
}

function clampNumber(value, fallback, min, max) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.round(num))) : fallback;
}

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
  const customAvatar = isCustomAvatar(stored?.customAvatar) ? stored.customAvatar : "";
  const customWallpaper = isCustomWallpaper(stored?.customWallpaper) ? stored.customWallpaper : "";
  const avatar = stored?.avatar === "custom" && customAvatar
    ? "custom"
    : avatars.find(item => item.id === stored?.avatar && unlocked(owned, item))?.id ?? "cat";
  const result = {
    theme: Object.hasOwn(themes, stored?.theme) ? stored.theme : "charcoal",
    avatar,
    frame: frames.find(item => item.id === stored?.frame && unlocked(owned, item))?.id ?? "plain",
    credited,
    owned,
  };
  if (customAvatar) result.customAvatar = customAvatar;
  if (customWallpaper) {
    result.customWallpaper = customWallpaper;
    result.wallpaperOpacity = clampNumber(stored?.wallpaperOpacity, 28, 10, 70);
    result.wallpaperBlur = clampNumber(stored?.wallpaperBlur, 0, 0, 16);
  }
  return result;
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
  if (id === "custom") {
    return appearance.customAvatar ? { ...appearance, avatar: "custom" } : null;
  }
  const item = items.find(item => item.id === id);
  if (!item) return null;
  const slot = avatars.includes(item) ? "avatar" : "frame";
  if (unlocked(appearance.owned, item)) return { ...appearance, [slot]: id };
  if (availablePoints(appearance) < item.cost) return null;
  return { ...appearance, [slot]: id, owned: { ...appearance.owned, [id]: item.cost } };
}

function isSupportedImageFile(file) {
  if (!file) return false;
  return /^image\/(png|jpe?g|webp|(?:x-ms-)?bmp)$/i.test(file.type)
    || (file.type === "" && /\.(png|jpe?g|webp|bmp)$/i.test(file.name));
}

function encodeCanvas(canvas, quality) {
  const webp = canvas.toDataURL("image/webp", quality);
  return webp.startsWith("data:image/webp;") ? webp : canvas.toDataURL("image/jpeg", Math.max(0.45, quality - 0.05));
}

async function encodeAvatarFile(file) {
  if (!isSupportedImageFile(file) || file.size > 15 * 1024 * 1024) {
    throw new Error("请选择小于 15 MB 的 PNG、JPG、WEBP 或 BMP 图片。");
  }
  const source = await prepareImage(file);
  const side = Math.min(source.width, source.height);
  const sx = Math.floor((source.width - side) / 2);
  const sy = Math.floor((source.height - side) / 2);
  const canvas = document.createElement("canvas");
  for (const [size, quality] of [[256, 0.84], [220, 0.76], [180, 0.7], [144, 0.62]]) {
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(source, sx, sy, side, side, 0, 0, size, size);
    const candidate = encodeCanvas(canvas, quality);
    if (isCustomAvatar(candidate)) return candidate;
  }
  throw new Error("图片压缩后仍超出头像存储上限，请换一张图片。");
}

async function encodeWallpaperFile(file) {
  if (!isSupportedImageFile(file) || file.size > 20 * 1024 * 1024) {
    throw new Error("请选择小于 20 MB 的 PNG、JPG、WEBP 或 BMP 图片。");
  }
  const source = await prepareImage(file);
  const canvas = document.createElement("canvas");
  const longest = Math.max(source.width, source.height);
  for (const [maxEdge, quality] of [[1600, 0.8], [1440, 0.72], [1280, 0.64], [1080, 0.56], [900, 0.48]]) {
    const scale = Math.min(1, maxEdge / longest);
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const candidate = encodeCanvas(canvas, quality);
    if (isCustomWallpaper(candidate)) return candidate;
  }
  throw new Error("图片压缩后仍超出壁纸存储上限，请换一张图片。");
}

function avatarMarkup(avatar, frame) {
  return `<span aria-hidden="true" class="avatar" data-avatar="${avatar}" data-frame="${frame}"><span class="avatar-portrait"></span></span>`;
}

export function mountWardrobe(panel, dialog, getAppearance, saveAppearance, notify = () => {}) {
  const balance = document.querySelector("#wardrobe-points");
  const preview = dialog.querySelector("#wardrobe-preview");
  const heading = dialog.querySelector("h2");
  const description = dialog.querySelector("#wardrobe-description");
  const apply = dialog.querySelector("#wardrobe-apply");
  let selected;
  let tab = "portraits";
  let busy = false;

  function itemCard(item, slot, appearance) {
    const isAvatar = slot === "avatar";
    const equipped = appearance[slot] === item.id;
    const status = equipped ? "使用中" : item.id === "custom" ? "已上传" : !item.cost ? "免费" : unlocked(appearance.owned, item) ? "已拥有" : `${item.cost} 积分`;
    return `<button type="button" class="look-card" data-look-item="${item.id}" aria-pressed="${equipped}" aria-label="预览${item.name}，${status}">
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
      const hasWallpaper = Boolean(appearance.customWallpaper);
      const opacity = appearance.wallpaperOpacity ?? 28;
      const blur = appearance.wallpaperBlur ?? 0;
      content = `
        <section class="look-section" aria-label="背景主题">
          <h2>配色主题</h2>
          <div class="look-grid">${Object.entries(themes).map(([id, name]) => `
            <button type="button" class="look-card" data-look-theme="${id}" aria-pressed="${appearance.theme === id}">
              <span class="look-art theme-art" data-swatch="${id}" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="look-label"><strong>${name}</strong>${appearance.theme === id ? '<small class="equipped">使用中</small>' : ""}</span>
            </button>`).join("")}</div>
        </section>
        <section class="look-section custom-media-section" aria-labelledby="custom-wallpaper-title">
          <div class="custom-media-head">
            <h2 id="custom-wallpaper-title">自定义壁纸</h2>
            <div class="custom-media-actions">
              <button type="button" class="secondary" id="import-wallpaper-btn" ${busy ? "disabled" : ""}>${hasWallpaper ? "更换壁纸" : "导入壁纸"}</button>
              ${hasWallpaper ? '<button type="button" class="text-button muted" id="clear-wallpaper-btn">移除壁纸</button>' : ""}
              <input type="file" id="custom-wallpaper-input" accept="image/png,image/jpeg,image/webp,image/bmp" hidden>
            </div>
          </div>
          ${hasWallpaper ? `
            <div class="wallpaper-editor">
              <div class="wallpaper-thumb" aria-label="当前自定义壁纸预览"></div>
              <div class="wallpaper-controls">
                <label class="range-field">
                  <span>壁纸可见度 <strong id="wallpaper-opacity-value">${opacity}%</strong></span>
                  <input type="range" id="wallpaper-opacity" min="10" max="70" step="2" value="${opacity}">
                </label>
                <label class="range-field">
                  <span>背景柔化 <strong id="wallpaper-blur-value">${blur}px</strong></span>
                  <input type="range" id="wallpaper-blur" min="0" max="16" step="1" value="${blur}">
                </label>
              </div>
            </div>` : '<p class="custom-media-empty">可导入本地图片作为整个界面的背景壁纸，自动适配当前深浅配色。</p>'}
        </section>`;
    } else if (tab === "portraits") {
      const hasCustom = Boolean(appearance.customAvatar);
      content = `
        <section class="look-section custom-media-section" aria-labelledby="custom-avatar-title">
          <div class="custom-media-head">
            <h2 id="custom-avatar-title">自定义照片</h2>
            <div class="custom-media-actions">
              <button type="button" class="secondary" id="import-avatar-btn" ${busy ? "disabled" : ""}>${hasCustom ? "更换照片" : "导入照片"}</button>
              ${hasCustom ? '<button type="button" class="text-button muted" id="clear-avatar-btn">移除照片</button>' : ""}
              <input type="file" id="custom-avatar-input" accept="image/png,image/jpeg,image/webp,image/bmp" hidden>
            </div>
          </div>
          ${hasCustom
            ? `<div class="look-grid portrait-grid">${itemCard(customAvatarItem, "avatar", appearance)}</div>`
            : '<p class="custom-media-empty">导入本地照片作为头像，自动居中裁切为圆形并支持搭配全部头像挂件。</p>'}
        </section>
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
    if (dialog.open && selected) showSelection();
  }

  function showSelection() {
    const appearance = getAppearance();
    const isCustom = selected.id === "custom";
    const isAvatar = isCustom || avatars.includes(selected);
    const equipped = appearance[isAvatar ? "avatar" : "frame"] === selected.id;
    const owned = isCustom ? Boolean(appearance.customAvatar) : unlocked(appearance.owned, selected);
    const missing = Math.max(0, selected.cost - availablePoints(appearance));
    heading.textContent = selected.name;
    preview.innerHTML = avatarMarkup(isAvatar ? selected.id : appearance.avatar, isAvatar ? appearance.frame : selected.id);
    description.textContent = equipped ? "正在使用" : isCustom ? "已上传的自选照片" : !selected.cost ? "免费使用" : owned ? "已拥有" : `${selected.cost} 积分${missing ? ` · 还差 ${missing} 积分` : ""}`;
    apply.hidden = equipped;
    apply.disabled = !owned && missing > 0;
    apply.textContent = owned ? "使用" : "兑换并使用";
  }

  async function handleAvatarUpload(file) {
    if (!file || busy) return;
    busy = true;
    render();
    try {
      const dataUrl = await encodeAvatarFile(file);
      const appearance = getAppearance();
      if (saveAppearance({ ...appearance, customAvatar: dataUrl, avatar: "custom" })) {
        notify("已导入并应用自定义头像");
      }
    } catch (error) {
      notify(error?.message || "无法读取这张照片，请换一张图片重试。");
    } finally {
      busy = false;
      render();
    }
  }

  async function handleWallpaperUpload(file) {
    if (!file || busy) return;
    busy = true;
    render();
    try {
      const dataUrl = await encodeWallpaperFile(file);
      const appearance = getAppearance();
      const next = {
        ...appearance,
        customWallpaper: dataUrl,
        wallpaperOpacity: appearance.wallpaperOpacity ?? 28,
        wallpaperBlur: appearance.wallpaperBlur ?? 0,
      };
      if (saveAppearance(next)) {
        notify("已导入并应用自定义壁纸");
      }
    } catch (error) {
      notify(error?.message || "无法读取这张壁纸，请换一张图片重试。");
    } finally {
      busy = false;
      render();
    }
  }

  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.id === "import-avatar-btn") {
      panel.querySelector("#custom-avatar-input")?.click();
      return;
    }
    if (button.id === "clear-avatar-btn") {
      const appearance = { ...getAppearance() };
      delete appearance.customAvatar;
      if (appearance.avatar === "custom") appearance.avatar = "cat";
      if (saveAppearance(appearance)) {
        notify("已移除自定义头像");
        render();
      }
      return;
    }
    if (button.id === "import-wallpaper-btn") {
      panel.querySelector("#custom-wallpaper-input")?.click();
      return;
    }
    if (button.id === "clear-wallpaper-btn") {
      const appearance = { ...getAppearance() };
      delete appearance.customWallpaper;
      delete appearance.wallpaperOpacity;
      delete appearance.wallpaperBlur;
      if (saveAppearance(appearance)) {
        notify("已移除自定义壁纸");
        render();
      }
      return;
    }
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
    const id = button.dataset.lookItem;
    selected = id === "custom" ? customAvatarItem : items.find(item => item.id === id);
    if (selected) {
      showSelection();
      dialog.showModal();
    }
  });

  panel.addEventListener("input", event => {
    const target = event.target;
    if (target.id === "wallpaper-opacity") {
      const value = clampNumber(target.value, 28, 10, 70);
      document.documentElement.style.setProperty("--wallpaper-opacity", (value / 100).toFixed(2));
      const label = panel.querySelector("#wallpaper-opacity-value");
      if (label) label.textContent = `${value}%`;
    } else if (target.id === "wallpaper-blur") {
      const value = clampNumber(target.value, 0, 0, 16);
      document.documentElement.style.setProperty("--wallpaper-blur", `${value}px`);
      const label = panel.querySelector("#wallpaper-blur-value");
      if (label) label.textContent = `${value}px`;
    }
  });

  panel.addEventListener("change", event => {
    const target = event.target;
    if (target.id === "custom-avatar-input") {
      const [file] = target.files;
      target.value = "";
      void handleAvatarUpload(file);
    } else if (target.id === "custom-wallpaper-input") {
      const [file] = target.files;
      target.value = "";
      void handleWallpaperUpload(file);
    } else if (target.id === "wallpaper-opacity") {
      const appearance = getAppearance();
      if (!appearance.customWallpaper) return;
      saveAppearance({ ...appearance, wallpaperOpacity: clampNumber(target.value, 28, 10, 70) });
    } else if (target.id === "wallpaper-blur") {
      const appearance = getAppearance();
      if (!appearance.customWallpaper) return;
      saveAppearance({ ...appearance, wallpaperBlur: clampNumber(target.value, 0, 0, 16) });
    }
  });

  apply.addEventListener("click", () => {
    const next = equipItem(getAppearance(), selected.id);
    if (next && saveAppearance(next)) {
      dialog.close();
      render();
      panel.querySelector(`[data-look-item="${selected.id}"]`)?.focus();
    } else if (next) {
      description.textContent = "浏览器无法保存装扮，请释放空间后重试。";
    }
  });

  return render;
}
