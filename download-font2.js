import fs from 'fs';
import https from 'https';

const url = 'https://cdn.jsdelivr.net/npm/roboto-font@0.1.0/fonts/Roboto/roboto-bold-webfont.ttf';
const file = fs.createWriteStream('Roboto-Bold.ttf');

https.get(url, (response) => {
  if (response.statusCode === 301 || response.statusCode === 302) {
    https.get(response.headers.location, (res) => {
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        console.log('Download completed.');
      });
    });
  } else {
    response.pipe(file);
    file.on('finish', () => {
      file.close();
      console.log('Download completed.');
    });
  }
}).on('error', (err) => {
  fs.unlink('Roboto-Bold.ttf', () => {});
  console.error('Error downloading file:', err.message);
});
