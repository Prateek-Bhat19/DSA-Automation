function setStatus(message, state = '') {
    document.getElementById('statusText').textContent = message;
    document.getElementById('statusDot').className = 'status-dot ' + state;
}

document.addEventListener('DOMContentLoaded', async () => {
    const folderSelect = document.getElementById('folderSelect');
    try {
        const response = await fetch('http://localhost:3000/folders');
        const data = await response.json();
        if (response.ok && data.folders) {
            folderSelect.innerHTML = '<option value="" disabled selected>Choose folder...</option>';
            data.folders.forEach(folderName => {
                const option = document.createElement('option');
                option.value = folderName;
                option.textContent = folderName;
                folderSelect.appendChild(option);
            });
        } else {
            folderSelect.innerHTML = '<option value="">Error loading folders</option>';
            setStatus('error loading folders', 'error');
        }
    } catch (error) {
        folderSelect.innerHTML = '<option value="">Is local server running?</option>';
        setStatus('server not found', 'error');
    }
});

document.getElementById('saveBtn').addEventListener('click', async () => {
    const folderDropdown = document.getElementById('folderSelect');
    const aiCheckbox = document.getElementById('aiToggle');

    const selectedFolder = folderDropdown ? folderDropdown.value : "";
    const isAiEnabled = aiCheckbox ? aiCheckbox.checked : false;

    if (!selectedFolder || selectedFolder === "") {
        setStatus('select a folder first', 'error');
        return;
    }

    setStatus('hunting for code...', 'active');

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.url) return;

    const isLeetCode = tab.url.includes("leetcode.com");
    const isGFG = tab.url.includes("geeksforgeeks.org");
    const platform = isLeetCode ? "LC" : (isGFG ? "GFG" : "UNKNOWN");

    if (platform === "UNKNOWN") {
        setStatus('not a LeetCode or GFG page', 'error');
        return;
    }

    chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        world: 'MAIN',
        func: scrapeProblemData,
        args: [isLeetCode]
    }, async (injectionResults) => {
        if (!injectionResults) {
            setStatus('failed to inject scraper', 'error');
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

        if (!finalCode) {
            setStatus('click inside editor and retry', 'error');
            return;
        }

        setStatus(isAiEnabled ? 'sending with AI...' : 'saving...', 'active');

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
                setStatus(data.message, 'active');
            } else {
                setStatus(data.error, 'error');
            }
        } catch (error) {
            setStatus('error connecting to server', 'error');
        }
    });
});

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
        if (window.monaco && window.monaco.editor) {
            const models = window.monaco.editor.getModels();
            if (models.length > 0) {
                code = models[0].getValue();
            }
        }

        if (!code && window.ace && window.ace.edit) {
            const aceElements = document.querySelectorAll('.ace_editor');
            if (aceElements.length > 0) {
                code = window.ace.edit(aceElements[0]).getValue();
            }
        }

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