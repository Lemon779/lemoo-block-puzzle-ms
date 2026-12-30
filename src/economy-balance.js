// Economy balancing model for Block Puzzle: single source for coin
// faucet/sink constants used by meta.js, plus a deterministic simulation
// so reward/price changes are checked before they ship.
export const ECONOMY = {
  startCoins: 120,
  winBaseCoins: 20,
  winCoinsPerStar: 10,
  dailyBaseCoins: 30,
  dailyStreakStepCoins: 10,
  dailyStreakCapSteps: 6,
  missionCoins: { lines: 30, combo: 40 },
  skillPriceCoins: 60,
};

export function winRewardCoins(stars) {
  return ECONOMY.winBaseCoins + stars * ECONOMY.winCoinsPerStar;
}
export function dailyRewardCoins(streak) {
  return ECONOMY.dailyBaseCoins +
    Math.min(ECONOMY.dailyStreakCapSteps, Math.max(0, streak - 1)) *
      ECONOMY.dailyStreakStepCoins;
}

// Simulate a regular player: winsPerDay levels (avgStars), claims daily,
// finishes both coin missions, buys skillsPerDay boosters when affordable.
// Returns faucet/sink totals; balance must never go negative and the sink
// share stays bounded so coins neither starve nor inflate without limit.
export function simulateEconomy({ days = 30, winsPerDay = 3, avgStars = 2,
                                  skillsPerDay = 1 } = {}) {
  let coins = ECONOMY.startCoins, faucet = 0, sink = 0, minCoins = coins;
  for (let day = 1; day <= days; day++) {
    const gain = winsPerDay * winRewardCoins(avgStars) +
      dailyRewardCoins(day) +
      ECONOMY.missionCoins.lines + ECONOMY.missionCoins.combo;
    coins += gain; faucet += gain;
    for (let i = 0; i < skillsPerDay; i++) {
      if (coins >= ECONOMY.skillPriceCoins) {
        coins -= ECONOMY.skillPriceCoins; sink += ECONOMY.skillPriceCoins;
      }
    }
    minCoins = Math.min(minCoins, coins);
  }
  return { days, endCoins: coins, faucet, sink, minCoins,
           sinkShare: faucet ? sink / faucet : 0 };
}
