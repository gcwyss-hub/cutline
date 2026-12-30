// Turns the log into at most a few plain sentences. Pure, so every rule is tested.
// Sources for the limits are listed in the app under Settings, "Where the numbers come from".
import { diffDays, addDays, trend, weeklyRate, measuredBurn, mean, round, mifflin, clamp } from './calc.js';

export const HARD_FLOOR = 1500;
// Below this, food no longer covers training and daily life. 25 kcal per kg of lean mass plus about 200 for training.
export const softFloor = (kg, bf = 15) => Math.max(HARD_FLOOR, Math.round((25 * kg * (1 - bf / 100) + 200) / 10) * 10);
export const minGoal = cm => cm ? round(18.5 * (cm / 100) ** 2, 1) : 45;
export const maintenance = ({ kg, cm, age, sex = 'm', activity = 1.55 }) => kg && cm && age ? Math.round(mifflin({ kg, cm, age, sex }) * activity / 10) * 10 : null;
// Aim for half a kilo a week, never a deficit past 500 kcal or a fifth of what is burned.
export const suggestKcal = burn => burn ? Math.max(HARD_FLOOR, Math.round((burn - Math.min(500, burn * 0.2)) / 50) * 50) : null;
export const suggestMacros = (kcal, kg) => { const protein = clamp(Math.round(kg * 2.4 / 5) * 5, 100, 230), fat = Math.round(Math.max(kcal * 0.25 / 9, kg * 0.6)); return { protein, fat, carbs: Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)) }; };

// The first week of any phase is mostly water moving, up or down, so speed and calorie burn are judged from day 8.
export const settled = (start, list) => start ? list.filter(d => d.day >= addDays(start, 7)) : list;

// Loss as % of bodyweight per week. Positive means losing. Null until there is enough to trust.
export function lossRate(weights, today, days = 21) {
  const w = weights.filter(e => e.day <= today && diffDays(e.day, today) < days); if (w.length < 10 || diffDays(w[0].day, today) < 13) return null;
  const r = weeklyRate(w, days); return r === null ? null : -r / trend(w).at(-1).trend * 100;
}

// days: [{ day, kg, kcal, sleep, checkin }]   lifts: weekly strength against the first two weeks, newest last, 100 = held
export function advice({ cfg, today, days, lifts = [], lastPhoto = null, logs = 0 }) {
  const out = [], by = new Map(days.map(d => [d.day, d])), add = (rank, id, tone, title, text, act) => out.push({ rank, id, tone, title, text, act });
  const weights = days.filter(d => d.kg > 0 && d.day <= today).sort((a, b) => a.day < b.day ? -1 : 1), calm = settled(cfg.start, weights), line = trend(weights), now = line.at(-1)?.trend ?? null;
  const since = cfg.start ? diffDays(cfg.start, today) : 0, cutting = cfg.phase === 'cut', end = cfg.start ? addDays(cfg.start, cfg.weeks * 7) : null;
  const week = Array.from({ length: 7 }, (_, i) => by.get(addDays(today, -i - 1))).filter(Boolean);
  const checks = days.filter(d => d.checkin && d.day <= today).sort((a, b) => a.day < b.day ? 1 : -1), last = checks[0];
  const poor = c => !(c?.day <= cfg.rested) && Object.values(c?.checkin.scores ?? {}).filter(v => v <= 1).length >= 2;

  if (last && diffDays(last.day, today) < 14 && last.checkin.flags?.some(f => f === 'faint' || f === 'binge'))
    add(0, 'stop', 'care', 'Pause the cut and talk to a doctor', 'You ticked something in your check-in that matters more than any goal date. Go back to maintenance calories now, and see a doctor or someone you trust. This app cannot diagnose anything.', cutting ? { do: 'phase', to: 'hold', label: 'Move to maintenance' } : null);
  if (cutting && end && (today >= end || (now && cfg.goalKg && now <= cfg.goalKg - 1)))
    add(1, 'finish', 'act', today >= end ? 'Your cut is done' : 'You are below your goal', 'Time to stop dieting. Look at what changed, then move to maintenance for 2 to 4 weeks before you build.', { do: 'review', label: 'See your results' });
  else if (cutting && now && cfg.goalKg && now <= cfg.goalKg && weights.length >= 10)
    add(4, 'goal', 'info', cfg.hide?.kg ? 'You reached your goal' : `You reached ${cfg.goalKg} kg`, 'You can finish early and hold here, or keep going to your end date. There is no prize for going lower.', { do: 'review', label: 'See your results' });

  if (cutting && since >= 14) {
    const rate = lossRate(calm, today), before = lossRate(calm, addDays(today, -7));
    if (rate !== null && rate > 1.4) add(2, 'fast', 'care', 'You are losing too fast', `About ${round(rate, 1)}% of your weight a week. That pace costs muscle. Eat at maintenance for a week, then carry on.`, { do: 'kcal', to: 500, label: 'Add 500 kcal for a week' });
    else if (rate !== null && rate > 1 && (before ?? 0) > 1) add(3, 'fast', 'act', 'You are losing faster than planned', `About ${round(rate, 1)}% a week, for two weeks. Add a little food, mostly carbs, to protect muscle.`, { do: 'kcal', to: 200, label: 'Add 200 kcal' });
    else if (rate !== null && rate < 0.25 && lossRate(weights, today) < 0.25 && since >= 21 && !(cfg.rested && diffDays(cfg.rested, today) < 28)) {
      const eat = Array.from({ length: 21 }, (_, i) => by.get(addDays(today, -i - 1))?.kcal || 0).filter(k => k > 0), floor = softFloor(now), burn = measuredBurn(calm, settled(cfg.start, days.filter(d => d.kcal > 0)));
      if (eat.length >= 17 && cfg.kcal - 100 >= floor && !(burn && burn - (cfg.kcal - 100) > 500)) add(5, 'slow', 'act', 'Weight has barely moved in three weeks', `First check the things that are easy to miss: oil, ghee, chai, sauces and weekend meals. If all of it is logged, ${cfg.hide?.kcal ? 'eat a little less' : 'take off 100 kcal'}.`, { do: 'kcal', to: -100, label: 'Take off 100 kcal' });
      else if (eat.length < 17) add(5, 'log', 'info', 'Weight has barely moved in three weeks', `Food is logged on ${eat.length} of the last 21 days, so it is too early to change calories. Log every day this week first.`);
    }
  }
  if (cutting) {
    const floor = Math.min(now ? softFloor(now) : 1800, Math.round(cfg.kcal * 0.09) * 10), low = week.filter(d => d.kcal > 0 && d.kcal < floor);
    if (low.length >= 3) add(3, 'low', 'care', 'You are eating less than planned', `${low.length} of the last 7 days came in under ${cfg.hide?.kcal ? 'what your body needs' : `${floor.toLocaleString('en')} kcal`}. If that is everything you ate, eat more. Going lower costs muscle and energy, and does not speed up fat loss much.`);
    if (lifts.length >= 2 && lifts.slice(-2).every(l => l < 95)) add(4, 'strength', 'act', 'Your main lifts are slipping', `Down more than 5% for two weeks. Check sleep and protein first. If both are fine, ${cfg.hide?.kcal ? 'eat a little more' : 'add 150 kcal'} or take an easy week.`, { do: 'deload', label: 'Take an easy week' });
    if (poor(checks[0]) && poor(checks[1]) && diffDays(checks[1].day, today) < 21) add(3, 'break', 'care', 'Take a week at maintenance', 'Two rough check-ins in a row. A week of eating at maintenance costs you almost nothing and usually fixes it.', { do: 'kcal', to: 500, label: 'Add 500 kcal for a week' });
    if (since < 14 && weights.length) add(8, 'water', 'info', 'Early drops are mostly water', 'The first two weeks move fast because you carry less water, stored carbs and food. Your real fat-loss pace shows from week 3.');
  }
  if (cfg.phase === 'hold' && cfg.start) add(6, 'rebound', 'info', 'Expect half a kilo to a kilo back', 'It shows up in the first week and it is water and stored carbs, not fat. Hold steady for 2 to 4 weeks, then build.', since >= 14 ? { do: 'phase', to: 'bulk', label: 'Start building' } : null);
  if (cfg.phase === 'bulk') { const r = lossRate(calm, today); if (r !== null && r < -0.5) add(4, 'gain', 'act', 'You are gaining faster than planned', `About ${round(-r, 1)}% a week. Past half a percent, most of the extra is fat.`, { do: 'kcal', to: -100, label: 'Take off 100 kcal' }); }

  const slept = week.map(d => d.sleep).filter(s => s > 0);
  if (slept.length >= 4 && mean(slept) < 6.5) add(5, 'sleep', 'act', `You are averaging ${round(mean(slept), 1)} hours of sleep`, 'Short sleep makes a cut cost more muscle. An earlier night will do more for you than less food.');
  if (cfg.lastBackup ? diffDays(cfg.lastBackup, today) > 7 : logs >= 4) add(6, 'backup', 'info', cfg.lastBackup ? 'Your backup is over a week old' : 'Make your first backup', 'Everything lives only on this phone. Save a copy to Files so a lost phone does not cost you your progress.', { do: 'backup', label: 'Back up now' });
  if (logs >= 1 && (!lastPhoto || diffDays(lastPhoto, today) >= 14)) add(7, 'photo', 'info', lastPhoto ? 'Time for a progress photo' : since < 1 ? 'Take your day 1 photo' : 'Take your first progress photo', 'Same spot, same light, before training. The mirror hides slow change and photos show it.', { do: 'photoadd', label: 'Add a photo' });
  return out.sort((a, b) => a.rank - b.rank);
}
