export function withCredits(description: string, credits: string): string {
  return credits === "" ? description : `${description}\n\n${credits}`;
}

export function uploadPackage(
  copy: { title: string; description: string; hashtags: string; thumbnail: string; opening: string; angle: string },
  credits: string,
): string {
  return [
    `Title:\n${copy.title}`,
    `Description:\n${withCredits(copy.description, credits)}`,
    `Hashtags:\n${copy.hashtags}`,
    `Thumbnail:\n${copy.thumbnail}`,
    `Opening:\n${copy.opening}`,
    `Angle:\n${copy.angle}`,
  ].join("\n\n");
}
