(function () {
  const RTL = new Set(['ar', 'he', 'fa', 'ur', 'yi', 'ps', 'sd', 'ckb', 'dv', 'ku']);
  const LANGS = [
    ['en','English'],['es','Español'],['fr','Français'],['de','Deutsch'],['pt','Português'],
    ['zh','中文'],['ja','日本語'],['ko','한국어'],['ar','العربية'],['he','עברית'],
    ['hi','हिन्दी'],['ru','Русский'],['it','Italiano'],['nl','Nederlands'],['pl','Polski'],
    ['tr','Türkçe'],['id','Bahasa Indonesia'],['vi','Tiếng Việt'],['th','ไทย'],['uk','Українська'],
    ['sv','Svenska'],['da','Dansk'],['fi','Suomi'],['no','Norsk'],['cs','Čeština'],
    ['ro','Română'],['hu','Magyar'],['el','Ελληνικά'],['bg','Български'],['hr','Hrvatski'],
    ['sk','Slovenčina'],['sl','Slovenščina'],['sr','Српски'],['lt','Lietuvių'],['lv','Latviešu'],
    ['et','Eesti'],['ms','Bahasa Melayu'],['tl','Filipino'],['bn','বাংলা'],['ta','தமிழ்'],
    ['te','తెలుగు'],['mr','मराठी'],['gu','ગુજરાતી'],['kn','ಕನ್ನಡ'],['ml','മലയാളം'],
    ['pa','ਪੰਜਾਬੀ'],['ur','اردو'],['fa','فارسی'],['sw','Kiswahili'],['af','Afrikaans'],
    ['am','አማርኛ'],['az','Azərbaycan'],['be','Беларуская'],['bs','Bosanski'],['ca','Català'],
    ['cy','Cymraeg'],['eu','Euskara'],['gl','Galego'],['ka','ქართული'],['hy','Հայերեն'],
    ['is','Íslenska'],['ga','Gaeilge'],['kk','Қазақ'],['km','ខ្មែរ'],['lo','ລາວ'],
    ['mk','Македонски'],['mn','Монгол'],['my','မြန်မာ'],['ne','नेपाली'],['si','සිංහල'],
    ['sq','Shqip'],['uz','Oʻzbek'],['zu','isiZulu'],['xh','isiXhosa'],['yo','Yorùbá'],
    ['ig','Igbo'],['ha','Hausa'],['rw','Kinyarwanda'],['so','Soomaali'],['sn','chiShona'],
    ['st','Sesotho'],['tn','Setswana'],['lg','Luganda'],['ny','Chichewa'],['mg','Malagasy'],
    ['eo', --- TRUNCATED --- 6,219 chars