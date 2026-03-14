import fs from 'fs';
import https from 'https';

const url = 'https://cdn.jsdelivr.net/npm/@fontsource/inter/files/inter-latin-700-normal.woff';
const file = fs.createWriteStream('Inter-Bold.woff');

https.get(url, (response) => {
  response.pipe(file);
  file.on('finish', () => {
    file.close();
    console.log('Download completed.');
  });
}).on('error', (err) => {
  fs.unlink('Inter-Bold.woff', () => {});
  console.error('Error downloading file:', err.message);
});
