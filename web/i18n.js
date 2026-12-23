/* i18n.js — web-only lightweight localization layer.
 *
 * Design goals:
 *  - Multi-language ready: add a language = add its code to LANGS + a map in I18N.
 *  - English is NOT stored here. The English source lives in the markup/JS as the
 *    fallback argument to t(key, english). If a key is missing for the active
 *    language, we fall back to that English string. Nothing breaks, ever.
 *  - No build step, classic script (loads before the deferred app scripts).
 *
 * Klartext syntax (BLK FORM, TOOL CALL, CYCL DEF, L, C, M3, Q200 …) is NC code,
 * not UI text — it is identical on a German control and must never be translated.
 * Only the descriptive prose around it is localized.
 */
(function () {
  'use strict';

  var LANGS = ['en', 'de'];                 // add 'sk', 'cs', … here later
  var LANG_NAMES = { en: 'EN', de: 'DE' };  // and their short labels here
  var STORE_KEY = 'tncsim.lang';

  // Translation maps. English is intentionally absent (it is the in-code source).
  var I18N = {
    de: {
      // header
      'logo.sub': 'Online-CNC-Simulator für Heidenhain TNC',
      'theme.title': 'Hell/Dunkel umschalten',
      'about.title': 'Über TNC Sim',
      'about.label': 'ⓘ Über',
      'whatsNew.button': 'Was ist neu?',

      // editor panel header
      'panel.learn': 'Lernen',
      'panel.learnTitle': 'Interaktive Lektionen für Einsteiger',
      'panel.help': 'Hilfe',
      'panel.helpTitle': 'Kontexthilfe',
      'panel.mlist': 'M-Liste',
      'panel.mlistTitle': 'Alle definierten M-Funktionen auflisten',
      'panel.export': 'Export',
      'panel.exportTitle': 'program.H herunterladen',
      'panel.import': 'Import',
      'panel.importTitle': '.H-Programmdatei laden',
      'panel.share': 'Teilen',
      'panel.shareTitle': 'Link mit diesem Programm und seinen Werkzeugen kopieren',
      'share.title': 'Link teilen',
      'share.copied': 'Link in die Zwischenablage kopiert ({n} Zeichen).',
      'share.copyManual': 'Kopiere den Link unten ({n} Zeichen).',
      'share.privacy': 'Das Programm steckt im Link selbst (nach #) und wird nirgends hochgeladen.',
      'share.long': 'Dieser Link ist lang. Manche Mail- und Chatprogramme kürzen Links über etwa 8000 Zeichen; ein langes Programm besser mit Export als Datei senden.',
      'share.copy': 'Kopieren',
      'share.close': 'Schließen',
      'share.tooLarge': 'Dieses Programm ist für einen Link zu groß. Mit Export als Datei senden.',
      'share.openTitle': 'Geteiltes Programm öffnen?',
      'share.openText': 'Geteiltes Programm {name} ({n} Sätze) öffnen?',
      'share.undoNote': 'Es ersetzt dein aktuelles Programm; Rückgängig holt deins zurück.',
      'share.toolsAdded': 'Werkzeuge, die deiner Werkzeugtabelle hinzugefügt werden:',
      'share.toolsDiffer': 'Diese Werkzeuge unterscheiden sich von deinen. Wähle je Werkzeug:',
      'share.useLink': 'Werte aus dem Link',
      'share.keepTool': 'Meine behalten',
      'share.open': 'Öffnen',
      'share.exportOpen': 'Meins exportieren, dann öffnen',
      'share.keepProgram': 'Meins behalten',
      'share.opened': 'Geteiltes Programm geöffnet.',
      'share.broken': 'Dieser Link ist beschädigt oder unvollständig. Es wurde nichts geändert.',
      'share.linkTooLarge': 'Dieser Link ist zu groß zum Öffnen. Es wurde nichts geändert.',
      'share.newer': 'Dieser Link stammt von einer neueren TNC-Sim-Version. Es wurde nichts geändert.',
      'share.noDecompress': 'Dieser Browser kann den Link nicht entpacken. Bitte einen aktuellen Browser verwenden. Es wurde nichts geändert.',
      'share.toolsFull': 'Die Werkzeugtabelle hätte mehr als 30 Werkzeuge. Es wurde nichts geändert.',
      'share.toolInvalid': 'Ein Werkzeug im Link ist ungültig ({detail}). Es wurde nichts geändert.',
      'share.lessonTitle': 'Eine Lektion ist geöffnet',
      'share.lessonText': 'Lektion schließen, um das geteilte Programm {name} zu öffnen? Mit Später öffnet es sich, sobald du die Lektion schließt.',
      'share.closeLesson': 'Lektion schließen',
      'share.later': 'Später',
      'editor.blocks': 'Sätze',                 // Heidenhain: NC-Satz = one block/line
      'editor.bpToggle': 'Klicken für Haltepunkt',
      'autosave.pending': 'Änderungen ausstehend',
      'autosave.saving': 'Wird gespeichert…',
      'autosave.saved': 'Gespeichert',
      'autosave.restored': 'Wiederhergestellt',
      'autosave.lesson': 'Lektion – Änderungen werden nicht gespeichert',
      'autosave.error': 'Speichern fehlgeschlagen',

      // Learn: lesson chrome, task card, live goals
      'learn.lesson': 'Lektion',
      'learn.title': 'Lernen \u2014 Heidenhain-Grundlagen',
      'learn.allLessons': 'Alle Lektionen',
      'learn.close': 'Lernen schlie\u00dfen',
      'learn.task': 'AUFGABE',
      'learn.answerMarker': 'DEINE ANTWORT \u2014 AUFGABE',
      'learn.question': 'FRAGE',
      'learn.answerThenCheck': 'Dr\u00fccke nach deiner Antwort auf Pr\u00fcfen.',
      'learn.answerAtMark': 'Tippe direkt unter der markierten <code>; &gt;&gt;&gt;</code> Zeile im hervorgehobenen Editor.',
      'learn.answerWhole': 'Schreibe deine Antwort in den hervorgehobenen Editor.',
      'learn.infoSlides': 'INFO-FOLIEN',
      'learn.reviewTheory': 'Lektionstheorie jederzeit ansehen',
      'learn.doneWhen': 'FERTIG, WENN',
      'learn.hint': 'TIPP',
      'learn.answer': 'L\u00d6SUNG',
      'learn.hintBtn': 'Tipp',
      'learn.showAnswer': 'L\u00f6sung zeigen',
      'learn.hintMore': 'Einen weiteren Tipp anzeigen',
      'learn.reset': 'Zur\u00fccksetzen',
      'learn.locked': 'In dieser Aufgabe schreibst du nur in die markierten Zeilen.',
      'learn.writeOne': 'Schreibe 1 Zeile in den markierten Bereich.',
      'learn.writeMany': 'Schreibe {n} Zeilen in den markierten Bereich.',
      'learn.editOne': '\u00c4ndere die markierte Zeile.',
      'learn.freeWrite': 'Schreibe deine Antwort selbst ins Programm.',
      'learn.addAround': 'Schreibe {n} Zeilen in die leeren markierten Zeilen.',
      'learn.editMany': '\u00c4ndere die markierten Zeilen.',
      'learn.resetTask': 'Startprogramm neu laden',
      'learn.check': 'Pr\u00fcfen',
      'learn.next': 'Weiter',
      'learn.finish': 'Lektion abschlie\u00dfen',
      'learn.nextLesson': 'N\u00e4chste Lektion',
      'learn.runNow': 'In 3D abspielen',
      'learn.passed': 'Alle Ziele erreicht \u2014 gut gemacht!',
      'learn.lessonDone': 'Lektion abgeschlossen.',
      'learn.readyNext': 'Bereit f\u00fcr die n\u00e4chste Aufgabe.',
      'learn.slide': 'Folie',
      'learn.prevSlide': 'Vorherige Folie',
      'learn.nextSlide': 'N\u00e4chste Folie',
      'learn.startPractice': '\u00dcbung starten',
      'learn.continuePractice': '\u00dcbung fortsetzen',
      'learn.practiceUnlock': 'Die \u00dcbung wird auf der letzten Info-Folie freigeschaltet',
      'learn.reference': 'REFERENZ',
      'learn.reviewReference': 'Satzformat, Regeln und Handbuchseiten',
      'learn.cardSyntax': 'Satzformat',
      'learn.cardExample': 'Beispiel',
      'learn.cardRules': 'Regeln',
      'learn.cardMistakes': 'Häufige Fehler',
      'learn.cardManual': 'Offizielles Handbuch',
      'learn.cardPage': 'S.',
      'learn.cardManualNote': 'Öffnet das HEIDENHAIN-PDF und benötigt eine Verbindung. Die Seitenzahlen beziehen sich auf die Ausgabe 10/2023 und gelten daher auch für die eigene Kopie.',
      'learn.startHere': 'HIER STARTEN',
      'learn.complete': 'Lektionen abgeschlossen',
      'learn.resetProgress': 'Fortschritt zur\u00fccksetzen',
      'learn.intro': 'Kurze Lektionen mit kleinen \u00dcbungen, gel\u00f6st im <b>echten Editor</b> \u2014 der Simulator pr\u00fcft deinen Code. Der Fortschritt wird gespeichert.',
      'learn.finalNote': 'Letzte Lektion geschafft? \u00d6ffne eine beliebige Lektion erneut, \u00e4ndere ein Ma\u00df und sage das Ergebnis voraus, bevor du Start dr\u00fcckst.',

      // toolbar
      'toolbar.stale': '⚠ neu ausführen',
      'toolbar.run': 'Start',
      'toolbar.stepBack': 'Zurück',
      'toolbar.step': 'Schritt',                // Heidenhain term: Einzelsatz
      'toolbar.stop': 'Stopp',
      'toolbar.reset': 'Reset',
      'toolbar.quality': 'QUALITÄT',
      'toolbar.qLow': 'Niedrig',
      'toolbar.qDef': 'Std',
      'toolbar.qHigh': 'Hoch',
      'toolbar.speed': 'TEMPO',

      // playback debugging & live CNC status
      'sim.block': 'Satz',
      'sim.panelOpen': 'Alle Statuswerte anzeigen',
      'sim.panelClose': 'Weniger anzeigen',
      'sim.spindleOn': 'Spindel ein',
      'sim.spindleOff': 'Spindel Halt',
      'sim.coolantOn': 'Kühlmittel ein',
      'sim.coolantOff': 'Kühlmittel aus',
      'sim.datum': 'Bezug',
      'sim.ignoredFunctions': 'Das Programm enthält nicht unterstützte Funktionen; sie werden ignoriert.',
      'hint.rotate': 'Drehen',
      'hint.zoom': 'Zoom',
      'hint.pan': 'Verschieben',
      'hint.mouseRotate': 'Mit der linken Maustaste ziehen',
      'hint.mouseZoom': 'Mausrad drehen',
      'hint.mousePan': 'Mit der rechten Maustaste ziehen',
      'hint.touchRotate': 'Ein Finger',
      'hint.touchZoom': 'Zwei Finger spreizen oder zusammenziehen',
      'hint.touchPan': 'Mit zwei Fingern ziehen',
      'import.loaded': '{name} geladen. Mit Start simulieren.',
      'import.title': 'Werkzeuge fehlen in der Werkzeugtabelle',
      'import.text': 'Das Programm ruft diese Werkzeuge auf. Durchmesser und Typ sind aus Name und Kommentaren geschätzt; vor dem Hinzufügen prüfen.',
      'import.note': 'Länge und Schneidenzahl erhalten Standardwerte. Du kannst sie in der Werkzeugtabelle ändern.',
      'import.type': 'Typ',
      'import.mill': 'Fräser',
      'import.drill': 'Bohrer',
      'import.spot': 'Anbohrer / Fasenfräser 90°',
      'import.tap': 'Gewindebohrer',
      'import.add': 'Werkzeuge hinzufügen',
      'import.later': 'Nicht jetzt',
      'import.added': 'Hinzugefügte Werkzeuge: {n}',
      'import.badDiameter': 'Durchmesser von 0,1 bis 200 mm eingeben',
      'import.badCorner': 'Der Eckenradius muss 0 bis halber Durchmesser sein',
      'import.toolsFull': 'Die Werkzeugtabelle hätte mehr als 30 Werkzeuge. Zuerst nicht benötigte löschen.',
      'sim.timeline': 'Simulations-Zeitleiste',
      'sim.pausedAtBp': 'Angehalten am Haltepunkt',
      'sim.mmPerTooth': 'mm/Zahn',
      'sim.mirrored': 'gespiegelt',

      // view tabs
      'view.3d': '3D-Ansicht',
      'view.2d': 'XY-Werkzeugbahn',
      'view.tools': 'Werkzeugtabelle',

      // canvas overlay buttons
      'canvas.measure': '◎ Messen',
      'canvas.section': '◐ Schnitt',
      'section.title': 'Werkstück mit einer Schnittebene aufschneiden',
      'section.flip': 'Umkehren',
      'section.flipTitle': 'Beibehaltene Seite umkehren',
      'view3d.top': 'OBEN',
      'view3d.topTitle': 'Draufsicht (+Z)',
      'view3d.front': 'VORNE',
      'view3d.frontTitle': 'Vorderansicht (-Y)',
      'view3d.right': 'RECHTS',
      'view3d.rightTitle': 'Rechtsansicht (+X)',
      'view3d.back': 'HINTEN',
      'view3d.backTitle': 'Rückansicht (+Y)',
      'view3d.left': 'LINKS',
      'view3d.leftTitle': 'Linksansicht (-X)',
      'view3d.bottom': 'UNTEN',
      'view3d.bottomTitle': 'Unteransicht (-Z)',
      'view3d.upTitle': 'Seite darüber',
      'view3d.downTitle': 'Seite darunter',
      'view3d.toLeftTitle': 'Seite links daneben',
      'view3d.toRightTitle': 'Seite rechts daneben',
      'view3d.cube': 'Ansichtswürfel',
      'view3d.cornerTitle': 'Ansicht von dieser Ecke',
      'view3d.isoTitle': 'Isometrische Ansicht',
      'view3d.projTitle': 'Zwischen Perspektive und Orthografisch wechseln',
      'view3d.ortho': 'Ortho',
      'view3d.persp': 'Persp',
      'measure.point': 'Punkt',
      'measure.dist': 'Abstand',
      'measure.circle': 'Kreis Ø',
      'measure.empty': 'noch keine Messungen',
      'measure.clear': 'alle löschen',
      'measure.collinear': 'Punkte liegen auf einer Linie — bitte erneut wählen',
      'measure.hintPoint': 'Fläche anklicken für Punkt',
      'measure.hintDist1': '1. Punkt anklicken',
      'measure.hintDist2': '2. Punkt anklicken',
      'measure.hintCircle1': '1. Punkt auf Kreis anklicken',
      'measure.hintCircle2': '2. Punkt auf Kreis anklicken',
      'measure.hintCircle3': '3. Punkt auf Kreis anklicken',
      'canvas.refine': '◆ Verfeinern',
      'refine.title': 'Hochpräzises Netz berechnen',
      'canvas.path': '⛶ Bahn',
      'path.title': 'Werkzeugbahn ein-/ausblenden',
      'blkform.title': 'Werkstück ausblenden, nur Werkzeugbahn zeigen',
      'view2d.nominal': '◌ Sollkontur',
      'view2d.nominalTitle': 'Programmierte Sollkontur ein-/ausblenden (RL/RR)',
      'view2d.fit': '⊞ Einpassen',
      'view2d.fitTitle': '2D-Ansicht zurücksetzen (Doppelklick)',
      'refine.indicator': 'Netz wird verfeinert…',

      // mobile tab bar
      'mobile.editor': 'Editor',
      'mobile.learn': 'Lernen',

      // footer
      'footer.guide': 'Klartext-Anleitung',
      'footer.examples': 'Bibliothek',
      'footer.compactBug': 'Fehler melden',
      'footer.bug': '🐛 Fehler melden / Verbesserung vorschlagen',

      // cycle picker
      'cycle.select': 'Zyklus wählen',

      // bug report / suggestion modal
      'bug.title': '🐛 Fehler melden oder Verbesserung vorschlagen',
      'bug.choiceProblem': '🐛 Problem melden',
      'bug.choiceSuggest': '💡 Verbesserung vorschlagen',
      'bug.cancel': 'Abbrechen',
      'bug.openGithub': 'GitHub-Issue öffnen',
      'bug.openEmail': 'E-Mail öffnen',
      'bug.download': 'Bericht herunterladen',
      'bug.deliveryNotice': 'GitHub erfordert ein Konto und veröffentlicht deinen Bericht. E-Mail benötigt kein GitHub-Konto und verwendet deine E-Mail-Adresse. Fehlerberichte enthalten dein aktuelles NC-Programm und Diagnosedaten. Prüfe den Entwurf vor dem Senden; keine vertraulichen Daten angeben.',
      'bug.reviewDraft': 'Prüfe und sende den Entwurf auf GitHub oder in deiner E-Mail-App. Falls nichts geöffnet wurde, nutze diesen Link: ',
      'bug.shortened': ' Der Entwurf wurde gekürzt. Lade den vollständigen Bericht herunter und füge ihn vor dem Senden als Anhang hinzu.',
      'bug.descLabel': 'Beschreibung (Pflichtfeld)',
      'bug.bugPh': 'Beschreibe, was schiefgelaufen ist…',
      'bug.suggestPh': 'Was möchtest du ergänzen oder verbessern?',
      'bug.needText': 'Bitte beschreibe zuerst das Problem oder den Vorschlag.',

      // help modal
      'help.title': 'TNC Sim — Hilfe'
    }
  };

  var _lang = (function () {
    try {
      // Static Learn pages pass their language explicitly so the matching
      // interactive lesson opens in the same language on the first visit.
      var requested = new URLSearchParams(window.location.search).get('lang');
      if (requested && LANGS.indexOf(requested) >= 0) {
        localStorage.setItem(STORE_KEY, requested);
        return requested;
      }
      var s = localStorage.getItem(STORE_KEY);
      if (s && LANGS.indexOf(s) >= 0) return s;
    } catch (e) {}
    return 'en';
  })();

  function t(key, fallback) {
    var m = I18N[_lang];
    if (m && Object.prototype.hasOwnProperty.call(m, key)) return m[key];
    return fallback;               // English source string
  }

  function getLang() { return _lang; }

  function setLang(l) {
    if (LANGS.indexOf(l) < 0) return;
    try { localStorage.setItem(STORE_KEY, l); } catch (e) {}
    // Keep an explicit language deep link in sync; otherwise its old value
    // would override the newly selected language after the reload.
    try {
      var url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', l);
        location.replace(url.toString());
        return;
      }
    } catch (e) {}
    // v1: a full reload guarantees every dynamically rendered string is redrawn
    // in the new language. Live re-render can replace this later.
    location.reload();
  }

  function cycleLang() {
    setLang(LANGS[(LANGS.indexOf(_lang) + 1) % LANGS.length]);
  }

  // Sweep static DOM. Supported attributes:
  //   data-i18n        -> element.textContent
  //   data-i18n-html   -> element.innerHTML   (use when the value contains markup/emoji)
  //   data-i18n-title  -> title attribute
  //   data-i18n-aria   -> aria-label attribute
  //   data-i18n-ph     -> placeholder attribute
  function applyDom(root) {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'), el.textContent);
    });
    root.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      el.innerHTML = t(el.getAttribute('data-i18n-html'), el.innerHTML);
    });
    root.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      el.title = t(el.getAttribute('data-i18n-title'), el.title);
    });
    root.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'), el.getAttribute('aria-label') || ''));
    });
    root.querySelectorAll('[data-i18n-ph]').forEach(function (el) {
      el.placeholder = t(el.getAttribute('data-i18n-ph'), el.placeholder || '');
    });
  }

  function init() {
    document.documentElement.setAttribute('lang', _lang);
    var lbl = document.getElementById('langLabel');
    // Button shows the language you'd switch TO, not the current one
    // (English page shows "DE", German page shows "EN").
    if (lbl) {
      var next = LANGS[(LANGS.indexOf(_lang) + 1) % LANGS.length];
      lbl.textContent = LANG_NAMES[next] || next.toUpperCase();
    }
    var guidePath = _lang === 'de' ? '/de/learn/' : '/learn/';
    var footerGuide = document.getElementById('footerGuideLink');
    if (footerGuide) footerGuide.setAttribute('href', guidePath);
    var footerExamples = document.getElementById('footerExamplesLink');
    if (footerExamples) footerExamples.setAttribute('href', _lang === 'de' ? '/de/examples/' : '/examples/');
    var footerExamplesMobile = document.getElementById('footerExamplesMobileLink');
    if (footerExamplesMobile) footerExamplesMobile.setAttribute('href', _lang === 'de' ? '/de/examples/' : '/examples/');
    applyDom(document);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.I18N = {
    t: t, getLang: getLang, setLang: setLang, cycleLang: cycleLang,
    applyDom: applyDom, langs: LANGS, names: LANG_NAMES
  };
  window.t = t;   // global shorthand for use inside app.js / panels.js
})();
