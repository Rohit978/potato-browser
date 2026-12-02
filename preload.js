const { contextBridge, ipcRenderer } = require('electron');

function onChannel(channel, callback) {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
}

const isInternalOrigin = typeof window !== 'undefined' &&
    (window.location.protocol === 'file:' || window.location.protocol === 'potato:');

if (!isInternalOrigin) {
    // External web pages (BrowserView) only receive the minimal page-helper hooks.
    contextBridge.exposeInMainWorld('potato', {
        notifyPasswordSubmitted: (data) => ipcRenderer.send('password-form-submitted', data),
        requestPageAutofill: (accountId) => ipcRenderer.send('request-page-autofill', accountId),
        onOfferPageAutofill: (cb) => onChannel('offer-page-autofill', cb),
        sendSelectionAction: (data) => ipcRenderer.send('selection-action', data)
    });
} else {
contextBridge.exposeInMainWorld('potato', {
    // Window Controls & Lifecycle
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),
    toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
    onWindowState: (cb) => onChannel('window-state', cb),
    onInitState: (cb) => onChannel('init-state', cb),
    onHtmlFullscreen: (cb) => onChannel('html-fullscreen', cb),

    // Tabs & Navigation (all tab actions use tabId)
    newTab: (url) => ipcRenderer.send('new-tab', url),
    newIncognitoWindow: () => ipcRenderer.send('new-incognito-window'),
    switchTab: (tabId) => ipcRenderer.send('switch-tab', tabId),
    closeTab: (tabId) => ipcRenderer.send('close-tab', tabId),
    pinTab: (tabId) => ipcRenderer.send('pin-tab', tabId),
    duplicateTab: (tabId) => ipcRenderer.send('duplicate-tab', tabId),
    closeOtherTabs: (tabId) => ipcRenderer.send('close-other-tabs', tabId),
    reopenClosedTab: () => ipcRenderer.send('reopen-closed-tab'),
    reorderTab: (draggedId, targetId) => ipcRenderer.send('reorder-tab', { draggedId, targetId }),
    showTabMenu: (tabId) => ipcRenderer.send('show-tab-menu', tabId),
    muteTab: (tabId) => ipcRenderer.send('mute-tab', tabId),
    navigate: (url) => ipcRenderer.send('navigate', url),
    goBack: () => ipcRenderer.send('go-back'),
    goForward: () => ipcRenderer.send('go-forward'),
    reload: () => ipcRenderer.send('reload'),
    stopLoading: () => ipcRenderer.send('stop-loading'),
    onTabsSync: (cb) => onChannel('tabs-sync', cb),
    onTabUpdated: (cb) => onChannel('tab-updated', cb),
    onTargetUrl: (cb) => onChannel('target-url', cb),
    onShortcutRelay: (cb) => onChannel('shortcut-relay', cb),

    // Page Actions: Zoom, Print, Save Page, Web Capture Screenshot, Open File
    setZoom: (modeOrDelta) => ipcRenderer.invoke('set-zoom', modeOrDelta),
    printPage: () => ipcRenderer.send('print-page'),
    savePage: () => ipcRenderer.invoke('save-page'),
    captureScreenshot: () => ipcRenderer.invoke('capture-screenshot'),
    openFileDialog: () => ipcRenderer.invoke('open-file-dialog'),
    openLocalFile: (filePath) => ipcRenderer.invoke('open-local-file', filePath),

    // Site Info, Permissions & Granular Clear Data
    getSiteInfo: () => ipcRenderer.invoke('get-site-info'),
    setSitePermission: (domain, permission, value) => ipcRenderer.invoke('set-site-permission', { domain, permission, value }),
    onPermissionPrompt: (cb) => onChannel('permission-prompt', cb),
    resolvePermissionPrompt: (requestId, allow) => ipcRenderer.invoke('resolve-permission-prompt', { requestId, allow }),
    toggleSiteWashiSkin: (domain) => ipcRenderer.invoke('toggle-site-washi-skin', domain),
    clearSiteData: () => ipcRenderer.invoke('clear-site-data'),
    clearBrowsingDataGranular: (opts) => ipcRenderer.invoke('clear-browsing-data-granular', opts),

    // Tab Groups
    createTabGroup: (data) => ipcRenderer.invoke('create-tab-group', data),
    updateTabGroup: (data) => ipcRenderer.invoke('update-tab-group', data),
    removeTabFromGroup: (tabId) => ipcRenderer.invoke('remove-tab-from-group', tabId),

    // Bookmarks Folders & Import/Export
    updateBookmark: (data) => ipcRenderer.invoke('update-bookmark', data),
    exportBookmarksHtml: () => ipcRenderer.invoke('export-bookmarks-html'),
    importBookmarksHtml: () => ipcRenderer.invoke('import-bookmarks-html'),

    // Reader Mode, Media/PiP & Page Translate
    toggleReaderMode: () => ipcRenderer.invoke('toggle-reader-mode'),
    getMediaTabs: () => ipcRenderer.invoke('get-media-tabs'),
    mediaControl: (tabId, action) => ipcRenderer.invoke('media-control', { tabId, action }),
    translateActivePage: (targetLang) => ipcRenderer.invoke('translate-active-page', targetLang),

    // Address Autofill Vault
    getAddressProfiles: () => ipcRenderer.invoke('get-address-profiles'),
    saveAddressProfile: (profile) => ipcRenderer.invoke('save-address-profile', profile),
    deleteAddressProfile: (id) => ipcRenderer.invoke('delete-address-profile', id),
    autofillAddressActiveTab: (profileId) => ipcRenderer.invoke('autofill-address-active-tab', profileId),

    // Multi-Profile, Extensions & Default Browser
    getProfiles: () => ipcRenderer.invoke('get-profiles'),
    createProfile: (name, color) => ipcRenderer.invoke('create-profile', { name, color }),
    switchProfile: (profileId) => ipcRenderer.invoke('switch-profile', profileId),
    getExtensions: () => ipcRenderer.invoke('get-extensions'),
    loadUnpackedExtension: () => ipcRenderer.invoke('load-unpacked-extension'),
    removeExtension: (id, dirPath) => ipcRenderer.invoke('remove-extension', { id, dirPath }),
    openUBlockDashboard: () => ipcRenderer.invoke('open-ublock-dashboard'),
    registerDefaultBrowser: () => ipcRenderer.invoke('register-default-browser'),

    // Omnibar Autocomplete Popup
    queryOmnibarSuggest: (payload) => ipcRenderer.send('omnibar-suggest-query', payload),
    hideOmnibarPopup: () => ipcRenderer.send('omnibar-popup-hide'),
    moveOmnibarSelection: (delta) => ipcRenderer.send('omnibar-popup-move', delta),
    acceptOmnibarSelection: () => ipcRenderer.invoke('omnibar-popup-accept'),
    selectOmnibarItem: (item) => ipcRenderer.send('omnibar-popup-select', item),
    deleteOmnibarSearch: (query) => ipcRenderer.send('omnibar-popup-delete-search', query),
    getSearchCache: () => ipcRenderer.invoke('get-search-cache'),
    recordSearchQuery: (query) => ipcRenderer.invoke('record-search-query', query),
    deleteSearchQuery: (query) => ipcRenderer.invoke('delete-search-query', query),
    clearSearchCache: () => ipcRenderer.invoke('clear-search-cache'),
    onOmnibarPopupData: (cb) => onChannel('omnibar-popup-data', cb),
    onOmnibarPopupMove: (cb) => onChannel('omnibar-popup-move', cb),

    // Layout, Side Panel, Top Bars & Modal Overlay
    setSidebarState: (isOpen, width = 380) => ipcRenderer.send('set-sidebar-state', { isOpen, width }),
    setFindBarState: (isOpen) => ipcRenderer.send('set-find-bar-state', Boolean(isOpen)),
    setModalOpen: (isOpen) => ipcRenderer.invoke('set-modal-open', Boolean(isOpen)),
    toggleSplitView: () => ipcRenderer.send('toggle-split-view'),
    setSplitRatio: (ratio) => ipcRenderer.send('set-split-ratio', ratio),
    setSplitTab: (tabId) => ipcRenderer.send('set-split-tab', tabId),
    onSplitViewChanged: (cb) => onChannel('split-view-changed', cb),
    findInPage: (text, options) => ipcRenderer.send('find-in-page', { text, options }),
    stopFindInPage: () => ipcRenderer.send('stop-find-in-page'),
    onFindResults: (cb) => onChannel('find-results', cb),
    openDevTools: () => ipcRenderer.send('open-devtools'),

    // Brave-Grade Shields & Browser Settings
    getShieldsState: () => ipcRenderer.invoke('get-shields-state'),
    toggleSiteShields: (domain) => ipcRenderer.invoke('toggle-site-shields', domain),
    updatePrivacySetting: (key, value) => ipcRenderer.invoke('update-privacy-setting', { key, value }),
    onShieldsUpdated: (cb) => onChannel('shields-updated', cb),
    onSettingsUpdated: (cb) => onChannel('settings-updated', cb),
    clearStorageData: () => ipcRenderer.invoke('clear-storage-data'),

    // Password Vault & Autofill (Origin-Bound + DPAPI Encrypted)
    notifyPasswordSubmitted: (data) => ipcRenderer.send('password-form-submitted', data),
    onPasswordPrompt: (cb) => onChannel('password-prompt', cb),
    resolvePasswordPrompt: (data) => ipcRenderer.invoke('resolve-password-prompt', data),
    getPasswords: () => ipcRenderer.invoke('get-passwords'),
    savePasswordManual: (data) => ipcRenderer.invoke('save-password-manual', data),
    deletePassword: (id) => ipcRenderer.invoke('delete-password', id),
    removeNeverSaveDomain: (domain) => ipcRenderer.invoke('remove-never-save-domain', domain),
    onPasswordsUpdated: (cb) => onChannel('passwords-updated', cb),
    onSiteLoginsAvailable: (cb) => onChannel('site-logins-available', cb),
    autofillActiveTab: (accountId) => ipcRenderer.invoke('autofill-active-tab', accountId),
    onOfferPageAutofill: (cb) => onChannel('offer-page-autofill', cb),
    requestPageAutofill: (accountId) => ipcRenderer.send('request-page-autofill', accountId),

    // Smart Caching (HTTP Disk Cache + V8 Bytecode + TESS AI Summary Cache)
    getCacheStats: () => ipcRenderer.invoke('get-cache-stats'),
    clearHttpCache: () => ipcRenderer.invoke('clear-http-cache'),
    getAiCache: (url, promptKey) => ipcRenderer.invoke('get-ai-cache', { url, promptKey }),
    setAiCache: (url, promptKey, response) => ipcRenderer.send('set-ai-cache', { url, promptKey, response }),

    // TESS AI & Multi-Tab Context
    getEnvConfig: () => ipcRenderer.invoke('get-env-config'),
    getActiveTabContext: () => ipcRenderer.invoke('get-active-tab-context'),
    getAllTabsContext: () => ipcRenderer.invoke('get-all-tabs-context'),
    triggerTess: (payload) => ipcRenderer.send('trigger-tess', payload),
    onTriggerTess: (cb) => onChannel('trigger-tess', cb),
    sendSelectionAction: (data) => ipcRenderer.send('selection-action', data),
    onSelectionAction: (cb) => onChannel('selection-action', cb),
    executeInPage: (params) => ipcRenderer.invoke('execute-in-page', params),
    observeActiveTab: () => ipcRenderer.invoke('capture-agent-observation'),
    extractStructuredData: () => ipcRenderer.invoke('extract-structured-data'),
    setAgentBanner: (active) => ipcRenderer.send('set-agent-banner', { active }),
    getAgentConfig: () => ipcRenderer.invoke('get-agent-config'),
    getWorkflows: () => ipcRenderer.invoke('get-workflows'),
    saveWorkflow: (wf) => ipcRenderer.invoke('save-workflow', wf),
    deleteWorkflow: (id) => ipcRenderer.invoke('delete-workflow', id),
    liveAudio: {
        startTunnel: (opts) => ipcRenderer.invoke('live-audio-tunnel-start', opts),
        stopTunnel: () => ipcRenderer.invoke('live-audio-tunnel-stop'),
        pushResult: (payload) => ipcRenderer.invoke('live-audio-push-event', payload),
        onMobileAsk: (cb) => onChannel('live-audio-mobile-ask', cb),
        onMobileClients: (cb) => onChannel('live-audio-mobile-clients', cb)
    },

    // POTATO 2.0 Next-Gen Browser APIs
    toggleZenMode: () => ipcRenderer.invoke('toggle-zen-mode'),
    onZenModeChanged: (cb) => onChannel('zen-mode-changed', cb),
    showTabPreview: (tabId, rect) => ipcRenderer.send('show-tab-preview', { tabId, rect }),
    hideTabPreview: () => ipcRenderer.send('hide-tab-preview'),
    onTabPreviewData: (cb) => onChannel('tab-preview-data', cb),
    onToastMessage: (cb) => onChannel('toast-message', cb),
    onClipsUpdated: (cb) => onChannel('clips-updated', cb),
    hibernateTab: (tabId) => ipcRenderer.invoke('hibernate-tab', tabId),
    hibernateInactiveTabs: () => ipcRenderer.invoke('hibernate-inactive-tabs'),
    autoGroupTabs: () => ipcRenderer.invoke('auto-group-tabs'),
    getBrowserMetrics: () => ipcRenderer.invoke('get-browser-metrics'),
    getSpaces: () => ipcRenderer.invoke('get-spaces'),
    createSpace: (name, color) => ipcRenderer.invoke('create-space', { name, color }),
    deleteSpace: (id) => ipcRenderer.invoke('delete-space', id),
    switchSpace: (spaceId) => ipcRenderer.invoke('switch-space', spaceId),
    getNotes: () => ipcRenderer.invoke('get-notes'),
    saveNote: (note) => ipcRenderer.invoke('save-note', note),
    deleteNote: (id) => ipcRenderer.invoke('delete-note', id),
    getClips: () => ipcRenderer.invoke('get-clips'),
    addClip: (clip) => ipcRenderer.invoke('add-clip', clip),
    deleteClip: (id) => ipcRenderer.invoke('delete-clip', id),
    getWatchlist: () => ipcRenderer.invoke('get-watchlist'),
    addWatchActiveTab: () => ipcRenderer.invoke('add-watch-active-tab'),
    removeWatchItem: (id) => ipcRenderer.invoke('remove-watch-item', id),
    checkWatchlistNow: () => ipcRenderer.invoke('check-watchlist-now'),
    getClipboardHistory: () => ipcRenderer.invoke('get-clipboard-history'),
    clearClipboardHistory: () => ipcRenderer.invoke('clear-clipboard-history'),
    generateQrSvg: (text) => ipcRenderer.invoke('generate-qr-svg', text),
    openWayback: (targetUrl) => ipcRenderer.invoke('open-wayback', targetUrl),
    inspectActivePage: () => ipcRenderer.invoke('inspect-active-page'),
    toggleDesignMode: () => ipcRenderer.invoke('toggle-design-mode'),
    getYoutubeTranscript: () => ipcRenderer.invoke('get-youtube-transcript'),

    // History, Bookmarks, Reading List & Downloads
    getHistory: (limit = 150) => ipcRenderer.invoke('get-history', limit),
    searchHistory: (query) => ipcRenderer.invoke('search-history', query),
    clearHistory: () => ipcRenderer.invoke('clear-history'),
    getBookmarks: () => ipcRenderer.invoke('get-bookmarks'),
    toggleBookmark: (data) => ipcRenderer.invoke('toggle-bookmark', data),
    onBookmarksUpdated: (cb) => onChannel('bookmarks-updated', cb),
    getReadingList: () => ipcRenderer.invoke('get-reading-list'),
    addToReadingList: (data) => ipcRenderer.invoke('add-to-reading-list', data),
    toggleReadingListRead: (id) => ipcRenderer.invoke('toggle-reading-list-read', id),
    removeFromReadingList: (id) => ipcRenderer.invoke('remove-from-reading-list', id),
    onReadingListUpdated: (cb) => onChannel('reading-list-updated', cb),
    getDownloads: () => ipcRenderer.invoke('get-downloads'),
    downloadControl: (id, action) => ipcRenderer.invoke('download-control', { id, action }),
    clearDownloads: () => ipcRenderer.invoke('clear-downloads'),
    onDownloadStarted: (cb) => onChannel('download-started', cb),
    onDownloadProgress: (cb) => onChannel('download-progress', cb),
    onDownloadComplete: (cb) => onChannel('download-complete', cb),
    openDownloadedFile: (filePath) => ipcRenderer.send('open-downloaded-file', filePath),
    showDownloadedFile: (filePath) => ipcRenderer.send('show-downloaded-file', filePath)
});
}
