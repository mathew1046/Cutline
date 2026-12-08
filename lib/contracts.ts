export type ReleaseType = "film" | "song";

export type Pitch = {
  angle: string;
  title: string;
  description: string;
  hashtags: string[];
  thumbnail: string;
  opening: string;
  cueId: string | null;
};

export type TitleReview = {
  expectation: string;
  support: "supported" | "partial" | "unsupported" | "unverified";
  rationale: string;
  cueId: string | null;
  rewrite: string;
};
