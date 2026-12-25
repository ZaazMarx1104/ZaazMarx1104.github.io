// Accept only a video ID from the catalog. Keep the destination on YouTube.
export function watchLink(id: string) {
  if (!/^[\w-]{11}$/.test(id)) throw new Error("Invalid video ID");
  return "https://www.youtube.com/watch?v=" + id;
}

// Reserve the sleeve's space while the selected thumbnail loads.
// A stale response cannot replace the next tape's artwork.
export function showPoster(poster: HTMLAnchorElement, id?: string) {
  if (id && poster.dataset.video === id) return;
  poster.querySelector("img")?.remove();
  delete poster.dataset.video;
  if (!id || !poster.closest("dialog[open]")) return;
  poster.dataset.video = id;
  const thumbnail = new Image();
  thumbnail.alt = "";
  thumbnail.referrerPolicy = "no-referrer";
  thumbnail.decoding = "async";
  thumbnail.onload = () => {
    if (thumbnail.naturalWidth < 200) thumbnail.remove();
    else thumbnail.hidden = false;
  };
  thumbnail.onerror = () => thumbnail.remove();
  thumbnail.hidden = true;
  poster.append(thumbnail);
  thumbnail.src = "https://i.ytimg.com/vi/" + id + "/mqdefault.jpg";
}
