document.addEventListener('DOMContentLoaded', async () => {
    const folderSelect = document.getElementById('folderSelect');
    try {
        const response = await fetch('http://localhost:3000/folders');
        const data = await response.json();
        if (response.ok && data.folders) {
            folderSelect.innerHTML = '';
            data.folders.forEach(folder => {
                const option = document.createElement('option');
                option.value = folder;
                option.textContent = folder;
                folderSelect.appendChild(option);
            });
        } else {
            folderSelect.innerHTML = '<option value="">Error loading folders</option>';
        }
    } catch (error) {
        folderSelect.innerHTML = '<option value="">Is local server running?</option>';
    }
});

document.getElementById('saveBtn').addEventListener('click', async () => {
    const folder = document.getElementById('folderSelect').value;
    const statusDiv = document.getElementById('status');

    // Add this check!
    if (!folder) {
        statusDiv.innerText = "Please select a folder first!";
        statusDiv.style.color = "red";
        return;
    }
    

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const isLeetCode = tab.url.includes("leetcode.com");
    const isGFG = tab.url.includes("geeksforgeeks.org");
    const platform = isLeetCode ? "LC" : (isGFG ? "GFG" : "UNKNOWN");

    if (platform === "UNKNOWN") {
        statusDiv.innerText = "Error: Not a LeetCode or GFG problem page.";
        statusDiv.style.color = "red";
        return;
    }

    // CRITICAL FIX: allFrames: true allows us to penetrate GFG's hidden iframes
    chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        world: 'MAIN', 
        func: scrapeProblemData,
        args: [isLeetCode]
    }, async (injectionResults) => {
        if (!injectionResults) {
            statusDiv.innerText = "Failed to inject scraper.";
            statusDiv.style.color = "red";
            return;
        }

        let finalTitle = "Unknown Problem";
        let finalCode = "";

        // Because we scanned all frames, we get an array of results back.
        // We need to loop through them and find the one that actually successfully grabbed the code.
        for (const frame of injectionResults) {
            if (frame.result) {
                if (frame.result.title && frame.result.title !== "Unknown Problem") {
                    finalTitle = frame.result.title;
                }
                if (frame.result.code) {
                    finalCode = frame.result.code;
                }
            }
        }

        if (!finalCode) {
            statusDiv.innerText = "Could not find code. Make sure editor is visible.";
            statusDiv.style.color = "red";
            return;
        }

        statusDiv.innerText = generateAI ? "Sending to server (with AI)..." : "Saving locally...";

        try {
            const response = await fetch('http://localhost:3000/save-problem', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    targetFolder: folder, 
                    problemTitle: finalTitle, 
                    code: finalCode, 
                    generateAI: generateAI, 
                    platform: platform 
                })
            });

            const data = await response.json();
            
            if (response.ok) {
                statusDiv.innerText = `Success! Saved to ${data.folder}`;
                statusDiv.style.color = "green";
            } else {
                statusDiv.innerText = `Error: ${data.error}`;
                statusDiv.style.color = "red";
            }
        } catch (error) {
            statusDiv.innerText = "Error connecting to local server.";
            statusDiv.style.color = "red";
        }
    });
});

// The Ultimate Scraper Function (Runs inside every frame on the page)
function scrapeProblemData(isLeetCode) {
    let title = "Unknown Problem";
    
    // 1. Extract Title
    if (isLeetCode) {
        let titleElement = document.querySelector('.text-title-large a') || document.querySelector('.text-title-large');
        if (titleElement) title = titleElement.innerText;
    } else {
        // GFG Title Extractors (highly variable, so we check multiple classes)
        let titleElement = document.querySelector('.problems_header_content__title h3') || 
                           document.querySelector('div[class*="problems_header"] h3') || 
                           document.querySelector('h3');
        if (titleElement) title = titleElement.innerText;
    }

    let code = "";
    try {
        // Method 1: Global Monaco Instance (Usually works on modern GFG)
        if (!code && window.monaco && window.monaco.editor) {
            const models = window.monaco.editor.getModels();
            if (models.length > 0) code = models[0].getValue();
        }

        // Method 2: Global Ace Editor Instance (Works on older GFG pages)
        if (!code && window.ace && window.ace.edit) {
            const aceNode = document.querySelector('.ace_editor');
            if (aceNode) {
                code = window.ace.edit(aceNode).getValue();
            }
        }

        // Method 3: React Fiber Memory (Works best on LeetCode)
        const editorNode = document.querySelector('.monaco-editor');
        if (!code && editorNode) {
            const reactKey = Object.keys(editorNode).find(key => key.startsWith('__reactFiber$'));
            if (reactKey) {
                let fiberNode = editorNode[reactKey];
                while (fiberNode) {
                    if (fiberNode.memoizedProps && typeof fiberNode.memoizedProps.value === 'string') {
                        code = fiberNode.memoizedProps.value;
                        break;
                    }
                    fiberNode = fiberNode.return;
                }
            }
        }

        // Method 4: DOM view-lines Backup (If memory tricks fail)
        if (!code) {
            const lines = Array.from(document.querySelectorAll('.view-line'));
            if (lines.length > 0) {
                lines.sort((a, b) => (parseInt(a.style.top)||0) - (parseInt(b.style.top)||0));
                code = lines.map(line => line.innerText).join('\n').replace(/\u00A0/g, " ");
            }
        }

        // Method 5: CodeMirror Backup
        if (!code) {
            const cm = document.querySelector('.CodeMirror');
            if (cm && cm.CodeMirror) code = cm.CodeMirror.getValue();
        }
    } catch (err) {
        console.error("Extraction error:", err);
    }

    // Clean up GFG titles (sometimes they include "Problem" at the end or extra spaces)
    if (title !== "Unknown Problem") {
        title = title.replace(/\n/g, '').trim();
    }

    return { title, code };
}