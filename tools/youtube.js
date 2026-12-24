/* A YouTube video that can be looped and slowed down inside the app.
   Plain classic script. Provides the global WoodshedYouTube:
     parse(url)          {id, start} for a YouTube link, or null for anything else
     src(video)          the address its iframe should load
     join(iframe, on)    take control of that iframe: see below
   The picture and sound stay in YouTube's own player, as its terms ask. */
const WoodshedYouTube = (function () {
  const HOSTS = /^(www\.|m\.|music\.)?(youtube\.com|youtube-nocookie\.com)$/;
  const SETTLE = 600;   // after a jump YouTube keeps reporting the old position for a moment

  // 90, 90s, 1m30s, 1h2m3s
  function seconds(t) {
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t || '');
    return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
  }
  function parse(link) {
    let u;
    try { u = new URL(String(link).trim()); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const path = u.pathname.split('/').filter(Boolean);
    const id = u.hostname === 'youtu.be' ? path[0]
      : !HOSTS.test(u.hostname) ? null
      : path[0] === 'watch' ? u.searchParams.get('v')
      : ['embed', 'shorts', 'live'].includes(path[0]) ? path[1] : null;
    return /^[\w-]{11}$/.test(id || '') ? { id, start: seconds(u.searchParams.get('t') || u.searchParams.get('start')) } : null;
  }
  const src = v => 'https://www.youtube-nocookie.com/embed/' + v.id + '?enablejsapi=1&playsinline=1&rel=0'
    + '&origin=' + encodeURIComponent(location.origin) + (v.start ? '&start=' + v.start : '');

  let api = null;
  function loadApi() {
    return api || (api = new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { api = null; s.remove(); reject(new Error('offline')); };
      document.head.append(s);
    }));
  }

  // The position to jump to so that `t` stays inside the loop, or null to leave it alone.
  function wrap(t, loop) {
    return loop && loop.end > loop.start && (t >= loop.end || t < loop.start - 0.5) ? loop.start : null;
  }

  /* on: { change() on every state or position change, use() while it plays, fail(kind) }
     kind is 'blocked' (not allowed here, private or removed; YouTube does not say which) or 'offline'. */
  function join(iframe, on) {
    let player = null, ready = false, timer = null, loop = null, rate = 1, jumped = 0, closed = false;
    const playing = () => ready && player.getPlayerState() === 1;
    function seek(t) { jumped = Date.now(); player.seekTo(t, true); }
    function watch() {
      if (!playing()) return;
      on.use();
      const to = Date.now() - jumped > SETTLE ? wrap(player.getCurrentTime(), loop) : null;
      if (to != null) seek(to);
      on.change();
    }
    loadApi().then(YT => {
      if (closed) return;
      player = new YT.Player(iframe, { events: {
        onReady() { if (closed) return; ready = true; timer = setInterval(watch, 50); on.change(); },
        onStateChange(e) {
          if (e.data === 1) player.setPlaybackRate(rate);   // a video that starts afresh is back at full speed
          if (e.data === 0 && loop) { seek(loop.start); player.playVideo(); }   // a loop that runs to the very end
          on.change();
        },
        onError() { on.fail('blocked'); },
      } });
    }, () => { if (!closed) on.fail('offline'); });
    return {
      ready: () => ready,
      playing,
      time: () => ready ? player.getCurrentTime() : 0,
      rate: () => rate,
      loop: () => loop,
      setRate(r) { rate = r; if (ready) player.setPlaybackRate(r); },
      // Play this stretch over and over; null plays the whole video.
      setLoop(l) { loop = l; if (ready && l) seek(l.start); },
      // Have this stretch ready without moving yet: a jump would set an unstarted video playing.
      cueLoop(l) { loop = l; },
      toggle() { if (ready) playing() ? player.pauseVideo() : player.playVideo(); },
      pause() { if (ready) player.pauseVideo(); },
      close() { closed = true; clearInterval(timer); if (ready) player.pauseVideo(); },
    };
  }
  return { parse, src, join, wrap };
})();
