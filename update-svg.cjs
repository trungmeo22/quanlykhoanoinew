const fs = require('fs');

const paths = JSON.parse(fs.readFileSync('paths.json', 'utf8'));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <rect width="800" height="800" fill="#ffffff"/>
  <g fill="#2E7D32">
    <!-- KHOA NỘI -->
    <path d="${paths.path1}"/>
    
    <!-- Heart above I -->
    <!-- Positioned exactly above the "I" in "NỘI" (center of I is ~731.7) -->
    <path d="M 0 -5 C -10 -15, -20 -5, -20 5 C -20 15, 0 30, 0 30 C 0 30, 20 15, 20 5 C 20 -5, 10 -15, 0 -5 Z" fill="#E53935" transform="translate(709.18, 230) scale(0.9)"/>
    
    <!-- TỔNG HỢP -->
    <path d="${paths.path2}"/>
    
    <!-- BỆNH VIỆN HỮU NGHỊ ĐA KHOA -->
    <path d="${paths.path3}"/>
    
    <!-- NGHỆ AN - GIAI ĐOẠN 2 -->
    <path d="${paths.path4}"/>
  </g>
</svg>`;

fs.writeFileSync('public/logo.svg', svg);
console.log('logo.svg updated with paths.');
