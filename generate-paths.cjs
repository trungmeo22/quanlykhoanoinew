const opentype = require('opentype.js');
const fs = require('fs');

opentype.load('Inter-Bold.woff', function(err, font) {
    if (err) {
        console.error('Font could not be loaded: ' + err);
    } else {
        function getCenteredPath(text, y, fontSize, letterSpacing) {
            let totalWidth = 0;
            const glyphs = font.stringToGlyphs(text);
            
            for (let i = 0; i < glyphs.length; i++) {
                const glyph = glyphs[i];
                const advanceWidth = glyph.advanceWidth * (fontSize / font.unitsPerEm);
                totalWidth += advanceWidth;
                if (i < glyphs.length - 1) {
                    totalWidth += letterSpacing;
                }
            }

            let x = 400 - (totalWidth / 2);
            let pathData = '';

            for (let i = 0; i < glyphs.length; i++) {
                const glyph = glyphs[i];
                const path = glyph.getPath(x, y, fontSize);
                pathData += path.toPathData(2) + ' ';
                const advanceWidth = glyph.advanceWidth * (fontSize / font.unitsPerEm);
                x += advanceWidth + letterSpacing;
            }
            return pathData.trim();
        }

        const path1 = getCenteredPath('KHOA NỘI', 360, 140, 2);
        const path2 = getCenteredPath('TỔNG HỢP', 500, 140, 2);
        const path3 = getCenteredPath('BỆNH VIỆN HỮU NGHỊ ĐA KHOA', 600, 45, 1);
        const path4 = getCenteredPath('NGHỆ AN - GIAI ĐOẠN 2', 660, 45, 1);
        
        fs.writeFileSync('paths.json', JSON.stringify({path1, path2, path3, path4}));
        console.log('Paths generated successfully.');
    }
});
