/* ASAS Pulse — English / Arabic strings and language switching */
(() => {
  'use strict';
  const STR = {
    en: {
      docTitle: 'ASAS Pulse',
      title: 'PULSE',
      tag: 'Tap the rhythm. Chase the crowns.',
      best: 'Best',
      play: 'Play',
      how: 'How to play',
      soundOn: 'Sound: On',
      soundOff: 'Sound: Off',
      langBtn: 'العربية',
      langBtnLabel: 'التبديل إلى العربية',
      boardLabel: 'Game board: four lanes of falling ASAS tiles',
      pause: 'Pause',
      shields: 'shields',
      howTitle: 'How to play',
      how1: '<b>Tap every ASAS tile</b> before it leaves the bottom of the screen. Tap it low for a PERFECT.',
      how2: '<b>Hold the long tiles</b> until the light fills them for bonus points.',
      how3: '<b>Don’t tap empty space</b> and don’t let a tile slip by — one miss ends the run.',
      how4: '<b>Shield tiles</b> store one save that absorbs a mistake.',
      how5: 'Earn <b>3 stars and 3 crowns</b>, then keep climbing levels with no end. Every level speeds up the rhythm.',
      keys: 'Keyboard: <bdi dir="ltr"><kbd>D</kbd> <kbd>F</kbd> <kbd>J</kbd> <kbd>K</kbd></bdi> · <bdi dir="ltr"><kbd>Esc</kbd></bdi> to pause',
      gotIt: 'Got it',
      paused: 'Paused',
      resume: 'Resume',
      restart: 'Restart',
      mainMenu: 'Main menu',
      second: 'Second chance',
      reviveText: 'Keep your <b>{n}</b> points and play on. Once per run.',
      cont: 'Continue',
      endRun: 'End run',
      runComplete: 'Run complete',
      niceRun: 'Nice run!',
      brilliant: 'Brilliant!',
      legendary: 'Legendary run!',
      newBest: 'New best!',
      bestN: 'Best {n}',
      tiles: 'Tiles',
      perfectPct: 'Perfect',
      maxCombo: 'Max combo',
      level: 'Level',
      levelReached: 'Level {n} reached',
      playAgain: 'Play again',
      awardsLabel: '{s} of 3 stars, {c} of 3 crowns',
      // canvas
      chooseMusic: 'Choose your music',
      back: 'Back',
      changeMusic: 'Change music',
      st_piano: 'Classical Piano', sd_piano: 'Graceful melodies over flowing chords',
      st_edm: 'Electronic / EDM', sd_edm: 'Driving beats and bright synths',
      st_cinematic: 'Cinematic Orchestral', sd_cinematic: 'Epic strings, horns and timpani',
      st_oriental: 'Arabic Oriental', sd_oriental: 'Oud, ney and darbuka in the maqamat',
      st_lofi: 'Lo-Fi Jazz', sd_lofi: 'Mellow keys and a laid-back groove',
      levelStyle: '{a} · {b}',
      PERFECT: 'PERFECT', GREAT: 'GREAT', GOOD: 'GOOD',
      start: 'START',
      star: 'STAR {n}', crown: 'CROWN {n}', levelN: 'LEVEL {n}', lv: 'LV {n}',
      speedUp: 'SPEED UP',
      shieldPlus: 'SHIELD +1',
      saved: 'SAVED',
      combo: 'COMBO {n}  +10'
    },
    ar: {
      docTitle: 'نبض ASAS',
      title: 'نبض',
      tag: 'اضغط مع الإيقاع، واجمع التيجان.',
      best: 'أفضل نتيجة',
      play: 'العب',
      how: 'طريقة اللعب',
      soundOn: 'الصوت: مُفعَّل',
      soundOff: 'الصوت: متوقف',
      langBtn: 'English',
      langBtnLabel: 'Switch to English',
      boardLabel: 'لوحة اللعب: أربعة مسارات تنزل فيها مربعات ASAS',
      pause: 'إيقاف مؤقت',
      shields: 'دروع',
      howTitle: 'طريقة اللعب',
      how1: '<b>اضغط كل مربع <bdi>ASAS</bdi></b> قبل أن يغادر أسفل الشاشة. اضغطه قرب الأسفل لتحصل على «مثالي».',
      how2: '<b>اضغط مطوَّلًا على المربعات الطويلة</b> حتى يملأها الضوء لتربح نقاطًا إضافية.',
      how3: '<b>لا تضغط على مساحة فارغة</b> ولا تدع مربعًا يفلت منك؛ فخطأ واحد ينهي الجولة.',
      how4: '<b>مربعات الدرع</b> تحفظ لك إنقاذًا واحدًا يمحو خطأً.',
      how5: 'اجمع <b>3 نجوم و3 تيجان</b>، ثم واصل صعود المستويات بلا نهاية. كل مستوى يسرّع الإيقاع.',
      keys: 'لوحة المفاتيح: <bdi dir="ltr"><kbd>D</kbd> <kbd>F</kbd> <kbd>J</kbd> <kbd>K</kbd></bdi> · <bdi dir="ltr"><kbd>Esc</kbd></bdi> للإيقاف المؤقت',
      gotIt: 'فهمت',
      paused: 'إيقاف مؤقت',
      resume: 'متابعة',
      restart: 'إعادة البدء',
      mainMenu: 'القائمة الرئيسية',
      second: 'فرصة ثانية',
      reviveText: 'احتفظ بنقاطك (<b>{n}</b>) وتابع اللعب. مرة واحدة في كل جولة.',
      cont: 'متابعة',
      endRun: 'إنهاء الجولة',
      runComplete: 'انتهت الجولة',
      niceRun: 'جولة جميلة!',
      brilliant: 'رائع!',
      legendary: 'جولة أسطورية!',
      newBest: 'رقم قياسي جديد!',
      bestN: 'الأفضل: {n}',
      tiles: 'المربعات',
      perfectPct: 'مثالي',
      maxCombo: 'أطول سلسلة',
      level: 'المستوى',
      levelReached: 'بلغت المستوى {n}',
      playAgain: 'العب مجددًا',
      awardsLabel: '{s} من 3 نجوم، و{c} من 3 تيجان',
      chooseMusic: 'اختر موسيقاك',
      back: 'رجوع',
      changeMusic: 'تغيير الموسيقى',
      st_piano: 'بيانو كلاسيكي', sd_piano: 'ألحان رشيقة فوق تآلفات منسابة',
      st_edm: 'موسيقى إلكترونية', sd_edm: 'إيقاعات حماسية ومُركِّبات صوتية لامعة',
      st_cinematic: 'أوركسترا سينمائية', sd_cinematic: 'وتريات ونحاسيات وطبول ملحمية',
      st_oriental: 'شرقي عربي', sd_oriental: 'عود وناي ودربكة على المقامات',
      st_lofi: 'جاز هادئ (Lo-Fi)', sd_lofi: 'مفاتيح ناعمة وإيقاع مسترخٍ',
      levelStyle: '{a} · {b}',
      PERFECT: 'مثالي', GREAT: 'رائع', GOOD: 'جيد',
      start: 'ابدأ',
      star: 'النجمة {n}', crown: 'التاج {n}', levelN: 'المستوى {n}', lv: 'مستوى {n}',
      speedUp: 'الإيقاع يتسارع',
      shieldPlus: 'درع +1',
      saved: 'أنقذك الدرع',
      combo: 'سلسلة {n}  +10'
    }
  };

  let lang = 'en';
  try {
    const saved = localStorage.getItem('asasPulse.lang');
    lang = saved === 'ar' || saved === 'en' ? saved : ((navigator.language || '').toLowerCase().startsWith('ar') ? 'ar' : 'en');
  } catch (e) {}

  function t(key, vars) {
    let s = (STR[lang] && STR[lang][key]) ?? STR.en[key] ?? key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
    return s;
  }

  function apply() {
    const root = document.documentElement;
    root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('docTitle');
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    const lb = document.getElementById('btnLang');
    if (lb) { lb.textContent = t('langBtn'); lb.setAttribute('aria-label', t('langBtnLabel')); lb.lang = lang === 'ar' ? 'en' : 'ar'; }
    document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  }

  window.I18N = {
    get lang() { return lang; },
    get rtl() { return lang === 'ar'; },
    t, apply,
    set(l) { lang = l === 'ar' ? 'ar' : 'en'; try { localStorage.setItem('asasPulse.lang', lang); } catch (e) {} apply(); },
    toggle() { this.set(lang === 'ar' ? 'en' : 'ar'); }
  };
})();
