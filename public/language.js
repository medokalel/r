// before the first paint: the page's language and direction (a file, so no inline script is allowed)
(function () {
  try {
    var saved = localStorage.getItem('icasco-lang') || navigator.language || 'en';
    var isAr = saved.toLowerCase().indexOf('ar') === 0;
    document.documentElement.lang = isAr ? 'ar' : 'en';
    document.documentElement.dir = isAr ? 'rtl' : 'ltr';
  } catch (e) {}
})();
