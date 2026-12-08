const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

// Cache - API එකට හැම වෙලේම ගහන්නේ නැතුව විනාඩි 5ක් cache කරනවා
let cache = null;
let cacheTime = 0;

app.get('/api/usage', async (req, res) => {
  try {
    // 5 min cache
    if (cache && Date.now() - cacheTime < 5 * 60 * 1000) {
      return res.json(cache);
    }

    const email = process.env.MIXDROP_EMAIL;
    const key = process.env.MIXDROP_KEY;

    if (!email || !key) {
      return res.json({ success: false, error: "Set MIXDROP_EMAIL and MIXDROP_KEY in Render Env" });
    }

    // හරි API එක - api.mixdrop.ag
    const apiUrl = `https://api.mixdrop.ag/filelist?email=${encodeURIComponent(email)}&key=${encodeURIComponent(key)}`;
    
    const response = await fetch(apiUrl);
    const data = await response.json();

    let files = data.result || [];
    if (!Array.isArray(files)) files = Object.values(files);

    let totalBytes = 0;
    files.forEach(f => totalBytes += Number(f.size || 0));

    let totalGB = totalBytes / 1024 / 1024 / 1024;

    // Date අනුව sort කරලා අලුත්ම ටික ගන්නවා
    files.sort((a,b) => new Date(b.created || 0) - new Date(a.created || 0));

    const result = {
      success: true,
      totalFiles: files.length,
      totalBytes,
      display: totalGB >= 1024 ? (totalGB/1024).toFixed(2) + " TB" : totalGB.toFixed(2) + " GB",
      usedGB: totalGB.toFixed(2),
      lastUpload: files[0]?.title || "No Files",
      lastUploadDate: files[0]?.created || "-",
      recent: files.slice(0, 8).map(f => ({
        name: f.title || "Unnamed",
        size: (Number(f.size||0)/1024/1024).toFixed(1) + " MB",
        date: f.created || "",
        views: f.views || 0,
        link: `https://mixdrop.ag/f/${f.fileref}`
      }))
    };

    cache = result;
    cacheTime = Date.now();
    res.json(result);

  } catch (e) {
    console.log(e);
    res.json({ success: false, error: "API Error: " + e.message });
  }
});

app.listen(PORT, () => console.log("Running on " + PORT));
