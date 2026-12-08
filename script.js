(() => {
    "use strict";

    const USER_ID = "221273966457782283";
    const BIRTH_YEAR = 2004;
    const BIRTH_MONTH = 8; // August
    const BIRTH_DAY = 12;
    const PARIS_TZ = "Europe/Paris";
    const FX_STORAGE_KEY = "fx_enabled";
    const GH_CACHE_KEY = "gh_repos_cache_v1";
    const GH_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

    // DOM elements
    const el = {
        title: document.getElementById("title"),
        pfpShell: document.getElementById("pfpShell"),
        pdpimg: document.getElementById("pdpimga"),
        avatarDecoration: document.getElementById("avatarDecoration"),
        status: document.getElementById("status"),
        username: document.getElementById("username"),
        tagdiv: document.getElementById("tagdiv"),
        tagimg: document.getElementById("tagimg"),
        tag: document.getElementById("tag"),
        cstatusdiv: document.getElementById("cstatusdiv"),
        emote: document.getElementById("emote"),
        cstatus: document.getElementById("cstatus"),
        copyBtn: document.getElementById("copyDiscordBtn"),
        copyLabel: document.getElementById("copyDiscordLabel"),
        parisClock: document.getElementById("parisClock"),
        clockDot: document.getElementById("clockDot"),
        age: document.getElementById("age"),
        presenceCard: document.getElementById("presenceCard"),
        spotifyHeadingText: document.getElementById("spotifyHeadingText"),
        spoli: document.getElementById("spoli"),
        albumartShell: document.getElementById("albumartShell"),
        albumart: document.getElementById("albumart"),
        spotIdleIcon: document.getElementById("spotIdleIcon"),
        idleShortcuts: document.getElementById("idleShortcuts"),
        songtitle: document.getElementById("songtitle"),
        songartist: document.getElementById("songartist"),
        progress: document.getElementById("progress"),
        progressbarfill: document.getElementById("progressbarfill"),
        timeRow: document.getElementById("timeRow"),
        songtime: document.getElementById("songtime"),
        songtime2: document.getElementById("songtime2"),
        activityPanel: document.getElementById("activityPanel"),
        activityVerb: document.getElementById("activityVerb"),
        activityElapsed: document.getElementById("activityElapsed"),
        activityArtWrap: document.getElementById("activityArtWrap"),
        activityLargeImg: document.getElementById("activityLargeImg"),
        activitySmallImg: document.getElementById("activitySmallImg"),
        activityName: document.getElementById("activityName"),
        activityDetails: document.getElementById("activityDetails"),
        activityState: document.getElementById("activityState"),
        openSetupBtn: document.getElementById("openSetupBtn"),
        closeSetupBtn: document.getElementById("closeSetupBtn"),
        setupModal: document.getElementById("setupModal"),
        toggleFxBtn: document.getElementById("toggleEffectsBtn"),
        fxCanvas: document.getElementById("fxCanvas")
    };

    /* =========================================================================
       1. Auto-calculating Age & Live France Clock (Europe/Paris)
       ========================================================================= */
    function updateAge() {
        if (!el.age) return;
        const parts = new Intl.DateTimeFormat("en-CA", {
            timeZone: PARIS_TZ,
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).formatToParts(new Date());

        const year = Number(parts.find((p) => p.type === "year").value);
        const month = Number(parts.find((p) => p.type === "month").value);
        const day = Number(parts.find((p) => p.type === "day").value);

        let age = year - BIRTH_YEAR;
        if (month < BIRTH_MONTH || (month === BIRTH_MONTH && day < BIRTH_DAY)) {
            age -= 1;
        }
        el.age.textContent = String(age);
    }

    function updateParisClock() {
        if (!el.parisClock) return;
        const now = new Date();
        const timeStr = new Intl.DateTimeFormat("en-GB", {
            timeZone: PARIS_TZ,
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        }).format(now);

        const tzParts = new Intl.DateTimeFormat("en-GB", {
            timeZone: PARIS_TZ,
            timeZoneName: "short"
        }).formatToParts(now);
        const tzName = tzParts.find((p) => p.type === "timeZoneName")?.value || "FR";

        el.parisClock.textContent = `${timeStr} ${tzName}`;

        if (el.clockDot) {
            const hour = Number(timeStr.slice(0, 2));
            const isNight = hour >= 22 || hour < 7;
            el.clockDot.classList.toggle("is-night", isNight);
        }
    }

    updateAge();
    updateParisClock();
    setInterval(updateParisClock, 15000);
    setInterval(updateAge, 60 * 60 * 1000);

    /* =========================================================================
       2. One-click Copy Discord Handle
       ========================================================================= */
    let copyResetTimer = null;
    if (el.copyBtn) {
        el.copyBtn.addEventListener("click", async () => {
            const handle = el.copyBtn.dataset.handle || "enzomtp";
            let copied = false;
            try {
                if (navigator.clipboard && window.isSecureContext) {
                    await navigator.clipboard.writeText(handle);
                    copied = true;
                }
            } catch (_) {
                copied = false;
            }

            if (!copied) {
                const ta = document.createElement("textarea");
                ta.value = handle;
                ta.setAttribute("readonly", "");
                ta.style.position = "fixed";
                ta.style.opacity = "0";
                document.body.appendChild(ta);
                ta.select();
                try {
                    copied = document.execCommand("copy");
                } catch (_) {
                    copied = false;
                }
                ta.remove();
            }

            if (copied) {
                clearTimeout(copyResetTimer);
                el.copyBtn.classList.add("is-copied");
                el.copyLabel.textContent = "Copied!";
                copyResetTimer = setTimeout(() => {
                    el.copyBtn.classList.remove("is-copied");
                    el.copyLabel.textContent = `@${el.copyBtn.dataset.handle || "enzomtp"}`;
                }, 1800);
            }
        });
    }

    /* =========================================================================
       2b. My Setup Modal (<dialog>)
       ========================================================================= */
    if (el.setupModal && el.openSetupBtn) {
        el.openSetupBtn.addEventListener("click", () => {
            if (typeof el.setupModal.showModal === "function") {
                el.setupModal.showModal();
            } else {
                el.setupModal.setAttribute("open", "");
            }
        });

        if (el.closeSetupBtn) {
            el.closeSetupBtn.addEventListener("click", () => el.setupModal.close());
        }

        // Close on backdrop click
        el.setupModal.addEventListener("click", (e) => {
            if (e.target === el.setupModal) {
                el.setupModal.close();
            }
        });
    }

    /* =========================================================================
       3. Lanyard Presence (Instant REST Fetch + Auto-Reconnecting WebSocket)
       ========================================================================= */
    let spotifyInterval = null;
    let activityInterval = null;
    let lastTrackId = null;
    let hasReceivedPresence = false;
    let currentDisplayName = "enzomtp";
    let isSpotifyPlaying = false;
    let hasDiscordActivity = false;

    function syncIdleShortcuts() {
        if (!el.idleShortcuts) return;
        el.idleShortcuts.hidden = isSpotifyPlaying || hasDiscordActivity;
    }

    const STATUS_MAP = {
        online: { cls: "status-online", label: "Online" },
        idle: { cls: "status-idle", label: "Idle" },
        dnd: { cls: "status-dnd", label: "Do Not Disturb" },
        offline: { cls: "status-offline", label: "Offline" }
    };

    const ACTIVITY_VERBS = {
        0: "Playing",
        1: "Streaming",
        2: "Listening to",
        3: "Watching",
        5: "Competing in"
    };

    function formatClock(ms) {
        const totalSec = Math.max(0, Math.floor(ms / 1000));
        const hrs = Math.floor(totalSec / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;
        const pad = (n) => String(n).padStart(2, "0");
        return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${mins}:${pad(secs)}`;
    }

    function extractAverageRGB(imageUrl) {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => {
                try {
                    const size = 32;
                    const canvas = document.createElement("canvas");
                    canvas.width = size;
                    canvas.height = size;
                    const ctx = canvas.getContext("2d");
                    ctx.drawImage(img, 0, 0, size, size);
                    const { data } = ctx.getImageData(0, 0, size, size);
                    let r = 0, g = 0, b = 0, count = 0;
                    for (let i = 0; i < data.length; i += 16) {
                        r += data[i];
                        g += data[i + 1];
                        b += data[i + 2];
                        count++;
                    }
                    if (!count) {
                        resolve(null);
                        return;
                    }
                    resolve(`${Math.round(r / count)}, ${Math.round(g / count)}, ${Math.round(b / count)}`);
                } catch (_) {
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            img.src = imageUrl;
        });
    }

    function resolveActivityImage(asset, appId) {
        if (!asset) return null;
        if (asset.startsWith("mp:external/")) {
            return `https://media.discordapp.net/external/${asset.slice("mp:external/".length)}`;
        }
        if (asset.startsWith("https://") || asset.startsWith("http://")) {
            return asset;
        }
        if (appId) {
            return `https://cdn.discordapp.com/app-assets/${appId}/${asset}.png`;
        }
        return null;
    }

    function setSafeStatusText(text) {
        el.cstatus.textContent = "";
        const trimmed = (text || "").trim();
        if (!trimmed) return;

        // Safely turn a standalone http(s) URL into a clickable link without innerHTML
        if (/^https?:\/\/\S+$/i.test(trimmed)) {
            try {
                const parsed = new URL(trimmed);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                    const a = document.createElement("a");
                    a.href = parsed.href;
                    a.target = "_blank";
                    a.rel = "noopener noreferrer";
                    a.textContent = trimmed;
                    el.cstatus.appendChild(a);
                    return;
                }
            } catch (_) {
                // Fall back to plain text
            }
        }
        el.cstatus.textContent = trimmed;
    }

    function renderCustomStatus(activities) {
        const custom = activities.find((a) => a.type === 4 || a.id === "custom");
        if (!custom) {
            el.emote.hidden = true;
            el.cstatus.textContent = "";
            el.cstatusdiv.hidden = true;
            return;
        }

        const stateText = custom.state || "";
        let hasVisual = false;

        if (custom.emoji) {
            if (custom.emoji.id) {
                const ext = custom.emoji.animated ? "gif" : "webp";
                el.emote.src = `https://cdn.discordapp.com/emojis/${custom.emoji.id}.${ext}?size=48`;
                el.emote.hidden = false;
                setSafeStatusText(stateText);
                hasVisual = true;
            } else if (custom.emoji.name) {
                el.emote.hidden = true;
                const combined = stateText ? `${custom.emoji.name} ${stateText}` : custom.emoji.name;
                setSafeStatusText(combined);
                hasVisual = true;
            }
        } else if (stateText) {
            el.emote.hidden = true;
            setSafeStatusText(stateText);
            hasVisual = true;
        } else {
            el.emote.hidden = true;
            el.cstatus.textContent = "";
        }

        el.cstatusdiv.hidden = !hasVisual;
    }

    function renderSpotify(spotify) {
        clearInterval(spotifyInterval);
        spotifyInterval = null;
        el.songtitle.classList.remove("skeleton-text");
        el.albumartShell.classList.remove("skeleton");

        if (!spotify) {
            lastTrackId = null;
            isSpotifyPlaying = false;
            el.presenceCard.classList.remove("is-playing");
            el.presenceCard.style.removeProperty("--spot-rgb");
            el.spotifyHeadingText.textContent = "Spotify";
            el.spoli.href = "https://open.spotify.com/";
            el.spoli.classList.add("is-disabled");
            el.spoli.setAttribute("aria-disabled", "true");
            el.spoli.tabIndex = -1;

            el.albumartShell.classList.add("is-idle");
            el.albumart.hidden = true;
            el.albumart.style.boxShadow = "";
            if (el.spotIdleIcon) el.spotIdleIcon.hidden = false;
            el.songartist.hidden = true;
            el.progress.hidden = true;
            el.timeRow.hidden = true;
            el.songtitle.textContent = "Not listening to anything right now";
            el.title.textContent = currentDisplayName;
            syncIdleShortcuts();
            return;
        }

        isSpotifyPlaying = true;
        el.presenceCard.classList.add("is-playing");
        el.spotifyHeadingText.textContent = "Listening to Spotify";
        el.spoli.href = `https://open.spotify.com/track/${encodeURIComponent(spotify.track_id)}`;
        el.spoli.classList.remove("is-disabled");
        el.spoli.removeAttribute("aria-disabled");
        el.spoli.tabIndex = 0;

        el.albumartShell.classList.remove("is-idle");
        el.albumart.hidden = false;
        if (el.spotIdleIcon) el.spotIdleIcon.hidden = true;
        el.songartist.hidden = false;
        el.progress.hidden = false;
        el.timeRow.hidden = false;

        const trackName = spotify.song || "Unknown track";
        el.songtitle.textContent = trackName;
        el.songartist.textContent = spotify.artist || "";
        el.title.textContent = `♫ ${trackName} — ${currentDisplayName}`;
        syncIdleShortcuts();

        if (spotify.track_id !== lastTrackId) {
            lastTrackId = spotify.track_id;
            if (spotify.album_art_url) {
                el.albumart.src = spotify.album_art_url;
                extractAverageRGB(spotify.album_art_url).then((rgb) => {
                    if (lastTrackId !== spotify.track_id) return;
                    if (rgb) {
                        el.presenceCard.style.setProperty("--spot-rgb", rgb);
                        el.albumart.style.boxShadow = `0 0 18px 2px rgba(${rgb}, 0.52)`;
                    }
                });
            }
        }

        const start = spotify.timestamps?.start || Date.now();
        const end = spotify.timestamps?.end || start;
        const duration = Math.max(1, end - start);
        el.songtime2.textContent = formatClock(duration);

        const tickSpotify = () => {
            const elapsed = Math.min(duration, Math.max(0, Date.now() - start));
            const pct = Math.min(100, Math.max(0, (elapsed / duration) * 100));
            el.songtime.textContent = formatClock(elapsed);
            el.progressbarfill.style.width = `${pct.toFixed(2)}%`;
            el.progress.setAttribute("aria-valuenow", String(Math.round(pct)));
        };

        tickSpotify();
        spotifyInterval = setInterval(tickSpotify, 500);
    }

    function renderActivity(activities) {
        clearInterval(activityInterval);
        activityInterval = null;

        const act = activities.find(
            (a) => a.type !== 4 && a.id !== "custom" && a.id !== "spotify:1" && a.name !== "Spotify"
        );

        if (!act) {
            hasDiscordActivity = false;
            el.activityPanel.hidden = true;
            syncIdleShortcuts();
            return;
        }

        hasDiscordActivity = true;
        el.activityPanel.hidden = false;
        syncIdleShortcuts();
        el.activityVerb.textContent = ACTIVITY_VERBS[act.type] || "Active on";
        el.activityName.textContent = act.name || "";

        if (act.details) {
            el.activityDetails.textContent = act.details;
            el.activityDetails.hidden = false;
        } else {
            el.activityDetails.hidden = true;
        }

        if (act.state) {
            el.activityState.textContent = act.state;
            el.activityState.hidden = false;
        } else {
            el.activityState.hidden = true;
        }

        const largeUrl = resolveActivityImage(act.assets?.large_image, act.application_id);
        const smallUrl = resolveActivityImage(act.assets?.small_image, act.application_id);

        if (largeUrl) {
            el.activityLargeImg.src = largeUrl;
            el.activityLargeImg.alt = act.assets?.large_text || act.name || "";
            el.activityLargeImg.title = act.assets?.large_text || "";
            el.activityArtWrap.hidden = false;

            if (smallUrl) {
                el.activitySmallImg.src = smallUrl;
                el.activitySmallImg.alt = act.assets?.small_text || "";
                el.activitySmallImg.title = act.assets?.small_text || "";
                el.activitySmallImg.hidden = false;
            } else {
                el.activitySmallImg.hidden = true;
            }
        } else {
            el.activityArtWrap.hidden = true;
        }

        const startTs = act.timestamps?.start;
        if (startTs) {
            el.activityElapsed.hidden = false;
            const tickElapsed = () => {
                el.activityElapsed.textContent = `${formatClock(Date.now() - startTs)} elapsed`;
            };
            tickElapsed();
            activityInterval = setInterval(tickElapsed, 1000);
        } else {
            el.activityElapsed.hidden = true;
        }
    }

    function applyPresence(data) {
        if (!data || !data.discord_user) return;
        hasReceivedPresence = true;

        const user = data.discord_user;
        const displayName = user.display_name || user.global_name || user.username || "enzomtp";
        currentDisplayName = displayName;
        el.title.textContent = displayName;
        el.username.textContent = displayName;
        el.username.classList.remove("skeleton-text");
        el.cstatus.classList.remove("skeleton-text");

        if (user.username && el.copyBtn) {
            el.copyBtn.dataset.handle = user.username;
            if (!el.copyBtn.classList.contains("is-copied")) {
                el.copyLabel.textContent = `@${user.username}`;
            }
        }

        // Primary guild clan tag
        if (user.primary_guild?.tag) {
            el.tagdiv.hidden = false;
            el.tag.textContent = user.primary_guild.tag;
            if (user.primary_guild.identity_guild_id && user.primary_guild.badge) {
                el.tagimg.hidden = false;
                el.tagimg.src = `https://cdn.discordapp.com/clan-badges/${user.primary_guild.identity_guild_id}/${user.primary_guild.badge}.png?size=32`;
                el.tagimg.onerror = () => { el.tagimg.hidden = true; };
            } else {
                el.tagimg.hidden = true;
            }
        } else {
            el.tagdiv.hidden = true;
        }

        // Properly sized Discord avatar (.webp or animated .gif)
        const avatarUrl = user.avatar
            ? `https://cdn.discordapp.com/avatars/${USER_ID}/${user.avatar}.${user.avatar.startsWith("a_") ? "gif" : "webp"}?size=256`
            : "Assets/Favicon.png";
        if (el.pdpimg.src !== avatarUrl) {
            el.pdpimg.onload = () => {
                el.pdpimg.hidden = false;
                el.pfpShell.classList.remove("skeleton");
            };
            el.pdpimg.onerror = () => {
                el.pdpimg.src = "Assets/Favicon.png";
                el.pdpimg.hidden = false;
                el.pfpShell.classList.remove("skeleton");
            };
            el.pdpimg.src = avatarUrl;
        }

        // Avatar decoration
        const deco = user.avatar_decoration_data;
        if (deco?.asset) {
            const ext = deco.asset.startsWith("a_") ? "gif" : "png";
            const decoUrl = `https://cdn.discordapp.com/avatar-decoration-presets/${deco.asset}.${ext}?size=240&passthrough=true`;
            if (el.avatarDecoration.src !== decoUrl) {
                el.avatarDecoration.onerror = () => {
                    el.avatarDecoration.onerror = () => { el.avatarDecoration.hidden = true; };
                    el.avatarDecoration.src = `https://cdn.discordapp.com/avatar-decoration-presets/${deco.asset}.png?size=240&passthrough=true`;
                };
                el.avatarDecoration.src = decoUrl;
            }
            el.avatarDecoration.hidden = false;
        } else {
            el.avatarDecoration.hidden = true;
        }

        // Status dot
        const st = STATUS_MAP[data.discord_status] || STATUS_MAP.offline;
        el.status.className = `status-dot ${st.cls}`;
        el.status.title = `Discord Status: ${st.label}`;
        el.status.setAttribute("aria-label", `Discord Status: ${st.label}`);

        const activities = Array.isArray(data.activities) ? data.activities : [];
        renderCustomStatus(activities);
        renderSpotify(data.spotify || null);
        renderActivity(activities);
    }

    function applyOfflineFallback() {
        if (hasReceivedPresence) return;
        el.username.classList.remove("skeleton-text");
        el.cstatus.classList.remove("skeleton-text");
        el.cstatusdiv.hidden = true;
        el.pfpShell.classList.remove("skeleton");
        el.pdpimg.src = "Assets/Favicon.png";
        el.pdpimg.hidden = false;
        renderSpotify(null);
        renderActivity([]);
    }

    // Fast initial paint via REST API
    fetch(`https://api.lanyard.rest/v1/users/${USER_ID}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
            if (json?.success && json.data) {
                applyPresence(json.data);
            }
        })
        .catch(() => {
            // WebSocket or offline fallback will handle it
        });

    // Safety fallback if Lanyard is unreachable
    setTimeout(applyOfflineFallback, 4500);

    // Live WebSocket with exponential-backoff auto-reconnect
    let ws = null;
    let heartbeatTimer = null;
    let reconnectTimer = null;
    let reconnectDelay = 2000;

    function connectLanyardWS() {
        if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
            return;
        }
        try {
            ws = new WebSocket("wss://api.lanyard.rest/socket");
        } catch (_) {
            scheduleReconnect();
            return;
        }

        ws.onopen = () => {
            reconnectDelay = 2000;
        };

        ws.onmessage = (event) => {
            let msg;
            try {
                msg = JSON.parse(event.data);
            } catch (_) {
                return;
            }

            if (msg.op === 1 && msg.d?.heartbeat_interval) {
                ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: USER_ID } }));
                clearInterval(heartbeatTimer);
                heartbeatTimer = setInterval(() => {
                    if (ws && ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ op: 3 }));
                    }
                }, msg.d.heartbeat_interval);
            } else if (msg.op === 0 && msg.d) {
                applyPresence(msg.d);
            }
        };

        ws.onerror = () => {
            if (ws) ws.close();
        };

        ws.onclose = () => {
            clearInterval(heartbeatTimer);
            heartbeatTimer = null;
            scheduleReconnect();
        };
    }

    function scheduleReconnect() {
        clearTimeout(reconnectTimer);
        if (document.hidden) return;
        reconnectTimer = setTimeout(() => {
            reconnectDelay = Math.min(reconnectDelay * 2, 30000);
            connectLanyardWS();
        }, reconnectDelay);
    }

    connectLanyardWS();

    /* =========================================================================
       4. Cached GitHub Repo Stats (1h TTL in localStorage, non-blocking)
       ========================================================================= */
    const LANG_CLASS_MAP = {
        Shell: "lang-shell",
        TypeScript: "lang-ts",
        Python: "lang-py",
        JavaScript: "lang-js",
        Go: "lang-go",
        Rust: "lang-rust",
        CSS: "lang-css"
    };

    function applyRepoStats(repoMap) {
        const cards = document.querySelectorAll(".project-item[data-repo]");
        cards.forEach((card) => {
            const repoKey = card.dataset.repo;
            const info = repoMap[repoKey];
            if (!info) return;

            const starsWrap = card.querySelector(".project-stars");
            const starCountEl = card.querySelector(".star-count");
            if (starsWrap && starCountEl && typeof info.stars === "number") {
                if (info.stars > 0) {
                    starCountEl.textContent = String(info.stars);
                    starsWrap.hidden = false;
                } else {
                    starsWrap.hidden = true;
                }
            }

            const langNameEl = card.querySelector(".lang-name");
            const langDotEl = card.querySelector(".lang-dot");
            if (info.language && langNameEl && langDotEl) {
                langNameEl.textContent = info.language;
                langDotEl.className = `lang-dot ${LANG_CLASS_MAP[info.language] || ""}`.trim();
            }
        });
    }

    function hydrateGitHubProjects() {
        const cards = Array.from(document.querySelectorAll(".project-item[data-repo]"));
        if (!cards.length) return;

        try {
            const cachedRaw = localStorage.getItem(GH_CACHE_KEY);
            if (cachedRaw) {
                const cached = JSON.parse(cachedRaw);
                if (cached?.ts && Date.now() - cached.ts < GH_CACHE_TTL_MS && cached.data) {
                    applyRepoStats(cached.data);
                    return;
                }
            }
        } catch (_) {
            // Ignore storage issues
        }

        const repos = cards.map((c) => c.dataset.repo).filter(Boolean);
        Promise.all(
            repos.map((repo) =>
                fetch(`https://api.github.com/repos/${repo}`)
                    .then((r) => (r.ok ? r.json() : null))
                    .then((d) =>
                        d
                            ? [repo, { stars: d.stargazers_count ?? 0, language: d.language || null }]
                            : null
                    )
                    .catch(() => null)
            )
        ).then((entries) => {
            const repoMap = {};
            entries.forEach((entry) => {
                if (entry) repoMap[entry[0]] = entry[1];
            });
            if (Object.keys(repoMap).length > 0) {
                applyRepoStats(repoMap);
                try {
                    localStorage.setItem(GH_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: repoMap }));
                } catch (_) {
                    // Ignore quota errors
                }
            }
        });
    }

    hydrateGitHubProjects();

    /* =========================================================================
       5. Single Merged Optimized Canvas (Rain + Drifting Constellation Dots)
       ========================================================================= */
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let prefersReducedMotion = reducedMotionQuery.matches;

    function isMobileDevice() {
        return (
            /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
            (window.matchMedia("(pointer: coarse)").matches && window.matchMedia("(max-width: 768px)").matches)
        );
    }

    function readSavedFxPref() {
        try {
            const v = localStorage.getItem(FX_STORAGE_KEY);
            if (v === "1") return true;
            if (v === "0") return false;
        } catch (_) {
            // Ignore storage errors
        }
        return null;
    }

    function saveFxPref(enabled) {
        try {
            localStorage.setItem(FX_STORAGE_KEY, enabled ? "1" : "0");
        } catch (_) {
            // Ignore storage errors
        }
    }

    const savedPref = readSavedFxPref();
    let autoDetectFPS = savedPref === null;
    let effectsEnabled = savedPref !== null ? savedPref : !isMobileDevice() && !prefersReducedMotion;
    let fpsMonitorArmed = false;

    const canvas = el.fxCanvas;
    const ctx = canvas ? canvas.getContext("2d") : null;
    let width = 0;
    let height = 0;
    let raindrops = [];
    let stardust = [];
    let dots = [];
    let shootingStars = [];
    let nextMeteorAt = 0;
    let rafId = null;
    let lastDrawTime = 0;
    let lastFrameTime = 0;
    let lowFpsFrames = 0;

    const CONNECTION_DIST = 148;
    const CONNECTION_DIST_SQ = CONNECTION_DIST * CONNECTION_DIST;
    const MAX_LINKS_PER_STAR = 4;
    const MOUSE_RADIUS = 165;
    const MOUSE_RADIUS_SQ = MOUSE_RADIUS * MOUSE_RADIUS;
    const STAR_PALETTE = [
        "rgba(246, 248, 255, 0.72)", // bright starlight white
        "rgba(208, 176, 255, 0.78)", // astral lavender
        "rgba(154, 224, 255, 0.72)", // celestial cyan
        "rgba(255, 182, 224, 0.68)", // nebula rose
        "rgba(255, 232, 178, 0.70)"  // warm astral gold
    ];
    const mouse = { x: null, y: null };

    window.addEventListener("mousemove", (e) => {
        mouse.x = e.clientX;
        mouse.y = e.clientY;
    }, { passive: true });

    window.addEventListener("mouseleave", () => {
        mouse.x = null;
        mouse.y = null;
    }, { passive: true });

    function initParticles() {
        if (!canvas) return;
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;

        const area = width * height;

        // 2-layer slanted atmospheric rain
        const numDrops = Math.min(Math.floor(area / 14500), 105);
        raindrops = new Array(numDrops);
        for (let i = 0; i < numDrops; i++) {
            const fg = i % 5 < 2;
            raindrops[i] = {
                x: Math.random() * width,
                y: Math.random() * height,
                length: fg ? Math.random() * 11 + 17 : Math.random() * 7 + 11,
                vy: fg ? Math.random() * 4 + 8.5 : Math.random() * 3 + 5.5,
                vx: fg ? -1.4 : -0.85,
                fg
            };
        }

        // Deep-sky twinkling micro-stardust
        const numDust = Math.min(Math.floor(area / 13000), 110);
        stardust = new Array(numDust);
        for (let i = 0; i < numDust; i++) {
            stardust[i] = {
                x: Math.random() * width,
                y: Math.random() * height,
                r: Math.random() * 0.65 + 0.35,
                phase: Math.random() * Math.PI * 2,
                speed: 0.001 + Math.random() * 0.002,
                bright: i % 2 === 0
            };
        }

        // Astral constellation stars + 4-point diamond beacons
        const numDots = Math.min(Math.floor(area / 9200), 150);
        dots = new Array(numDots);
        for (let i = 0; i < numDots; i++) {
            const isSparkle = i % 6 === 0;
            dots[i] = {
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 0.34,
                vy: (Math.random() - 0.5) * 0.34,
                radius: isSparkle ? Math.random() * 0.75 + 1.65 : Math.random() * 1.15 + 0.65,
                colorIdx: i % STAR_PALETTE.length,
                isSparkle,
                phase: Math.random() * Math.PI * 2,
                twinkleSpeed: 0.0016 + Math.random() * 0.0024,
                links: 0
            };
        }

        shootingStars = [];
        nextMeteorAt = performance.now() + 1200 + Math.random() * 2000;
    }

    function spawnShootingStar(originX = null, originY = null, allowExtra = false) {
        if (shootingStars.length >= (allowExtra ? 5 : 2)) return;
        const speed = 13 + Math.random() * 6;
        const angle = (Math.PI * 0.73) + (Math.random() - 0.5) * 0.16;
        const cyanTint = Math.random() < 0.35;
        shootingStars.push({
            x: originX !== null ? originX : width * (0.25 + Math.random() * 0.75),
            y: originY !== null ? originY : height * (Math.random() * 0.45),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            tail: 85 + Math.random() * 70,
            life: 0,
            maxLife: 26 + Math.random() * 18,
            cyanTint
        });
    }

    // Interactive micro-delights: cursor-tracking card spotlight + click-to-spawn shooting star
    document.querySelectorAll(".card").forEach((card) => {
        card.addEventListener("pointermove", (e) => {
            if (!effectsEnabled || e.pointerType === "touch") return;
            const rect = card.getBoundingClientRect();
            card.style.setProperty("--mx", `${(e.clientX - rect.left).toFixed(1)}px`);
            card.style.setProperty("--my", `${(e.clientY - rect.top).toFixed(1)}px`);
        }, { passive: true });
    });

    document.addEventListener("click", (e) => {
        if (!effectsEnabled) return;
        if (e.target.closest(".card, button, a, dialog")) return;
        spawnShootingStar(e.clientX, e.clientY, true);
    });

    function drawAstrolabe(cx, cy, r, rot) {
        // Subtle celestial chart rings & orbital markers
        ctx.save();
        ctx.translate(cx, cy);

        ctx.strokeStyle = "rgba(196, 172, 255, 0.10)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.rotate(rot);
        ctx.setLineDash([4, 9]);
        ctx.strokeStyle = "rgba(162, 220, 255, 0.12)";
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2);
        ctx.stroke();

        // 4 cardinal celestial ticks + tiny orbital nodes
        ctx.setLineDash([]);
        ctx.strokeStyle = "rgba(220, 200, 255, 0.14)";
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            const c = Math.cos(a);
            const s = Math.sin(a);
            ctx.moveTo(c * (r * 0.70), s * (r * 0.70));
            ctx.lineTo(c * (r * 1.06), s * (r * 1.06));
        }
        ctx.stroke();

        ctx.fillStyle = "rgba(232, 218, 255, 0.32)";
        ctx.beginPath();
        ctx.arc(r, 0, 2.1, 0, Math.PI * 2);
        ctx.arc(-r * 0.76, 0, 1.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.restore();
    }

    function drawFrame(now) {
        if (!ctx) return;
        ctx.clearRect(0, 0, width, height);

        // 0) Slow-rotating celestial astrolabe rings in outer corners
        const baseR = Math.min(width, height) * 0.19;
        drawAstrolabe(width * 0.05, height * 0.14, baseR, now * 0.000045);
        drawAstrolabe(width * 0.94, height * 0.84, baseR * 0.85, -now * 0.000038);

        // 1) Deep-sky micro-stardust (2 batched fills)
        ctx.fillStyle = "rgba(224, 232, 255, 0.24)";
        ctx.beginPath();
        for (let i = 0; i < stardust.length; i++) {
            const s = stardust[i];
            if (!s.bright) {
                ctx.moveTo(s.x + s.r, s.y);
                ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
            }
        }
        ctx.fill();

        ctx.fillStyle = "rgba(218, 198, 255, 0.44)";
        ctx.beginPath();
        for (let i = 0; i < stardust.length; i++) {
            const s = stardust[i];
            if (s.bright) {
                const tw = 0.6 + 0.4 * Math.sin(now * s.speed + s.phase);
                const r = s.r * tw;
                ctx.moveTo(s.x + r, s.y);
                ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
            }
        }
        ctx.fill();

        // 2) Update & draw 2-layer slanted rain (2 batched strokes)
        ctx.lineCap = "round";

        ctx.lineWidth = 0.9;
        ctx.strokeStyle = "rgba(186, 214, 255, 0.22)";
        ctx.beginPath();
        for (let i = 0; i < raindrops.length; i++) {
            const drop = raindrops[i];
            drop.x += drop.vx;
            drop.y += drop.vy;
            if (drop.y > height + drop.length || drop.x < -20) {
                drop.y = -drop.length - Math.random() * 30;
                drop.x = Math.random() * (width + 60);
            }
            if (!drop.fg) {
                ctx.moveTo(drop.x, drop.y);
                ctx.lineTo(drop.x + drop.vx * 1.9, drop.y + drop.length);
            }
        }
        ctx.stroke();

        ctx.lineWidth = 1.35;
        ctx.strokeStyle = "rgba(218, 235, 255, 0.38)";
        ctx.beginPath();
        for (let i = 0; i < raindrops.length; i++) {
            const drop = raindrops[i];
            if (drop.fg) {
                ctx.moveTo(drop.x, drop.y);
                ctx.lineTo(drop.x + drop.vx * 2.1, drop.y + drop.length);
            }
        }
        ctx.stroke();

        // 3) Update astral constellation stars
        const hasMouse = mouse.x !== null && mouse.y !== null;
        const len = dots.length;
        for (let i = 0; i < len; i++) {
            const dot = dots[i];
            dot.links = 0;
            dot.x += dot.vx * 1.35;
            dot.y += dot.vy * 1.35;

            if (dot.x < 0) dot.x = width;
            else if (dot.x > width) dot.x = 0;
            if (dot.y < 0) dot.y = height;
            else if (dot.y > height) dot.y = 0;

            if (hasMouse) {
                const dx = mouse.x - dot.x;
                const dy = mouse.y - dot.y;
                const distSq = dx * dx + dy * dy;
                if (distSq < MOUSE_RADIUS_SQ && distSq > 1) {
                    const dist = Math.sqrt(distSq);
                    const force = (MOUSE_RADIUS - dist) / MOUSE_RADIUS;
                    dot.x -= (dx / dist) * force * 3.4;
                    dot.y -= (dy / dist) * force * 3.4;
                }
            }
        }

        // Sweep-and-prune sort along X
        dots.sort((a, b) => a.x - b.x);

        // 4) Two-tier luminous constellation lines (soft aura + crisp filament)
        const edges = [];
        for (let i = 0; i < len; i++) {
            const d1 = dots[i];
            if (d1.links >= MAX_LINKS_PER_STAR) continue;
            for (let j = i + 1; j < len; j++) {
                const d2 = dots[j];
                const dx = d2.x - d1.x;
                if (dx > CONNECTION_DIST) break;
                if (d2.links >= MAX_LINKS_PER_STAR) continue;
                const dy = d1.y - d2.y;
                if (dy > CONNECTION_DIST || dy < -CONNECTION_DIST) continue;
                if (dx * dx + dy * dy < CONNECTION_DIST_SQ) {
                    edges.push(d1.x, d1.y, d2.x, d2.y);
                    d1.links++;
                    d2.links++;
                    if (d1.links >= MAX_LINKS_PER_STAR) break;
                }
            }
        }

        if (edges.length > 0) {
            ctx.beginPath();
            for (let k = 0; k < edges.length; k += 4) {
                ctx.moveTo(edges[k], edges[k + 1]);
                ctx.lineTo(edges[k + 2], edges[k + 3]);
            }
            // Outer celestial glow
            ctx.strokeStyle = "rgba(162, 126, 255, 0.11)";
            ctx.lineWidth = 2.4;
            ctx.stroke();
            // Crisp inner star-chart filament
            ctx.strokeStyle = "rgba(222, 206, 255, 0.28)";
            ctx.lineWidth = 0.85;
            ctx.stroke();
        }

        // 5) Mouse astral constellation tether lines
        if (hasMouse) {
            ctx.beginPath();
            for (let i = 0; i < len; i++) {
                const d = dots[i];
                const dx = mouse.x - d.x;
                const dy = mouse.y - d.y;
                if (dx * dx + dy * dy < MOUSE_RADIUS_SQ) {
                    ctx.moveTo(d.x, d.y);
                    ctx.lineTo(mouse.x, mouse.y);
                }
            }
            ctx.strokeStyle = "rgba(255, 165, 220, 0.30)";
            ctx.lineWidth = 1.05;
            ctx.stroke();
        }

        // 6) Draw tinted star nodes in batched fills
        for (let c = 0; c < STAR_PALETTE.length; c++) {
            ctx.fillStyle = STAR_PALETTE[c];
            ctx.beginPath();
            for (let i = 0; i < len; i++) {
                const dot = dots[i];
                if (dot.colorIdx !== c) continue;
                const r = dot.isSparkle
                    ? dot.radius * (0.82 + 0.32 * Math.sin(now * dot.twinkleSpeed + dot.phase))
                    : dot.radius;
                ctx.moveTo(dot.x + r, dot.y);
                ctx.arc(dot.x, dot.y, r, 0, Math.PI * 2);
            }
            ctx.fill();
        }

        // 7) Soft astral halos + tapered 4-point celestial diamond stars (3 batched fills)
        ctx.fillStyle = "rgba(182, 146, 255, 0.13)";
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
            const dot = dots[i];
            if (!dot.isSparkle) continue;
            const pulse = 0.5 + 0.5 * Math.sin(now * dot.twinkleSpeed + dot.phase);
            const halo = 6.5 + pulse * 4.5;
            ctx.moveTo(dot.x + halo, dot.y);
            ctx.arc(dot.x, dot.y, halo, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.fillStyle = "rgba(244, 238, 255, 0.82)";
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
            const dot = dots[i];
            if (!dot.isSparkle) continue;
            const pulse = 0.45 + 0.55 * Math.sin(now * dot.twinkleSpeed + dot.phase);
            const arm = 5.5 + pulse * 6.5;
            const waist = 1.2 + pulse * 0.55;
            const x = dot.x;
            const y = dot.y;
            ctx.moveTo(x, y - arm);
            ctx.lineTo(x + waist, y - waist);
            ctx.lineTo(x + arm, y);
            ctx.lineTo(x + waist, y + waist);
            ctx.lineTo(x, y + arm);
            ctx.lineTo(x - waist, y + waist);
            ctx.lineTo(x - arm, y);
            ctx.lineTo(x - waist, y - waist);
            ctx.closePath();
        }
        ctx.fill();

        // 8) Shooting stars / comets
        if (now >= nextMeteorAt) {
            spawnShootingStar();
            nextMeteorAt = now + 2200 + Math.random() * 2800;
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const m = shootingStars[i];
            m.x += m.vx;
            m.y += m.vy;
            m.life += 1;

            const progress = m.life / m.maxLife;
            if (progress >= 1 || m.x < -140 || m.y > height + 140) {
                shootingStars.splice(i, 1);
                continue;
            }

            const alpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
            const speed = Math.hypot(m.vx, m.vy) || 1;
            const tx = m.x - (m.vx / speed) * m.tail;
            const ty = m.y - (m.vy / speed) * m.tail;

            const grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
            grad.addColorStop(0, `rgba(255, 255, 255, ${(0.92 * alpha).toFixed(3)})`);
            grad.addColorStop(
                0.35,
                m.cyanTint
                    ? `rgba(145, 224, 255, ${(0.52 * alpha).toFixed(3)})`
                    : `rgba(198, 165, 255, ${(0.52 * alpha).toFixed(3)})`
            );
            grad.addColorStop(1, "rgba(154, 93, 255, 0)");

            ctx.strokeStyle = grad;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(m.x, m.y);
            ctx.lineTo(tx, ty);
            ctx.stroke();

            // Glowing star head
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * alpha).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(m.x, m.y, 2.1, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    function animationLoop(now) {
        if (!effectsEnabled || document.hidden) {
            rafId = null;
            return;
        }

        rafId = requestAnimationFrame(animationLoop);

        if (autoDetectFPS && fpsMonitorArmed) {
            const delta = now - lastFrameTime;
            if (delta > 50) {
                lowFpsFrames++;
            } else {
                lowFpsFrames = Math.max(0, lowFpsFrames - 1);
            }
            if (lowFpsFrames > 55) {
                setEffectsState(false, false);
                return;
            }
        }
        lastFrameTime = now;

        // Target ~30fps for calm background particles
        if (now - lastDrawTime < 33) return;
        lastDrawTime = now;
        drawFrame(now);
    }

    function startCanvas() {
        if (!canvas || !effectsEnabled || document.hidden || rafId !== null) return;
        if (width === 0 || height === 0) initParticles();
        lastFrameTime = performance.now();
        lastDrawTime = lastFrameTime;
        lowFpsFrames = 0;
        rafId = requestAnimationFrame(animationLoop);
    }

    function stopCanvas() {
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    function setEffectsState(enabled, persist = false) {
        effectsEnabled = enabled;
        document.body.classList.toggle("effects-disabled", !enabled);
        if (el.toggleFxBtn) {
            el.toggleFxBtn.setAttribute("aria-pressed", String(enabled));
            el.toggleFxBtn.title = enabled ? "Disable Background Effects" : "Enable Background Effects";
        }
        if (persist) {
            autoDetectFPS = false;
            saveFxPref(enabled);
        }
        if (enabled) {
            startCanvas();
        } else {
            stopCanvas();
        }
    }

    if (el.toggleFxBtn) {
        el.toggleFxBtn.addEventListener("click", () => {
            setEffectsState(!effectsEnabled, true);
        });
    }

    // Debounced resize
    let resizeTimer = null;
    window.addEventListener("resize", () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            if (effectsEnabled) initParticles();
        }, 150);
    }, { passive: true });

    // Pause canvas & reconnect Lanyard smoothly on tab visibility change
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            if (rafId !== null) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
        } else {
            if (effectsEnabled) startCanvas();
            if (!ws || ws.readyState === WebSocket.CLOSED) {
                connectLanyardWS();
            }
            updateParisClock();
        }
    });

    reducedMotionQuery.addEventListener("change", (e) => {
        prefersReducedMotion = e.matches;
        if (prefersReducedMotion && readSavedFxPref() === null) {
            setEffectsState(false, false);
        }
    });

    // Apply initial visual effects state immediately, arm FPS guard 1.5s after load
    setEffectsState(effectsEnabled, false);
    window.addEventListener("load", () => {
        setTimeout(() => {
            fpsMonitorArmed = true;
        }, 1500);
    });
})();
