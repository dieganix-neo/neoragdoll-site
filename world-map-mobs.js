// How each mob looks: which shape and picture from /world-map/mobs.json it uses.
import { worn } from '/world-map-gear.js?v=20261229030100';
const DYES = { white: 'e6e6e6', orange: 'ba6015', magenta: '953a8d', light_blue: '2b86a3', yellow: 'bea229', lime: '609517', pink: 'b6687f', gray: '353b3d',
  light_gray: '757571', cyan: '107474', purple: '66258a', blue: '2d337f', brown: '623f25', green: '465d10', red: '84221c', black: '151518' };
const tint = name => [0, 2, 4].map(i => parseInt((DYES[name] || 'ffffff').slice(i, i + 2), 16) / 255);

// type: picture, or [shape, picture]. "@" is the kind the server sends, "%" is "_baby" for babies.
const LOOKS = {
  allay: 'allay/allay', armadillo: 'armadillo/armadillo%', armor_stand: ['armor_stand', 'armorstand/armorstand'], bat: 'bat/bat', bee: 'bee/bee%', blaze: 'blaze/blaze',
  bogged: 'skeleton/bogged', breeze: 'breeze/breeze', camel: 'camel/camel%', camel_husk: ['camel', 'camel/camel_husk'], cat: 'cat/cat_@%', cave_spider: 'spider/cave_spider', cod: 'fish/cod',
  creaking: 'creaking/creaking', creeper: 'creeper/creeper', cushion: 'cushion/@_cushion', dolphin: 'dolphin/dolphin%', donkey: 'horse/donkey%', drowned: 'zombie/drowned%', elder_guardian: 'guardian/guardian_elder',
  ender_dragon: 'enderdragon/dragon', enderman: 'enderman/enderman', endermite: 'endermite/endermite', evoker: 'illager/evoker', frog: 'frog/frog_@', frostbite: 'zombie/frostbite%', ghast: 'ghast/ghast',
  glow_squid: 'squid/glow_squid%', goat: 'goat/goat%', guardian: 'guardian/guardian', happy_ghast: 'ghast/happy_ghast%', hoglin: 'hoglin/hoglin%', horse: 'horse/horse_@%', husk: 'zombie/husk%', illusioner: 'illager/illusioner',
  iron_golem: 'iron_golem/iron_golem', llama: 'llama/llama_@%', magma_cube: 'slime/magmacube', mule: 'horse/mule%', nautilus: 'nautilus/nautilus%', ocelot: 'cat/ocelot%', parched: 'skeleton/parched', phantom: 'phantom/phantom',
  piglin: 'piglin/piglin%', piglin_brute: 'piglin/piglin_brute', pillager: 'illager/pillager', polar_bear: 'bear/polarbear%', pufferfish: ['pufferfish_small', 'fish/pufferfish'], rabbit: 'rabbit/rabbit_@%', ravager: 'illager/ravager',
  salmon: 'fish/salmon', silverfish: 'silverfish/silverfish', skeleton: 'skeleton/skeleton', skeleton_horse: 'horse/horse_skeleton%', snow_golem: 'snow_golem/snow_golem', spider: 'spider/spider', squid: 'squid/squid%',
  stray: 'skeleton/stray', strider: 'strider/strider%', tadpole: 'tadpole/tadpole', trader_llama: 'llama/llama_@%', turtle: 'turtle/turtle%', vex: 'illager/vex', vindicator: 'illager/vindicator', wandering_trader: 'wandering_trader/wandering_trader',
  warden: 'warden/warden', witch: 'witch/witch', wither: 'wither/wither', wither_skeleton: 'skeleton/wither_skeleton', zoglin: 'hoglin/zoglin%', zombie: 'zombie/zombie%', zombie_horse: 'horse/horse_zombie%',
  zombie_nautilus: 'nautilus/zombie_nautilus', zombified_piglin: 'piglin/zombified_piglin%', arrow: 'projectiles/arrow', spectral_arrow: ['arrow', 'projectiles/arrow'],
};
const DEFAULTS = { cat: 'tabby', frog: 'temperate', horse: 'brown', llama: 'creamy', trader_llama: 'creamy', rabbit: 'brown', cushion: 'red', cow: 'temperate', pig: 'temperate', chicken: 'temperate' };
const RENAMED = { horse: { dark_brown: 'darkbrown' }, rabbit: { evil: 'caerbannog' } };
/** Shapes that have a baby version of their own. The rest are drawn half as big. */
const BABY = new Set(('armadillo axolotl bee camel cat chicken cow dolphin donkey drowned fox frostbite glow_squid goat happy_ghast hoglin horse husk llama mooshroom mule nautilus ocelot panda pig piglin polar_bear rabbit sheep '
  + 'skeleton_horse sniffer squid strider trader_llama turtle villager wolf zoglin zombie zombie_horse zombie_villager zombified_piglin').split(' '));

/** data: mobs.json, to dress it too */
export function looksOf(m, data) {
  const more = m.more || {}, baby = more.baby ? '_baby' : '', kind = (RENAMED[m.type] || {})[more.kind] || more.kind || DEFAULTS[m.type];
  const shape = m.type + (baby && BABY.has(m.type) ? baby : ''), part = (picture, extra) => ({ shape, picture, ...extra });
  let scale = baby && !BABY.has(m.type) ? 0.5 : 1, parts = [];
  switch (m.type) {
    case 'player':
      parts = [m.player?.skin ? { shape: m.player.slim ? 'player_slim' : 'player', skin: m.player.skin } : { shape: 'player', picture: 'player/wide/steve' }];
      scale = 0.9375;
      break;
    case 'mannequin': parts = [{ shape: 'player', picture: 'player/wide/steve' }]; scale = 0.9375; break;
    case 'cow': case 'pig': case 'chicken': {
      const own = kind !== 'temperate' && !(m.type === 'pig' && (baby || kind === 'warm')) && !(m.type === 'chicken' && (baby || kind === 'warm'));
      parts = [{ shape: (own ? kind + '_' : '') + m.type + baby, picture: `${m.type}/${m.type}_${kind}${baby}` }];
      break;
    }
    case 'mooshroom': parts = [part(`cow/mooshroom_${kind || 'red'}${baby}`)]; break;
    case 'sheep':
      parts = [part(`sheep/sheep${baby}`)];
      if (!more.sheared) parts.push({ shape: baby ? 'sheep_baby#wool' : 'sheep#wool', picture: `sheep/sheep_wool${baby}`, tint: tint(kind) });
      break;
    case 'fox': parts = [part(`fox/fox${kind === 'snow' ? '_snow' : ''}${baby}`)]; break;
    case 'axolotl': parts = [part(`axolotl/axolotl_${kind || 'lucy'}${baby}`)]; break;
    case 'panda': parts = [part(baby ? `panda/${!kind || kind === 'normal' ? '' : kind + '_'}panda_baby` : `panda/panda${!kind || kind === 'normal' ? '' : '_' + kind}`)]; break;
    case 'parrot': parts = [part(`parrot/parrot_${{ yellow_blue: 'yellow_blue', gray: 'grey' }[kind] || kind || 'red_blue'}`)]; break;
    case 'wolf': parts = [part(`wolf/wolf${kind && kind !== 'pale' ? '_' + kind : ''}${baby}`)]; break;
    case 'copper_golem': parts = [part(`copper_golem/copper_golem${kind && kind !== 'unaffected' ? '_' + kind : ''}`)]; break;
    case 'shulker': parts = [part(`shulker/shulker${kind ? '_' + kind : ''}`)]; break;
    case 'sniffer': parts = [part(baby ? 'sniffer/snifflet' : 'sniffer/sniffer')]; break;
    case 'villager': case 'zombie_villager': {
      const [land, job] = (kind || 'plains/none').split('/'), dir = m.type;
      parts = [part(`${dir}/${dir}${baby}`), part(`${dir}/${baby ? 'baby' : 'type'}/${land}`, { scale: 1.002 })];
      if (!baby && job !== 'none') parts.push(part(`${dir}/profession/${job}`, { scale: 1.004 }));
      break;
    }
    case 'slime': case 'magma_cube': case 'sulfur_cube':
      scale = more.size || 1;
      if (m.type === 'magma_cube') parts = [part('slime/magmacube')];
      else if (m.type === 'slime') parts = [part('slime/slime'), { shape: 'slime#outer', picture: 'slime/slime', clear: 0.6 }];
      else parts = [part('sulfur_cube/sulfur_cube_outer')], scale = more.size > 1 ? more.size / 2 : 1;
      break;
    case 'tropical_fish': parts = [{ shape: 'tropical_fish_small', picture: 'fish/tropical_a', tint: [1, 0.6, 0.25] }]; break;
    case 'minecart': case 'chest_minecart': case 'furnace_minecart': case 'hopper_minecart': case 'tnt_minecart': case 'spawner_minecart': case 'command_block_minecart':
      parts = [{ shape: 'minecart', picture: 'minecart/minecart', lift: -1.1, turn: 90 }];
      break;
    default:
      if (/_(boat|raft)$/.test(m.type)) {
        const wood = m.type.replace(/(_chest)?_(boat|raft)$/, '');
        parts = [{ shape: `boat/${wood}`, picture: `boat/${wood}`, lift: -1.1, turn: 90 }];
      } else if (LOOKS[m.type]) {
        const l = LOOKS[m.type], picture = (Array.isArray(l) ? l[1] : l).replace('@', kind || '').replace('%', baby);
        parts = [{ shape: Array.isArray(l) ? l[0] : shape, picture }];
        if (m.type === 'drowned') parts.push({ shape: shape + '#outer', picture: `zombie/drowned_outer_layer${baby}` });
        if (m.type === 'frostbite' && !baby) parts.push({ shape: 'frostbite#outer', picture: 'zombie/frostbite_outer_layer' });
        if (m.type === 'stray') parts.push({ shape: 'stray#outer', picture: 'skeleton/stray_overlay' });
        if (m.type === 'bogged') parts.push({ shape: 'bogged#outer', picture: 'skeleton/bogged_overlay' });
      }
  }
  if (data && parts.length) parts.push(...worn(m, parts[0].shape, data));
  return { parts, scale };
}

const HOSTILE = new Set(('blaze bogged breeze camel_husk cave_spider creaking creeper drowned elder_guardian ender_dragon enderman endermite evoker frostbite ghast giant guardian hoglin husk illusioner magma_cube parched phantom piglin piglin_brute '
  + 'pillager ravager shulker silverfish skeleton slime spider stray sulfur_cube vex vindicator warden witch wither wither_skeleton zoglin zombie zombie_nautilus zombie_villager zombified_piglin').split(' '));
const THINGS = new Set(['armor_stand', 'cushion', 'end_crystal', 'evoker_fangs', 'falling_block', 'item_frame', 'glow_item_frame', 'painting', 'tnt', 'eye_of_ender', 'firework_rocket', 'trident', 'arrow', 'spectral_arrow', 'mannequin',
  'egg', 'snowball', 'ice_ball', 'ender_pearl', 'experience_bottle', 'splash_potion', 'lingering_potion', 'fireball', 'small_fireball', 'dragon_fireball', 'wind_charge', 'breeze_wind_charge', 'llama_spit', 'shulker_bullet', 'wither_skull', 'ominous_item_spawner']);
/** Which list a mob belongs in: item, thing, hostile or friendly. */
export function groupOf(type) {
  if (type === 'item') return 'item';
  if (HOSTILE.has(type)) return 'hostile';
  return THINGS.has(type) || /_(boat|raft)$|minecart$/.test(type) ? 'thing' : 'friendly';
}
export const nameOf = type => type.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
