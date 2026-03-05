document.addEventListener('DOMContentLoaded', async () => {
    const folderSelect = document.getElementById('folderSelect');
    try {
        const response = await fetch('http://localhost:3000/folders');
        const data = await response.json();
        if (response.ok && data.folders) {
            folderSelect.innerHTML = '<option value="" disabled selected>Select folder..</option>';
            data.folders.forEach(folderName => {
                const option = document.createElement('option');
                option.value = folderName;
                option.textContent = folderName;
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
    // 1. Securely lock down UI variables immediately
    const statusDiv = document.getElementById('status');
    const folderDropdown = document.getElementById('folderSelect');
    const aiCheckbox = document.getElementById('aiToggle');

    const selectedFolder = folderDropdown ? folderDropdown.value : "";
    const isAiEnabled = aiCheckbox ? aiCheckbox.checked : false;

    if (!selectedFolder || selectedFolder === "") {
        statusDiv.innerText = "Please select a folder first!";
        statusDiv.style.color = "red";
        return;
    }

    statusDiv.innerText = "Hunting for code...";
    statusDiv.style.color = "black";

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;

    const isLeetCode = tab.url.includes("leetcode.com");
    const isGFG = tab.url.includes("geeksforgeeks.org");
    const platform = isLeetCode ? "LC" : (isGFG ? "GFG" : "UNKNOWN");

    if (platform === "UNKNOWN") {
        statusDiv.innerText = "Error: Not a LeetCode or GFG page.";
        statusDiv.style.color = "red";
        return;
    }

    // 2. Inject Scraper (world: 'MAIN' is critical to bypass GFG security)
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

        // The line 81 Guardrail - This only triggers if the bypass fails!
        if (!finalCode) {
            statusDiv.innerText = "Could not find code. Click inside the editor once and try again.";
            statusDiv.style.color = "red";
            return;
        }

        statusDiv.innerText = isAiEnabled ? "Sending to server (with AI)..." : "Saving locally...";

        try {
            const response = await fetch('http://localhost:3000/save-problem', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    targetFolder: selectedFolder, 
                    problemTitle: finalTitle, 
                    code: finalCode, 
                    generateAI: isAiEnabled, 
                    platform: platform 
                })
            });

            const data = await response.json();
            
            if (response.ok) {
                statusDiv.innerText = data.message; 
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

// 3. The Ultimate Bypass Scraper
function scrapeProblemData(isLeetCode) {
    let title = "Unknown Problem";
    try {
        if (isLeetCode) {
            let t = document.querySelector('.text-title-large a') || document.querySelector('.text-title-large');
            if (t) title = t.innerText;
        } else {
            let t = document.querySelector('div[class*="problems_header"] h3') || document.querySelector('h3');
            if (t) title = t.innerText;
        }
    } catch(e) {}

    let code = "";
    try {
        // Method 1: Ask the Monaco Engine directly (Perfect for modern GFG & LC)
        if (window.monaco && window.monaco.editor) {
            const models = window.monaco.editor.getModels();
            if (models.length > 0) {
                code = models[0].getValue();
            }
        }
        
        // Method 2: Ask the Ace Engine directly (For older GFG problems)
        if (!code && window.ace && window.ace.edit) {
            const aceElements = document.querySelectorAll('.ace_editor');
            if (aceElements.length > 0) {
                code = window.ace.edit(aceElements[0]).getValue();
            }
        }

        // Method 3: React Fiber Memory bypass
        if (!code) {
            const editors = document.querySelectorAll('.monaco-editor');
            for (const editor of editors) {
                const reactKey = Object.keys(editor).find(key => key.startsWith('__reactFiber$'));
                if (reactKey) {
                    let fiberNode = editor[reactKey];
                    while (fiberNode) {
                        if (fiberNode.memoizedProps && typeof fiberNode.memoizedProps.value === 'string') {
                            code = fiberNode.memoizedProps.value;
                            break;
                        }
                        fiberNode = fiberNode.return;
                    }
                }
                if (code) break;
            }
        }

        // Method 4: Desperation DOM Scraping
        if (!code) {
            const lines = Array.from(document.querySelectorAll('.view-line, .ace_line'));
            if (lines.length > 0) {
                lines.sort((a, b) => (parseInt(a.style.top)||0) - (parseInt(b.style.top)||0));
                code = lines.map(line => line.innerText || line.textContent).join('\n').replace(/\u00A0/g, " ");
            }
        }
    } catch (err) {
        console.error("Extraction error:", err);
    }

    return { title: title.trim(), code: code.trim() };
}