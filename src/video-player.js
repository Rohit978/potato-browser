document.addEventListener('DOMContentLoaded', () => {
    // === DOM Elements ===
    const video = document.getElementById('main-video');
    const placeholder = document.getElementById('placeholder');
    const container = document.getElementById('video-container');
    const controls = document.getElementById('custom-controls');

    // Buttons
    const addFileBtn = document.getElementById('add-file-btn');
    const playPauseBtn = document.getElementById('play-pause-btn');
    const volumeBtn = document.getElementById('volume-btn');
    const fullscreenBtn = document.getElementById('fullscreen-btn');
    const pipBtn = document.getElementById('pip-btn');
    const clearPlaylistBtn = document.getElementById('clear-playlist-btn');

    // Sliders & Progress
    const progressFill = document.getElementById('progress-fill');
    const seekSlider = document.getElementById('seek-slider');
    const volumeSlider = document.getElementById('volume-slider');
    const currentTimeEl = document.getElementById('current-time');
    const durationEl = document.getElementById('duration');

    // Playlist
    const playlistContainer = document.getElementById('playlist-container');

    // === State ===
    let playlist = []; // Array of File objects
    let currentIndex = -1;
    let isDragging = false;

    // === Initialization ===

    // === Initialization ===

    // Create hidden file input
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'video/*';
    fileInput.multiple = true;
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);

    // Initial Load from URL (if dropped globally)
    const urlParams = new URLSearchParams(window.location.search);
    const srcParam = urlParams.get('src');

    if (srcParam) {
        // We have a file path.
        // Since we can't easily synthesize a File object from a path in pure JS without Node integration 
        // (and this script is likely in a renderer with context isolation),
        // we might need to rely on the video tag handling the file:// URL directly.
        // 'srcParam' is the absolute path.

        // Note: Electron requires file:// protocol for local files.
        // If srcParam doesn't start with file://, add it.
        let videoSrc = srcParam;
        if (!videoSrc.startsWith('file://') && !videoSrc.startsWith('http')) {
            videoSrc = `file://${videoSrc}`;
        }

        // Create a fake file object for the playlist (just for display)
        const fakeFile = {
            name: srcParam.split(/[/\\]/).pop(),
            size: 0, // Unknown size
            type: 'video/unknown',
            path: srcParam // Custom property
        };

        // We can't put this fake file in the playlist array expected to be File objects 
        // IF the player relies on URL.createObjectURL(file).
        // Let's modify playTrack/playlist logic to handle objects with 'path' OR 'File' objects.

        playlist.push(fakeFile);
        renderPlaylist();

        // Directly play it using the path
        playVideoFromSrc(videoSrc);
        currentIndex = 0;
    }

    function playVideoFromSrc(src) {
        video.src = src;
        video.classList.remove('hidden');
        controls.classList.remove('hidden');
        placeholder.classList.add('hidden');
        video.load();
        video.play().catch(e => console.error("Play failed", e));
        updatePlayPauseIcon();
    }

    // === Event Listeners ===

    // 1. File Adding
    addFileBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', (e) => {
        handleFiles(Array.from(e.target.files));
        fileInput.value = ''; // Reset
    });

    // Drag & Drop
    document.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = 'var(--potato-gold)';
    });

    document.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = 'transparent';
    });

    document.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        container.style.borderColor = 'transparent';
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            handleFiles(Array.from(e.dataTransfer.files));
        }
    });

    function handleFiles(files) {
        const videoFiles = files.filter(f => f.type.startsWith('video/'));
        if (videoFiles.length === 0) return;

        playlist.push(...videoFiles);
        renderPlaylist();

        // If nothing is playing, start the first new file
        if (currentIndex === -1) {
            playTrack(playlist.length - videoFiles.length);
        }
    }

    // 2. Playback Logic
    function playTrack(index) {
        if (index < 0 || index >= playlist.length) return;

        currentIndex = index;
        const file = playlist[index];

        let fileURL;
        if (file.path && !file.slice) { // Check if it's our custom file object (not a Blob/File)
            // It's a path-based object
            fileURL = file.path.startsWith('file:') || file.path.startsWith('http') ? file.path : `file://${file.path}`;
        } else {
            // It's a File/Blob object
            fileURL = URL.createObjectURL(file);
        }

        video.src = fileURL;
        video.classList.remove('hidden');
        controls.classList.remove('hidden');
        placeholder.classList.add('hidden');

        video.load();
        video.play().catch(e => console.error("Play failed", e));

        renderPlaylist();
        updatePlayPauseIcon();
    }

    // 3. Controls Implementation

    // Play/Pause
    function togglePlay() {
        if (video.paused) {
            video.play();
        } else {
            video.pause();
        }
        updatePlayPauseIcon();
    }

    video.addEventListener('play', updatePlayPauseIcon);
    video.addEventListener('pause', updatePlayPauseIcon);
    video.addEventListener('click', togglePlay); // Click video to toggle
    playPauseBtn.addEventListener('click', togglePlay);

    function updatePlayPauseIcon() {
        const icon = playPauseBtn.querySelector('i');
        // lucide icons rely on replacing the element, usually we just update the 'data-lucide' attribute and re-run lucide.createIcons(), 
        // OR simply swap innerHTML if we have the SVG strings.
        // For simplicity with Lucide JS, let's just clear and re-render.
        if (video.paused) {
            playPauseBtn.innerHTML = '<i data-lucide="play"></i>';
        } else {
            playPauseBtn.innerHTML = '<i data-lucide="pause"></i>';
        }
        lucide.createIcons();
    }

    // Volume
    volumeSlider.addEventListener('input', (e) => {
        video.volume = e.target.value;
        updateVolumeIcon();
    });

    function updateVolumeIcon() {
        if (video.volume === 0) {
            volumeBtn.innerHTML = '<i data-lucide="volume-x"></i>';
        } else if (video.volume < 0.5) {
            volumeBtn.innerHTML = '<i data-lucide="volume-1"></i>';
        } else {
            volumeBtn.innerHTML = '<i data-lucide="volume-2"></i>';
        }
        lucide.createIcons();
    }

    volumeBtn.addEventListener('click', () => {
        if (video.volume > 0) {
            video.dataset.lastVolume = video.volume;
            video.volume = 0;
            volumeSlider.value = 0;
        } else {
            video.volume = video.dataset.lastVolume || 1;
            volumeSlider.value = video.volume;
        }
        updateVolumeIcon();
    });

    // Seek & Progress
    video.addEventListener('timeupdate', () => {
        if (!video.duration) return;
        const percent = (video.currentTime / video.duration) * 100;
        progressFill.style.width = `${percent}%`;
        seekSlider.value = percent;

        currentTimeEl.innerText = formatTime(video.currentTime);
        durationEl.innerText = formatTime(video.duration);
    });

    video.addEventListener('loadedmetadata', () => {
        durationEl.innerText = formatTime(video.duration);
    });

    seekSlider.addEventListener('input', (e) => {
        if (!video.duration) return;
        const time = (e.target.value / 100) * video.duration;
        video.currentTime = time;
    });

    function formatTime(seconds) {
        if (!seconds || isNaN(seconds)) return "0:00";
        const m = Math.floor(seconds / 60);
        const s = Math.floor(seconds % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    // Fullscreen
    fullscreenBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
            container.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    });

    document.addEventListener('fullscreenchange', () => {
        if (document.fullscreenElement) {
            fullscreenBtn.innerHTML = '<i data-lucide="minimize"></i>';
        } else {
            fullscreenBtn.innerHTML = '<i data-lucide="maximize"></i>';
        }
        lucide.createIcons();
    });

    // Picture in Picture
    pipBtn.addEventListener('click', async () => {
        try {
            if (document.pictureInPictureElement) {
                await document.exitPictureInPicture();
            } else {
                await video.requestPictureInPicture();
            }
        } catch (error) {
            console.error('PiP failed', error);
        }
    });

    // Auto Play Next
    video.addEventListener('ended', () => {
        if (currentIndex < playlist.length - 1) {
            playTrack(currentIndex + 1);
        } else {
            // Loop or stop? Let's stop and reset
            currentIndex = 0;
            // playTrack(0); // If valid loop
        }
    });

    // 4. Playlist UI
    function renderPlaylist() {
        playlistContainer.innerHTML = '';
        playlist.forEach((file, index) => {
            const item = document.createElement('div');
            item.className = `playlist-item ${index === currentIndex ? 'active' : ''}`;
            item.innerHTML = `
                <div class="title">${file.name}</div>
                <div class="meta">${formatFileSize(file.size)}</div>
            `;
            item.onclick = () => playTrack(index);
            playlistContainer.appendChild(item);
        });
    }

    function formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    clearPlaylistBtn.addEventListener('click', () => {
        playlist = [];
        currentIndex = -1;
        video.pause();
        video.src = '';
        video.classList.add('hidden');
        controls.classList.add('hidden');
        placeholder.classList.remove('hidden');
        renderPlaylist();
    });

    // 5. Keyboard Shortcuts
    document.addEventListener('keydown', (e) => {
        const key = e.key.toLowerCase();

        // Ignore if user is typing in an input (though we don't have many here)
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        if (e.code === 'Space' || key === 'k') {
            e.preventDefault();
            togglePlay();
        } else if (key === 'j') {
            video.currentTime = Math.max(0, video.currentTime - 10);
        } else if (key === 'l') {
            video.currentTime = Math.min(video.duration, video.currentTime + 10);
        } else if (key === 'f') {
            fullscreenBtn.click();
        } else if (key === 'm') {
            if (video.volume > 0) {
                video.dataset.lastVolume = video.volume;
                video.volume = 0;
                volumeSlider.value = 0;
            } else {
                video.volume = video.dataset.lastVolume || 1;
                volumeSlider.value = video.volume;
            }
            updateVolumeIcon();
        } else if (key >= '0' && key <= '9') {
            const percent = parseInt(key) * 10;
            video.currentTime = (percent / 100) * video.duration;
        } else if (e.code === 'ArrowRight') {
            video.currentTime += 5;
        } else if (e.code === 'ArrowLeft') {
            video.currentTime -= 5;
        } else if (e.code === 'ArrowUp') {
            video.volume = Math.min(1, video.volume + 0.1);
            volumeSlider.value = video.volume;
            updateVolumeIcon();
        } else if (e.code === 'ArrowDown') {
            video.volume = Math.max(0, video.volume - 0.1);
            volumeSlider.value = video.volume;
            updateVolumeIcon();
        }
    });

    // 6. Immersive Mode (Auto-hide controls)
    let hideControlsTimeout;
    const appContainer = document.querySelector('.app-container');

    function showControls() {
        appContainer.classList.remove('immersive-active');
        controls.classList.remove('fade-out');
        document.body.style.cursor = 'default';

        clearTimeout(hideControlsTimeout);

        // Only auto-hide if video is playing
        if (!video.paused) {
            hideControlsTimeout = setTimeout(() => {
                appContainer.classList.add('immersive-active');
                controls.classList.add('fade-out');
                document.body.style.cursor = 'none';
            }, 3000);
        }
    }

    // Reset timer on mouse move or interaction
    document.addEventListener('mousemove', showControls);
    document.addEventListener('click', showControls);
    document.addEventListener('keydown', showControls);

    // Ensure controls stay visible when paused
    video.addEventListener('pause', () => {
        clearTimeout(hideControlsTimeout);
        appContainer.classList.remove('immersive-active');
        controls.classList.remove('fade-out');
        document.body.style.cursor = 'default';
    });

    video.addEventListener('play', showControls);

    // Initialize Icons
    lucide.createIcons();
});
