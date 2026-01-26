const style = document.createElement('style');
style.textContent = `
    #globeViz { position: relative; }
    .scene-container .html-mg { pointer-events: none !important; z-index: 100; }
    .scene-container .html-mg > div { pointer-events: auto !important; cursor: pointer; touch-action: manipulation; }
    .station-item { transition: 0.2s; }
    .station-item:hover { background: rgba(255,255,255,0.1); }
    
    /* Search Action Button Style */
    #searchActionBtn {
        position: absolute;
        right: 15px;
        top: 50%;
        transform: translateY(-50%);
        cursor: pointer;
        font-size: 18px;
        color: #aaa;
        z-index: 10;
        padding: 5px;
    }
`;
document.head.appendChild(style);

// --- TOAST NOTIFICATION 
const toast = document.createElement('div');
toast.style.cssText = `
    position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%);
    background: rgba(0, 20, 0, 0.9); color: #00ff7f; padding: 10px 20px;
    border-radius: 50px; border: 1px solid #00ff7f; font-weight: bold; font-family: sans-serif;
    box-shadow: 0 0 20px rgba(0, 255, 127, 0.4); z-index: 2000;
    display: none; transition: opacity 0.3s; pointer-events: none; text-align: center;
`;
document.body.appendChild(toast);

function showToast(msg) {
    toast.innerHTML = msg;
    toast.style.display = 'block';
    setTimeout(() => { toast.style.opacity = '1'; }, 10);
    if (toast.timeout) clearTimeout(toast.timeout);
    toast.timeout = setTimeout(() => {
        toast.style.opacity = '0';
        setTimeout(() => toast.style.display = 'none', 300);
    }, 3000);
}

const world = Globe()(document.getElementById('globeViz'))
    .globeImageUrl('//unpkg.com/three-globe/example/img/earth-blue-marble.jpg')
    .backgroundImageUrl('//unpkg.com/three-globe/example/img/night-sky.png');

// --- DOM Elements
const backBtn = document.getElementById('back-btn');
const sidebar = document.getElementById('stationSidebar');
const stationList = document.getElementById('stationList');
const sidebarTitle = document.getElementById('sidebarTitle');
const searchInput = document.getElementById('countrySearch');
const radioPlayer = document.getElementById('radioPlayer');

let actionBtn = document.getElementById('searchActionBtn');
if (!actionBtn && searchInput) {
    const container = searchInput.parentElement;
    container.style.position = 'relative';
    actionBtn = document.createElement('div');
    actionBtn.id = 'searchActionBtn';
    actionBtn.innerHTML = '🔍';
    container.appendChild(actionBtn);
}
// --- RESIZE LOGIC
function resizeGlobe() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    world.width(w).height(h);

    if (w < 500) {
        world.pointOfView({ altitude: 3.5 }, 0);
    } else if (w < 1024) {
        world.pointOfView({ altitude: 2.8 }, 0);
    } else {
        world.pointOfView({ altitude: 2.5 }, 0);
    }
}
window.addEventListener('resize', resizeGlobe);
resizeGlobe();

// --- Audio State
let audioInstance = null;
let hls = null;
let isPlaying = false;
let isMuted = false;
let savedVolume = 1.0;
let currentStationIndex = 0;
let activeStations = [];

// --- Assets
const TOWER_ICON_URL = "https://fonts.gstatic.com/s/e/notoemoji/latest/1f5fc/512.png";

// --- DATA: Countries 
const NATIONS = [
    { name: "India", lat: 20.5937, lng: 78.9629, code: "IN" },
    { name: "USA", lat: 37.0902, lng: -95.7129, code: "US" },
    { name: "Australia", lat: -25.2744, lng: 133.7751, code: "AU" },
    { name: "United Kingdom", lat: 55.3781, lng: -3.4360, code: "GB" },
    { name: "Canada", lat: 56.1304, lng: -106.3468, code: "CA" },
    { name: "Germany", lat: 51.1657, lng: 10.4515, code: "DE" },
    { name: "France", lat: 46.2276, lng: 2.2137, code: "FR" },
    { name: "Japan", lat: 36.2048, lng: 138.2529, code: "JP" },
    { name: "UAE", lat: 23.4241, lng: 53.8478, code: "AE" },
    { name: "Brazil", lat: -14.2350, lng: -51.9253, code: "BR" },
    { name: "Russia", lat: 61.5240, lng: 105.3188, code: "RU" },
    { name: "Italy", lat: 41.8719, lng: 12.5674, code: "IT" },
    { name: "Spain", lat: 40.4637, lng: -3.7492, code: "ES" },
    { name: "South Africa", lat: -30.5595, lng: 22.9375, code: "ZA" },
    { name: "New Zealand", lat: -40.9006, lng: 174.8860, code: "NZ" },
    { name: "Singapore", lat: 1.3521, lng: 103.8198, code: "SG" },
    { name: "Switzerland", lat: 46.8182, lng: 8.2275, code: "CH" },
    { name: "Netherlands", lat: 52.1326, lng: 5.2913, code: "NL" },
    { name: "Norway", lat: 60.4720, lng: 8.4689, code: "NO" },
    { name: "Sweden", lat: 60.1282, lng: 18.6435, code: "SE" },
    { name: "Mexico", lat: 23.6345, lng: -102.5528, code: "MX" },
    { name: "Argentina", lat: -38.4161, lng: -63.6167, code: "AR" },
    { name: "Thailand", lat: 15.8700, lng: 100.9925, code: "TH" },
    { name: "Indonesia", lat: -0.7893, lng: 113.9213, code: "ID" },
    { name: "South Korea", lat: 35.9078, lng: 127.7669, code: "KR" },
    { name: "Turkey", lat: 38.9637, lng: 35.2433, code: "TR" },
    { name: "Saudi Arabia", lat: 23.8859, lng: 45.0792, code: "SA" },
    { name: "Egypt", lat: 26.8206, lng: 30.8025, code: "EG" },
    { name: "Nigeria", lat: 9.0820, lng: 8.6753, code: "NG" },
    { name: "Pakistan", lat: 30.3753, lng: 69.3451, code: "PK" }
];

// Initialize
showWorldView();

async function fetchRadioStations(countryCode) {
    try {
        const response = await fetch(`https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/${countryCode}?limit=15&order=votes&reverse=true`);
        const data = await response.json();
        return data;
    } catch (error) {
        console.error("API Error:", error);
        return [];
    }
}

function showWorldView() {
    stopAudio();
    if (backBtn) backBtn.style.display = 'none';
    if (sidebar) sidebar.classList.remove('open');
    if (radioPlayer) radioPlayer.style.display = 'none';

    // Globe Reset
    world.controls().autoRotate = true;
    world.controls().autoRotateSpeed = 0.5;
    world.pointOfView({ altitude: 2.5 }, 2000);
    world.ringsData([]);

    // Flags Render
    world.htmlElementsData(NATIONS)
        .htmlLat(d => d.lat)
        .htmlLng(d => d.lng)
        .htmlElement(d => {
            const div = document.createElement('div');
            div.innerHTML = `
                <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -50%); cursor: pointer;">
                    <img src="https://flagcdn.com/w40/${d.code.toLowerCase()}.png" 
                         style="width: 28px; border: 2px solid white; box-shadow: 0 2px 5px black; border-radius: 4px;">
                    <span style="color: white; font-size: 10px; font-weight: bold; text-shadow: 2px 2px 4px black; margin-top: 4px; background: rgba(0,0,0,0.4); padding: 2px 4px; border-radius: 4px;">
                        ${d.name}
                    </span>
                </div>
            `;
            const handleClick = (e) => {
                e.stopPropagation();
                enterCountryMode(d);
            };
            div.onclick = handleClick;
            div.ontouchend = handleClick;
            div.style.pointerEvents = 'auto';
            return div;
        });
}

async function enterCountryMode(country) {
    world.controls().autoRotate = false;
    if (backBtn) backBtn.style.display = 'inline-block';

    // Zoom
    world.pointOfView({ lat: country.lat, lng: country.lng, altitude: 0.7 }, 1500);

    // Open Sidebar
    if (sidebar) {
        sidebar.classList.add('open');
        sidebarTitle.innerText = `Loading ${country.name}...`;
        stationList.innerHTML = `<div style="text-align:center; padding: 20px;">📡 Scanning Frequencies...</div>`;
    }

    // --- FETCH LIVE DATA 
    let rawStations = await fetchRadioStations(country.code);

    // --- MANUAL INJECTION FOR INDIA 
    if (country.code.toLowerCase() === 'in') {
        const topIndianStations = [
            {
                name: "Vividh Bharati (Official)",
                url: "https://air.pc.cdn.bitgravity.com/air/live/pbaudio001/playlist.m3u8",
                favicon: "https://upload.wikimedia.org/wikipedia/en/9/98/All_India_Radio_logo.svg"
            },
            {
                name: "AIR FM Gold",
                url: "https://air.pc.cdn.bitgravity.com/air/live/pbaudio002/playlist.m3u8",
                favicon: "https://upload.wikimedia.org/wikipedia/en/9/98/All_India_Radio_logo.svg"
            },
            {
                name: "93.5 Red FM (Superhit)",
                url: "https://stream.zeno.fm/r2gn1k2k508uv",
                favicon: "https://upload.wikimedia.org/wikipedia/commons/e/e6/Red_FM_Logo.jpg"
            }
        ];
    }

    if (rawStations.length === 0) {
        stationList.innerHTML = `<div style="text-align:center; padding: 20px;">No stations found. Try another country.</div>`;
        return;
    }

    sidebarTitle.innerText = `${country.name} Top Stations`;
    stationList.innerHTML = "";
    const processedStations = rawStations.map((s, i) => ({
        name: s.name,
        url: s.url_resolved || s.url,
        favicon: s.favicon,
        lat: country.lat + (Math.random() * 2 - 1),
        lng: country.lng + (Math.random() * 2 - 1)
    }));

    activeStations = processedStations;

    // Populate Sidebar
    processedStations.forEach((s, index) => {
        const item = document.createElement('div');
        item.className = "station-item";
        const logoUrl = s.favicon || "https://cdn-icons-png.flaticon.com/512/1256/1256650.png";
        item.innerHTML = `
            <img src="${logoUrl}" style="width: 30px; height: 30px; border-radius: 5px; background: #fff; object-fit: contain;" onerror="this.src='https://cdn-icons-png.flaticon.com/512/1256/1256650.png'">
            <div style="margin-left: 10px; overflow: hidden;">
                <div style="font-weight: bold; font-size: 13px; color: white; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; max-width: 180px;">${s.name}</div>
                <div style="font-size: 10px; color: #00ff00;">Live • FM</div>
            </div>
        `;
        item.onclick = () => {
            updatePlayer(s, country.name, index);
            world.pointOfView({ lat: s.lat, lng: s.lng, altitude: 0.4 }, 1000);

            // Mobile Sidebar Auto-Close
            if (window.innerWidth < 768) {
                sidebar.classList.remove('open');
            }
        };
        stationList.appendChild(item);
    });
    // --- SIDEBAR CLOSE FIX
    const closeBtn = document.getElementById('closeSidebar');

    if (closeBtn) {
        const handleClose = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (sidebar) {
                sidebar.classList.remove('open');
                console.log("Sidebar closed");
            }
        };

        closeBtn.onclick = handleClose;
        closeBtn.ontouchend = handleClose;
    }

    if (sidebar) {
        sidebar.style.zIndex = "3000";
    }
    // --- REFINED BACK BUTTON LOGIC
    if (backBtn) {
        backBtn.style.zIndex = "4000";

        const handleBackAction = (e) => {
            if (e) {
                e.preventDefault();
                e.stopPropagation();
            }

            console.log("Back to World View triggered");

            // 1. UI Safayi
            if (sidebar) sidebar.classList.remove('open');
            if (radioPlayer) radioPlayer.style.display = 'none';
            backBtn.style.display = 'none';
            stopAudio();
            showWorldView();
            if (searchInput) searchInput.blur();
        };

        backBtn.onclick = handleBackAction;
        backBtn.ontouchend = handleBackAction;
    }

    // --- 1. RANDOM SCATTER LOGIC
    const visualTowers = processedStations.slice(0, 7).map((s, i) => {
        if (i === 0) return { ...s, lat: country.lat, lng: country.lng };
        const angle = Math.random() * Math.PI * 2;
        const distance = 3 + Math.random() * 3.5;

        return {
            ...s,
            lat: country.lat + Math.cos(angle) * distance,
            lng: country.lng + Math.sin(angle) * distance
        };
    });

    // --- 2. SIGNAL WAVE STYLES ---
    if (!document.getElementById('signal-style')) {
        const s = document.createElement('style');
        s.id = 'signal-style';
        s.innerHTML = `
            @keyframes signal-radiate {
                0% { 
                    transform: translate(-50%, -50%) scale(0.4); 
                    opacity: 1; 
                    border-width: 2px; 
                }
                100% { 
                    transform: translate(-50%, -50%) scale(2.4); /* Halki si badi length */
                    opacity: 0; 
                    border-width: 1px; 
                }
            }
            .signal-wave {
                position: absolute;
                left: 50%;
                top: 25%; 
                width: 22px; 
                height: 22px; 
                
                /* Left-Right Curves */
                border: 2px solid #eee2e2; 
                border-top: 2px solid transparent;
                border-bottom: 2px solid transparent;
                
                border-radius: 50%;
                box-sizing: border-box;
                pointer-events: none;
                z-index: 0;
            }
        `;
        document.head.appendChild(s);
    }

    // --- 3. RENDER TOWERS (Waves Adjusted)
    world.htmlElementsData(visualTowers)
        .htmlLat(d => d.lat)
        .htmlLng(d => d.lng)
        .htmlElement((d, index) => {
            const el = document.createElement('div');
            el.innerHTML = `
                <div style="transform: translate(-50%, -100%); text-align: center; cursor: pointer; position: relative; width: 50px; height: 50px;">
                    
                    <div class="signal-wave" style="animation: signal-radiate 2s infinite ease-out;"></div>
                    <div class="signal-wave" style="animation: signal-radiate 2s infinite ease-out 0.6s;"></div> <img src="${TOWER_ICON_URL}" 
                         alt="Tower"
                         style="width: 45px; height: 45px; position: relative; z-index: 10; 
                                filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));">
                    
                    <div class="tower-label" style="
                        background: rgba(0,0,0,0.9); color: #00ff00; border: 1px solid #00ff00; 
                        font-size: 10px; font-weight: bold; padding: 3px 6px; border-radius: 4px; 
                        margin-top: 0px; white-space: nowrap; display: none;
                        position: relative; z-index: 20; box-shadow: 0 0 10px rgba(0,255,0,0.4);">
                        ${d.name.substring(0, 15)}
                    </div>
                </div>
            `;

            el.onmouseenter = () => {
                el.style.zIndex = 1000;
                el.querySelector('img').style.transform = "scale(1.3) translateY(-5px)";
                el.querySelector('.tower-label').style.display = 'block';
            };
            el.onmouseleave = () => {
                el.style.zIndex = 'auto';
                el.querySelector('img').style.transform = "scale(1) translateY(0px)";
                el.querySelector('.tower-label').style.display = 'none';
            };

            const handleTowerClick = (e) => {
                e.stopPropagation();
                updatePlayer(d, country.name, index);
            };

            el.onclick = handleTowerClick;
            el.ontouchend = handleTowerClick;
            el.style.pointerEvents = 'auto';
            return el;
        });
    world.ringsData([]);
}
// -- ULTIMATE ROBUST PLAYER
async function updatePlayer(station, countryName, index) {
    radioPlayer.style.display = 'flex';
    currentStationIndex = index;

    // UI Update
    document.getElementById('currentStation').innerText = station.name;
    document.getElementById('playerLocation').innerText = `📍 ${countryName}`;

    // Reset
    stopAudio();
    updatePlayPauseIcon();

    // --- 1. PREPARE URLS
    const originalUrl = station.url_resolved || station.url;

    const streamsToTry = [
        { url: originalUrl, type: 'direct' },
        { url: `https://corsproxy.io/?${encodeURIComponent(originalUrl)}`, type: 'proxy-fast' },
        { url: `https://api.allorigins.win/raw?url=${encodeURIComponent(originalUrl)}`, type: 'proxy-backup' }
    ];

    if (countryName.toLowerCase().includes('india') || location.protocol === 'https:' && originalUrl.startsWith('http:')) {
        const direct = streamsToTry.shift();
        streamsToTry.push(direct);
    }

    // --- 2. RECURSIVE PLAY FUNCTION
    let attemptIndex = 0;

    function playStream() {
        if (attemptIndex >= streamsToTry.length) {
            showToast("Just a sec for playing FM.");
            isPlaying = false;
            updatePlayPauseIcon();
            return;
        }

        const currentStream = streamsToTry[attemptIndex];
        showToast(attemptIndex === 0 ? `Near Connecting... 📡` : `Catch Server ${attemptIndex + 1}... 🔄`);
        console.log(`Attempting: ${currentStream.type} -> ${currentStream.url}`);

        // Cleanup old instance
        if (audioInstance) { audioInstance.pause(); audioInstance = null; }
        if (hls) { hls.destroy(); hls = null; }

        // New Audio Instance
        audioInstance = new Audio();
        audioInstance.crossOrigin = "anonymous";
        audioInstance.volume = savedVolume;

        // --- HLS SUPPORT
        if (Hls.isSupported() && (currentStream.url.includes('.m3u8') || currentStream.url.includes('application/x-mpegURL'))) {
            hls = new Hls();
            hls.loadSource(currentStream.url);
            hls.attachMedia(audioInstance);

            hls.on(Hls.Events.MANIFEST_PARSED, () => {
                const playPromise = audioInstance.play();
                if (playPromise) playPromise.catch(e => {
                    console.warn("Autoplay blocked or failed", e);
                    handleError(); // Try next
                });
            });

            hls.on(Hls.Events.ERROR, (event, data) => {
                if (data.fatal) {
                    console.warn("HLS Fatal Error", data);
                    handleError();
                }
            });
        }
        // --- STANDARD AUDIO
        else {
            audioInstance.src = currentStream.url;
            const playPromise = audioInstance.play();

            if (playPromise) {
                playPromise.catch(error => {
                    console.warn("Standard Play Error:", error);
                    handleError();
                });
            }

            audioInstance.onerror = (e) => {
                console.warn("Audio Network Error", e);
                handleError();
            };
        }

        // --- SUCCESS HANDLERS
        audioInstance.onplaying = () => {
            isPlaying = true;
            updatePlayPauseIcon();
            showToast(`▶ Playing: ${station.name}`);
            console.log("Success on:", currentStream.type);
        };

        audioInstance.onpause = () => {
            isPlaying = false;
            updatePlayPauseIcon();
        };
    }

    function handleError() {
        attemptIndex++;
        setTimeout(playStream, 500);
    }

    // Start Process
    playStream();
}

function stopAudio() {
    if (audioInstance) {
        audioInstance.pause();
        audioInstance.removeAttribute('src');
        audioInstance.load();
    }
    if (hls) {
        hls.destroy();
        hls = null;
    }
    isPlaying = false;
    updatePlayPauseIcon();
}

function updatePlayPauseIcon() {
    const btn = document.getElementById('playPauseBtn');
    const disc = document.querySelector('.station-disc');
    if (!btn) return;

    if (isPlaying) {
        btn.innerText = "⏸";
        if (disc) disc.style.animationPlayState = "running";
    } else {
        btn.innerText = "▶";
        if (disc) disc.style.animationPlayState = "paused";
    }
}
// --- FIXED PLAYER CONTROLS

document.getElementById('playPauseBtn').onclick = () => {
    if (!audioInstance) return;
    if (isPlaying) {
        audioInstance.pause();
    } else {
        const playPromise = audioInstance.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.log("Playback prevented:", error);
                showToast("Touch to play music 🎵");
            });
        }
    }
};

const volSlider = document.getElementById('volumeSlider');
const updateVolume = (val) => {
    savedVolume = val;
    if (audioInstance) {
        audioInstance.volume = val;
        if (val > 0) audioInstance.muted = false;
    }
};

volSlider.oninput = (e) => updateVolume(e.target.value);
volSlider.onchange = (e) => updateVolume(e.target.value);
document.getElementById('muteBtn').onclick = function (e) {
    if (!audioInstance) return;
    isMuted = !isMuted;
    audioInstance.muted = isMuted;
    this.innerText = isMuted ? "🔇" : "🔊";
    volSlider.value = isMuted ? 0 : savedVolume;
};

// Next/Prev Buttons
document.getElementById('nextBtn').onclick = () => {
    if (activeStations.length === 0) return;
    let newIndex = (currentStationIndex + 1) % activeStations.length;
    const countryName = document.getElementById('playerLocation').innerText.replace('📍 ', '');
    updatePlayer(activeStations[newIndex], countryName, newIndex);
};

document.getElementById('prevBtn').onclick = () => {
    if (activeStations.length === 0) return;
    let newIndex = (currentStationIndex - 1 + activeStations.length) % activeStations.length;
    const countryName = document.getElementById('playerLocation').innerText.replace('📍 ', '');
    updatePlayer(activeStations[newIndex], countryName, newIndex);
};

document.getElementById('minimizePlayer').onclick = () => {
    radioPlayer.style.display = 'none';
};

const searchForm = document.getElementById('searchForm');

// Helper: Icon Switcher
function toggleSearchIcon(mode) {
    if (!actionBtn) return;
    if (mode === 'clear') {
        actionBtn.innerHTML = '❌';
        actionBtn.style.color = '#ff4b4b';
    } else {
        actionBtn.innerHTML = '🔍';
        actionBtn.style.color = '#aaa';
    }
}

// 1. Action Button Logic 
if (actionBtn) {
    actionBtn.onclick = () => {
        if (actionBtn.innerHTML === '❌') {
            searchInput.value = "";
            toggleSearchIcon('search');
            searchInput.focus();
        } else {
            performSearch();
        }
    };
}

// 2. Input Logic 
if (searchInput) {
    searchInput.addEventListener('input', () => {
        if (searchInput.value.length === 0) {
            toggleSearchIcon('search');
        }
    });
}

// 3. Form Submit
if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        performSearch();
    });
}

function performSearch() {
    const val = searchInput.value.toLowerCase().trim();
    if (!val) return;

    const country = NATIONS.find(n =>
        n.name.toLowerCase() === val ||
        n.code.toLowerCase() === val
    );

    if (country) {
        enterCountryMode(country);
        searchInput.blur();
        toggleSearchIcon('clear');
    } else {
        showToast("Country not found! 🚩");
        toggleSearchIcon('search');
    }
}

// --- POLYGON DATA ---
fetch('https://raw.githubusercontent.com/datasets/geo-boundaries-world-110m/master/countries.geojson')
    .then(res => res.json())
    .then(countries => {
        world.polygonsData(countries.features)
            .polygonCapColor(() => 'rgba(0, 0, 0, 0)')
            .polygonSideColor(() => 'rgba(255, 255, 255, 0.05)')
            .polygonStrokeColor(() => 'rgba(255, 255, 255, 0.2)')
            .polygonStrokeWidth(0.5)
            .polygonLabel(({ properties: d }) => `<b>${d.name}</b>`);
    })
    .catch(err => console.error("GeoJSON Load Error:", err));

// --- MOVABLE PLAYER LOGIC
const dragPlayer = document.getElementById('radioPlayer');
let isDragging = false;
let currentX;
let currentY;
let initialX;
let initialY;
let xOffset = 0;
let yOffset = 0;

// Events for Desktop
dragPlayer.addEventListener("mousedown", dragStart);
document.addEventListener("mousemove", drag);
document.addEventListener("mouseup", dragEnd);

// Events for Mobile (Touch)
dragPlayer.addEventListener("touchstart", dragStart, { passive: false });
document.addEventListener("touchmove", drag, { passive: false });
document.addEventListener("touchend", dragEnd);

function dragStart(e) {
    if (e.target.closest('button') || e.target.closest('input')) return;

    if (e.type === "touchstart") {
        initialX = e.touches[0].clientX - xOffset;
        initialY = e.touches[0].clientY - yOffset;
    } else {
        initialX = e.clientX - xOffset;
        initialY = e.clientY - yOffset;
    }

    isDragging = true;
}

function drag(e) {
    if (isDragging) {
        e.preventDefault();

        if (e.type === "touchmove") {
            currentX = e.touches[0].clientX - initialX;
            currentY = e.touches[0].clientY - initialY;
        } else {
            currentX = e.clientX - initialX;
            currentY = e.clientY - initialY;
        }

        xOffset = currentX;
        yOffset = currentY;

        setTranslate(currentX, currentY, dragPlayer);
    }
}

function setTranslate(xPos, yPos, el) {
    el.style.transform = `translate(calc(-50% + ${xPos}px), ${yPos}px)`;
}

function dragEnd() {
    initialX = currentX;
    initialY = currentY;
    isDragging = false;
}
world.controls().autoRotate = true;

world.controls().autoRotateSpeed = 0.5;

const audio = document.getElementById("audio"); // tumhara radio / music
const volumeSlider = document.getElementById("volumeSlider");
const muteBtn = document.getElementById("muteBtn");

// initial volume
audio.volume = volumeSlider.value;
volumeSlider.addEventListener("input", () => {
    audio.volume = volumeSlider.value;
    updateMuteIcon();
});
volumeSlider.addEventListener("click", (e) => {
    const rect = volumeSlider.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;

    let volume = clickX / width;
    volume = Math.min(Math.max(volume, 0), 1);

    volumeSlider.value = volume;
    audio.volume = volume;
    updateMuteIcon();
});

// mute / unmute button
muteBtn.addEventListener("click", () => {
    audio.muted = !audio.muted;
    updateMuteIcon();
});

function updateMuteIcon() {
    if (audio.muted || audio.volume === 0) {
        muteBtn.textContent = "🔇";
    } else if (audio.volume < 0.5) {
        muteBtn.textContent = "🔉";
    } else {
        muteBtn.textContent = "🔊";
    }
}
