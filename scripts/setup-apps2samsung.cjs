const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

const targetDir = path.resolve(__dirname, '..', '..', 'samsung-tv-app', 'tools', 'Apps2Samsung');
const zipPath = path.resolve(__dirname, '..', '..', 'samsung-tv-app', 'tools', 'Apps2Samsung.zip');

if (!fs.existsSync(path.dirname(zipPath))) {
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
}

console.log('Fetching latest release asset URL for Apps2Samsung...');

function downloadFile(url, dest, callback) {
  const file = fs.createWriteStream(dest);
  https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      // Follow redirect
      downloadFile(res.headers.location, dest, callback);
      return;
    }
    if (res.statusCode !== 200) {
      callback(new Error(`Failed with status ${res.statusCode}`));
      return;
    }
    res.pipe(file);
    file.on('finish', () => {
      file.close(callback);
    });
  }).on('error', (err) => {
    fs.unlink(dest, () => {});
    callback(err);
  });
}

const downloadUrl = 'https://github.com/Apps2Samsung/Apps2Samsung/releases/download/v2.8.0/Apps2Samsung-v2.8.0-win-x64.zip';
console.log(`Downloading Apps2Samsung from ${downloadUrl}...`);

downloadFile(downloadUrl, zipPath, (err) => {
  if (err) {
    console.error('Download error:', err);
    process.exit(1);
  }
  console.log('Download complete. Extracting archive...');
  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    execSync(`powershell -NoProfile -Command "Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${targetDir}' -Force"`, { stdio: 'inherit' });
    fs.unlinkSync(zipPath);
    console.log('Extracted successfully to:', targetDir);
    const files = fs.readdirSync(targetDir);
    console.log('Files in directory:', files);
  } catch (ex) {
    console.error('Extraction error:', ex.message);
    process.exit(1);
  }
});
