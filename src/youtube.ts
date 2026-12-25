// Accept only a video ID from the catalog. Keep the destination on YouTube.
export function watchLink(id: string) {
  if (!/^[\w-]{11}$/.test(id)) throw new Error("Invalid video ID");
  return "https://www.youtube.com/watch?v=" + id;
}
