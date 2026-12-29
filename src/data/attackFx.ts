import type { CardDef } from '../engine/types';
import { isType } from '../engine/types';
import { STARBORNE } from './cards/starborne';
import { DROWNED_DEEP } from './cards/drowned-deep';
import { FIRST_DAWN } from './cards/first-dawn';
import { CORE_SET_2 } from './cards/core-set-2';
import { PEARLS_AND_PLUNDER } from './cards/pearls-and-plunder';
import { BRASS_COURT } from './cards/brass-court';
import { BROKEN_SKY } from './cards/broken-sky';
import { TOKENS } from './cards/tokens';

// ---------------------------------------------------------------------------
// Attack visual-effect classification (pure data). Maps each creature to an
// archetype that the UI combat layer uses to pick a strike animation, plus a
// `heavy` flag for bigger, slower hits. This module is Phaser-free: it only
// reads CardDef fields, so tests and the headless engine can import it safely.
// ---------------------------------------------------------------------------

export type AttackArchetype =
  | 'slash'
  | 'cleave'
  | 'pierce'
  | 'arcane'
  | 'fire'
  | 'frost'
  | 'shadow'
  | 'venom'
  | 'claw'
  | 'radiance'
  | 'aerial'
  | 'impact';

export interface AttackFxSpec {
  archetype: AttackArchetype;
  heavy: boolean;
}

/** Explicit per-creature classification (reviewed from the card list). */
export const ATTACK_FX_MAP: Record<string, AttackFxSpec> = {
  'tok-duat-scarab': { archetype: 'shadow', heavy: false },
  'tok-bastet-kit': { archetype: 'claw', heavy: false },
  'sd-bastet-mistress-of-the-ninth-return': { archetype: 'claw', heavy: true },
  'sd-anubis-who-holds-the-scale': { archetype: 'shadow', heavy: true },
  'sd-osiris-green-after-burial': { archetype: 'claw', heavy: true },
  'sd-ammit-under-the-scale': { archetype: 'claw', heavy: true },
  'sd-neith-who-weaves-the-shroud': { archetype: 'arcane', heavy: false },
  'sd-ra-helm-of-the-night-barge': { archetype: 'radiance', heavy: false },
  'sd-renenutet-who-measures-the-flood': { archetype: 'claw', heavy: true },
  'sd-nebet-nine-times-risen': { archetype: 'slash', heavy: false },
  'sd-kesi-of-the-paired-knives': { archetype: 'slash', heavy: false },
  'sd-bakhet-gate-warden-of-the-lower-city': { archetype: 'radiance', heavy: false },
  'sd-khenut-who-pays-before-the-asking': { archetype: 'shadow', heavy: true },
  'sd-sitra-ferrywoman-of-two-rivers': { archetype: 'frost', heavy: false },
  'sd-anuket-who-runs-the-cataracts': { archetype: 'frost', heavy: false },
  'sd-whisker-count-scout': { archetype: 'claw', heavy: false },
  'sd-lion-gate-sentry': { archetype: 'claw', heavy: false },
  'sd-sand-pawed-guard': { archetype: 'claw', heavy: false },
  'sd-claw-thread-lancer': { archetype: 'slash', heavy: false },
  'sd-collar-bound-warden': { archetype: 'claw', heavy: false },
  'sd-pridewall-runner': { archetype: 'claw', heavy: false },
  'sd-lintel-paw-warden': { archetype: 'claw', heavy: false },
  'sd-natron-claw-keeper': { archetype: 'claw', heavy: false },
  'sd-nefru-keeper-of-the-white-gate': { archetype: 'claw', heavy: false },
  'sd-tiaa-who-holds-the-lintel': { archetype: 'claw', heavy: true },
  'sd-dune-pawed-outrider': { archetype: 'claw', heavy: false },
  'sd-ember-maned-lioness': { archetype: 'claw', heavy: false },
  'sd-barge-pawed-spearwoman': { archetype: 'slash', heavy: false },
  'sd-lion-sand-vanguard': { archetype: 'claw', heavy: false },
  'sd-claw-prow-signaler': { archetype: 'slash', heavy: false },
  'sd-prideclaw-skirmisher': { archetype: 'claw', heavy: false },
  'sd-whisker-watch-archer': { archetype: 'slash', heavy: false },
  'sd-blade-dancer': { archetype: 'slash', heavy: false },
  'sd-merya-red-gate-spearwoman': { archetype: 'slash', heavy: false },
  'sd-djetra-who-counts-the-ninth-step': { archetype: 'claw', heavy: false },
  'sd-whisker-field-reaper': { archetype: 'claw', heavy: false },
  'sd-lion-flood-surveyor': { archetype: 'claw', heavy: false },
  'sd-collar-field-herder': { archetype: 'claw', heavy: false },
  'sd-pride-root-warden': { archetype: 'claw', heavy: false },
  'sd-paw-toll-taker': { archetype: 'claw', heavy: false },
  'sd-claw-handed-embalmer': { archetype: 'claw', heavy: false },
  'sd-heart-jar-attendant': { archetype: 'claw', heavy: false },
  'sd-paw-path-ferrywoman': { archetype: 'claw', heavy: false },
  'sd-chart-keeper-of-the-two-ways': { archetype: 'claw', heavy: false },
  'sd-standard-bearer': { archetype: 'slash', heavy: false },
  'sd-war-priestess': { archetype: 'slash', heavy: false },
  'sd-jackal-priest-of-the-long-count': { archetype: 'shadow', heavy: false },
  'sd-priestess-of-the-emptied-jar': { archetype: 'shadow', heavy: false },
  'sd-devourers-retainer': { archetype: 'shadow', heavy: true },
  'sd-sun-rope-hauler': { archetype: 'fire', heavy: false },
  'sd-the-heavier-offering': { archetype: 'shadow', heavy: true },
  'sd-gatekeeper-judge': { archetype: 'shadow', heavy: true },
  'sd-ninth-step-duelist': { archetype: 'claw', heavy: false },
  'sd-twice-buried-lancer': { archetype: 'slash', heavy: false },
  'sd-sand-pawed-skirmisher': { archetype: 'claw', heavy: false },
  'sd-tomb-toll-veteran': { archetype: 'shadow', heavy: false },
  'sd-flood-line-survivor': { archetype: 'claw', heavy: false },
  'sd-keeper-of-the-last-mark': { archetype: 'radiance', heavy: false },
  'sd-archivist-of-the-fourth-hall': { archetype: 'arcane', heavy: false },
  'sd-salt-room-attendant': { archetype: 'radiance', heavy: false },
  'sd-keeper-of-the-long-debt': { archetype: 'shadow', heavy: false },
  'sd-the-copy-kept-in-linen': { archetype: 'shadow', heavy: false },
  'sd-waterclock-watcher': { archetype: 'aerial', heavy: false },
  'sd-keeper-of-the-salt-room': { archetype: 'radiance', heavy: false },
  'sd-flood-fed-colossus': { archetype: 'impact', heavy: true },
  'sd-furrow-water-tender': { archetype: 'claw', heavy: false },
  'sd-flood-mark-shaman': { archetype: 'arcane', heavy: false },
  'sd-barge-oar-fitting': { archetype: 'impact', heavy: false },
  'sd-resin-wrapped-beetle': { archetype: 'venom', heavy: false },
  'sd-fourth-weighing': { archetype: 'impact', heavy: false },
  'sd-nine-marked-vanguard': { archetype: 'claw', heavy: false },
  'sd-still-standing-at-dusk': { archetype: 'radiance', heavy: false },
  'sd-barge-sail-ascendant': { archetype: 'aerial', heavy: false },
  'sd-deeper-than-last-year': { archetype: 'claw', heavy: false },
  'sd-silt-pool-reader': { archetype: 'arcane', heavy: false },
  'sd-silt-fat-behemoth': { archetype: 'impact', heavy: true },
  'sd-bring-two-leave-one': { archetype: 'shadow', heavy: true },
  'sd-twice-wrapped-champion': { archetype: 'shadow', heavy: true },
  'sd-alabaster-usher': { archetype: 'radiance', heavy: false },
  'sd-censer-bearer-of-the-low-hall': { archetype: 'radiance', heavy: false },
  'sd-scribe-of-the-second-gate': { archetype: 'radiance', heavy: false },
  'sd-linen-processioner': { archetype: 'radiance', heavy: false },
  'sd-white-crown-sentinel': { archetype: 'radiance', heavy: false },
  'sd-natron-kit-caller': { archetype: 'radiance', heavy: false },
  'sd-warden-of-the-kept': { archetype: 'radiance', heavy: false },
  'sd-almoner-of-the-white-crown': { archetype: 'radiance', heavy: false },
  'sd-white-crown-marshal': { archetype: 'radiance', heavy: false },
  'sd-natron-censer-bearer': { archetype: 'radiance', heavy: false },
  'sd-hall-usher-captain': { archetype: 'radiance', heavy: false },
  'sd-white-gate-adjudicator': { archetype: 'radiance', heavy: false },
  'sd-crown-bearer-of-the-last-hall': { archetype: 'radiance', heavy: true },
  'sd-queen-of-the-last-procession': { archetype: 'radiance', heavy: true },
  'sd-reed-path-ferrywoman': { archetype: 'frost', heavy: false },
  'sd-waterclock-diviner': { archetype: 'arcane', heavy: false },
  'sd-bend-of-the-river-pilot': { archetype: 'frost', heavy: false },
  'sd-drowned-cartographer': { archetype: 'arcane', heavy: false },
  'sd-current-bend-navigator': { archetype: 'frost', heavy: false },
  'sd-reedway-surveyor': { archetype: 'frost', heavy: false },
  'sd-channel-watch-diver': { archetype: 'frost', heavy: false },
  'sd-lapis-route-seer': { archetype: 'arcane', heavy: false },
  'sd-crossing-memory-keeper': { archetype: 'arcane', heavy: false },
  'sd-silt-bank-pilot': { archetype: 'frost', heavy: false },
  'sd-river-sky-reader': { archetype: 'arcane', heavy: false },
  'sd-bookside-ferrywoman': { archetype: 'arcane', heavy: false },
  'sd-charted-crossing-guide': { archetype: 'frost', heavy: false },
  'sd-bend-of-the-river-seer': { archetype: 'arcane', heavy: false },
  'sd-waterclock-pilot': { archetype: 'frost', heavy: false },
  'sd-channel-archive-keeper': { archetype: 'arcane', heavy: false },
  'sd-skyline-ferrywoman': { archetype: 'frost', heavy: false },
  'sd-keeper-of-the-fifth-channel': { archetype: 'frost', heavy: false },
  'sd-navigator-of-the-last-channel': { archetype: 'frost', heavy: false },
  'sd-sahra-keeper-of-the-last-channel': { archetype: 'frost', heavy: false },
  'sd-give-it-the-better-one': { archetype: 'shadow', heavy: false },
  'sd-hollow-jar-attendant': { archetype: 'shadow', heavy: false },
  'sd-resin-handed-embalmer': { archetype: 'shadow', heavy: false },
  'sd-debt-beetle-swarm': { archetype: 'venom', heavy: false },
  'sd-tomb-toll-taker': { archetype: 'shadow', heavy: false },
  'sd-rite-fed-jackal': { archetype: 'claw', heavy: false },
  'sd-keeper-of-the-sealed-jar': { archetype: 'shadow', heavy: false },
  'sd-canopic-grave-warden': { archetype: 'shadow', heavy: false },
  'sd-toll-of-the-heavier-jar': { archetype: 'shadow', heavy: false },
  'sd-warden-of-the-heavy-jar': { archetype: 'shadow', heavy: false },
  'sd-two-for-the-ferrywoman': { archetype: 'frost', heavy: false },
  'sd-copy-kept-in-resin': { archetype: 'shadow', heavy: false },
  'sd-nadira-keeper-of-the-final-toll': { archetype: 'shadow', heavy: false },
  // --- Sands of the Duat Wave D3 ---
  'sd-emberwake-runner': { archetype: 'fire', heavy: false },
  'sd-sun-rope-charger': { archetype: 'fire', heavy: false },
  'sd-ash-coil-prowler': { archetype: 'slash', heavy: false },
  'sd-barge-deck-raider': { archetype: 'slash', heavy: false },
  'sd-prow-fire-lioness': { archetype: 'claw', heavy: false },
  'sd-sandwake-dasher': { archetype: 'aerial', heavy: false },
  'sd-ember-spear-caller': { archetype: 'fire', heavy: false },
  'sd-fire-toll-runner': { archetype: 'slash', heavy: false },
  'sd-twinblade-at-the-prow': { archetype: 'slash', heavy: false },
  'sd-sunfire-warcaller': { archetype: 'fire', heavy: false },
  'sd-serpent-wake-raider': { archetype: 'slash', heavy: false },
  'sd-ashwake-twinblade': { archetype: 'slash', heavy: false },
  'sd-barge-fire-warcaller': { archetype: 'fire', heavy: false },
  'sd-sahira-helm-of-the-fire-wake': { archetype: 'fire', heavy: true },
  'sd-zahira-who-lights-the-prow': { archetype: 'fire', heavy: true },
  'sd-flood-gauge-runner': { archetype: 'claw', heavy: false },
  'sd-siltfield-forager': { archetype: 'claw', heavy: false },
  'sd-granary-sentinel': { archetype: 'claw', heavy: false },
  'sd-levee-foot-scout': { archetype: 'claw', heavy: false },
  'sd-palm-root-warden': { archetype: 'claw', heavy: false },
  'sd-harvest-cobra': { archetype: 'venom', heavy: false },
  'sd-delta-bull': { archetype: 'impact', heavy: true },
  'sd-furrow-scale-bearer': { archetype: 'impact', heavy: true },
  'sd-river-silt-giant': { archetype: 'impact', heavy: false },
  'sd-silt-crown-guardian': { archetype: 'claw', heavy: false },
  'sd-high-water-cultivator': { archetype: 'claw', heavy: false },
  'sd-floodgate-warden': { archetype: 'claw', heavy: false },
  'sd-silt-field-champion': { archetype: 'impact', heavy: true },
  'sd-harvest-tide-keeper': { archetype: 'claw', heavy: false },
  'sd-granary-backbreaker': { archetype: 'impact', heavy: true },
  'sd-harvest-line-shaman': { archetype: 'arcane', heavy: false },
  'sd-riverbank-overseer': { archetype: 'claw', heavy: false },
  'sd-deep-flood-behemoth': { archetype: 'impact', heavy: true },
  'sd-silt-crowned-harvester': { archetype: 'impact', heavy: true },
  'sd-floodwall-matriarch': { archetype: 'claw', heavy: true },
  'sd-maret-keeper-of-the-high-flood': { archetype: 'claw', heavy: true },
  'sd-deep-channel-cartographer': { archetype: 'arcane', heavy: false },
  'sd-heart-jar-sentinel': { archetype: 'shadow', heavy: false },
  'gk-athena': { archetype: 'radiance', heavy: false },
  'gk-ares': { archetype: 'fire', heavy: false },
  'gk-artemis': { archetype: 'pierce', heavy: false },
  'gk-hestia': { archetype: 'radiance', heavy: false },
  'gk-nike': { archetype: 'aerial', heavy: false },
  'gk-hoplite': { archetype: 'slash', heavy: false },
  'gk-zeus': { archetype: 'arcane', heavy: true },
  'gk-hera': { archetype: 'radiance', heavy: false },
  'gk-aphrodite': { archetype: 'radiance', heavy: false },
  'gk-persephone': { archetype: 'venom', heavy: false },
  'gk-hades': { archetype: 'shadow', heavy: true },
  'gk-poseidon': { archetype: 'frost', heavy: true },
  'gk-apollo': { archetype: 'radiance', heavy: false },
  'gk-hermes': { archetype: 'aerial', heavy: false },
  'gk-demeter': { archetype: 'claw', heavy: false },
  'gk-hecate': { archetype: 'arcane', heavy: false },
  'gk-nyx': { archetype: 'shadow', heavy: false },
  'gk-selene': { archetype: 'aerial', heavy: false },
  'gk-iris': { archetype: 'aerial', heavy: false },
  'gk-gaia': { archetype: 'cleave', heavy: true },
  'gk-thanatos': { archetype: 'venom', heavy: false },
  'gk-pan': { archetype: 'claw', heavy: false },
  'gk-eos': { archetype: 'radiance', heavy: false },
  'bk-nekomata-scout': { archetype: 'claw', heavy: false },
  'bk-wolfkin-raider': { archetype: 'claw', heavy: false },
  'bk-bunny-vanguard': { archetype: 'slash', heavy: false },
  'bk-harpy-skirmisher': { archetype: 'aerial', heavy: false },
  'bk-bearkin-guardian': { archetype: 'claw', heavy: false },
  'bk-rhinokin-charger': { archetype: 'cleave', heavy: true },
  'bk-lamia-nightblade': { archetype: 'venom', heavy: false },
  'bk-dragonmaid': { archetype: 'fire', heavy: true },
  'bk-packmother': { archetype: 'claw', heavy: false },
  'bk-kitsune-matriarch': { archetype: 'arcane', heavy: false },
  'bk-wolfqueen': { archetype: 'claw', heavy: true },
  'bk-kitsune-illusionist': { archetype: 'arcane', heavy: false },
  'bk-kitsune-dreamweaver': { archetype: 'arcane', heavy: false },
  'bk-holstaur-milkmaid': { archetype: 'radiance', heavy: false },
  'bk-sheepkin-dreamherd': { archetype: 'claw', heavy: false },
  'bk-mousekin-pantry-guard': { archetype: 'claw', heavy: false },
  'bk-spiderkin-weaver': { archetype: 'venom', heavy: false },
  'bk-batkin-duskwing': { archetype: 'aerial', heavy: false },
  'bk-mermaid-chartsinger': { archetype: 'frost', heavy: false },
  'bk-deerkin-grovekeeper': { archetype: 'claw', heavy: false },
  'bk-foxfire-priestess': { archetype: 'radiance', heavy: false },
  'bk-crowkin-shrike': { archetype: 'aerial', heavy: false },
  'bk-turtlekin-bulwark': { archetype: 'claw', heavy: false },
  'bk-squirrelkin-hoarder': { archetype: 'claw', heavy: false },
  'bk-boarkin-rioter': { archetype: 'claw', heavy: false },
  'bk-boarkin-rootbreaker': { archetype: 'claw', heavy: false },
  'tk-shu-liubei': { archetype: 'radiance', heavy: false },
  'tk-shu-guanyu': { archetype: 'cleave', heavy: true },
  'tk-shu-zhangfei': { archetype: 'cleave', heavy: true },
  'tk-shu-zhaoyun': { archetype: 'pierce', heavy: false },
  'tk-shu-zhugeliang': { archetype: 'arcane', heavy: false },
  'tk-shu-guanping': { archetype: 'slash', heavy: false },
  'tk-shu-xingcai': { archetype: 'slash', heavy: false },
  'tk-shu-pangtong': { archetype: 'arcane', heavy: false },
  'tk-shu-yueying': { archetype: 'arcane', heavy: false },
  'tk-shu-guanyinping': { archetype: 'slash', heavy: false },
  'tk-shu-weiyan': { archetype: 'cleave', heavy: true },
  'tk-shu-sword-dancer': { archetype: 'slash', heavy: false },
  'tk-shu-machao': { archetype: 'pierce', heavy: false },
  'tk-shu-huangzhong': { archetype: 'pierce', heavy: false },
  'tk-shu-jiangwei': { archetype: 'arcane', heavy: false },
  'tk-shu-madai': { archetype: 'slash', heavy: false },
  'tk-shu-baosanniang': { archetype: 'claw', heavy: false },
  'tk-shu-zhangbao': { archetype: 'pierce', heavy: false },
  'tk-shu-guansuo': { archetype: 'slash', heavy: false },
  'tk-shu-liushan': { archetype: 'radiance', heavy: false },
  'tk-shu-wangping': { archetype: 'slash', heavy: false },
  'tk-shu-masu': { archetype: 'arcane', heavy: false },
  'tk-shu-fazheng': { archetype: 'arcane', heavy: false },
  'tk-wei-caocao': { archetype: 'cleave', heavy: true },
  'tk-wei-xiahoudun': { archetype: 'slash', heavy: false },
  'tk-wei-xiahouyuan': { archetype: 'slash', heavy: false },
  'tk-wei-zhangliao': { archetype: 'shadow', heavy: false },
  'tk-wei-dianwei': { archetype: 'slash', heavy: false },
  'tk-wei-xuchu': { archetype: 'slash', heavy: false },
  'tk-wei-zhanghe': { archetype: 'aerial', heavy: false },
  'tk-wei-xuhuang': { archetype: 'cleave', heavy: false },
  'tk-wei-caoren': { archetype: 'slash', heavy: false },
  'tk-wei-caopi': { archetype: 'frost', heavy: false },
  'tk-wei-guojia': { archetype: 'arcane', heavy: false },
  'tk-wei-jiaxu': { archetype: 'venom', heavy: false },
  'tk-wei-xunyu': { archetype: 'arcane', heavy: false },
  'tk-wei-yuejin': { archetype: 'slash', heavy: false },
  'tk-wei-lidian': { archetype: 'slash', heavy: false },
  'tk-wei-yujin': { archetype: 'slash', heavy: false },
  'tk-wei-chengyu': { archetype: 'arcane', heavy: false },
  'tk-wei-manchong': { archetype: 'arcane', heavy: false },
  'tk-wei-chenqun': { archetype: 'arcane', heavy: false },
  'tk-wei-wanglang': { archetype: 'arcane', heavy: false },
  'tk-wei-zhenji': { archetype: 'aerial', heavy: false },
  'tk-wei-caiwenji': { archetype: 'radiance', heavy: false },
  'tk-wei-wangyi': { archetype: 'venom', heavy: false },
  'tk-wei-pangde': { archetype: 'slash', heavy: false },
  'tk-wu-sunquan': { archetype: 'cleave', heavy: true },
  'tk-wu-zhouyu': { archetype: 'arcane', heavy: false },
  'tk-wu-sunjian': { archetype: 'cleave', heavy: false },
  'tk-wu-sunce': { archetype: 'cleave', heavy: false },
  'tk-wu-ganning': { archetype: 'slash', heavy: false },
  'tk-wu-taishici': { archetype: 'slash', heavy: false },
  'tk-wu-luxun': { archetype: 'arcane', heavy: false },
  'tk-wu-lumeng': { archetype: 'arcane', heavy: false },
  'tk-wu-lianshi': { archetype: 'pierce', heavy: false },
  'tk-wu-huanggai': { archetype: 'fire', heavy: false },
  'tk-wu-zhoutai': { archetype: 'slash', heavy: false },
  'tk-wu-lingtong': { archetype: 'impact', heavy: false },
  'tk-wu-xusheng': { archetype: 'slash', heavy: false },
  'tk-wu-sunshangxiang': { archetype: 'pierce', heavy: false },
  'tk-wu-daqiao': { archetype: 'aerial', heavy: false },
  'tk-wu-xiaoqiao': { archetype: 'aerial', heavy: false },
  'tk-wu-lusu': { archetype: 'arcane', heavy: false },
  'tk-wu-chengpu': { archetype: 'pierce', heavy: false },
  'tk-wu-handang': { archetype: 'slash', heavy: false },
  'tk-wu-dingfeng': { archetype: 'frost', heavy: true },
  'tk-wu-zhuran': { archetype: 'pierce', heavy: false },
  'tk-wu-quancong': { archetype: 'slash', heavy: false },
  'tk-wu-zhugeke': { archetype: 'arcane', heavy: false },
  'tk-jin-simayi': { archetype: 'arcane', heavy: false },
  'tk-jin-wangyuanji': { archetype: 'venom', heavy: false },
  'tk-jin-zhangchunhua': { archetype: 'shadow', heavy: false },
  'tk-jin-simashi': { archetype: 'cleave', heavy: false },
  'tk-jin-simazhao': { archetype: 'cleave', heavy: false },
  'tk-jin-zhonghui': { archetype: 'aerial', heavy: false },
  'tk-jin-dengai': { archetype: 'arcane', heavy: false },
  'tk-jin-wenyang': { archetype: 'slash', heavy: false },
  'tk-jin-xinxianying': { archetype: 'arcane', heavy: false },
  'tk-jin-jiachong': { archetype: 'shadow', heavy: false },
  'tk-jin-zhugedan': { archetype: 'cleave', heavy: false },
  'tk-jin-guanqiujian': { archetype: 'slash', heavy: false },
  'tk-jin-xiahouhui': { archetype: 'arcane', heavy: false },
  'tk-jin-yang-huiyu': { archetype: 'arcane', heavy: false },
  'tk-other-lubu': { archetype: 'cleave', heavy: true },
  'tk-other-diaochan': { archetype: 'arcane', heavy: false },
  'tk-other-dongzhuo': { archetype: 'cleave', heavy: false },
  'tk-other-zhangjiao': { archetype: 'arcane', heavy: false },
  'tk-other-huaxiong': { archetype: 'slash', heavy: false },
  'tk-other-lulingqi': { archetype: 'pierce', heavy: false },
  'tk-other-yuanshao': { archetype: 'cleave', heavy: false },
  'tk-other-menghuo': { archetype: 'cleave', heavy: true },
  'tk-other-zhurong': { archetype: 'fire', heavy: false },
  'tk-other-zuoci': { archetype: 'arcane', heavy: false },
  'tk-other-chengong': { archetype: 'arcane', heavy: false },
  'tk-other-dongbai': { archetype: 'venom', heavy: false },
  'tk-other-warband-captain': { archetype: 'slash', heavy: false },
  'tok-militia': { archetype: 'slash', heavy: false },
  'tok-fox-spirit': { archetype: 'claw', heavy: false },
  'tok-peacock': { archetype: 'aerial', heavy: false },
  'tok-bloom': { archetype: 'claw', heavy: false },
  'tok-wooden-ox': { archetype: 'impact', heavy: false },
  // Artifact creatures (Constructs). Not in the reviewed archetype array, so
  // classified by the same rule the fallback would apply: Construct -> impact,
  // heavy when attack >= 5 or trample. Kept explicit so the map stays complete.
  'ar-training-dummy': { archetype: 'impact', heavy: false },
  'ar-terracotta-soldier': { archetype: 'impact', heavy: false },
  'ar-terracotta-guardian': { archetype: 'impact', heavy: false },
  'ar-bronze-colossus': { archetype: 'impact', heavy: true },
  'ar-siege-juggernaut': { archetype: 'impact', heavy: true },
  // --- Ragnarök expansion tokens ---
  'tok-valkyrie': { archetype: 'aerial', heavy: false },
  'tok-draugr': { archetype: 'shadow', heavy: false },
  'tok-wolf': { archetype: 'claw', heavy: false },
  'tok-wolf-cub': { archetype: 'claw', heavy: false },
  // --- Ragnarök expansion creatures (heavy = attack >= 5 or trample) ---
  'rg-hel': { archetype: 'shadow', heavy: false },
  'rg-freya': { archetype: 'aerial', heavy: false },
  'rg-fenrir': { archetype: 'claw', heavy: true },
  'rg-zhaoyun': { archetype: 'pierce', heavy: false },
  'rg-brunhild': { archetype: 'slash', heavy: false },
  'rg-norns': { archetype: 'arcane', heavy: false },
  'rg-angrboda': { archetype: 'shadow', heavy: false },
  'rg-skadi': { archetype: 'frost', heavy: false },
  'rg-valkyrie-captain': { archetype: 'aerial', heavy: false },
  'rg-draugr-jarl': { archetype: 'shadow', heavy: false },
  'rg-berserker-chieftain': { archetype: 'cleave', heavy: false },
  'rg-jotun-earthshaker': { archetype: 'impact', heavy: true },
  'rg-mist-seer': { archetype: 'arcane', heavy: false },
  'rg-idun': { archetype: 'radiance', heavy: false },
  'rg-valkyrie-vanguard': { archetype: 'aerial', heavy: false },
  'rg-chooser-of-the-slain': { archetype: 'aerial', heavy: false },
  'rg-einherjar-champion': { archetype: 'slash', heavy: false },
  'rg-twice-chosen-shieldmaiden': { archetype: 'slash', heavy: false },
  'rg-norn-seeress': { archetype: 'arcane', heavy: false },
  'rg-tidecaller-vanir': { archetype: 'frost', heavy: false },
  'rg-memory-thief': { archetype: 'shadow', heavy: false },
  'rg-hels-handmaiden': { archetype: 'shadow', heavy: false },
  'rg-barrow-wight': { archetype: 'venom', heavy: false },
  'rg-deaths-herald': { archetype: 'shadow', heavy: false },
  'rg-thanatos': { archetype: 'venom', heavy: false },
  'rg-berserker-duelist': { archetype: 'slash', heavy: false },
  'rg-flamecaller-jotun': { archetype: 'fire', heavy: true },
  'rg-warband-leader': { archetype: 'slash', heavy: false },
  'rg-jotun-warleader': { archetype: 'cleave', heavy: true },
  'rg-alpha-of-the-hunt': { archetype: 'claw', heavy: false },
  'rg-great-stag': { archetype: 'claw', heavy: false },
  'rg-worldroot-tender': { archetype: 'claw', heavy: false },
  'rg-xuchu': { archetype: 'slash', heavy: false },
  'rg-dianwei': { archetype: 'slash', heavy: false },
  'rg-valkyrie-scout': { archetype: 'aerial', heavy: false },
  'rg-einherjar-shieldbearer': { archetype: 'slash', heavy: false },
  'rg-dawn-valkyrie': { archetype: 'aerial', heavy: false },
  'rg-honored-footman': { archetype: 'slash', heavy: false },
  'rg-oathbound-cleric': { archetype: 'radiance', heavy: false },
  'rg-shieldwall-maiden': { archetype: 'slash', heavy: false },
  'rg-mist-wraith': { archetype: 'shadow', heavy: false },
  'rg-fate-reader': { archetype: 'arcane', heavy: false },
  'rg-well-keeper': { archetype: 'arcane', heavy: false },
  'rg-runecarver': { archetype: 'arcane', heavy: false },
  'rg-draugr-raider': { archetype: 'shadow', heavy: false },
  'rg-corpse-taker': { archetype: 'shadow', heavy: false },
  'rg-bog-lurker': { archetype: 'shadow', heavy: false },
  'rg-hungry-shade': { archetype: 'shadow', heavy: false },
  'rg-plaguebearer-draugr': { archetype: 'venom', heavy: false },
  'rg-muspel-emberkin': { archetype: 'fire', heavy: false },
  'rg-berserker-initiate': { archetype: 'slash', heavy: false },
  'rg-flame-jotun': { archetype: 'fire', heavy: false },
  'rg-raiding-shieldmaiden': { archetype: 'slash', heavy: false },
  'rg-ember-valkyrie': { archetype: 'fire', heavy: false },
  'rg-frost-jotun': { archetype: 'frost', heavy: false },
  'rg-dire-pup': { archetype: 'claw', heavy: false },
  'rg-elder-jotun': { archetype: 'impact', heavy: true },
  'rg-verdant-seidr': { archetype: 'arcane', heavy: false },
  'rg-wolf-pack-runner': { archetype: 'claw', heavy: true },
  'rg-shu-deathless-guard': { archetype: 'slash', heavy: false },
  'rg-charon-ferryman': { archetype: 'shadow', heavy: false },
  // --- Celtic Fae expansion creatures (heavy = attack >= 5 or overrun) ---
  'cf-morrigan-black-wing': { archetype: 'aerial', heavy: true },
  'cf-titania-silver-court': { archetype: 'arcane', heavy: false },
  'cf-aine-sunlit-bargain': { archetype: 'radiance', heavy: false },
  'cf-nimue-before-the-lake': { archetype: 'arcane', heavy: false },
  'cf-selkie-tide-queen': { archetype: 'frost', heavy: false },
  'cf-wild-hunt-matriarch': { archetype: 'claw', heavy: true },
  'cf-bean-sidhe-keening': { archetype: 'aerial', heavy: false },
  'cf-silver-branch-oracle': { archetype: 'arcane', heavy: false },
  'cf-redcap-blood-host': { archetype: 'slash', heavy: false },
  'cf-queen-mab-midnight': { archetype: 'arcane', heavy: false },
  'cf-hollow-hill-gatekeeper': { archetype: 'arcane', heavy: false },
  'cf-blackthorn-duelist': { archetype: 'slash', heavy: false },
  'cf-raven-torc-envoy': { archetype: 'aerial', heavy: false },
  'cf-moon-pool-selkie': { archetype: 'frost', heavy: false },
  'cf-hounds-of-annwn': { archetype: 'claw', heavy: true },
  'cf-sidhe-silver-lancer': { archetype: 'pierce', heavy: false },
  'cf-fomorian-raider': { archetype: 'impact', heavy: true },
  'cf-otter-familiar': { archetype: 'claw', heavy: false },
  'cf-crowbone-prophet': { archetype: 'arcane', heavy: false },
  'cf-thornmaze-patrol': { archetype: 'pierce', heavy: false },
  'cf-bog-lantern-witch': { archetype: 'venom', heavy: false },
  'cf-green-knoll-champion': { archetype: 'cleave', heavy: true },
  'cf-moundlight-midwife': { archetype: 'claw', heavy: false },
  'cf-fae-ring-initiate': { archetype: 'arcane', heavy: false },
  'cf-mistwing-pixie': { archetype: 'aerial', heavy: false },
  'cf-thorn-sprite': { archetype: 'pierce', heavy: false },
  'cf-redcap-skirmisher': { archetype: 'slash', heavy: false },
  'cf-bog-banshee': { archetype: 'venom', heavy: false },
  'cf-sidhe-page': { archetype: 'slash', heavy: false },
  'cf-omen-raven': { archetype: 'aerial', heavy: false },
  'cf-selkie-runner': { archetype: 'frost', heavy: false },
  'cf-mushroom-ring-guard': { archetype: 'impact', heavy: false },
  'cf-willow-wisp-guide': { archetype: 'arcane', heavy: false },
  'cf-fae-court-tokenmaker': { archetype: 'radiance', heavy: false },
  'cf-cold-moon-archer': { archetype: 'pierce', heavy: false },
  'cf-black-dog-of-lane': { archetype: 'venom', heavy: false },
  'cf-heatherblade-scout': { archetype: 'claw', heavy: true },
  'cf-torclight-envoy': { archetype: 'radiance', heavy: false },
  'cf-laughing-pooka': { archetype: 'claw', heavy: false },
  'cf-hazelwand-mystic': { archetype: 'arcane', heavy: false },
  'cf-moorland-guide': { archetype: 'slash', heavy: false },
  'cf-veil-touched-hart': { archetype: 'claw', heavy: false },
  'cf-cairnlight-adept': { archetype: 'arcane', heavy: false },
  // Arthurian Court — polished steel, grail light, and court intrigue.
  'ac-artoria-once-future': { archetype: 'radiance', heavy: true },
  'ac-morgan-thorn-crown': { archetype: 'shadow', heavy: true },
  'ac-nimue-lake-sovereign': { archetype: 'frost', heavy: true },
  'ac-lancelot-moonlit-shame': { archetype: 'slash', heavy: false },
  'ac-guinevere-court-sun': { archetype: 'radiance', heavy: false },
  'ac-gawain-noonblade': { archetype: 'fire', heavy: false },
  'ac-percival-clear-heart': { archetype: 'radiance', heavy: false },
  'ac-galahad-silver-oath': { archetype: 'radiance', heavy: false },
  'ac-merlin-crow-clock': { archetype: 'arcane', heavy: false },
  'ac-mordred-bastard-star': { archetype: 'impact', heavy: true },
  'ac-camelot-banneret': { archetype: 'slash', heavy: false },
  'ac-lakeblade-initiate': { archetype: 'slash', heavy: false },
  'ac-chapel-questant': { archetype: 'radiance', heavy: false },
  'ac-ashwood-ranger': { archetype: 'pierce', heavy: false },
  'ac-velvet-court-spy': { archetype: 'shadow', heavy: false },
  'ac-tournament-favorite': { archetype: 'slash', heavy: false },
  'ac-questing-beast-maiden': { archetype: 'pierce', heavy: false },
  'ac-lady-of-lilies': { archetype: 'arcane', heavy: false },
  'ac-grail-hermit': { archetype: 'radiance', heavy: false },
  'ac-raven-of-camlann': { archetype: 'aerial', heavy: false },
  'ac-oathbroken-knight': { archetype: 'venom', heavy: false },
  'ac-novice-squire': { archetype: 'slash', heavy: false },
  'ac-keep-watchwoman': { archetype: 'impact', heavy: false },
  'ac-lake-attendant': { archetype: 'frost', heavy: false },
  'ac-court-minstrel': { archetype: 'arcane', heavy: false },
  'ac-torchbearer-knight': { archetype: 'fire', heavy: false },
  'ac-borderland-huntress': { archetype: 'pierce', heavy: false },
  'ac-chapel-mender': { archetype: 'radiance', heavy: false },
  'ac-castle-blackguard': { archetype: 'venom', heavy: false },
  'ac-white-horse': { archetype: 'impact', heavy: false },
  'ac-riverford-guard': { archetype: 'slash', heavy: false },
  'ac-errant-duelist': { archetype: 'slash', heavy: false },
  'ac-paired-blade-errant': { archetype: 'slash', heavy: false },
  'ac-root-chapel-warden': { archetype: 'pierce', heavy: false },
  'ac-pennant-carrier': { archetype: 'slash', heavy: false },
  'ac-court-archer': { archetype: 'pierce', heavy: false },
  'ac-prophecy-attendant': { archetype: 'arcane', heavy: false },
  'tok-squire': { archetype: 'slash', heavy: false },
  // Gothic Monsters: velvet courts, storm laboratories, and grave gardens.
  'gm-carmilla-crimson-host': { archetype: 'shadow', heavy: true },
  'gm-bride-storm-crowned': { archetype: 'impact', heavy: false },
  'gm-luna-wolf-matriarch': { archetype: 'claw', heavy: true },
  'gm-lenore-velvet-saint': { archetype: 'radiance', heavy: false },
  'gm-victorine-lightning-heir': { archetype: 'arcane', heavy: false },
  'gm-elizabeth-blood-mirror': { archetype: 'shadow', heavy: false },
  'gm-white-chapel-witch': { archetype: 'radiance', heavy: false },
  'gm-moon-doll-orchestra': { archetype: 'impact', heavy: false },
  'gm-silver-bullet-duelist': { archetype: 'pierce', heavy: false },
  'gm-porcelain-queen': { archetype: 'impact', heavy: false },
  'gm-black-veil-matron': { archetype: 'aerial', heavy: false },
  'gm-porcelain-governess': { archetype: 'impact', heavy: false },
  'gm-ravenloft-heiress': { archetype: 'aerial', heavy: false },
  'gm-moonlit-werewolf': { archetype: 'claw', heavy: false },
  'gm-stitchwork-guardian': { archetype: 'impact', heavy: false },
  'gm-blood-opera-soloist': { archetype: 'shadow', heavy: false },
  'gm-thunder-lab-assistant': { archetype: 'arcane', heavy: false },
  'gm-iron-gate-sentinel': { archetype: 'impact', heavy: false },
  'gm-batcloak-cutthroat': { archetype: 'venom', heavy: false },
  'gm-madame-macabre': { archetype: 'shadow', heavy: false },
  'gm-glasshouse-monster': { archetype: 'claw', heavy: true },
  'gm-chapel-exorcist': { archetype: 'radiance', heavy: false },
  'gm-widow-of-the-west-wing': { archetype: 'aerial', heavy: false },
  'gm-stormglass-golem': { archetype: 'impact', heavy: false },
  'gm-choir-of-the-dead': { archetype: 'aerial', heavy: false },
  'gm-manor-thrall': { archetype: 'shadow', heavy: false },
  'gm-bat-swarm': { archetype: 'aerial', heavy: false },
  'gm-wolfbitten-hunter': { archetype: 'pierce', heavy: false },
  'gm-lab-sparkmage': { archetype: 'arcane', heavy: false },
  'gm-chapel-guard': { archetype: 'radiance', heavy: false },
  'gm-grave-gardener': { archetype: 'claw', heavy: false },
  'gm-stitched-footman': { archetype: 'impact', heavy: false },
  'gm-blood-drop-initiate': { archetype: 'shadow', heavy: false },
  'gm-haunted-doll': { archetype: 'impact', heavy: false },
  'gm-crow-on-gate': { archetype: 'aerial', heavy: false },
  'gm-catacomb-ratcatcher': { archetype: 'claw', heavy: false },
  'gm-waxwork-double': { archetype: 'impact', heavy: false },
  'gm-black-cat-familiar': { archetype: 'venom', heavy: false },
  'gm-stitched-hound': { archetype: 'claw', heavy: false },
  'gm-raven-courier': { archetype: 'aerial', heavy: false },
  'gm-lantern-patrol': { archetype: 'pierce', heavy: false },
  'gm-screaming-staircase': { archetype: 'impact', heavy: false },
  'gm-grave-soil-giant': { archetype: 'impact', heavy: true },
  'tok-bat': { archetype: 'aerial', heavy: false },
  'tok-rat': { archetype: 'claw', heavy: false },
  'tok-doll': { archetype: 'impact', heavy: false },
  'tok-grave-rose': { archetype: 'venom', heavy: false },
  'tok-revenant': { archetype: 'shadow', heavy: false },
  // Yokai Nights: neon streets, shrine cables, and rain-soaked spirits.
  'yn-queen-of-the-lanterned-roof': { archetype: 'aerial', heavy: true },
  'yn-oni-of-the-last-exit': { archetype: 'venom', heavy: true },
  'yn-kitsune-neon-tyrant': { archetype: 'fire', heavy: true },
  'yn-rain-circuit-sovereign': { archetype: 'claw', heavy: true },
  'yn-lantern-court-regent': { archetype: 'radiance', heavy: false },
  'yn-ghost-net-archon': { archetype: 'aerial', heavy: true },
  'yn-oni-underboss-of-rain': { archetype: 'venom', heavy: true },
  'yn-redline-queenpin': { archetype: 'fire', heavy: true },
  'yn-jade-crown-elder': { archetype: 'claw', heavy: true },
  'yn-white-lantern-vanguard': { archetype: 'radiance', heavy: false },
  'yn-blue-ghost-broadcaster': { archetype: 'aerial', heavy: false },
  'yn-azure-oni-broker': { archetype: 'frost', heavy: false },
  'yn-black-kitsune-broker': { archetype: 'venom', heavy: false },
  'yn-redline-oni-queen': { archetype: 'fire', heavy: true },
  'yn-jade-root-yokai': { archetype: 'claw', heavy: true },
  'yn-thorncode-matriarch': { archetype: 'claw', heavy: false },
  'yn-lantern-fixer': { archetype: 'radiance', heavy: false },
  'yn-oni-precinct-captain': { archetype: 'radiance', heavy: false },
  'yn-silver-moon-duelist': { archetype: 'radiance', heavy: false },
  'yn-halo-wire-priestess': { archetype: 'radiance', heavy: false },
  'yn-echo-fox-informant': { archetype: 'frost', heavy: false },
  'yn-skyline-yokai': { archetype: 'aerial', heavy: false },
  'yn-subway-oracle': { archetype: 'frost', heavy: false },
  'yn-bluewire-illusionist': { archetype: 'frost', heavy: false },
  'yn-moonlit-data-duelist': { archetype: 'aerial', heavy: false },
  'yn-black-market-oni': { archetype: 'shadow', heavy: false },
  'yn-gravewire-kitsune': { archetype: 'venom', heavy: false },
  'yn-oni-bounty-agent': { archetype: 'shadow', heavy: false },
  'yn-bloodline-tollkeeper': { archetype: 'shadow', heavy: false },
  'yn-underpass-reclaimer': { archetype: 'shadow', heavy: false },
  'yn-redline-kitsune': { archetype: 'fire', heavy: false },
  'yn-neon-oni-brawler': { archetype: 'fire', heavy: false },
  'yn-motorbike-ronin': { archetype: 'fire', heavy: false },
  'yn-rainflash-duelist': { archetype: 'fire', heavy: false },
  'yn-oni-neon-marshal': { archetype: 'fire', heavy: false },
  'yn-jade-kitsune-forager': { archetype: 'claw', heavy: false },
  'yn-moss-oni-guardian': { archetype: 'claw', heavy: false },
  'yn-canopy-spirit': { archetype: 'aerial', heavy: false },
  'yn-greenline-bruiser': { archetype: 'claw', heavy: true },
  'yn-rootcode-ranger': { archetype: 'claw', heavy: false },
  'yn-vineyard-exorcist': { archetype: 'claw', heavy: false },
  'yn-lantern-court-usher': { archetype: 'radiance', heavy: false },
  'yn-shrine-circuit-medic': { archetype: 'radiance', heavy: false },
  'yn-paper-mask-sentinel': { archetype: 'radiance', heavy: false },
  'yn-silk-rope-enforcer': { archetype: 'radiance', heavy: false },
  'yn-holo-lantern-adept': { archetype: 'radiance', heavy: false },
  'yn-white-noise-exorcist': { archetype: 'venom', heavy: false },
  'yn-wardlight-broker': { archetype: 'radiance', heavy: false },
  'yn-neon-gate-warden': { archetype: 'radiance', heavy: false },
  'yn-ghostline-diviner': { archetype: 'frost', heavy: false },
  'yn-signal-kitsune': { archetype: 'frost', heavy: false },
  'yn-data-river-stalker': { archetype: 'aerial', heavy: false },
  'yn-raincode-savant': { archetype: 'frost', heavy: false },
  'yn-network-sprite': { archetype: 'aerial', heavy: false },
  'yn-tidepool-seer': { archetype: 'frost', heavy: false },
  'yn-alleywave-tactician': { archetype: 'frost', heavy: false },
  'yn-alley-oni-collector': { archetype: 'shadow', heavy: false },
  'yn-black-lantern-cutpurse': { archetype: 'shadow', heavy: false },
  'yn-shrine-debt-enforcer': { archetype: 'venom', heavy: false },
  'yn-ghost-market-bruiser': { archetype: 'shadow', heavy: false },
  'yn-kitsune-night-fixer': { archetype: 'shadow', heavy: false },
  'yn-neon-bloodhound': { archetype: 'venom', heavy: false },
  'yn-oni-tollboss': { archetype: 'shadow', heavy: false },
  'yn-street-oni-scrapper': { archetype: 'fire', heavy: false },
  'yn-magenta-kitsune-runner': { archetype: 'fire', heavy: false },
  'yn-rain-soaked-ronin': { archetype: 'fire', heavy: false },
  'yn-tunnel-fire-dancer': { archetype: 'fire', heavy: false },
  'yn-chrome-tailed-raider': { archetype: 'fire', heavy: true },
  'yn-signal-smuggler': { archetype: 'fire', heavy: false },
  'yn-glitchhorn-enforcer': { archetype: 'fire', heavy: true },
  'yn-mosswire-kitsune': { archetype: 'claw', heavy: false },
  'yn-rain-garden-tender': { archetype: 'claw', heavy: false },
  'yn-concrete-forest-stalker': { archetype: 'claw', heavy: false },
  'yn-shrine-vine-warden': { archetype: 'claw', heavy: false },
  'yn-jade-rain-brawler': { archetype: 'claw', heavy: true },
  'yn-rootcode-monk': { archetype: 'claw', heavy: false },
  'yn-old-growth-gridkeeper': { archetype: 'claw', heavy: true },
  'yn-vineglass-guardian': { archetype: 'claw', heavy: false },
  // Dark Tales: moonlit storybook creatures and the four set tokens.
  'dt-glass-coffin-queen': { archetype: 'shadow', heavy: true },
  'dt-abyssal-songstress': { archetype: 'aerial', heavy: false },
  'dt-thorn-palace-heiress': { archetype: 'claw', heavy: false },
  'dt-midnight-glass-runner': { archetype: 'aerial', heavy: false },
  'dt-ice-crown-sovereign': { archetype: 'frost', heavy: true },
  'dt-poison-mirror-regent': { archetype: 'shadow', heavy: false },
  'dt-lantern-tower-witch': { archetype: 'arcane', heavy: false },
  'dt-beast-manor-belle': { archetype: 'radiance', heavy: false },
  'dt-desert-wish-princess': { archetype: 'aerial', heavy: false },
  'dt-warrior-ballad-captain': { archetype: 'slash', heavy: false },
  'dt-bayou-star-proprietor': { archetype: 'radiance', heavy: false },
  'dt-red-hood-wolfslayer': { archetype: 'pierce', heavy: false },
  'dt-winter-palace-duchess': { archetype: 'frost', heavy: false },
  'dt-ocean-wayfinder': { archetype: 'frost', heavy: false },
  'dt-forest-colors-diplomat': { archetype: 'radiance', heavy: false },
  'dt-brave-highland-archer': { archetype: 'pierce', heavy: false },
  'dt-casita-miracle-keeper': { archetype: 'radiance', heavy: false },
  'dt-ash-maiden': { archetype: 'fire', heavy: false },
  'dt-pearl-foam-diver': { archetype: 'aerial', heavy: false },
  'dt-thorn-castle-warden': { archetype: 'impact', heavy: false },
  'dt-fairy-godmother-noir': { archetype: 'arcane', heavy: false },
  'dt-seven-shadow-miners': { archetype: 'shadow', heavy: false },
  'dt-wolf-at-the-door': { archetype: 'claw', heavy: false },
  'dt-glass-stair-duelist': { archetype: 'pierce', heavy: false },
  'dt-rose-petal-knight': { archetype: 'slash', heavy: false },
  'dt-princess-of-thorns': { archetype: 'claw', heavy: false },
  'dt-black-glass-raven': { archetype: 'aerial', heavy: false },
  'dt-foam-silk-siren': { archetype: 'aerial', heavy: false },
  'dt-sandstorm-carpet-rider': { archetype: 'aerial', heavy: false },
  'dt-ice-palace-architect': { archetype: 'frost', heavy: false },
  'dt-honor-blade-captain': { archetype: 'slash', heavy: false },
  'dt-frog-prince-bargain': { archetype: 'claw', heavy: false },
  'dt-wave-skiff-runner': { archetype: 'aerial', heavy: false },
  'dt-wind-painted-scout': { archetype: 'claw', heavy: false },
  'dt-dragon-gem-guardian': { archetype: 'fire', heavy: false },
  // Dark Tales companion wave: 40 new creature records.
  'dt-swan-lake-sovereign': { archetype: 'aerial', heavy: true },
  'dt-sea-witch-of-the-drowned-bargain': { archetype: 'shadow', heavy: true },
  'dt-thorn-fairy-uninvited': { archetype: 'aerial', heavy: false },
  'dt-teller-of-a-thousand-nights': { archetype: 'arcane', heavy: false },
  'dt-rose-red-of-the-winter-hearth': { archetype: 'radiance', heavy: false },
  'dt-bluebeards-last-bride': { archetype: 'slash', heavy: false },
  'dt-empress-of-the-mirror-shards': { archetype: 'aerial', heavy: false },
  'dt-tide-reader-of-the-far-reef': { archetype: 'frost', heavy: false },
  'dt-bell-tower-dancer': { archetype: 'slash', heavy: false },
  'dt-duchess-of-the-lost-winter': { archetype: 'frost', heavy: false },
  'dt-glass-mountain-knight': { archetype: 'impact', heavy: false },
  'dt-goose-girl-of-the-wind-meadow': { archetype: 'aerial', heavy: false },
  'dt-swan-feather-scout': { archetype: 'aerial', heavy: false },
  'dt-gerda-of-the-long-road': { archetype: 'frost', heavy: false },
  'dt-frost-sleigh-maiden': { archetype: 'aerial', heavy: false },
  'dt-glass-coffin-sleeper': { archetype: 'shadow', heavy: false },
  'dt-sugar-cottage-witch': { archetype: 'venom', heavy: false },
  'dt-raven-mother-of-the-mirror': { archetype: 'aerial', heavy: false },
  'dt-woodcutters-daughter': { archetype: 'slash', heavy: false },
  'dt-briar-hedge-matriarch': { archetype: 'claw', heavy: false },
  'dt-clockwork-coachwoman': { archetype: 'impact', heavy: false },
  'dt-pea-mattress-sentry': { archetype: 'impact', heavy: false },
  'dt-handmaid-who-woke-twice': { archetype: 'slash', heavy: false },
  'dt-masquerade-chaperone': { archetype: 'radiance', heavy: false },
  'dt-tower-chatelaine': { archetype: 'impact', heavy: false },
  'dt-frog-pond-bride': { archetype: 'claw', heavy: false },
  'dt-tide-sister-of-the-deep': { archetype: 'aerial', heavy: false },
  'dt-swallow-borne-bride': { archetype: 'aerial', heavy: false },
  'dt-frozen-heart-sister': { archetype: 'frost', heavy: false },
  'dt-star-chart-navigator': { archetype: 'arcane', heavy: false },
  'dt-eel-twin-of-the-sea-witch': { archetype: 'claw', heavy: false },
  'dt-elder-stepsister': { archetype: 'shadow', heavy: false },
  'dt-gingerbread-crumb-girl': { archetype: 'shadow', heavy: false },
  'dt-ink-contract-clerk': { archetype: 'arcane', heavy: false },
  'dt-huntress-who-spared-her': { archetype: 'slash', heavy: false },
  'dt-hearth-ember-dancer': { archetype: 'fire', heavy: false },
  'dt-balcony-leap-runner': { archetype: 'aerial', heavy: false },
  'dt-bayou-lamplighter': { archetype: 'radiance', heavy: false },
  'dt-canoe-carver-of-the-reef': { archetype: 'claw', heavy: false },
  'dt-paper-ballerina': { archetype: 'impact', heavy: false },
  'dt-pumpkin-attendant': { archetype: 'fire', heavy: false },
  'dt-glass-mouse': { archetype: 'impact', heavy: false },
  'dt-castle-scullery': { archetype: 'radiance', heavy: false },
  'dt-seafoam-messenger': { archetype: 'aerial', heavy: false },
  'dt-briar-sentinel': { archetype: 'claw', heavy: false },
  'dt-poisoned-courtier': { archetype: 'venom', heavy: false },
  'dt-red-cloak-runner': { archetype: 'slash', heavy: false },
  'dt-tower-window-seer': { archetype: 'arcane', heavy: false },
  'dt-forest-grandmother': { archetype: 'claw', heavy: false },
  'dt-gilded-stepmother': { archetype: 'shadow', heavy: false },
  'dt-snowcourt-attendant': { archetype: 'frost', heavy: false },
  'tok-shadow-miner': { archetype: 'shadow', heavy: false },
  'tok-firefly': { archetype: 'aerial', heavy: false },
  'tok-masked-guest': { archetype: 'slash', heavy: false },
  'tok-hearth-spirit': { archetype: 'radiance', heavy: false },
};

/** Fallback archetype for a creature not in ATTACK_FX_MAP. First match wins. */
function fallbackArchetype(card: CardDef): AttackArchetype {
  const keywords = card.keywords ?? [];
  if (keywords.includes('deathblade')) return 'venom';
  if (keywords.includes('skyborne')) return 'aerial';

  const subtypes = card.subtypes;
  if (
    subtypes.includes('Sorcerer') ||
    subtypes.includes('Strategist') ||
    subtypes.includes('Poet')
  ) {
    return 'arcane';
  }
  if (subtypes.includes('Construct')) return 'impact';
  if (subtypes.includes('Warlord')) return 'cleave';
  if (subtypes.includes('Beastkin')) return 'claw';

  const colors = card.colors;
  if (colors.includes('R')) return 'fire';
  if (colors.includes('U')) return 'frost';
  if (colors.includes('B')) return 'shadow';
  if (colors.includes('W')) return 'radiance';
  if (colors.includes('G')) return 'claw';

  return 'impact';
}

/** Fallback heavy flag for a creature not in ATTACK_FX_MAP. */
function fallbackHeavy(card: CardDef): boolean {
  return (card.attack ?? 0) >= 5 || card.keywords?.includes('overrun') === true;
}

const STARBORNE_TOKEN_IDS = new Set([
  'tok-broodling',
  'tok-chrome-husk',
  'tok-nebula-firefly',
]);

for (const card of [...STARBORNE, ...TOKENS.filter((token) => STARBORNE_TOKEN_IDS.has(token.id))]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    ATTACK_FX_MAP[card.id] = { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) };
  }
}

const DROWNED_DEEP_TOKEN_FX: Record<string, AttackFxSpec> = {
  'tok-deep-spawn': { archetype: 'claw', heavy: false },
  'tok-drowned-spirit': { archetype: 'shadow', heavy: false },
  'tok-lantern-wisp': { archetype: 'radiance', heavy: false },
  'tok-kelp-shade': { archetype: 'impact', heavy: false },
};

const DROWNED_DEEP_FX_RULES: readonly {
  matches: (card: CardDef) => boolean;
  archetype: AttackArchetype;
  heavy: (card: CardDef) => boolean;
}[] = [
  { matches: (card) => card.subtypes.some((subtype) => subtype === 'Horror' || subtype === 'Deep One'),
    archetype: 'claw', heavy: (card) => (card.attack ?? 0) >= 5 },
  { matches: (card) => card.subtypes.includes('Spirit'), archetype: 'shadow', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Mermaid'), archetype: 'frost', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Witch'), archetype: 'arcane', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Warden'), archetype: 'radiance', heavy: (card) => (card.attack ?? 0) >= 4 },
  { matches: (card) => card.subtypes.includes('Plant'), archetype: 'impact', heavy: (card) => (card.defense ?? 0) >= 6 },
  { matches: (card) => card.subtypes.includes('Bird') || card.keywords?.includes('skyborne') === true,
    archetype: 'aerial', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => subtype === 'Beast' || subtype === 'Beastkin'),
    archetype: 'claw', heavy: (card) => (card.attack ?? 0) >= 4 },
  { matches: (card) => card.subtypes.includes('Human'), archetype: 'slash', heavy: (card) => (card.attack ?? 0) >= 5 },
];

// Drowned Deep (2026-09-15): subtype rules, reviewed with the card list
// First match wins; the four token identities above override these creature rules.
// Horror or Deep One: claw, heavy at attack >= 5.
// Spirit: shadow, never heavy.
// Mermaid: frost, never heavy.
// Witch: arcane, never heavy.
// Warden: radiance, heavy at attack >= 4.
// Plant: impact, heavy at defense >= 6.
// Bird or skyborne: aerial, never heavy.
// Beast or Beastkin: claw, heavy at attack >= 4.
// Other Human: slash, heavy at attack >= 5.
// Unmatched: fallbackArchetype and fallbackHeavy.
for (const card of [...DROWNED_DEEP, ...TOKENS.filter((token) => DROWNED_DEEP_TOKEN_FX[token.id])]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = DROWNED_DEEP_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = DROWNED_DEEP_TOKEN_FX[card.id] ?? (rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) });
  }
}

const FIRST_DAWN_TOKEN_FX: Record<string, AttackFxSpec> = {
  'tok-hatchling': { archetype: 'claw', heavy: false },
  'tok-pack-raptor': { archetype: 'claw', heavy: false },
  'tok-tar-bones': { archetype: 'shadow', heavy: false },
  'tok-glider': { archetype: 'aerial', heavy: false },
};

const FIRST_DAWN_FX_RULES: readonly {
  matches: (card: CardDef) => boolean;
  archetype: AttackArchetype;
  heavy: (card: CardDef) => boolean;
}[] = [
  { matches: (card) => card.keywords?.includes('skyborne') === true,
    archetype: 'aerial', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Skeleton'), archetype: 'shadow', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => ['Witch', 'Seer', 'Shaman'].includes(subtype)),
    archetype: 'arcane', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Spearwoman'), archetype: 'pierce', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => [
    'Dinokin', 'Dinosaur', 'Tyrant', 'Hornback', 'Armourback', 'Longneck', 'Raptor', 'Beastkin', 'Bearkin',
  ].includes(subtype)), archetype: 'claw', heavy: (card) => (card.attack ?? 0) >= 5 },
  { matches: (card) => card.subtypes.includes('Human'), archetype: 'slash', heavy: (card) => (card.attack ?? 0) >= 5 },
];

// First Dawn (2026-10-01): the set's beasts strike as claws, its fossil
// token as shadow, its sky creatures aerially, and its human specialists by
// weapon or magic. First match wins; token identities override the rules.
for (const card of [...FIRST_DAWN, ...TOKENS.filter((token) => FIRST_DAWN_TOKEN_FX[token.id])]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = FIRST_DAWN_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = FIRST_DAWN_TOKEN_FX[card.id] ?? (rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) });
  }
}

const CORE_SET_2_TOKEN_FX: Record<string, AttackFxSpec> = {
  'tok-pig': { archetype: 'impact', heavy: false },
};

const CORE_SET_2_FX_RULES: readonly {
  matches: (card: CardDef) => boolean;
  archetype: AttackArchetype;
  heavy: (card: CardDef) => boolean;
}[] = [
  { matches: (card) => card.keywords?.includes('skyborne') === true, archetype: 'aerial', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => ['Shade', 'Spirit'].includes(subtype)), archetype: 'shadow', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => ['Witch', 'Oracle', 'Diviner', 'Taoist', 'Goddess', 'Siren', 'Strategist', 'Scholar'].includes(subtype)),
    archetype: 'arcane', heavy: () => false },
  { matches: (card) => card.subtypes.includes('Construct'), archetype: 'impact', heavy: (card) => (card.attack ?? 0) >= 4 },
  { matches: (card) => card.subtypes.some((subtype) => ['Huntress', 'Hunter'].includes(subtype)), archetype: 'pierce', heavy: () => false },
  { matches: (card) => card.subtypes.some((subtype) => ['Beastkin', 'Beast', 'Gorgon', 'Lamia'].includes(subtype)),
    archetype: 'claw', heavy: (card) => (card.attack ?? 0) >= 5 },
  { matches: (card) => card.subtypes.some((subtype) => ['Human', 'God', 'Titan'].includes(subtype)), archetype: 'slash', heavy: (card) => (card.attack ?? 0) >= 5 },
];

// Core Set II (2026-10-11): fliers strike aerially, shades as shadow, seers
// and witches with magic, huntresses with arrows, beasts as claws and the rest
// with blades. First match wins; the Pig token is a plain impact.
for (const card of [...CORE_SET_2, ...TOKENS.filter((token) => CORE_SET_2_TOKEN_FX[token.id])]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = CORE_SET_2_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = CORE_SET_2_TOKEN_FX[card.id] ?? (rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) });
  }
}

const PEARLS_AND_PLUNDER_TOKENS: ReadonlySet<string> = new Set(['tok-shrimp', 'tok-dragon', 'tok-turtle']);
const hasSubtype = (...subtypes: string[]) => (card: CardDef): boolean => card.subtypes.some((subtype) => subtypes.includes(subtype));
const bigBody = (card: CardDef): boolean => (card.attack ?? 0) >= 5;

const PEARLS_AND_PLUNDER_FX_RULES: readonly {
  matches: (card: CardDef) => boolean;
  archetype: AttackArchetype;
  heavy: (card: CardDef) => boolean;
}[] = [
  { matches: (card) => card.keywords?.includes('skyborne') === true, archetype: 'aerial', heavy: bigBody },
  { matches: hasSubtype('Spirit'), archetype: 'shadow', heavy: () => false },
  { matches: hasSubtype('Gunner'), archetype: 'fire', heavy: () => true },
  { matches: hasSubtype('Witch', 'Alchemist', 'Nymph', 'Navigator'), archetype: 'arcane', heavy: () => false },
  { matches: hasSubtype('Whale', 'Kraken', 'Construct', 'Turtle'), archetype: 'impact', heavy: bigBody },
  { matches: hasSubtype('Soldier'), archetype: 'pierce', heavy: () => false },
  { matches: hasSubtype('Beastkin', 'Beast', 'Draconic', 'Bird'), archetype: 'claw', heavy: bigBody },
  { matches: hasSubtype('Human'), archetype: 'slash', heavy: bigBody },
];

// Pearls and Plunder (2.1): crews fight with blades, gunners with fire, the
// Dragon Court with claws and spears, and the giants of the sea by weight.
for (const card of [...PEARLS_AND_PLUNDER, ...TOKENS.filter((token) => PEARLS_AND_PLUNDER_TOKENS.has(token.id))]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = PEARLS_AND_PLUNDER_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) };
  }
}

const BRASS_COURT_TOKENS: ReadonlySet<string> = new Set(['tok-wind-up', 'tok-hound']);

const BRASS_COURT_FX_RULES: typeof PEARLS_AND_PLUNDER_FX_RULES = [
  { matches: (card) => card.keywords?.includes('skyborne') === true, archetype: 'aerial', heavy: bigBody },
  { matches: hasSubtype('Spirit', 'Horror', 'Imp'), archetype: 'shadow', heavy: bigBody },
  { matches: hasSubtype('Snake', 'Spider', 'Insect'), archetype: 'venom', heavy: bigBody },
  { matches: hasSubtype('Hound', 'Cat', 'Beast', 'Bird'), archetype: 'claw', heavy: bigBody },
  { matches: hasSubtype('Scientist', 'Astronomer', 'Healer'), archetype: 'arcane', heavy: () => false },
  { matches: (card) => hasSubtype('Construct', 'Inventor', 'Engineer')(card) && card.colors.includes('R'), archetype: 'fire', heavy: bigBody },
  { matches: hasSubtype('Construct', 'Golem', 'Statue', 'Gargoyle', 'Giant', 'Boxer', 'Laborer', 'Plant', 'Turtle', 'Frog', 'Fish'), archetype: 'impact', heavy: bigBody },
  { matches: hasSubtype('Guard', 'Duelist'), archetype: 'pierce', heavy: () => false },
  { matches: hasSubtype('Human'), archetype: 'slash', heavy: bigBody },
];

// The Brass Court (2.2): machines hit with their weight, or with fire when
// they are red; scientists strike with sparks and guards with their pikes.
for (const card of [...BRASS_COURT, ...TOKENS.filter((token) => BRASS_COURT_TOKENS.has(token.id))]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = BRASS_COURT_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) };
  }
}

const BROKEN_SKY_TOKENS: ReadonlySet<string> = new Set(['tok-conscript', 'tok-magpie']);

const BROKEN_SKY_FX_RULES: typeof PEARLS_AND_PLUNDER_FX_RULES = [
  { matches: (card) => card.keywords?.includes('skyborne') === true, archetype: 'aerial', heavy: bigBody },
  { matches: hasSubtype('Giant', 'Ox'), archetype: 'impact', heavy: () => true },
  { matches: hasSubtype('Toad'), archetype: 'venom', heavy: () => false },
  { matches: hasSubtype('Beastkin'), archetype: 'claw', heavy: bigBody },
  { matches: hasSubtype('Alchemist', 'Astronomer', 'Clerk', 'Scholar', 'Poet', 'Weaver'), archetype: 'arcane', heavy: () => false },
  { matches: hasSubtype('Spy', 'Assassin'), archetype: 'shadow', heavy: () => false },
  { matches: hasSubtype('Archer', 'Guard', 'Rider'), archetype: 'pierce', heavy: bigBody },
  { matches: hasSubtype('Celestial'), archetype: 'radiance', heavy: bigBody },
  { matches: hasSubtype('Human'), archetype: 'slash', heavy: bigBody },
];

// The Broken Sky (2.3): giants strike with their weight, heaven with light,
// and the Jin armies with blades, spears and arrows.
for (const card of [...BROKEN_SKY, ...TOKENS.filter((token) => BROKEN_SKY_TOKENS.has(token.id))]) {
  if (isType(card, 'creature') && !ATTACK_FX_MAP[card.id]) {
    const rule = BROKEN_SKY_FX_RULES.find((candidate) => candidate.matches(card));
    ATTACK_FX_MAP[card.id] = rule
      ? { archetype: rule.archetype, heavy: rule.heavy(card) }
      : { archetype: fallbackArchetype(card), heavy: fallbackHeavy(card) };
  }
}

/**
 * Resolve the attack FX for a card: the explicit map wins, otherwise a
 * keyword/subtype/color-derived fallback keeps every creature covered.
 */
export function attackFxFor(card: CardDef): AttackFxSpec {
  const mapped = ATTACK_FX_MAP[card.id];
  if (mapped) return mapped;
  // Non-creatures never attack; if one is passed in, its `heavy` flag is
  // meaningless, so force it light while still returning a valid archetype.
  const heavy = isType(card, 'creature') && fallbackHeavy(card);
  return { archetype: fallbackArchetype(card), heavy };
}
