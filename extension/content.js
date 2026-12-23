(() => {
  const host = location.hostname;
  const site = host === "open.spotify.com" ? "Spotify Web" : host === "music.youtube.com" ? "YouTube Music"
    : host === "music.apple.com" ? "Apple Music Web" : "YouTube";

  const clock = (text) => {
    const parts = (text ?? "").trim().replace(/^-/, "").split(":").map(Number);
    return parts.some(Number.isNaN) ? 0 : parts.reduce((a, b) => a * 60 + b, 0);
  };
  const media = () => [...document.querySelectorAll("video, audio")].find((m) => !m.paused)
    ?? document.querySelector("video, audio");

  // Spotify only shows whole seconds, so the moment the label changes anchors the sub second part.
  let spotify = { label: "", at: 0, value: 0 };
  function spotifyPosition(playing) {
    const label = document.querySelector('[data-testid="playback-position"]')?.textContent ?? "";
    if (label !== spotify.label) spotify = { label, at: performance.now(), value: clock(label) };
    return spotify.value + (playing ? Math.min(0.99, (performance.now() - spotify.at) / 1000) : 0);
  }

  function read() {
    const meta = navigator.mediaSession?.metadata;
    const el = media();
    let title = meta?.title ?? "";
    let artist = meta?.artist ?? "";
    let playing = el ? !el.paused : navigator.mediaSession?.playbackState === "playing";
    let position = el?.currentTime ?? 0;
    let duration = Number.isFinite(el?.duration) ? el.duration : 0;

    if (host === "open.spotify.com") {
      playing = navigator.mediaSession?.playbackState === "playing";
      position = spotifyPosition(playing);
      const total = document.querySelector('[data-testid="playback-duration"]')?.textContent;
      duration = total?.startsWith("-") ? position + clock(total) : clock(total);
    } else if (!el) return null;

    if (host === "www.youtube.com") {
      if (!location.pathname.startsWith("/watch") || document.querySelector(".ad-showing")) return null;
      title ||= document.title.replace(/ - YouTube$/, "");
    }
    if (host === "music.youtube.com" && document.querySelector(".ad-showing")) return null;
    if (!title) return null;
    const art = meta?.artwork;
    return {
      type: "state", site, playing, position, rate: el?.playbackRate || 1,
      track: { title, artist, album: meta?.album ?? "", duration, artwork: art?.length ? art[art.length - 1].src : null },
    };
  }

  let last = "";
  let sentAt = 0;
  let predicted = 0;
  const tick = () => {
    if (!chrome.runtime?.id) return clearInterval(timer);
    const s = read();
    const now = performance.now();
    if (!s) {
      if (last) chrome.runtime.sendMessage({ type: "closed" }).catch(() => {});
      last = "";
      return;
    }
    const key = `${s.track.title}|${s.track.artist}|${s.playing}|${s.rate}|${Math.round(s.track.duration)}`;
    const expected = predicted + (s.playing ? (now - sentAt) / 1000 * s.rate : 0);
    // Only changes, seeks and a one second heartbeat are transmitted.
    if (key !== last || Math.abs(expected - s.position) > 0.35 || now - sentAt > 1000) {
      chrome.runtime.sendMessage(s).catch(() => {});
      last = key;
      sentAt = now;
      predicted = s.position;
    }
  };
  const timer = setInterval(tick, 250);
  for (const ev of ["play", "pause", "seeked", "ratechange"]) document.addEventListener(ev, tick, true);
  addEventListener("pagehide", () => chrome.runtime?.sendMessage({ type: "closed" }).catch(() => {}));
})();
