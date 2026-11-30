const roots = {
  resilient: "re-（回、向后）＋ salire（跳）。想象被压弯的枝条弹回来，记住「有韧性的、能恢复的」。",
  tenuous: "tenu- 表示「细薄」，也见于 attenuate（使变弱）。一根细线勉强撑住重量，对应「薄弱的、站不住脚的」。",
  localized: "local（本地的）→ localize（限制在某地）→ localized（局部的）。",
  explicable: "联想 explicate（阐明）与 explicit（清楚明确的）。把一个难懂的解释逐层摊开，就是「可解释的」。",
  misconstrue: "mis-（错误地）＋ construe（理解、解释），合起来是「误解、曲解」。",
  undergo: "under（在下、承受）＋ go（走过）。想象从下面穿过一段艰难路程，记住「经历、经受」。",
  benevolent: "bene-（好、善）＋ vol-（意愿）。心里希望别人过得好，所以是「仁慈的、善意的」。",
  reinforce: "re-（再、加强）＋ enforce 中的 force（力量）。给旧桥再加一根梁，就是「加固、加强」。",
  fruitless: "fruit（果实、成果）＋ -less（没有的）。忙了一季没结一个果实，就是「徒劳的」。",
  abundant: "和 abundance（大量）结对。想象水从装满的杯子里溢出来，记住「丰富的、大量的」。",
  counterbalance: "counter-（反向、抵消）＋ balance（平衡）。天平一端放上反向配重，就是「抵消、平衡」。",
  accredit: "cred- 与相信、信用有关，也见于 credit 和 credible。给某个机构信用背书，就是「认可、认证」。",
  incredulous: "in-（不）＋ cred-（相信）。听了消息还一脸不相信，记住「不肯相信的」。",
  credible: "cred-（相信）＋ -ible（可以……的）。可以相信，所以是「可信的」。",
  credulous: "cred-（相信）。联想到没有追问就轻易相信别人，记住「轻信的」。",
  ambivalent: "ambi-（两边）＋ val-（力量、价值）。两种感受都在拉你，记住「矛盾的、犹豫的」。",
  benevolence: "bene-（善）＋ vol-（意愿）。对别人的善意，就是「仁慈、善行」。",
  magnanimous: "magn-（大）＋ anim-（心、精神）。心胸很大，所以「宽宏大量」。",
  contiguous: "con-（一起）＋ tig-（接触）。两块地的边界碰在一起，就是「相邻的」。",
  ubiquitous: "联想 ubi- 表示「哪里」。问到哪里都能看到它，记住「无处不在的」。",
  superfluous: "super-（超过）＋ flu-（流）。水流超过杯口，超出来的部分就是「多余的」。",
  circumvent: "circum-（围绕）＋ vent-（来、走）。绕到障碍物侧面，记住「避开、规避」。",
  mitigate: "与 mitigation（减轻、缓解）一起记。把过强的风调小一档，记住「减轻、缓和」。",
  introspective: "intro-（向内）＋ spect-（看）。把视线转向自己，就是「内省的」。",
  retrospective: "retro-（向后）＋ spect-（看）。回头看已经发生的事，所以是「回顾的」。",
  anachronistic: "chron- 和时间有关。把手机放到古代画卷里，就是「时代错置的」。",
  ephemeral: "和 ephemerality（短暂性）成组。联想晨雾天亮后散去，记住「短暂的」。",
  philanthropy: "phil-（爱）＋ anthrop-（人）。关心他人的公益行为，就是「慈善」。",
  anthropomorphic: "anthrop-（人）＋ morph-（形状）。给非人事物人的形象或性格，就是「拟人化的」。",
  serendipity: "和 serendipitous（偶然发现好事的）一起记。原本只是避雨，却无意找到一家好书店。",
};

const sounds = {
  aloof: "loof 可借「路」做声音钩子。想象隔着一条路也不愿靠近，回想「疏远的」。",
  ponder: "pon- 可借「胖」的声音来记。想象胖猫托着下巴想了很久，对应「仔细思考」。",
  humble: "借「憨伯」做声音钩子。憨伯做成了事也不夸自己，记住「谦逊的」。",
  candid: "can- 借「坦」做声音钩子。想象有人坦坦荡荡说出自己的观点，回想「坦率的」。",
  gloom: "借「咕噜」做声音钩子。闷雷咕噜一声，天色转暗，记住「阴暗、忧郁」。",
  timid: "ti- 借「提」做声音钩子。想象小心翼翼地提着灯往前走，记住「胆怯的」。",
};

const pairs = {
  resilient: ["resilience", "resistant"], serendipity: ["serendipitous", "coincidence"],
  tenuous: ["tenacious", "attenuate"], surmise: ["assume", "speculate"],
  explicable: ["inexplicable", "explicate"], sporadic: ["intermittent", "occasional"],
  localized: ["localize", "locality"], obtrusive: ["intrusive", "unobtrusive"],
  benevolent: ["malevolent", "benevolence"], meticulous: ["fastidious", "scrupulous"],
  candid: ["candor", "cynical"], contiguous: ["continuous", "consecutive"],
  credible: ["credulous", "incredible"], credulous: ["credible", "incredulous"],
  incredulous: ["incredible", "credulous"], complement: ["compliment", "supplement"],
  compliment: ["complement"], elicit: ["illicit"], illicit: ["elicit"],
  affect: ["effect"], effect: ["affect"], discrete: ["discreet"], discreet: ["discrete"],
  allude: ["elude", "allusion"], elude: ["allude"], adapt: ["adopt", "adept"],
  adaptative: ["adaptive", "adoptive"], reluctant: ["reticent"], reticent: ["reluctant"],
  precede: ["proceed", "precedent"], empirical: ["empiricism", "imperial"],
  flaunt: ["flout"], flout: ["flaunt"], eminent: ["imminent"], imminent: ["eminent"],
  derogatory: ["derogate", "denigrate"], aesthetic: ["ascetic"], ascetic: ["aesthetic"],
  comprehensive: ["comprehensible", "comprehension"], latent: ["patent"],
  anomalous: ["anomaly", "anonymous"], anonymous: ["anomalous"], ephemeral: ["ephemerality", "transient"],
  mitigate: ["mitigation", "alleviate"], invalidate: ["validate", "validity"],
};

export function mnemonicFor(entry) {
  const word = entry.lemma ?? entry.word;
  const root = Object.hasOwn(roots, word) ? roots[word] : "";
  const sound = Object.hasOwn(sounds, word) ? sounds[word] : "";
  const related = Object.hasOwn(pairs, word) ? pairs[word] : [];
  return { root, sound, related, note: entry.mnemonic };
}
