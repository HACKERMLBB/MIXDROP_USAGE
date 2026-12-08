const express = require('express');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));

let cache = null;
let cacheTime = 0;

// Mixdrop Folderlist එකෙන් Files ඔක්කොම ගන්නවා
// Root + Sub Folders + Pages ඔක්කොම
async function getAllFiles(email, key, folderId = '') {
  let allFiles = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    let url = `https://api.mixdrop.ag/folderlist?email=${encodeURIComponent(email)}&key=${encodeURIComponent(key)}&page=${page}`;
    if (folderId) url += `&id=${folderId}`;

    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const text = await res.text();
    if (!text.trim().startsWith('{')) throw new Error("Mixdrop returned HTML - Key/Email Check කරන්න");
    const data = JSON.parse(text);
    if (!data.success) throw new Error("Mixdrop Error: " + JSON.stringify(data));

    totalPages = data.pages || 1;
    const result = data.result || {};
    const files = result.files || [];
    const folders = result.folders || [];

    allFiles.push(...files);

    // Root එකේදී Sub-Folders වලටත් යනවා
    if (!folderId) {
      for (let f of folders) {
        const subFiles = await getAllFiles(email, key, f.id);
        allFiles.push(...subFiles);
      }
    }
    page++;
  }
  return allFiles;
}

app.get('/api/usage', async (req, res) => {
  try {
    if (cache && Date.now() - cacheTime < 5 * 60 * 1000) return res.json(cache);

    const email = process.env.MIXDROP_EMAIL;
    const key = process.env.MIXDROP_KEY;
    if (!email || !key) return res.json({ success: false, error: "Env Missing - MIXDROP_EMAIL / KEY දාලා නැද්ද බලන්න" });

    const files = await getAllFiles(email, key);

    let totalBytes = 0;
    files.forEach(f => totalBytes += Number(f.size || 0));
    let totalGB = totalBytes / 1024 / 1024 / 1024;

    files.sort((a, b) => Number(b.added || 0) - Number(a.added || 0));

    const result = {
      success: true,
      totalFiles: files.length,
      totalBytes,
      display: totalGB >= 1024 ? (totalGB / 1024).toFixed(2) + " TB" : totalGB.toFixed(2) + " GB",
      usedGB: totalGB.toFixed(2),
      lastUpload: files[0]?.title || "No Files",
      lastUploadDate: files[0]?.added ? new Date(Number(files[0].added) * 1000).toLocaleDateString() : "-",
      recent: files.slice(0, 8).map(f => ({
        name: f.title || "Unnamed",
        size: (Number(f.size || 0) / 1024 / 1024).toFixed(1) + " MB",
        date: f.added ? new Date(Number(f.added) * 1000).toLocaleDateString() : "",
        views: 0,
        link: `https://mixdrop.ag/f/${f.fileref}`
      }))
    };

    cache = result;
    cacheTime = Date.now();
    res.json(result);

  } catch (e) {
    console.log(e);
    res.json({ success: false, error: e.message });
  }
});

app.listen(PORT, () => console.log("Running on " + PORT));
