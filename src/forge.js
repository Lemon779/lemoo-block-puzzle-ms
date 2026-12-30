// LEMOO Asset Forge pack: theme space, seed 13 (19/12/2026).
// Procedural original work by LEMOO — commercial use free, no attribution
// required. Provenance + SHA256: assets-full/forge/forge-manifest.json,
// roles in ASSET_LEDGER.md. Only files wired into gameplay/UI ship here;
// unused forge sprites (heart/leaf/potion/key/mushroom/flower) were pruned.
export const FORGE = {
  particles: 'assets-full/forge/forge-particles.webp', // 8-frame burst, line-clear + win confetti
  star: 'assets-full/forge/forge-star.webp',           // daily claim / mission icon
  gem: 'assets-full/forge/forge-gem.webp',             // HUD wallet + gem mission icon
  coin: 'assets-full/forge/forge-coin.webp',           // HUD wallet + shop icon
  bolt: 'assets-full/forge/forge-bolt.webp',           // combo mission icon
  crown: 'assets-full/forge/forge-crown.webp',         // win overlay + PWA icon
  shield: 'assets-full/forge/forge-shield.webp',       // lose/game-over overlay icon
  music: 'assets-full/forge/forge-music-loop.ogg',     // rotates with chapter music
  sfx: {
    click: 'assets-full/forge/forge-sfx-click.ogg',
    pop: 'assets-full/forge/forge-sfx-pop.ogg',       // line clear layer
    coin: 'assets-full/forge/forge-sfx-coin.ogg',     // gem collect / daily claim
    win: 'assets-full/forge/forge-sfx-win.ogg',
    fail: 'assets-full/forge/forge-sfx-fail.ogg',
    whoosh: 'assets-full/forge/forge-sfx-whoosh.ogg', // piece pick-up
    unlock: 'assets-full/forge/forge-sfx-unlock.ogg', // win confetti
  },
};
export const FORGE_FILES = [
  'forge-particles.webp', 'forge-star.webp', 'forge-gem.webp', 'forge-coin.webp',
  'forge-bolt.webp', 'forge-crown.webp', 'forge-shield.webp', 'forge-music-loop.ogg',
  'forge-sfx-click.ogg', 'forge-sfx-pop.ogg', 'forge-sfx-coin.ogg', 'forge-sfx-win.ogg',
  'forge-sfx-fail.ogg', 'forge-sfx-whoosh.ogg', 'forge-sfx-unlock.ogg',
];
