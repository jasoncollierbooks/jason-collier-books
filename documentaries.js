/* Documentary channel.
   The set is the vintage television from Past Inspirations
   (added in 4b604d9 / #27, removed with that page in 4a6c4de).
   It plays every film on this page, then starts again.

   Loop order:
   1 Shiloh: Two Days of Thunder
   2 Iron vs. Sumter: First Battle of Charleston Harbor
   3 Running the Gauntlet: How New Orleans Fell
   4 To the Sea: Sherman's March
   5 The First Thanksgiving
   6 Flying Messengers
   7 Lookout Mountain: The Battle Above the Clouds, parts 1–3 (one film)
   8 Chickamauga, 1863
*/
(function () {
  var BREAK_MS = 4 * 60 * 1000;
  try {
    var quick = parseInt(new URLSearchParams(location.search).get("tvbreak"), 10);
    if (quick >= 1000 && quick <= 60000) BREAK_MS = quick;
  } catch (e) {}

  /* Existing station-break spots. No follow button, and the X spot is left out. */
  var SPOTS = [
    { title: "Jang & Tom", image: "images/jang-and-tom-wagon-masters.jpg", audio: "audio/commercials/jangtom.mp3" },
    { title: "Old Man On The Mountain", image: "images/old-man-on-the-mountain.jpg", audio: "audio/commercials/oldman.mp3" },
    { title: "The First Pulse", image: "images/the-first-pulse.jpg", audio: "audio/commercials/pulse.mp3" },
    { title: "The Rusty Stack", image: "images/the-rusty-stack.jpg", audio: "audio/commercials/rusty.mp3" },
    { title: "Audiobooks", image: "images/jang-tom-millers-ridge.jpg", audio: "audio/commercials/audiobooks.mp3" }
  ];

  var PROGRAMS = [
    { id: "shiloh", title: "Shiloh: Two Days of Thunder", src: "media/documentaries/shiloh.mp4", poster: "media/documentaries/shiloh.jpg" },
    { id: "charleston", title: "Iron vs. Sumter: First Battle of Charleston Harbor", src: "media/documentaries/charleston.mp4", poster: "media/documentaries/charleston.jpg" },
    { id: "new-orleans", title: "Running the Gauntlet: How New Orleans Fell", src: "media/documentaries/new-orleans-1862.mp4", poster: "media/documentaries/new-orleans-1862.jpg" },
    { id: "sherman", title: "To the Sea: Sherman’s March", src: "media/documentaries/sherman-march.mp4", poster: "media/documentaries/sherman-march.jpg" },
    { id: "thanksgiving", title: "The First Thanksgiving", src: "media/documentaries/first-thanksgiving.mp4", poster: "media/documentaries/first-thanksgiving.jpg" },
    { id: "messengers", title: "Flying Messengers", src: "media/documentaries/flying-messengers.mp4", poster: "media/documentaries/flying-messengers.jpg" },
    {
      id: "lookout",
      title: "Lookout Mountain: The Battle Above the Clouds",
      poster: "media/documentaries/lookout-mountain.jpg",
      parts: [
        { label: "Part 1", src: "media/documentaries/lookout-mountain-part1.mp4" },
        { label: "Part 2", src: "media/documentaries/lookout-mountain-part2.mp4" },
        { label: "Part 3", src: "media/documentaries/lookout-mountain-part3.mp4" }
      ]
    },
    { id: "chickamauga", title: "Chickamauga, 1863", src: "media/documentaries/chickamauga.mp4", poster: "media/documentaries/chickamauga.jpg" }
  ];

  var video = document.getElementById("ce-tv-video");
  var spotAudio = document.getElementById("ce-tv-spot");
  var nowEl = document.getElementById("ce-now");
  var nextEl = document.getElementById("ce-next");
  var partEl = document.getElementById("ce-part");
  var badge = document.getElementById("ce-tv-badge");
  var tap = document.getElementById("ce-tv-tap");
  var playBtn = document.getElementById("ce-play");
  var breakBox = document.getElementById("ce-tv-break");
  var breakImg = document.getElementById("ce-tv-break-img");
  var breakTitle = document.getElementById("ce-tv-break-title");
  if (!video || !spotAudio || !nowEl || !nextEl || !playBtn) return;

  var index = 0;
  var partIndex = 0;
  var sinceBreak = 0;
  var lastTime = 0;
  var onBreak = false;
  var wantsPlay = true;
  var heard = false;
  var spotAt = 0;
  var breakToken = 0;
  var pendingIndex = 0;
  var breakTimer = 0;
  var fails = 0;
  var posOk = true;

  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.muted = true;
  spotAudio.playsInline = true;
  spotAudio.setAttribute("playsinline", "");

  function mod(n, m) { return ((n % m) + m) % m; }
  function current() { return PROGRAMS[index]; }
  function partLabel() {
    var p = current();
    if (!p.parts) return "";
    return "Part " + (partIndex + 1) + " of " + p.parts.length;
  }
  function sourceOf(p, pi) { return p.parts ? p.parts[pi].src : p.src; }
  function comingUp() {
    var p = current();
    if (p.parts && partIndex < p.parts.length - 1) {
      return p.title + ", Part " + (partIndex + 2) + " of " + p.parts.length;
    }
    if (sinceBreak >= BREAK_MS) return "Station break";
    var n = PROGRAMS[mod(index + 1, PROGRAMS.length)];
    return n.parts ? n.title + ", Part 1 of " + n.parts.length : n.title;
  }
  function showTap() {
    if (!tap) return;
    /* During a break the Skip button sits in that same corner. */
    if (onBreak) { tap.hidden = true; return; }
    if (!heard && video.muted) {
      tap.textContent = video.paused ? "Tap to play" : "Tap for sound";
      tap.hidden = false;
    } else {
      tap.hidden = true;
    }
  }
  function markCards() {
    var id = onBreak ? "" : current().id;
    var buttons = document.querySelectorAll("[data-play]");
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute("data-play") === id;
      var card = buttons[i].closest(".doc-card");
      if (card) card.classList.toggle("is-on", on);
      var label = buttons[i].querySelector(".doc-poster-play");
      if (label) label.textContent = on ? "On now" : "Play";
    }
  }
  function setSession(title) {
    if (!("mediaSession" in navigator)) return;
    var p = current();
    var name = title || (p.parts ? p.title + ", " + partLabel() : p.title);
    try {
      var art = [];
      if (p.poster) art.push({ src: new URL(p.poster, location.href).href, sizes: "512x512", type: "image/jpeg" });
      navigator.mediaSession.metadata = new MediaMetadata({
        title: name,
        artist: "Collier Entertainment",
        album: "Documentaries",
        artwork: art
      });
      navigator.mediaSession.playbackState = wantsPlay ? "playing" : "paused";
    } catch (e) {}
  }
  function updateLabels() {
    if (onBreak) return;
    var p = current();
    var part = partLabel();
    nowEl.textContent = p.title;
    if (partEl) {
      partEl.hidden = !part;
      partEl.textContent = part;
    }
    if (badge) {
      badge.hidden = !part;
      badge.textContent = part;
    }
    nextEl.textContent = comingUp();
    video.setAttribute("aria-label", part ? p.title + ", " + part : p.title);
    markCards();
    setSession();
  }
  function startVideo() {
    var pending = video.play();
    if (pending && pending.then) pending.then(function () { playBtn.textContent = "Pause"; showTap(); }, function () {
      wantsPlay = false;
      playBtn.textContent = "Play";
      if (tap) { tap.textContent = "Tap to play"; tap.hidden = false; }
    });
    else { playBtn.textContent = video.paused ? "Play" : "Pause"; showTap(); }
  }
  function go(i, pi) {
    index = mod(i, PROGRAMS.length);
    var p = current();
    partIndex = p.parts ? Math.max(0, Math.min(pi || 0, p.parts.length - 1)) : 0;
    onBreak = false;
    if (breakBox) breakBox.hidden = true;
    var actions = document.getElementById("ce-break-actions");
    if (actions) actions.hidden = true;
    lastTime = 0;
    var src = sourceOf(p, partIndex);
    video.poster = p.poster || "";
    if (video.getAttribute("src") !== src) {
      video.src = src;
      video.load();
    } else {
      try { video.currentTime = 0; } catch (err) {}
    }
    updateLabels();
    if (wantsPlay) startVideo();
    else playBtn.textContent = "Play";
  }
  function clearBreakTimer() {
    if (breakTimer) { clearTimeout(breakTimer); breakTimer = 0; }
  }
  function finishBreak(replay) {
    if (!onBreak) return;
    onBreak = false;
    breakToken++;
    clearBreakTimer();
    spotAudio.onended = null;
    spotAudio.onerror = null;
    try { spotAudio.pause(); } catch (e) {}
    if (breakBox) breakBox.hidden = true;
    var actions = document.getElementById("ce-break-actions");
    if (actions) actions.hidden = true;
    if (replay) go(index, 0);
    else go(pendingIndex, 0);
  }
  function startBreak(nextIndex) {
    onBreak = true;
    pendingIndex = nextIndex;
    try { video.pause(); } catch (e) {}
    var spot = SPOTS[spotAt % SPOTS.length];
    spotAt++;
    if (breakImg) { breakImg.src = spot.image; breakImg.alt = spot.title; }
    if (breakTitle) breakTitle.textContent = spot.title;
    if (breakBox) breakBox.hidden = false;
    var actions = document.getElementById("ce-break-actions");
    if (actions) actions.hidden = false;
    var breakSound = document.getElementById("ce-break-sound");
    if (breakSound) breakSound.hidden = heard && !video.muted;
    if (badge) badge.hidden = true;
    nowEl.textContent = spot.title;
    if (partEl) { partEl.hidden = false; partEl.textContent = "Station break"; }
    var n = PROGRAMS[nextIndex];
    nextEl.textContent = n.parts ? n.title + ", Part 1 of " + n.parts.length : n.title;
    playBtn.textContent = "Pause";
    markCards();
    setSession(spot.title);
    showTap();
    var token = ++breakToken;
    spotAudio.muted = video.muted;
    spotAudio.src = spot.audio;
    clearBreakTimer();
    breakTimer = setTimeout(function () { if (token === breakToken) finishBreak(false); }, 20000);
    spotAudio.onended = function () { if (token === breakToken) finishBreak(false); };
    spotAudio.onerror = function () { if (token === breakToken) finishBreak(false); };
    var pending = spotAudio.play();
    if (pending && pending.catch) pending.catch(function () {
      setTimeout(function () {
        if (token === breakToken && spotAudio.paused) finishBreak(false);
      }, 4000);
    });
  }
  function leaveProgram() {
    var next = mod(index + 1, PROGRAMS.length);
    if (sinceBreak >= BREAK_MS) {
      sinceBreak = 0;
      startBreak(next);
    } else {
      go(next, 0);
    }
  }
  function onNext() {
    if (onBreak) { finishBreak(false); return; }
    var p = current();
    if (p.parts && partIndex < p.parts.length - 1) { go(index, partIndex + 1); return; }
    leaveProgram();
  }
  function onPrev() {
    if (onBreak) { finishBreak(true); return; }
    if (video.currentTime > 3) {
      try { video.currentTime = 0; } catch (e) {}
      if (wantsPlay && video.paused) startVideo();
      return;
    }
    var p = current();
    if (p.parts && partIndex > 0) { go(index, partIndex - 1); return; }
    var prev = PROGRAMS[mod(index - 1, PROGRAMS.length)];
    go(index - 1, prev.parts ? 0 : 0);
  }
  function setMuted(muted) {
    video.muted = muted;
    spotAudio.muted = muted;
    if (!muted) heard = true;
    var muteBtn = document.getElementById("ce-mute");
    if (muteBtn) {
      muteBtn.textContent = muted ? "Sound" : "Mute";
      muteBtn.setAttribute("aria-pressed", muted ? "true" : "false");
      muteBtn.setAttribute("aria-label", muted ? "Turn sound on" : "Mute");
    }
    showTap();
  }
  function goFull() {
    var root = document.getElementById("channel");
    if (document.fullscreenElement === root) {
      if (document.exitFullscreen) document.exitFullscreen();
      return;
    }
    var req = root && (root.requestFullscreen || root.webkitRequestFullscreen);
    if (req) {
      var pending = req.call(root);
      if (pending && pending.catch) pending.catch(function () {
        if (video.webkitEnterFullscreen) { try { video.webkitEnterFullscreen(); } catch (e) {} }
      });
      return;
    }
    if (video.webkitEnterFullscreen) { try { video.webkitEnterFullscreen(); } catch (e2) {} }
  }
  function resumeIfHidden() {
    if (!wantsPlay || onBreak || video.ended) return;
    if (document.visibilityState !== "hidden" || !video.paused) return;
    var pending = video.play();
    if (pending && pending.catch) pending.catch(function () {});
  }

  video.addEventListener("timeupdate", function () {
    if (onBreak) return;
    var delta = video.currentTime - lastTime;
    if (!video.paused && delta > 0 && delta < 1.5) sinceBreak += delta * 1000;
    lastTime = video.currentTime;
    if (!posOk || !("mediaSession" in navigator) || !navigator.mediaSession.setPositionState) return;
    if (!video.duration || !isFinite(video.duration)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: video.duration,
        playbackRate: video.playbackRate || 1,
        position: Math.min(Math.max(video.currentTime, 0), video.duration)
      });
    } catch (e) { posOk = false; }
  });
  video.addEventListener("seeked", function () { lastTime = video.currentTime; });
  video.addEventListener("ended", function () {
    if (onBreak) return;
    var p = current();
    if (p.parts && partIndex < p.parts.length - 1) { go(index, partIndex + 1); return; }
    leaveProgram();
  });
  video.addEventListener("play", function () { if (!onBreak) playBtn.textContent = "Pause"; });
  video.addEventListener("pause", function () {
    if (!onBreak && document.visibilityState !== "hidden") playBtn.textContent = "Play";
    resumeIfHidden();
  });
  video.addEventListener("playing", function () { fails = 0; });
  video.addEventListener("error", function () {
    if (onBreak) return;
    fails += 1;
    if (fails > PROGRAMS.length + 2) {
      nowEl.textContent = "This film did not load.";
      playBtn.textContent = "Play";
      return;
    }
    go(index + 1, 0);
  });

  playBtn.addEventListener("click", function () {
    if (onBreak) {
      if (spotAudio.paused) { wantsPlay = true; spotAudio.play(); playBtn.textContent = "Pause"; }
      else { wantsPlay = false; spotAudio.pause(); playBtn.textContent = "Play"; }
      return;
    }
    if (video.paused) { wantsPlay = true; startVideo(); }
    else { wantsPlay = false; video.pause(); playBtn.textContent = "Play"; }
  });
  var prevBtn = document.getElementById("ce-prev");
  var nextBtn = document.getElementById("ce-nextbtn");
  var muteBtn = document.getElementById("ce-mute");
  var fullBtn = document.getElementById("ce-full");
  var skipBtn = document.getElementById("ce-tv-skip");
  if (prevBtn) prevBtn.addEventListener("click", onPrev);
  if (nextBtn) nextBtn.addEventListener("click", onNext);
  if (muteBtn) muteBtn.addEventListener("click", function () { setMuted(!video.muted); });
  if (fullBtn) fullBtn.addEventListener("click", goFull);
  if (skipBtn) skipBtn.addEventListener("click", function () { finishBreak(false); });
  var breakSound = document.getElementById("ce-break-sound");
  if (breakSound) breakSound.addEventListener("click", function () {
    heard = true;
    wantsPlay = true;
    setMuted(false);
    breakSound.hidden = true;
    if (spotAudio.paused) {
      var pending = spotAudio.play();
      if (pending && pending.catch) pending.catch(function () {});
    }
  });
  if (tap) tap.addEventListener("click", function () {
    heard = true;
    wantsPlay = true;
    setMuted(false);
    tap.hidden = true;
    if (onBreak) {
      if (spotAudio.paused) {
        var pending = spotAudio.play();
        if (pending && pending.catch) pending.catch(function () {});
      }
    } else if (video.paused) startVideo();
  });

  var cards = document.querySelectorAll("[data-play]");
  for (var c = 0; c < cards.length; c++) {
    cards[c].addEventListener("click", function () {
      var id = this.getAttribute("data-play");
      var at = 0;
      for (var n = 0; n < PROGRAMS.length; n++) if (PROGRAMS[n].id === id) at = n;
      if (onBreak) {
        onBreak = false;
        breakToken++;
        clearBreakTimer();
        spotAudio.onended = null;
        spotAudio.onerror = null;
        try { spotAudio.pause(); } catch (e) {}
        if (breakBox) breakBox.hidden = true;
        var actions = document.getElementById("ce-break-actions");
        if (actions) actions.hidden = true;
        sinceBreak = 0;
      }
      wantsPlay = true;
      go(at, 0);
      var tv = document.getElementById("channel");
      if (tv && tv.scrollIntoView) tv.scrollIntoView({ block: "start" });
    });
  }

  if ("mediaSession" in navigator && navigator.mediaSession.setActionHandler) {
    [["play", function () { wantsPlay = true; if (onBreak) spotAudio.play(); else video.play(); }],
     ["pause", function () { wantsPlay = false; if (onBreak) spotAudio.pause(); else video.pause(); }],
     ["nexttrack", onNext],
     ["previoustrack", onPrev]].forEach(function (pair) {
      try { navigator.mediaSession.setActionHandler(pair[0], pair[1]); } catch (e) {}
    });
  }
  document.addEventListener("visibilitychange", resumeIfHidden);

  var hash = (location.hash || "").replace(/^#/, "");
  var start = 0;
  if (hash) {
    for (var h = 0; h < PROGRAMS.length; h++) if (PROGRAMS[h].id === hash) start = h;
  }
  go(start, 0);
})();
