/**
 * ══════════════════════════════════════════════════════════
 *  AuraSafety — Main Application Controller
 *  Orchestrates camera, MediaPipe, DrowsinessDetector,
 *  CrashDetector, dashboard updates, and settings UI.
 * ══════════════════════════════════════════════════════════
 */

(function () {
    'use strict';

    /* ═══════════════════════════════════════════════════════
       DOM REFERENCES
       ═══════════════════════════════════════════════════════ */

    const $ = (id) => document.getElementById(id);

    const dom = {
        loading: $('loadingScreen'),
        placeholder: $('cameraPlaceholder'),
        btnStart: $('btnStartCamera'),
        video: $('cameraFeed'),
        canvas: $('overlayCanvas'),
        statusBadge: $('statusBadge'),
        drowsyFlash: $('drowsyFlash'),

        // Dashboard
        dashboard: $('dashboard'),
        dashToggle: $('dashToggleHandle'),
        earValue: $('earValue'),
        earBar: $('earBar'),
        marValue: $('marValue'),
        marBar: $('marBar'),
        perclosValue: $('perclosValue'),
        perclosBar: $('perclosBar'),
        blinkValue: $('blinkValue'),
        blinkBar: $('blinkBar'),
        riskValue: $('riskValue'),
        riskBar: $('riskBar'),
        sessionTime: $('sessionTime'),
        yawnCount: $('yawnCount'),
        episodeCount: $('episodeCount'),
        blinkCount: $('blinkCount'),

        // Crash panel
        crashPanel: $('crashPanel'),
        gforceValue: $('gforceValue'),
        speedValue: $('speedValue'),
        sensorAccel: $('sensorAccel'),
        sensorGyro: $('sensorGyro'),
        sensorGps: $('sensorGps'),
        sensorAudio: $('sensorAudio'),
        sensorLocation: $('sensorLocation'),
        locationDisplay: $('locationDisplay'),
        locationText: $('locationText'),

        // SOS
        sosFab: $('sosFab'),
        sosModal: $('sosModal'),
        sosTitle: $('sosTitle'),
        sosDescription: $('sosDescription'),
        sosProgress: $('sosProgress'),
        sosCountdown: $('sosCountdown'),
        sosLocationInfo: $('sosLocationInfo'),
        btnCancelSos: $('btnCancelSos'),
        btnEmergencyCall: $('btnEmergencyCall'),

        // Settings
        btnSettings: $('btnSettings'),
        settingsModal: $('settingsModal'),
        settingName: $('settingName'),
        contactName: $('contactName'),
        contactPhone: $('contactPhone'),
        btnAddContact: $('btnAddContact'),
        contactList: $('contactList'),
        settingSpeed: $('settingSpeedThreshold'),
        settingCountdown: $('settingCountdown'),
        btnSaveSettings: $('btnSaveSettings'),
        btnCloseSettings: $('btnCloseSettings'),

        // Top bar buttons
        btnToggleDash: $('btnToggleDash'),
        btnToggleCrash: $('btnToggleCrash'),

        // Calibration
        calibOverlay: $('calibOverlay'),
        calibProgress: $('calibProgress'),
        calibPercent: $('calibPercent'),
    };

    const ctx = dom.canvas ? dom.canvas.getContext('2d') : null;

    /* ═══════════════════════════════════════════════════════
       DETECTORS
       ═══════════════════════════════════════════════════════ */

    const drowsy = new DrowsinessDetector({
        onDrowsyAlert: () => {
            dom.drowsyFlash.classList.add('active');
            setTimeout(() => dom.drowsyFlash.classList.remove('active'), 2000);
        },
        onYawnBurstAlert: () => { },
        onStatusChange: (s) => updateStatusBadge(s),
        onCalibProgress: (p) => {
            dom.calibOverlay.classList.remove('hidden');
            const pct = Math.round(p * 100);
            dom.calibPercent.textContent = pct + '%';
            // SVG circle: circumference = 2πr = 2π×74 ≈ 464.96
            dom.calibProgress.style.strokeDashoffset = (1 - p) * 465;
        },
        onCalibComplete: () => {
            dom.calibOverlay.classList.add('hidden');
        },
    });

    const crash = new CrashDetector({
        minSpeedKmh: parseInt(localStorage.getItem('as_speedThreshold') || '10'),
        sosCountdown: parseInt(localStorage.getItem('as_countdown') || '30'),
        onCrashDetected: (severity, event) => showSOSModal(severity, event),
        onSOSCountdown: (remaining, total) => updateSOSCountdown(remaining, total),
        onSOSSent: (event) => {
            dom.sosTitle.textContent = 'Emergency Sent';
            dom.sosDescription.textContent = 'Contacts have been notified. Help is on the way.';
        },
        onSOSCancelled: () => hideSOSModal(),
        onSpeedUpdate: (kmh) => {
            if (dom.speedValue) dom.speedValue.textContent = Math.round(kmh);
        },
        onGForceUpdate: (g) => {
            if (!dom.gforceValue) return;
            dom.gforceValue.textContent = g.toFixed(1);
            dom.gforceValue.className = 'gforce-value' +
                (g > 3 ? ' critical' : g > 1.5 ? ' elevated' : '');
        },
        onSensorChange: (sensors) => updateSensorDots(sensors),
        onLocationUpdate: (pos) => {
            if (dom.locationDisplay) dom.locationDisplay.style.display = 'block';
        },
    });

    /* ═══════════════════════════════════════════════════════
       MEDIAPIPE FACE MESH
       ═══════════════════════════════════════════════════════ */

    let faceMesh = null;
    let mpCamera = null;

    function initFaceMesh() {
        if (typeof FaceMesh === 'undefined') {
            console.error('[App] MediaPipe FaceMesh not loaded.');
            return;
        }

        faceMesh = new FaceMesh({
            locateFile: (file) =>
                `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/${file}`,
        });

        faceMesh.setOptions({
            maxNumFaces: 1,
            refineLandmarks: true,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5,
        });

        faceMesh.onResults(onFaceResults);
    }

    function onFaceResults(results) {
        const w = dom.canvas.width;
        const h = dom.canvas.height;

        // Clear canvas
        ctx.clearRect(0, 0, w, h);

        if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
            const landmarks = results.multiFaceLandmarks[0];

            // Draw face mesh (subtle)
            drawFaceMesh(landmarks, w, h);

            // Process drowsiness detection
            const state = drowsy.processFrame(landmarks, w, h);
            updateDashboard(state);
        } else {
            // No face
            drowsy.processFrame(null, 0, 0);
            updateStatusBadge('NO FACE');
        }
    }

    /* ═══════════════════════════════════════════════════════
       FACE MESH DRAWING
       ═══════════════════════════════════════════════════════ */

    // Landmark indices for eye and mouth overlays
    const LEFT_EYE_IDX = [362, 385, 387, 263, 373, 380];
    const RIGHT_EYE_IDX = [33, 160, 158, 133, 153, 144];
    const MOUTH_IDX = [13, 14, 78, 308];

    function drawFaceMesh(landmarks, w, h) {
        // Draw eye contours
        ctx.strokeStyle = 'rgba(0, 230, 0, 0.7)';
        ctx.lineWidth = 1.5;
        drawContour(landmarks, LEFT_EYE_IDX, w, h);
        drawContour(landmarks, RIGHT_EYE_IDX, w, h);

        // Draw mouth contour
        ctx.strokeStyle = 'rgba(0, 200, 255, 0.7)';
        drawContour(landmarks, MOUTH_IDX, w, h);

        // Draw nose dot
        const nose = landmarks[1];
        ctx.fillStyle = 'rgba(0, 229, 255, 0.6)';
        ctx.beginPath();
        ctx.arc(nose.x * w, nose.y * h, 3, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawContour(landmarks, indices, w, h) {
        if (!indices.length) return;
        ctx.beginPath();
        ctx.moveTo(landmarks[indices[0]].x * w, landmarks[indices[0]].y * h);
        for (let i = 1; i < indices.length; i++) {
            ctx.lineTo(landmarks[indices[i]].x * w, landmarks[indices[i]].y * h);
        }
        ctx.closePath();
        ctx.stroke();
    }

    /* ═══════════════════════════════════════════════════════
       CAMERA INITIALIZATION
       ═══════════════════════════════════════════════════════ */

    async function startCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
            });

            dom.video.srcObject = stream;
            await dom.video.play();

            // Set canvas size to match video
            dom.video.addEventListener('loadedmetadata', () => {
                dom.canvas.width = dom.video.videoWidth;
                dom.canvas.height = dom.video.videoHeight;
            });

            dom.placeholder.classList.add('hidden');

            // Start drowsiness detection
            drowsy.start();

            // Connect to MediaPipe camera loop
            if (typeof Camera !== 'undefined' && faceMesh) {
                mpCamera = new Camera(dom.video, {
                    onFrame: async () => {
                        await faceMesh.send({ image: dom.video });
                    },
                    width: 640,
                    height: 480,
                });
                mpCamera.start();
            }

        } catch (err) {
            console.error('[App] Camera error:', err);
            alert('Camera access denied. Please allow camera access to use AuraSafety.');
        }
    }

    /* ═══════════════════════════════════════════════════════
       DASHBOARD UPDATES
       ═══════════════════════════════════════════════════════ */

    function updateDashboard(state) {
        if (!state) return;

        // EAR
        dom.earValue.textContent = state.ear.toFixed(2);
        const earPct = Math.min(state.ear / 0.45, 1) * 100;
        dom.earBar.style.width = earPct + '%';
        dom.earBar.className = 'metric-bar-fill ' +
            (state.ear > (state.earThreshold || 0.2) ? 'fill-green' : 'fill-red');

        // MAR
        dom.marValue.textContent = state.mar.toFixed(2);
        const marPct = Math.min(state.mar / 1.2, 1) * 100;
        dom.marBar.style.width = marPct + '%';
        dom.marBar.className = 'metric-bar-fill ' +
            (state.mar < 0.6 ? 'fill-cyan' : 'fill-amber');

        // PERCLOS
        dom.perclosValue.textContent = (state.perclos * 100).toFixed(1) + '%';
        const percPct = Math.min(state.perclos / 0.5, 1) * 100;
        dom.perclosBar.style.width = percPct + '%';
        dom.perclosBar.className = 'metric-bar-fill ' +
            (state.perclos < 0.25 ? 'fill-green' : 'fill-red');

        // Blink rate
        dom.blinkValue.textContent = Math.round(state.blinkRate);
        const blinkPct = Math.min(state.blinkRate / 30, 1) * 100;
        dom.blinkBar.style.width = blinkPct + '%';
        dom.blinkBar.className = 'metric-bar-fill ' +
            (state.blinkRate >= 8 ? 'fill-green' : 'fill-amber');

        // Risk
        dom.riskValue.textContent = state.riskScore + '/100';
        dom.riskBar.style.width = state.riskScore + '%';

        // Session stats
        const mins = Math.floor(state.elapsed / 60);
        const secs = Math.floor(state.elapsed % 60);
        dom.sessionTime.textContent = String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
        dom.yawnCount.textContent = state.yawnCount;
        dom.episodeCount.textContent = state.episodes;
        dom.blinkCount.textContent = state.totalBlinks;

        // Status badge
        updateStatusBadge(state.status);
    }

    function updateStatusBadge(status) {
        const badge = dom.statusBadge;
        badge.textContent = status;

        const cls = {
            'OK': 'status-ok',
            'ALERT': 'status-alert',
            'FATIGUED': 'status-warning',
            'YAWN ALERT': 'status-alert',
            'YAWNING': 'status-warning',
            'LOW BLINKS': 'status-warning',
            'CALIBRATING': 'status-calib',
            'NO FACE': 'status-calib',
            'CRASH': 'status-crash',
        }[status] || 'status-calib';

        badge.className = 'top-bar-status ' + cls;
    }

    function updateSensorDots(sensors) {
        const set = (el, key) => {
            if (!el) return;
            el.className = 'sensor-dot' + (sensors[key] ? ' active' : '');
        };
        set(dom.sensorAccel, 'accelerometer');
        set(dom.sensorGyro, 'gyroscope');
        set(dom.sensorGps, 'gps');
        set(dom.sensorAudio, 'audio');
        set(dom.sensorLocation, 'location');
    }

    /* ═══════════════════════════════════════════════════════
       SOS MODAL
       ═══════════════════════════════════════════════════════ */

    function showSOSModal(severity, event) {
        dom.sosTitle.textContent = severity === 'MANUAL'
            ? 'Manual SOS Activated'
            : `${severity} Crash Detected`;

        dom.sosDescription.textContent = severity === 'SEVERE'
            ? 'Emergency services will be contacted automatically in:'
            : 'Emergency contacts will be notified in:';

        // Location
        dom.sosLocationInfo.textContent = crash.getLocationString();

        dom.sosModal.classList.add('active');
    }

    function hideSOSModal() {
        dom.sosModal.classList.remove('active');
    }

    function updateSOSCountdown(remaining, total) {
        dom.sosCountdown.textContent = remaining;
        // Update SVG progress ring — circumference ≈ 339.3
        const frac = remaining / total;
        dom.sosProgress.style.strokeDashoffset = (1 - frac) * 339.3;
        // Update location each tick
        dom.sosLocationInfo.textContent = crash.getLocationString();
    }

    /* ═══════════════════════════════════════════════════════
       SETTINGS
       ═══════════════════════════════════════════════════════ */

    function openSettings() {
        dom.settingsModal.classList.add('active');
        dom.settingName.value = localStorage.getItem('as_driverName') || '';
        dom.settingSpeed.value = localStorage.getItem('as_speedThreshold') || '10';
        dom.settingCountdown.value = localStorage.getItem('as_countdown') || '30';
        renderContacts();
    }

    function closeSettings() {
        dom.settingsModal.classList.remove('active');
    }

    function saveSettings() {
        localStorage.setItem('as_driverName', dom.settingName.value);
        localStorage.setItem('as_speedThreshold', dom.settingSpeed.value);
        localStorage.setItem('as_countdown', dom.settingCountdown.value);
        crash.driverName = dom.settingName.value;
        crash.MIN_SPEED_KMH = parseInt(dom.settingSpeed.value) || 10;
        crash.SOS_COUNTDOWN_S = parseInt(dom.settingCountdown.value) || 30;
        closeSettings();
    }

    function addContact() {
        const name = dom.contactName.value.trim();
        const phone = dom.contactPhone.value.trim();
        if (!name || !phone) return;
        crash.addContact(name, phone);
        dom.contactName.value = '';
        dom.contactPhone.value = '';
        renderContacts();
    }

    function renderContacts() {
        dom.contactList.innerHTML = '';
        crash.emergencyContacts.forEach((c, i) => {
            const li = document.createElement('li');
            li.innerHTML = `
        <div>
          <span class="name">${c.name}</span>
          <span class="phone">${c.phone}</span>
        </div>
        <button class="contact-remove" data-idx="${i}">&times;</button>
      `;
            dom.contactList.appendChild(li);
        });
        // Remove handlers
        dom.contactList.querySelectorAll('.contact-remove').forEach(btn => {
            btn.addEventListener('click', () => {
                crash.removeContact(parseInt(btn.dataset.idx));
                renderContacts();
            });
        });
    }

    /* ═══════════════════════════════════════════════════════
       SCREEN WAKE LOCK
       ═══════════════════════════════════════════════════════ */

    let wakeLock = null;

    async function requestWakeLock() {
        try {
            if ('wakeLock' in navigator) {
                wakeLock = await navigator.wakeLock.request('screen');
                console.log('[App] Wake lock acquired.');
                wakeLock.addEventListener('release', () => {
                    console.log('[App] Wake lock released.');
                });
            }
        } catch (e) {
            console.warn('[App] Wake lock unavailable:', e.message);
        }
    }

    // Re-acquire on visibility change
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && !wakeLock) {
            requestWakeLock();
        }
    });

    /* ═══════════════════════════════════════════════════════
       PANEL TOGGLES
       ═══════════════════════════════════════════════════════ */

    function toggleDashboard() {
        dom.dashboard.classList.toggle('expanded');
    }

    function toggleCrashPanel() {
        dom.crashPanel.classList.toggle('expanded');
    }

    /* ═══════════════════════════════════════════════════════
       INITIALIZATION
       ═══════════════════════════════════════════════════════ */

    async function init() {
        // Initialize MediaPipe
        initFaceMesh();

        // Wait for FaceMesh model to load
        if (faceMesh) {
            try {
                // Send a dummy blank image to trigger model load
                const tmpCanvas = document.createElement('canvas');
                tmpCanvas.width = 10;
                tmpCanvas.height = 10;
                await faceMesh.send({ image: tmpCanvas });
            } catch (e) {
                // Model loads async, errors here are expected on first send
            }
        }

        // Start crash detection (sensors)
        await crash.start();

        // Hide loading screen
        dom.loading.classList.add('hidden');

        // Request wake lock
        requestWakeLock();
    }

    /* ─── Event Listeners ──────────────────────────────── */

    dom.btnStart?.addEventListener('click', startCamera);
    dom.sosFab?.addEventListener('click', () => crash.triggerManualSOS());
    dom.btnCancelSos?.addEventListener('click', () => crash.cancelSOS());
    dom.btnEmergencyCall?.addEventListener('click', () => crash.callEmergency());
    dom.btnSettings?.addEventListener('click', openSettings);
    dom.btnCloseSettings?.addEventListener('click', closeSettings);
    dom.btnSaveSettings?.addEventListener('click', saveSettings);
    dom.btnAddContact?.addEventListener('click', addContact);
    dom.btnToggleDash?.addEventListener('click', toggleDashboard);
    dom.btnToggleCrash?.addEventListener('click', toggleCrashPanel);
    dom.dashToggle?.addEventListener('click', toggleDashboard);

    // Close modals on overlay click
    dom.sosModal?.addEventListener('click', (e) => {
        if (e.target === dom.sosModal) crash.cancelSOS();
    });
    dom.settingsModal?.addEventListener('click', (e) => {
        if (e.target === dom.settingsModal) closeSettings();
    });

    // Location text update interval
    setInterval(() => {
        if (crash.lastKnownAddress && dom.locationText) {
            dom.locationText.textContent = crash.lastKnownAddress;
        }
    }, 5000);

    // ── Boot ──────────────────────────────────────────────
    init();

})();
