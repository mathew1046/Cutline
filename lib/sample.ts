export const SAMPLE = {
  brief:
    "The Last Ferry is an atmospheric short thriller set on the night's final harbor crossing. A ferry pushes through dense fog, and a marine weather broadcast signs on with tomorrow's date. Build the tease around the forecast and leave what follows unanswered.",
  audience: "Viewers who like slow-burn mysteries and supernatural thrillers.",
  credits:
    "The Last Ferry — an original fictional Cutline proof clip\nPicture and sound design: Cutline demo production\nMarine forecast announcer: locally synthesized voice",
  cueText: [
    "00:04-00:10 | A ferry with lit cabin windows crosses dense fog; a low horn sounds over water and wind.",
    "00:42-00:48 | A crackling marine radio announces tomorrow's date, Tuesday, November eighteenth, and forecasts dense fog through dawn.",
    "00:52-00:57 | A line of amber cabin windows switches on beneath the water, revealing a submerged ferry.",
  ].join("\n"),
  cutoff: "00:50",
  mediaUrl: "/media/last-ferry.mp4",
  posterUrl: "/media/last-ferry-poster.webp",
  openingStills: [
    { time: 7.12, url: "/media/ferry-fog.webp" },
    { time: 43.78, url: "/media/ferry-radio.webp" },
  ],
  name: "The Last Ferry.mp4",
} as const;
