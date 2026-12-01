// Built-in saving tips (work offline). Matched by words in the bill's name or category.
const TIPS: { words: string[]; title: string; tips: string[] }[] = [
  { words: ['power', 'electric', 'krag', 'eskom', 'prepaid'], title: 'Power', tips: [
    'Put the geyser on a timer so it only heats for a few hours a day.',
    'Set the geyser thermostat to about 60°C and wrap it in a geyser blanket.',
    'Swap old bulbs for LED bulbs, starting with lights that burn longest.',
    'Cook with gas or a pressure cooker, and boil only the water you need.',
    'Switch appliances off at the wall at night; standby still uses power.',
    'Check what uses most: geyser, stove, heaters, pool pump, fridge seals.' ] },
  { words: ['water', 'municipal', 'rates'], title: 'Water', tips: [
    'Fix dripping taps and running toilets first; they waste the most.',
    'Shorter showers and a low-flow shower head.',
    'Use grey water or a rain tank for the garden.',
    'Read your meter at night and again in the morning to find hidden leaks.' ] },
  { words: ['wifi', 'internet', 'fibre', 'data', 'capricom', 'router'], title: 'Internet', tips: [
    'Check if a smaller or slower package still covers what you really use.',
    'Ask your provider for a loyalty or retention deal; mention cheaper offers.',
    "Don't pay for internet and big phone data bundles twice." ] },
  { words: ['diesel', 'petrol', 'fuel', 'transport', 'taxi'], title: 'Fuel', tips: [
    'Plan trips together so you make fewer runs to town.',
    'Keep tyres at the right pressure and service on time.',
    'Log litres and kilometres each fill-up to spot leaks or theft early.',
    'Drive smoothly: hard braking and speeding burn more fuel.' ] },
  { words: ['phone', 'contract', 'mtn', 'vodacom', 'telkom', 'airtime', 'communication'], title: 'Phone', tips: [
    'Near the end of the contract, move to a cheaper SIM-only deal.',
    'Check your usage and drop to a smaller bundle if you never use it all.' ] },
  { words: ['insurance', 'policy', 'cover', 'funeral'], title: 'Insurance', tips: [
    'Get 2 or 3 quotes once a year; loyalty is rarely rewarded.',
    'Check for double cover (for example, two funeral policies for the same person).',
    'Never cancel cover just to pay debt: lower it carefully instead.' ] },
  { words: ['netflix', 'tv', 'xbox', 'stream', 'entertainment', 'dstv', 'showmax', 'spotify', 'gaming'], title: 'Subscriptions', tips: [
    'Keep one streaming service at a time and rotate monthly.',
    'Pause instead of cancel while Attack Mode runs.' ] },
  { words: ['grocer', 'food', 'spar', 'shop'], title: 'Groceries', tips: [
    'Shop with a list once a week; fewer trips, fewer extras.',
    'Buy bulk staples at a wholesaler and split with family.' ] },
];

export function tipsFor(name: string, category: string): { title: string; tips: string[] } | null {
  const hay = (name + ' ' + category).toLowerCase();
  return TIPS.find(t => t.words.some(w => hay.includes(w))) ?? null;
}
