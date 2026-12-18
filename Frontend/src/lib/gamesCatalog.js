// The Impilo games: what each public game page (/games/<slug>) says about them.
// Shared by the React pages and the page server (titles, descriptions, structured data, sitemap).
// Facts here (controls, scoring) come from the games themselves: keep them in step when a game changes.

export const GAMES_BASE = "https://games.impilomag.co.za";

export const GAMES = [
  {
    slug: "stickman",
    title: "Stickman Ninja",
    url: `${GAMES_BASE}/stickman/`,
    genre: "Action fighting game",
    tagline: "Fight the Foot Ninjas. Punch, kick, survive.",
    description:
      "Play Stickman Ninja free on Impilo Magazine: fight through five stages and their bosses, pick up swords, nunchaku and staffs, and top the readers' leaderboard.",
    intro: [
      "Stickman Ninja is a fast side-on fighting game made for Impilo Magazine. You start in the Shadow Dojo with nothing but your fists and fight your way up to the Grand Master Tower, beating waves of ninjas and a boss at the end of every stage.",
      "Each stage gets harder: foot ninjas come first, then tougher mid ninjas and leaders, and finally the stage boss alone. Weapons you pick up stay with you into the next stage, so a good run builds on itself. It plays in your browser on a phone, tablet or computer, with nothing to install.",
    ],
    stages: [
      ["Shadow Dojo", "Shadow Boss"],
      ["Fire Temple", "Fire Master"],
      ["Thunder Rooftops", "Thunder Oni"],
      ["Dark Fortress", "Dark Shogun"],
      ["Grand Master Tower", "Grand Master"],
    ],
    howTo: [
      "Press Play to start at the stage you have reached, or open Stage Select to replay one you have cleared.",
      "Move towards the ninjas and attack with punches and kicks. Land two hits quickly for a combo.",
      "When a weapon drops near you, a Grab button appears: pick it up for more damage and reach.",
      "Clear every enemy, then beat the stage boss to unlock the next stage.",
      "On a phone, hold it sideways: the game pauses and asks you to rotate when it is upright.",
    ],
    controls: [
      ["Move", "A / D or arrow keys", "Floating stick on the left"],
      ["Jump", "W, Up arrow or Space", "Push the stick up, or the Jump button"],
      ["Punch / Kick", "J / K", "Punch and Kick buttons"],
      ["Combo (two hits)", "L", "Combo button"],
      ["Pick up a weapon", "E", "Grab button (shows when a weapon is near)"],
      ["Pause", "Esc", "II button"],
    ],
    scoring: [
      "Foot ninja: 100 points. Mid ninja: 200. Leader: 500.",
      "Stage boss: 1 000 points. The Grand Master: 3 000.",
      "Every stage you complete: 2 000 points, and each combo adds 50.",
      "Your best run counts on the Impilo readers' leaderboard.",
    ],
    tips: [
      "Don't rush into a crowd: fight ninjas one or two at a time near the edge of the screen.",
      "The staff has the longest reach and hits hardest; the sword is a good all-rounder; the nunchaku is quick but short.",
      "Save your combo for when an enemy is already staggered: it is the fastest way to finish them.",
      "Weapons carry over between stages, so try not to lose yours before the boss.",
      "Bosses telegraph their big attacks: step back, let them miss, then punish.",
    ],
    faq: [
      ["Is Stickman Ninja free?", "Yes. It is free to play in your browser on Impilo Magazine, with no download or sign-up."],
      ["Does it work on my phone?", "Yes. It has touch controls and works best with the phone held sideways."],
      ["How do I get on the leaderboard?", "Play it here or inside the magazine and finish a run: your score is saved under your Impilo reader name. Playing on the separate games site only keeps your score on your device."],
      ["Is my progress saved?", "Your progress, unlocked stages and stats are kept in your browser on that device."],
    ],
  },
  {
    slug: "sudoku",
    title: "RPG Sudoku",
    url: `${GAMES_BASE}/sudoku/`,
    genre: "Puzzle game",
    tagline: "Level up while you solve. Daily puzzle, three difficulties.",
    description:
      "Play RPG Sudoku free on Impilo Magazine: a daily sudoku with XP, levels, health and power-ups, three difficulties and a readers' leaderboard.",
    intro: [
      "RPG Sudoku is classic sudoku with a role-playing twist. Every right number earns experience points, finishing a row, column or box earns a bonus, and you level up as you solve. Wrong numbers cost health, so careful thinking beats guessing.",
      "There is a new Daily Puzzle every day, the same grid for every reader, so you can compare times with friends, plus fresh puzzles at Easy, Medium and Hard whenever you want one. Every puzzle has exactly one solution.",
    ],
    howTo: [
      "Choose the Daily Puzzle, or a new puzzle at Easy, Medium or Hard.",
      "Fill the grid so every row, every column and every 3×3 box contains the numbers 1 to 9 exactly once.",
      "Select a square, then type or tap a number. Use Notes to pencil in possibilities while you work things out.",
      "A wrong number costs health. At zero health the game is over, so check before you commit.",
      "Solve the whole grid to finish: your score goes to the leaderboard.",
    ],
    controls: [
      ["Move around the grid", "Arrow keys", "Tap a square"],
      ["Fill a number", "1 to 9", "Number buttons"],
      ["Clear a square", "Backspace", "Clear button"],
      ["Notes on / off", "N", "Notes button"],
    ],
    scoring: [
      "Right number: +10 XP (once per square). Completing a row, column or box: +20 XP each.",
      "Wrong number: lose 10, 15 or 20 health on Easy, Medium or Hard. Levelling up gives back 20 health.",
      "Power-ups: Hint fills the selected square (no XP); Heal gives back 35 health.",
      "Final score: XP + health × 2 + unused power-ups + a difficulty bonus + a speed bonus of up to 600 for solving in under 10 minutes.",
    ],
    tips: [
      "Start with the rows, columns and boxes that already have the most numbers.",
      "Look for a number that can only go in one place in a box: it is often quicker than looking for the only number a square can take.",
      "Use Notes generously: they never cost health or score.",
      "Keep your Heal for Hard puzzles, and save Hints for when you are truly stuck: unused power-ups add to your score.",
      "Speed matters for the bonus, but a wrong number costs more than a few extra seconds.",
    ],
    faq: [
      ["Is RPG Sudoku free?", "Yes. It is free to play in your browser on Impilo Magazine."],
      ["Is the Daily Puzzle the same for everyone?", "Yes. Every reader gets the same Medium grid that day, so you can compare scores."],
      ["Can a puzzle have two answers?", "No. Every puzzle is generated so it has exactly one solution."],
      ["How do I get on the leaderboard?", "Solve a puzzle here or inside the magazine; only solved puzzles count."],
    ],
  },
  {
    slug: "crossword",
    title: "RPG Crossword",
    url: `${GAMES_BASE}/crossword/`,
    genre: "Word puzzle game",
    tagline: "Fashion, tech and Mzansi clues. Earn XP, keep your focus.",
    description:
      "Play RPG Crossword free on Impilo Magazine: a daily crossword with fashion, tech and Mzansi clues, XP, levels, power-ups and a readers' leaderboard.",
    intro: [
      "RPG Crossword is a quick themed crossword with a role-playing layer. Every right letter earns experience points, every finished word earns a bonus, and wrong letters drain your focus. Run out of focus and the game is over.",
      "Pick the Daily Crossword, the same grid for every reader with a theme that changes daily, or a new grid in one of three themes: Fashion, Tech & Games, or Mzansi Mix, full of South African words and culture.",
    ],
    howTo: [
      "Choose the Daily Crossword or a new grid in Fashion, Tech & Games or Mzansi Mix.",
      "Tap a square to start typing the answer to its clue. Tap the same square again (or press Space) to switch between across and down.",
      "Fill every word in the grid. Letters shared by two words must fit both.",
      "A wrong letter costs focus; at zero focus the game ends and the answers are shown.",
      "Complete the grid to finish: your score goes to the leaderboard.",
    ],
    controls: [
      ["Choose a square", "Arrow keys", "Tap a square"],
      ["Type a letter", "A to Z", "On-screen keyboard"],
      ["Switch across / down", "Space", "Tap the square again"],
      ["Delete", "Backspace", "Delete key"],
    ],
    scoring: [
      "Right letter: +5 XP (once per square). Whole word: +20 XP.",
      "Wrong letter: −5 focus. Levelling up gives back 15 focus.",
      "Power-ups: Reveal letter fills the next letter of the current word (5 per game, no XP); Focus gives back 30 (once).",
      "Final score: XP + focus × 2 + unused power-ups + a speed bonus of up to 600 for finishing in under 10 minutes.",
    ],
    tips: [
      "Start with the short words: they give you letters for the long ones.",
      "Crossing letters are your best clue: if a long word has three letters filled in, say it out loud.",
      "The Mzansi Mix grid rewards local knowledge: think slang, places and South African culture.",
      "Use Reveal letter on the first letter of a word you are stuck on: it often unlocks the whole answer.",
      "Unused power-ups add to your final score, so do not spend them early.",
    ],
    faq: [
      ["Is RPG Crossword free?", "Yes. It is free to play in your browser on Impilo Magazine."],
      ["What are the themes?", "Fashion, Tech & Games, and Mzansi Mix. The Daily Crossword rotates between them."],
      ["Does it work on a phone?", "Yes. There is an on-screen keyboard for phones."],
      ["How do I get on the leaderboard?", "Finish a grid here or inside the magazine; only completed grids count."],
    ],
  },
];

export const gameBySlug = (slug) => GAMES.find((g) => g.slug === String(slug || "").toLowerCase()) || null;

/** The game's slug from its address (games.impilomag.co.za/<slug>/), for links from the magazine. */
export function gameSlugFromUrl(url) {
  try {
    const u = new URL(url);
    if (u.origin !== GAMES_BASE) return null;
    const first = u.pathname.split("/").filter(Boolean)[0] || "";
    return gameBySlug(first) ? first : null;
  } catch {
    return null;
  }
}
