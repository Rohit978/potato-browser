import * as pdfjsLib from './pdf.min.mjs';

// Set worker source
pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';

const urlParams = new URLSearchParams(window.location.search);
let fileUrl = urlParams.get('file');

if (fileUrl && !fileUrl.startsWith('file://') && !fileUrl.startsWith('http')) {
    fileUrl = `file://${fileUrl}`;
}

// DOM Elements
const wrapper = document.getElementById('pdf-wrapper');
const canvas = document.getElementById('pdf-canvas');
const textLayerDiv = document.getElementById('text-layer');
const pageNumInput = document.getElementById('page-num-input');
const pageCountSpan = document.getElementById('page-count');
const zoomInBtn = document.getElementById('zoom-in');
const zoomOutBtn = document.getElementById('zoom-out');
const zoomPercentSpan = document.getElementById('zoom-percent');
const prevPageBtn = document.getElementById('prev-page');
const nextPageBtn = document.getElementById('next-page');
const rotateBtn = document.getElementById('rotate-page');
const fitWidthBtn = document.getElementById('fit-width');
const fitPageBtn = document.getElementById('fit-page');
const toggleSidebarBtn = document.getElementById('toggle-sidebar');
const toggleSearchBtn = document.getElementById('toggle-search');
const sidebar = document.getElementById('sidebar');
const searchBar = document.getElementById('search-bar');
const searchInput = document.getElementById('search-input');
const searchNextBtn = document.getElementById('search-next');
const searchPrevBtn = document.getElementById('search-prev');
const closeSearchBtn = document.getElementById('close-search');
const searchCountSpan = document.getElementById('search-results-count');
const downloadBtn = document.getElementById('download-pdf');
const printBtn = document.getElementById('print-pdf');
const loadingIndicator = document.getElementById('loading');
const fileNameDisplay = document.getElementById('file-name');

let pdfDoc = null;
let pageNum = 1;
let pageRendering = false;
let pageNumPending = null;
let scale = 1.0;
let rotation = 0;
const ctx = canvas.getContext('2d');

// Search State
let searchResults = [];
let currentSearchIndex = -1;

async function renderPage(num) {
    if (pageRendering) {
        pageNumPending = num;
        return;
    }
    pageRendering = true;

    try {
        const page = await pdfDoc.getPage(num);
        const viewport = page.getViewport({ scale, rotation });

        // Update UI
        pageNumInput.value = num;
        zoomPercentSpan.textContent = `${Math.round(scale * 100)}%`;

        // Resize canvas
        canvas.height = viewport.height;
        canvas.width = viewport.width;
        wrapper.style.width = `${viewport.width}px`;
        wrapper.style.height = `${viewport.height}px`;

        // Render Canvas
        const renderContext = {
            canvasContext: ctx,
            viewport: viewport
        };
        await page.render(renderContext).promise;

        // Render Text Layer
        textLayerDiv.innerHTML = '';
        const textContent = await page.getTextContent();
        pdfjsLib.renderTextLayer({
            textContent: textContent,
            container: textLayerDiv,
            viewport: viewport,
            textDivs: []
        });

        // Highlight thumbnails
        document.querySelectorAll('.thumbnail-item').forEach((item, idx) => {
            item.classList.toggle('active', idx + 1 === num);
        });

        pageRendering = false;
        if (pageNumPending !== null) {
            const nextNum = pageNumPending;
            pageNumPending = null;
            renderPage(nextNum);
        }
    } catch (e) {
        console.error('Render error:', e);
        pageRendering = false;
    }
}

async function generateThumbnails() {
    sidebar.innerHTML = '';
    for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const viewport = page.getViewport({ scale: 0.2 }); // Small scale for thumbnails

        const thumbItem = document.createElement('div');
        thumbItem.className = 'thumbnail-item';
        thumbItem.onclick = () => {
            pageNum = i;
            renderPage(pageNum);
        };

        const thumbCanvas = document.createElement('canvas');
        thumbCanvas.height = viewport.height;
        thumbCanvas.width = viewport.width;

        const thumbCtx = thumbCanvas.getContext('2d');
        await page.render({ canvasContext: thumbCtx, viewport: viewport }).promise;

        thumbItem.appendChild(thumbCanvas);
        const label = document.createElement('div');
        label.className = 'thumbnail-label';
        label.textContent = `Page ${i}`;
        thumbItem.appendChild(label);

        sidebar.appendChild(thumbItem);
    }
}

// Logic functions
function onPrevPage() {
    if (pageNum <= 1) return;
    pageNum--;
    renderPage(pageNum);
}

function onNextPage() {
    if (pageNum >= pdfDoc.numPages) return;
    pageNum++;
    renderPage(pageNum);
}

function onZoomIn() {
    scale = Math.min(scale + 0.2, 5.0);
    renderPage(pageNum);
}

function onZoomOut() {
    scale = Math.max(scale - 0.2, 0.2);
    renderPage(pageNum);
}

function onRotate() {
    rotation = (rotation + 90) % 360;
    renderPage(pageNum);
}

function fitToWidth() {
    const containerWidth = document.getElementById('viewer-container').clientWidth - 40;
    pdfDoc.getPage(pageNum).then(page => {
        const viewport = page.getViewport({ scale: 1.0, rotation });
        scale = containerWidth / viewport.width;
        renderPage(pageNum);
    });
}

function fitToPage() {
    const containerHeight = document.getElementById('viewer-container').clientHeight - 40;
    pdfDoc.getPage(pageNum).then(page => {
        const viewport = page.getViewport({ scale: 1.0, rotation });
        scale = containerHeight / viewport.height;
        renderPage(pageNum);
    });
}

// Search Logic
async function performSearch() {
    const query = searchInput.value.trim();
    if (!query) {
        searchResults = [];
        searchCountSpan.textContent = '0/0';
        return;
    }

    // Very basic search that checks current page. 
    // For a real PDF viewer, you'd iterate through all pages.
    // Let's implement full-doc search.
    searchResults = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
        const page = await pdfDoc.getPage(i);
        const textContent = await page.getTextContent();
        const text = textContent.items.map(item => item.str).join(' ');
        if (text.toLowerCase().includes(query.toLowerCase())) {
            searchResults.push(i);
        }
    }

    if (searchResults.length > 0) {
        currentSearchIndex = 0;
        pageNum = searchResults[0];
        renderPage(pageNum);
        searchCountSpan.textContent = `1/${searchResults.length}`;
    } else {
        searchCountSpan.textContent = '0/0';
    }
}

// Event Listeners
prevPageBtn.addEventListener('click', onPrevPage);
nextPageBtn.addEventListener('click', onNextPage);
zoomInBtn.addEventListener('click', onZoomIn);
zoomOutBtn.addEventListener('click', onZoomOut);
rotateBtn.addEventListener('click', onRotate);
fitWidthBtn.addEventListener('click', fitToWidth);
fitPageBtn.addEventListener('click', fitToPage);

toggleSidebarBtn.addEventListener('click', () => {
    sidebar.classList.toggle('visible');
    toggleSidebarBtn.classList.toggle('active');
});

toggleSearchBtn.addEventListener('click', () => {
    searchBar.classList.toggle('visible');
    if (searchBar.classList.contains('visible')) searchInput.focus();
});

closeSearchBtn.addEventListener('click', () => searchBar.classList.remove('visible'));

pageNumInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        const val = parseInt(pageNumInput.value);
        if (val >= 1 && val <= pdfDoc.numPages) {
            pageNum = val;
            renderPage(pageNum);
        }
    }
});

downloadBtn.addEventListener('click', () => {
    if (fileUrl) {
        const link = document.createElement('a');
        link.href = fileUrl;
        link.download = decodeURIComponent(fileUrl.split(/[/\\]/).pop());
        link.click();
    }
});

printBtn.addEventListener('click', () => window.print());

searchInput.addEventListener('input', performSearch);
searchNextBtn.addEventListener('click', () => {
    if (searchResults.length === 0) return;
    currentSearchIndex = (currentSearchIndex + 1) % searchResults.length;
    pageNum = searchResults[currentSearchIndex];
    renderPage(pageNum);
    searchCountSpan.textContent = `${currentSearchIndex + 1}/${searchResults.length}`;
});

searchPrevBtn.addEventListener('click', () => {
    if (searchResults.length === 0) return;
    currentSearchIndex = (currentSearchIndex - 1 + searchResults.length) % searchResults.length;
    pageNum = searchResults[currentSearchIndex];
    renderPage(pageNum);
    searchCountSpan.textContent = `${currentSearchIndex + 1}/${searchResults.length}`;
});

// Shortcut: Ctrl+F for search
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'f') {
        e.preventDefault();
        searchBar.classList.add('visible');
        searchInput.focus();
    }
});

// Ask AI Feature
document.getElementById('ask-ai-pdf')?.addEventListener('click', async () => {
    const btn = document.getElementById('ask-ai-pdf');
    if (btn.classList.contains('loading')) return;

    // Show Modal
    const modal = document.getElementById('page-limit-modal');
    const totalPagesSpan = document.getElementById('modal-total-pages');
    const pageInput = document.getElementById('modal-page-input');
    const cancelBtn = document.getElementById('modal-cancel');
    const confirmBtn = document.getElementById('modal-confirm');

    totalPagesSpan.textContent = pdfDoc.numPages;
    pageInput.max = pdfDoc.numPages;
    pageInput.value = Math.min(pdfDoc.numPages, 5);

    modal.style.display = 'flex';

    // Wait for user input
    const getUserLimit = () => {
        return new Promise((resolve) => {
            const onConfirm = () => {
                cleanup();
                resolve(parseInt(pageInput.value));
            };
            const onCancel = () => {
                cleanup();
                resolve(null);
            };
            const cleanup = () => {
                confirmBtn.removeEventListener('click', onConfirm);
                cancelBtn.removeEventListener('click', onCancel);
                modal.style.display = 'none';
            };
            confirmBtn.addEventListener('click', onConfirm);
            cancelBtn.addEventListener('click', onCancel);
        });
    };

    const userLimit = await getUserLimit();
    if (userLimit === null || isNaN(userLimit) || userLimit < 1) return;

    let maxPages = Math.min(userLimit, pdfDoc.numPages);

    btn.classList.add('loading');
    btn.innerHTML = '<div class="spinner" style="width:14px;height:14px;margin:0;border-width:2px;"></div>';

    // Status toaster
    const showStatus = (msg) => {
        let status = document.getElementById('ocr-status');
        if (!status) {
            status = document.createElement('div');
            status.id = 'ocr-status';
            status.style.position = 'fixed';
            status.style.bottom = '80px';
            status.style.left = '50%';
            status.style.transform = 'translateX(-50%)';
            status.style.background = 'rgba(0,0,0,0.8)';
            status.style.color = 'white';
            status.style.padding = '8px 16px';
            status.style.borderRadius = '20px';
            status.style.fontSize = '12px';
            status.style.zIndex = '1000';
            document.body.appendChild(status);
        }
        status.textContent = msg;
        status.style.display = 'block';
    };

    const hideStatus = () => {
        const s = document.getElementById('ocr-status');
        if (s) s.style.display = 'none';
    };

    try {
        let fullText = '';
        const totalPages = pdfDoc.numPages;
        // User-defined maxPages is used here

        for (let i = 1; i <= maxPages; i++) {
            showStatus(`Analyzing Page ${i}/${maxPages}...`);

            const page = await pdfDoc.getPage(i);
            const textContent = await page.getTextContent();
            let pageText = textContent.items.map(item => item.str).join(' ');

            // HEURISTIC: If text is missing or extremely sparse, try OCR
            if (pageText.trim().length < 50) {
                if (window.Tesseract) {
                    showStatus(`Reading Handwriting on Page ${i}...`);

                    // Render to canvas for OCR
                    const viewport = page.getViewport({ scale: 2.0 }); // High res for better OCR
                    const tempCanvas = document.createElement('canvas');
                    tempCanvas.width = viewport.width;
                    tempCanvas.height = viewport.height;
                    const tempCtx = tempCanvas.getContext('2d');

                    await page.render({ canvasContext: tempCtx, viewport }).promise;

                    try {
                        const { data: { text } } = await Tesseract.recognize(tempCanvas, 'eng', {
                            logger: m => {
                                if (m.status === 'recognizing text') {
                                    showStatus(`OCR Page ${i}: ${Math.round(m.progress * 100)}%`);
                                }
                            }
                        });
                        pageText += `\n[OCR EXTRACT]: ${text}`;
                    } catch (ocrErr) {
                        console.warn(`OCR failed for page ${i}`, ocrErr);
                    }
                }
            }

            fullText += `[Page ${i}] ${pageText}\n\n`;
        }

        if (totalPages > maxPages) {
            fullText += `\n[...Truncated. Total pages: ${totalPages}...]`;
        }

        hideStatus();

        if (window.potato && window.potato.analyzePdf) {
            window.potato.analyzePdf({
                text: fullText,
                filename: fileNameDisplay.textContent || 'Document.pdf'
            });
            // Show brief success state
            btn.innerHTML = '<i data-lucide="check"></i>';
            if (window.lucide) lucide.createIcons();
            setTimeout(() => {
                btn.classList.remove('loading');
                btn.innerHTML = '<i data-lucide="sparkles"></i>';
                if (window.lucide) lucide.createIcons();
            }, 2000);
        } else {
            alert('Tess AI bridge not available.');
            btn.classList.remove('loading');
            btn.innerHTML = '<i data-lucide="sparkles"></i>';
            if (window.lucide) lucide.createIcons();
        }

    } catch (e) {
        console.error('PDF Text Extraction Failed:', e);
        hideStatus();
        alert('Failed to extract text for AI analysis.');
        btn.classList.remove('loading');
        btn.innerHTML = '<i data-lucide="alert-circle"></i>';
        if (window.lucide) lucide.createIcons();
    }
});

// Load PDF
if (fileUrl) {
    loadingIndicator.style.display = 'flex';
    fileNameDisplay.textContent = decodeURIComponent(fileUrl.split(/[/\\]/).pop());

    pdfjsLib.getDocument(fileUrl).promise.then(async (doc) => {
        pdfDoc = doc;
        pageCountSpan.textContent = pdfDoc.numPages;
        loadingIndicator.style.display = 'none';

        await renderPage(pageNum);
        generateThumbnails(); // Background task
    }).catch(err => {
        console.error(err);
        loadingIndicator.innerHTML = `<div style="color:red">Error: ${err.message}</div>`;
    });
} else {
    loadingIndicator.innerHTML = '<div style="opacity:0.5">Drag & Drop a PDF here.</div>';
}

// DnD Support
document.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type === 'application/pdf') {
        const reader = new FileReader();
        reader.onload = function () {
            const data = new Uint8Array(this.result);
            pdfjsLib.getDocument(data).promise.then(async (doc) => {
                pdfDoc = doc;
                pageCountSpan.textContent = pdfDoc.numPages;
                fileNameDisplay.textContent = file.name;
                pageNum = 1;
                await renderPage(pageNum);
                generateThumbnails();
            });
        };
        reader.readAsArrayBuffer(file);
    }
});
document.addEventListener('dragover', e => e.preventDefault());

// ============================================
// ANNOTATION SYSTEM
// ============================================
const annotCanvas = document.getElementById('annotation-canvas');
const annotCtx = annotCanvas.getContext('2d');

// Annotation toolbar elements
const annotSelectBtn = document.getElementById('annot-select');
const annotHighlightBtn = document.getElementById('annot-highlight');
const annotDrawBtn = document.getElementById('annot-draw');
const annotTextBtn = document.getElementById('annot-text');
const annotEraserBtn = document.getElementById('annot-eraser');
const annotColorInput = document.getElementById('annot-color');
const annotSizeInput = document.getElementById('annot-size');
const annotUndoBtn = document.getElementById('annot-undo');
const annotClearBtn = document.getElementById('annot-clear');
const annotSaveBtn = document.getElementById('annot-save');

let annotationMode = 'select'; // 'select', 'highlight', 'draw', 'text', 'eraser'
let isDrawing = false;
let lastX = 0;
let lastY = 0;
let annotationHistory = []; // For undo
let currentStroke = [];

// Annotations stored per page
let annotations = {};

function resizeAnnotCanvas() {
    annotCanvas.width = canvas.width;
    annotCanvas.height = canvas.height;
    redrawAnnotations();
}

function setAnnotationMode(mode) {
    annotationMode = mode;
    [annotSelectBtn, annotHighlightBtn, annotDrawBtn, annotTextBtn, annotEraserBtn].forEach(btn => {
        btn.classList.remove('active');
    });

    if (mode === 'select') annotSelectBtn.classList.add('active');
    if (mode === 'highlight') annotHighlightBtn.classList.add('active');
    if (mode === 'draw') annotDrawBtn.classList.add('active');
    if (mode === 'text') annotTextBtn.classList.add('active');
    if (mode === 'eraser') annotEraserBtn.classList.add('active');

    annotCanvas.style.pointerEvents = mode === 'select' ? 'none' : 'auto';
    annotCanvas.style.cursor = mode === 'eraser' ? 'cell' : (mode === 'select' ? 'default' : 'crosshair');
}

// Tool button listeners
annotSelectBtn?.addEventListener('click', () => setAnnotationMode('select'));
annotHighlightBtn?.addEventListener('click', () => setAnnotationMode('highlight'));
annotDrawBtn?.addEventListener('click', () => setAnnotationMode('draw'));
annotTextBtn?.addEventListener('click', () => setAnnotationMode('text'));
annotEraserBtn?.addEventListener('click', () => setAnnotationMode('eraser'));

// Drawing logic
annotCanvas?.addEventListener('mousedown', (e) => {
    if (annotationMode === 'select') return;

    const rect = annotCanvas.getBoundingClientRect();
    lastX = e.clientX - rect.left;
    lastY = e.clientY - rect.top;

    if (annotationMode === 'text') {
        const text = prompt('Enter note text:');
        if (text) {
            const note = {
                type: 'text',
                x: lastX,
                y: lastY,
                text: text,
                color: annotColorInput.value,
                page: pageNum
            };
            if (!annotations[pageNum]) annotations[pageNum] = [];
            annotations[pageNum].push(note);
            annotationHistory.push({ page: pageNum, index: annotations[pageNum].length - 1 });
            redrawAnnotations();
        }
        return;
    }

    isDrawing = true;
    currentStroke = [{
        x: lastX,
        y: lastY,
        color: annotColorInput.value,
        size: parseInt(annotSizeInput.value),
        mode: annotationMode
    }];
});

annotCanvas?.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;

    const rect = annotCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    annotCtx.beginPath();
    annotCtx.moveTo(lastX, lastY);
    annotCtx.lineTo(x, y);

    if (annotationMode === 'eraser') {
        annotCtx.globalCompositeOperation = 'destination-out';
        annotCtx.strokeStyle = 'rgba(0,0,0,1)';
        annotCtx.lineWidth = parseInt(annotSizeInput.value) * 3;
    } else if (annotationMode === 'highlight') {
        annotCtx.globalCompositeOperation = 'multiply';
        annotCtx.strokeStyle = annotColorInput.value + '80'; // Semi-transparent
        annotCtx.lineWidth = parseInt(annotSizeInput.value) * 4;
    } else {
        annotCtx.globalCompositeOperation = 'source-over';
        annotCtx.strokeStyle = annotColorInput.value;
        annotCtx.lineWidth = parseInt(annotSizeInput.value);
    }

    annotCtx.lineCap = 'round';
    annotCtx.stroke();

    currentStroke.push({ x, y });
    lastX = x;
    lastY = y;
});

annotCanvas?.addEventListener('mouseup', () => {
    if (!isDrawing) return;
    isDrawing = false;
    annotCtx.globalCompositeOperation = 'source-over';

    if (currentStroke.length > 1 && annotationMode !== 'eraser') {
        if (!annotations[pageNum]) annotations[pageNum] = [];
        annotations[pageNum].push({
            type: annotationMode,
            points: currentStroke,
            color: annotColorInput.value,
            size: parseInt(annotSizeInput.value)
        });
        annotationHistory.push({ page: pageNum, index: annotations[pageNum].length - 1 });
    }
    currentStroke = [];
});

annotCanvas?.addEventListener('mouseleave', () => {
    if (isDrawing) {
        isDrawing = false;
        annotCtx.globalCompositeOperation = 'source-over';
    }
});

function redrawAnnotations() {
    annotCtx.clearRect(0, 0, annotCanvas.width, annotCanvas.height);
    const pageAnnots = annotations[pageNum] || [];

    pageAnnots.forEach(annot => {
        if (annot.type === 'text') {
            annotCtx.fillStyle = annot.color;
            annotCtx.font = '14px Outfit, sans-serif';
            annotCtx.fillRect(annot.x - 2, annot.y - 16, annotCtx.measureText(annot.text).width + 8, 22);
            annotCtx.fillStyle = '#000';
            annotCtx.fillText(annot.text, annot.x + 2, annot.y);
        } else if (annot.points && annot.points.length > 1) {
            annotCtx.beginPath();
            annotCtx.moveTo(annot.points[0].x, annot.points[0].y);
            for (let i = 1; i < annot.points.length; i++) {
                annotCtx.lineTo(annot.points[i].x, annot.points[i].y);
            }
            if (annot.type === 'highlight') {
                annotCtx.globalCompositeOperation = 'multiply';
                annotCtx.strokeStyle = annot.color + '80';
                annotCtx.lineWidth = annot.size * 4;
            } else {
                annotCtx.globalCompositeOperation = 'source-over';
                annotCtx.strokeStyle = annot.color;
                annotCtx.lineWidth = annot.size;
            }
            annotCtx.lineCap = 'round';
            annotCtx.stroke();
            annotCtx.globalCompositeOperation = 'source-over';
        }
    });
}

// Undo
annotUndoBtn?.addEventListener('click', () => {
    if (annotationHistory.length === 0) return;
    const last = annotationHistory.pop();
    if (annotations[last.page]) {
        annotations[last.page].splice(last.index, 1);
    }
    redrawAnnotations();
});

// Clear all on current page
annotClearBtn?.addEventListener('click', () => {
    if (confirm('Clear all annotations on this page?')) {
        annotations[pageNum] = [];
        annotationHistory = annotationHistory.filter(h => h.page !== pageNum);
        redrawAnnotations();
    }
});

// Save annotations to localStorage
annotSaveBtn?.addEventListener('click', () => {
    const key = `pdf-annotations-${fileUrl || 'untitled'}`;
    localStorage.setItem(key, JSON.stringify(annotations));
    alert('Annotations saved!');
});

// Load annotations on page change
const originalRenderPage = renderPage;
renderPage = async function (num) {
    await originalRenderPage(num);
    resizeAnnotCanvas();
};

// Initial setup
setAnnotationMode('select');

// Load saved annotations
if (fileUrl) {
    const key = `pdf-annotations-${fileUrl}`;
    const saved = localStorage.getItem(key);
    if (saved) {
        try {
            annotations = JSON.parse(saved);
            console.log('Loaded saved annotations.');
        } catch (e) { }
    }
}
