import assert from "node:assert/strict";
import { test } from "node:test";
import { uploadPackage, withCredits } from "../lib/package";

const copy = {
  title: "The Tomorrow Frequency",
  description: "A radio receives tomorrow’s forecast.\nNo one knows why.",
  hashtags: "#ShortFilm #SciFi",
  thumbnail: "TOMORROW, LIVE",
  opening: "Tune in one day early.",
  angle: "A forecast from tomorrow",
};

test("withCredits leaves the description untouched when credits are empty", () => {
  assert.equal(withCredits("  The description.\r\n", ""), "  The description.\r\n");
});

test("withCredits appends the exact credits string, including whitespace-only input", () => {
  for (const credits of ["  Directed by Ari\r\nMusic by Lin\t\n", " \t\n"]) {
    assert.equal(withCredits(copy.description, credits), `${copy.description}\n\n${credits}`);
  }
  assert.equal(withCredits("", "Ari"), "\n\nAri");
});

test("uploadPackage labels all six fields and appends only the supplied credits in the description", () => {
  const credits = "  Written by Ari\r\nMusic by Lin\n ";
  const expected = (description: string) => [
    "Title:\nThe Tomorrow Frequency",
    `Description:\n${description}`,
    "Hashtags:\n#ShortFilm #SciFi",
    "Thumbnail:\nTOMORROW, LIVE",
    "Opening:\nTune in one day early.",
    "Angle:\nA forecast from tomorrow",
  ].join("\n\n");

  assert.equal(uploadPackage(copy, credits), expected(`${copy.description}\n\n${credits}`));
  assert.equal(uploadPackage(copy, ""), expected(copy.description));
});
