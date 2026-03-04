require("dotenv").config();
const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const { mdToPdf } = require("md-to-pdf");

const app = express();
app.use(cors());
app.use(express.json());

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Your base LeetCode repository path
const BASE_REPO_PATH = "D:\\leetcode";

// ROUTE: Get all topic folders dynamically
app.get("/folders", (req, res) => {
  try {
    if (!fs.existsSync(BASE_REPO_PATH)) {
      return res.status(400).json({ error: "Base directory not found" });
    }

    // Read all items in D:\leetcode
    const items = fs.readdirSync(BASE_REPO_PATH, { withFileTypes: true });

    // Filter out files, keep only directories
    const folders = items
      .filter((item) => item.isDirectory())
      .map((item) => item.name);

    res.status(200).json({ folders });
  } catch (error) {
    console.error("Error fetching folders:", error);
    res.status(500).json({ error: error.message });
  }
});

app.post("/save-problem", async (req, res) => {
  // NOTE: We extract 'platform' and 'generateAI' here from the frontend
  const { targetFolder, problemTitle, code, generateAI, platform } = req.body;

  try {
    const targetPath = path.join(BASE_REPO_PATH, targetFolder);

    if (!fs.existsSync(targetPath)) {
      return res.status(400).json({ error: `Directory not found: ${targetPath}` });
    }

    // 1. Auto-Increment Logic
    const items = fs.readdirSync(targetPath, { withFileTypes: true });
    let maxIndex = 0;
    for (const item of items) {
      if (item.isDirectory()) {
        const match = item.name.match(/^(\d+)_/);
        if (match) {
          const index = parseInt(match[1], 10);
          if (index > maxIndex) maxIndex = index;
        }
      }
    }

    const nextIndex = String(maxIndex + 1).padStart(2, "0");
    
    // Clean up the folder title (removes "45. " from LC titles)
    const cleanTitle = problemTitle
      .replace(/^\d+\.\s*/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
      
    const newFolderName = `${nextIndex}_${cleanTitle}`;
    const newFolderPath = path.join(targetPath, newFolderName);

    // 2. Create the new problem folder
    fs.mkdirSync(newFolderPath);

    // 3. Name and save the C++ code based on the Platform variable
    let filePrefix = `lc_${nextIndex}`; // Fallback default
    if (platform === "GFG") {
        filePrefix = `gfg_${nextIndex}`;
    } else if (platform === "LC") {
        const match = problemTitle.match(/^(\d+)\./);
        if (match) filePrefix = `lc_${match[1]}`;
    }

    const codeFilePath = path.join(newFolderPath, `${filePrefix}.cpp`);
    fs.writeFileSync(codeFilePath, code);

    // 4. Generate AI Explanation (ONLY if toggle is checked)
    if (generateAI) {
      console.log("Generating AI explanation with Gemini...");

      const model = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
        systemInstruction:
          "You are an expert algorithms instructor. You must output raw Markdown exactly matching the user's requested template structure. Do not add any conversational filler before or after the template. Do not enclose the final output in a master markdown block (like ```markdown), just output the raw text.",
      });

      const prompt = `I solved the problem "${problemTitle}". 
        Here is my C++ code: 
        \n\n${code}\n\n
        Generate a Markdown README for this solution. You MUST strictly follow the exact structure, formatting, and spacing of the template below. Keep explanations concise and bulleted like ChatGPT's DSA style.

        TEMPLATE START:
        ## ${problemTitle} – {Identify the Core Algorithm/Topic} README

        Problem:
        ### ${problemTitle}
        {Provide a brief 1-2 sentence problem description based on the title}

        ---

        # Key Insight
        {Provide 2-3 bullet points explaining the core aha-moment or mental model, e.g., "Think of the array as layers..."}

        ---

        # Strategy
        {List the main variables used in the code and what they track}

        ---

        # Algorithm
        {Provide numbered steps of the algorithm execution. Include inline code snippets for key updates if necessary.}

        ---

        # Implementation
        \`\`\`cpp
        ${code}
        \`\`\`

        ---

        # Why This Works
        {Provide 3-4 bullet points explaining the correctness of the approach and why it guarantees the result.}

        ---

        # Example
        Input:
        \`{Provide a standard short example input for this problem}\`

        Steps:
        {Provide bulleted trace steps of the example}

        Answer: \`{Final answer for the example}\`

        ---

        # Complexity
        Time: \`O(...)\`
        Space: \`O(...)\`

        ---

        # Pattern Recognition
        Use this pattern when:
        {Provide 2-3 bullet points on when to recognize and apply this specific algorithmic pattern in future problems}
        TEMPLATE END`;

      const result = await model.generateContent(prompt);
      let markdownContent = result.response.text();

      // Save readme.md
      const mdFilePath = path.join(newFolderPath, "readme.md");
      fs.writeFileSync(mdFilePath, markdownContent);

      // Convert to PDF
      console.log("Generating PDF...");
      const pdfFilePath = path.join(newFolderPath, "readme.pdf");
      await mdToPdf({ content: markdownContent }, { dest: pdfFilePath });
      
    } else {
      console.log("AI Generation skipped. Only the .cpp file was saved.");
    }

    // 5. Send ONE single success response back to the Chrome Extension
    console.log(`Successfully saved ${problemTitle} to ${newFolderPath}`);
    res.status(200).json({ message: "Success!", folder: newFolderName });

  } catch (error) {
    console.error("Error saving problem:", error);
    // Ensure we only send the error response if we haven't already sent a success one
    if (!res.headersSent) {
        res.status(500).json({ error: error.message });
    }
  }
});

const PORT = 3000;
app.listen(PORT, () =>
  console.log(`DSA Server running on http://localhost:${PORT}`)
);