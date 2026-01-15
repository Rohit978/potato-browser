const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('potato', {
    newTab: (url) => ipcRenderer.send('new-tab', url),
    switchTab: (index) => ipcRenderer.send('switch-tab', index),
    closeTab: (index) => ipcRenderer.send('close-tab', index),
    navigate: (url) => ipcRenderer.send('navigate', url),
    goBack: () => ipcRenderer.send('go-back'),
    goForward: () => ipcRenderer.send('go-forward'),
    reload: () => ipcRenderer.send('reload'),
    toggleAi: (isOpen) => ipcRenderer.send('toggle-ai', isOpen),
    onTabUpdated: (callback) => ipcRenderer.on('tab-updated', (event, data) => callback(data)),
    onAiAction: (callback) => ipcRenderer.on('ai-action', (event, data) => callback(data)),
    onTriggerTess: (callback) => ipcRenderer.on('trigger-tess', (event, data) => callback(data)),
    getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
    triggerTess: (query) => ipcRenderer.send('trigger-tess', query),
    openPdfDialog: () => ipcRenderer.invoke('open-pdf-dialog'),
    setHeroMode: (isActive) => ipcRenderer.send('set-hero-mode', isActive),
    setSidebarState: (isOpen) => ipcRenderer.send('set-sidebar-state', isOpen),
    onShowGesture: (callback) => ipcRenderer.on('show-gesture', (event, data) => callback(data)),
    onScreenshotCaptured: (callback) => ipcRenderer.on('screenshot-captured', (event, data) => callback(data)),
    onUpdateTheme: (callback) => ipcRenderer.on('update-theme', (event, data) => callback(data)),
    onShowContextualAi: (callback) => ipcRenderer.on('show-contextual-ai', (event, data) => callback(data)),
    sendContextSelection: (data) => ipcRenderer.send('context-selection', data),

    // Window Controls
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),

    // History APIs
    addToHistory: (data) => ipcRenderer.send('add-to-history', data),
    getHistory: (limit) => ipcRenderer.invoke('get-history', limit),
    searchHistory: (query) => ipcRenderer.invoke('search-history', query),
    clearHistory: () => ipcRenderer.send('clear-history'),
    getHistoryForTess: () => ipcRenderer.invoke('get-history-for-tess'),

    // Privacy Dashboard
    getPrivacyStats: () => ipcRenderer.invoke('get-privacy-stats'),
    getPrivacyAllowlist: () => ipcRenderer.invoke('get-privacy-allowlist'),
    addToAllowlist: (domain) => ipcRenderer.send('add-to-allowlist', domain),
    removeFromAllowlist: (domain) => ipcRenderer.send('remove-from-allowlist', domain),
    togglePrivacySetting: (setting, value) => ipcRenderer.send('toggle-privacy-setting', { setting, value }),

    // Find in Page
    findInPage: (text, options) => ipcRenderer.send('find-in-page', text, options),
    stopFindInPage: () => ipcRenderer.send('stop-find-in-page'),
    onFindResults: (callback) => ipcRenderer.on('find-results', (event, data) => callback(data)),

    // Downloads
    onDownloadStarted: (callback) => ipcRenderer.on('download-started', (event, data) => callback(data)),
    onDownloadProgress: (callback) => ipcRenderer.on('download-progress', (event, data) => callback(data)),
    onDownloadComplete: (callback) => ipcRenderer.on('download-complete', (event, data) => callback(data)),

    // AdBlocker
    onAdBlocked: (callback) => ipcRenderer.on('ad-blocked', (event, count) => callback(count)),

    // Bookmarks
    toggleBookmark: (data) => ipcRenderer.send('toggle-bookmark', data),
    getBookmarks: () => ipcRenderer.invoke('get-bookmarks'),
    onBookmarksUpdated: (callback) => ipcRenderer.on('bookmarks-updated', (event, data) => callback(data)),

    // Video Download Feature
    videoDetected: (data) => ipcRenderer.send('video-detected', data),
    onVideoDetected: (callback) => ipcRenderer.on('video-detected', (e, d) => callback(d)),
    downloadVideo: (url) => ipcRenderer.send('start-video-download', url),

    // Picture-in-Picture
    togglePip: (videoUrl) => ipcRenderer.send('toggle-pip', videoUrl),


    // Split View
    toggleSplitView: () => ipcRenderer.send('toggle-split-view'),
    onSplitViewChanged: (callback) => ipcRenderer.on('split-view-changed', (e, d) => callback(d)),
    setSplitRatio: (ratio) => ipcRenderer.send('set-split-ratio', ratio),
    setSplitTab: (tabIndex) => ipcRenderer.send('set-split-tab', tabIndex),
    onSplitDividerPosition: (callback) => ipcRenderer.on('split-divider-position', (e, d) => callback(d)),

    // Media Download Manager
    getDetectedMedia: () => ipcRenderer.send('get-detected-media'),
    onDetectedMediaList: (callback) => ipcRenderer.on('detected-media-list', (e, d) => callback(d)),
    downloadMedia: (url) => ipcRenderer.send('download-media', url),
    downloadYoutube: (url, format) => ipcRenderer.send('download-youtube', { url, format }),
    onDownloadError: (callback) => ipcRenderer.on('download-error', (e, msg) => callback(msg)),

    // Passwords
    savePassword: (data) => ipcRenderer.send('save-password', data),
    getPasswords: () => ipcRenderer.invoke('get-passwords'),
    deletePassword: (data) => ipcRenderer.send('delete-password', data),

    // Clear Data
    clearStorageData: () => ipcRenderer.invoke('clear-storage-data'),

    // Environment Config
    getEnvConfig: () => ipcRenderer.invoke('get-env-config'),

    // TESS Agent Control
    askTess: (params) => ipcRenderer.invoke('ask-tess', params),
    agentExecute: (action, target, text) => ipcRenderer.send('agent-action-relay', { action, target, text }),

    // Deep Research Tools 🕵️‍♀️
    searchWeb: (query) => ipcRenderer.invoke('tess-search', query),
    readPage: (url) => ipcRenderer.invoke('tess-read', url),
    analyzePdf: (data) => ipcRenderer.send('analyze-pdf', data),

    // Vision Tools 👁️
    captureScreen: () => ipcRenderer.invoke('get-screenshot'),

    // Browser Automation (execute in active page)
    executeInPage: (params) => ipcRenderer.invoke('execute-in-page', params),
    getPageElements: () => ipcRenderer.invoke('get-page-elements'),

    // PDF Compilation (Bidirectional)
    compilePdf: (topic) => ipcRenderer.send('compile-pdf', topic),
    sendPdfData: (data) => ipcRenderer.send('compile-pdf-data', data),
    savePdf: (buffer, filename) => ipcRenderer.send('save-pdf', { buffer, filename }),

    // Listener for AI Analysis return
    onAnalysisComplete: (callback) => {
        ipcRenderer.on('ai-analysis-complete', (event, report) => callback(report));
    },
    onTriggerPdfAnalysis: (callback) => ipcRenderer.on('trigger-pdf-analysis', (event, data) => callback(data)),

    // Chameleon Mode
    onThemeColorUpdate: (callback) => ipcRenderer.on('theme-color-update', (event, c) => callback(c)),
    getTabPreview: (index) => ipcRenderer.invoke('get-tab-preview', index),

    // Agentic Workflow Recording
    startRecording: () => ipcRenderer.send('start-recording'),
    stopRecording: () => ipcRenderer.send('stop-recording'),
    onStartRecording: (callback) => ipcRenderer.on('start-recording', () => callback()),
    onStopRecording: (callback) => ipcRenderer.on('stop-recording', () => callback()),
    sendRecordedAction: (action) => ipcRenderer.send('record-action', action),
    onRecordAction: (callback) => ipcRenderer.on('record-action', (event, action) => callback(action)),
    executeAgentAction: (action) => ipcRenderer.send('execute-agent-action', action),
    onExecuteAgentAction: (callback) => ipcRenderer.on('execute-agent-action', (event, action) => callback(action)),

    // AI Self-Healing
    getSemanticSnapshot: () => ipcRenderer.send('get-semantic-snapshot'),
    onGetSemanticSnapshot: (callback) => ipcRenderer.on('get-semantic-snapshot', () => callback()),
    sendSemanticSnapshot: (snapshot) => ipcRenderer.send('semantic-snapshot-result', snapshot),
    sendSemanticSnapshot: (snapshot) => ipcRenderer.send('semantic-snapshot-result', snapshot),
    onSemanticSnapshotResult: (callback) => ipcRenderer.on('semantic-snapshot-result', (event, snapshot) => callback(snapshot)),

    // UI Visibility Control
    setViewVisibility: (visible) => ipcRenderer.send('set-view-visibility', visible),

    // Image Generation
    generateImage: (prompt, backend) => ipcRenderer.invoke('generate-image', { prompt, backend }),

    // TESS Voice (Edge TTS)
    speak: (text) => ipcRenderer.invoke('tess-speak', text),
    stopSpeak: () => ipcRenderer.send('tess-stop-speak'),
    onSpeakAudio: (callback) => ipcRenderer.on('tess-speak-audio', (event, audioBase64) => callback(audioBase64)),
    onStopAudio: (callback) => ipcRenderer.on('tess-stop-audio', () => callback()),

    // Incognito
    newIncognitoWindow: () => ipcRenderer.send('new-incognito-window'),
    newIncognitoTab: (url) => ipcRenderer.send('new-incognito-tab', url),
    openDevTools: () => ipcRenderer.send('open-devtools'),
    onInitState: (callback) => ipcRenderer.on('init-state', (event, data) => callback(data)),
});
