# يرفع رقم النسخة في كل روابط الملفات عشان المتصفح والتلفاز يحمّلون آخر نسخة (بدل الكاش)
import re, glob, sys
V = sys.argv[1]
for f in glob.glob('*.html'):
    s = open(f, encoding='utf-8').read()
    s = re.sub(r'((?:src|href)="(?:js|css)/[^"?]+\.(?:js|css))(\?v=[^"]*)?"', lambda m: m.group(1) + '?v=' + V + '"', s)
    open(f, 'w', encoding='utf-8').write(s)
for f in glob.glob('js/*.js'):
    s = open(f, encoding='utf-8').read()
    s = re.sub(r"(from '\./[^'?]+\.js)(\?v=[^']*)?'", lambda m: m.group(1) + '?v=' + V + "'", s)
    s = re.sub(r"(import\('\./[^'?]+\.js)(\?v=[^']*)?'\)", lambda m: m.group(1) + '?v=' + V + "')", s)
    open(f, 'w', encoding='utf-8').write(s)
print('version', V)
