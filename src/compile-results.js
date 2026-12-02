// TESS PDF Compiler (Injected Script)
console.log('🥔 TESS Compiler: Analyzing results...');

// No require needed, we use the bridge
function scrapeResults() {
    try {
        const results = Array.from(document.querySelectorAll('.g, .MjjYud'));
        const scrapedData = [];

        let count = 0;
        for (const res of results) {
            if (count >= 15) break;


            const titleEl = res.querySelector('h3');
            const linkEl = res.querySelector('a');
            const snippetEl = res.querySelector('.VwiC3b, .IsZvec');

            if (titleEl && linkEl) {
                scrapedData.push({
                    title: titleEl.innerText,
                    link: linkEl.href,
                    snippet: snippetEl ? snippetEl.innerText : ''
                });
                count++;
            }
        }

        // Send data to Main Process for Analysis
        console.log('TESS: Scraped', scrapedData.length, 'results');

        if (window.potato && window.potato.sendPdfData) {
            // Register listener for the analysis return
            window.potato.onAnalysisComplete((report) => {
                console.log('TESS: Received Analysis. Generating PDF...');
                generatePdf(report, scrapedData);
            });

            window.potato.sendPdfData({
                topic: document.title.replace(' - Google Search', ''),
                results: scrapedData
            });
        } else {
            console.error('TESS: Potato Bridge not found!');
        }

    } catch (e) {
        console.error('TESS Scraper Error:', e);
    }
}

function loadScript(url) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}

async function generatePdf(aiReport, results) {
    try {
        // RESILIENCE: Ensure jsPDF is loaded
        if (!window.jspdf && !window.jsPDF) {
            console.warn('TESS: Local jsPDF missing, falling back to CDN...');
            await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
        }

        const lib = window.jspdf || window.jsPDF;
        if (!lib) throw new Error('Could not load PDF Library.');

        const { jsPDF } = lib;
        const doc = new jsPDF();
        let y = 20;

        // Title
        doc.setFontSize(22);
        doc.setTextColor(231, 76, 60);
        doc.text('TESS Research Report', 20, y);
        y += 10;

        doc.setFontSize(14);
        doc.setTextColor(0, 0, 0);
        doc.text(`Topic: ${document.title.replace(' - Google Search', '')} `, 20, y);
        y += 15;

        // Analysis Body
        doc.setFontSize(11);
        doc.setTextColor(50, 50, 50);

        const splitReport = doc.splitTextToSize(aiReport, 170);

        for (const line of splitReport) {
            if (y > 280) { doc.addPage(); y = 20; }
            doc.text(line, 20, y);
            y += 6;
        }

        y += 10;
        if (y > 270) { doc.addPage(); y = 20; }

        // References
        doc.setFontSize(14);
        doc.setTextColor(0, 0, 0);
        doc.text('References', 20, y);
        y += 10;

        results.forEach((res, i) => {
            if (y > 270) { doc.addPage(); y = 20; }
            doc.setFontSize(10);
            doc.setTextColor(0, 0, 255);
            doc.textWithLink(`[${i + 1}] ${res.title.substring(0, 80)}...`, 20, y, { url: res.link });
            y += 7;
        });

        // Send binary to Main for saving
        const pdfData = doc.output('arraybuffer');
        window.potato.savePdf(pdfData, `TESS_Research_${Date.now()}.pdf`);
        alert('TESS: Research Report Downloaded!');

    } catch (e) {
        console.error('TESS Generation Error:', e);
        alert('Failed to generate PDF: ' + e.message);
    }
}

scrapeResults();
