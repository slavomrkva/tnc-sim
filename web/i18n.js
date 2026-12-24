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
      'learn.resetConfirm': 'Den gesamten Lernfortschritt zurücksetzen?',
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
      'blkform.showTitle': 'Aktuell bearbeitetes Werkstück anzeigen',
      'blkform.none': 'Dieses Programm hat kein BLK-FORM-Werkstück',
      'blkform.off': 'BLKFORM AUS',
      'blkform.on': 'BLKFORM EIN',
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

  // Texts of the editor dialogs and the tool table, keyed by the English source
  // string: uiText('Done'). Axis words, Q numbers and NC words stay as they are.
  var UI_TEXT = {
    de: {
      // buttons
      'Done': 'Fertig',
      'Insert': 'Einfügen',
      'Cancel': 'Abbrechen',
      'Next ›': 'Weiter ›',
      'Undo': 'Rückgängig',
      'Redo': 'Wiederholen',
      'Reset': 'Reset',
      'Clear': 'Leeren',
      'Smaller text': 'Kleinere Schrift',
      'Larger text': 'Größere Schrift',
      'Demo programs:': 'Demoprogramme:',
      'Load a demo program': 'Demoprogramm laden',
      'Load…': 'Laden…',
      'Reset to default program?': 'Auf Standardprogramm zurücksetzen?',
      'Delete the entire cycle?': 'Den ganzen Zyklus löschen?',

      // keypad and field panel
      'Path functions': 'Bahnfunktionen',
      'Program &amp; tools': 'Programm &amp; Werkzeuge',
      'APPR/DEP functions': 'APPR/DEP-Funktionen',
      'functions': 'Funktionen',
      'polar LP': 'polar LP',
      'increm.': 'inkrem.',
      'Cancel input': 'Eingabe abbrechen',
      'Feed options': 'Vorschub-Optionen',
      'Remove Q': 'Q entfernen',
      'Insert Q': 'Q einfügen',
      'Skip (—)': 'Auslassen (—)',
      'Skip this field': 'Dieses Feld auslassen',
      'Insert Q parameter reference': 'Q-Parameter einsetzen',
      'Value': 'Wert',

      // field prompts
      'X coordinate': 'X-Koordinate',
      'Y coordinate': 'Y-Koordinate',
      'Z coordinate': 'Z-Koordinate',
      'Incremental X': 'X inkremental',
      'Incremental Y': 'Y inkremental',
      'Incremental Z': 'Z inkremental',
      'Radius compensation': 'Radiuskorrektur',
      'Radius compensation at the contour': 'Radiuskorrektur an der Kontur',
      'Radius compensation RL or RR': 'Radiuskorrektur RL oder RR',
      'Polar angle (degrees; I toggles IPA)': 'Polarwinkel (Grad; I schaltet auf IPA um)',
      'Feed rate': 'Vorschub',
      'Feed rate (mm/min)': 'Vorschub (mm/min)',
      'Feed rate from PH to PA': 'Vorschub von PH nach PA',
      'Feed rate for the complete PS to PA path': 'Vorschub für den ganzen Weg von PS nach PA',
      'Feed rate for the rounding block': 'Vorschub für den Rundungssatz',
      'Feed rate for the chamfer block': 'Vorschub für den Fasensatz',
      'First miscellaneous function': 'Erste Zusatzfunktion',
      'Second miscellaneous function (optional)': 'Zweite Zusatzfunktion (optional)',
      'First miscellaneous function M (e.g. 3,4,5,6,99)': 'Erste Zusatzfunktion M (z. B. 3, 4, 5, 6, 99)',
      'Second miscellaneous function M (optional)': 'Zweite Zusatzfunktion M (optional)',
      'End point X': 'Endpunkt X',
      'End point Y': 'Endpunkt Y',
      'End point Z (arc in an upright plane)': 'Endpunkt Z (Bogen in einer senkrechten Ebene)',
      'Superimposed linear Z end coordinate': 'Überlagerte lineare Z-Endkoordinate',
      'Rotation direction': 'Drehsinn',
      'Center X': 'Mittelpunkt X',
      'Center Y': 'Mittelpunkt Y',
      'Center Z (upright plane: give X and Z, or Y and Z)': 'Mittelpunkt Z (senkrechte Ebene: X und Z oder Y und Z angeben)',
      'Radius': 'Radius',
      'First contour point PA, X': 'Erster Konturpunkt PA, X',
      'First contour point PA, Y': 'Erster Konturpunkt PA, Y',
      'First contour point PA, Z': 'Erster Konturpunkt PA, Z',
      'Length of the tangential approach segment': 'Länge der tangentialen Anfahrstrecke',
      'Length of the perpendicular approach segment': 'Länge der senkrechten Anfahrstrecke',
      'Length of the tangential departure segment': 'Länge der tangentialen Wegfahrstrecke',
      'Length of the perpendicular departure segment': 'Länge der senkrechten Wegfahrstrecke',
      'Center angle (0 to 360 degrees)': 'Mittelpunktswinkel (0 bis 360 Grad)',
      'Signed approach radius': 'Anfahrradius mit Vorzeichen',
      'Signed departure radius': 'Wegfahrradius mit Vorzeichen',
      'Positive transition radius': 'Übergangsradius (positiv)',
      'Polar radius of PA': 'Polarradius von PA',
      'Polar angle of PA (I toggles IPA)': 'Polarwinkel von PA (I schaltet auf IPA um)',
      'Polar radius of PN': 'Polarradius von PN',
      'Polar angle of PN (I toggles IPA)': 'Polarwinkel von PN (I schaltet auf IPA um)',
      'Departure end point PN, X': 'Endpunkt PN beim Wegfahren, X',
      'Departure end point PN, Y': 'Endpunkt PN beim Wegfahren, Y',
      'Departure end point PN, Z': 'Endpunkt PN beim Wegfahren, Z',
      'Tool number': 'Werkzeugnummer',
      'Spindle speed (rpm)': 'Spindeldrehzahl (U/min)',
      'DL — length offset (mm, e.g. -2)': 'DL — Längenaufmaß (mm, z. B. -2)',
      'DR — radius offset (mm, e.g. +2)': 'DR — Radiusaufmaß (mm, z. B. +2)',
      'Label number (1–999)': 'Label-Nummer (1–999)',
      'Label number': 'Label-Nummer',
      'Repeat count (omit = run once)': 'Anzahl Wiederholungen (leer = einmal)',
      'Rounding radius': 'Rundungsradius',
      'Chamfer size': 'Fasenlänge',
      'Target angle (degrees)': 'Zielwinkel (Grad)',
      'Helix height / tool-axis coordinate': 'Höhe der Schraubenlinie / Koordinate der Werkzeugachse',
      'Polar radius (mm; omit to keep current radius; I toggles IPR)': 'Polarradius (mm; leer = aktueller Radius bleibt; I schaltet auf IPR um)',
      'Safety clearance (mm)': 'Sicherheitsabstand (mm)',
      '2nd safety clearance (mm)': '2. Sicherheitsabstand (mm)',
      'Depth (mm, negative)': 'Tiefe (mm, negativ)',
      'Thread depth (mm, negative)': 'Gewindetiefe (mm, negativ)',
      'Thread pitch (mm, + right-hand / - left-hand)': 'Gewindesteigung (mm, + Rechts- / - Linksgewinde)',
      'Feed rate for reaming (mm/min)': 'Vorschub Reiben (mm/min)',
      'Feed rate for plunging (mm/min)': 'Vorschub Tiefenzustellung (mm/min)',
      'Plunging depth per peck (mm)': 'Zustelltiefe je Zustellung (mm)',
      'Dwell time at depth (s)': 'Verweilzeit unten (s)',
      'Dwell time at top (s)': 'Verweilzeit oben (s)',
      'Retraction feed rate (0 = Q206)': 'Vorschub Rückzug (0 = Q206)',
      'Surface coordinate (mm)': 'Koordinate Oberfläche (mm)',
      'Depth per chip break (mm)': 'Bohrtiefe bis Spanbruch (mm)',
      'Chip break retract factor (× thread pitch Q239; 0 = full retract)': 'Rückzugsfaktor bei Spanbruch (× Gewindesteigung Q239; 0 = voller Rückzug)',
      'Spindle orientation angle (deg)': 'Winkel Spindelorientierung (Grad)',
      'Retraction speed factor': 'Drehzahlfaktor Rückzug',
      'Infeed per helix revolution (mm)': 'Zustellung pro Schraubenlinie (mm)',
      'Nominal diameter (mm)': 'Solldurchmesser (mm)',
      'Pre-drilled diameter (mm)': 'Vorgebohrter Durchmesser (mm)',
      'Milling mode (+1 climb, -1 conventional)': 'Fräsart (+1 Gleichlauf, -1 Gegenlauf)',
      'Path overlap factor (× tool radius; 0 = automatic)': 'Bahnüberlappung (× Werkzeugradius; 0 = automatisch)',

      // BLK FORM
      'Rectangular block — define min and max corners': 'Quader — MIN- und MAX-Ecke festlegen',
      'Cylindrical blank — define center, height and radius': 'Zylinder — Mittelpunkt, Höhe und Radius festlegen',
      'Min X (BLK FORM 0.1)': 'Min X (BLK FORM 0.1)',
      'Min Y (BLK FORM 0.1)': 'Min Y (BLK FORM 0.1)',
      'Min Z — bottom of block': 'Min Z — Unterseite des Rohteils',
      'Max X (BLK FORM 0.2)': 'Max X (BLK FORM 0.2)',
      'Max Y (BLK FORM 0.2)': 'Max Y (BLK FORM 0.2)',
      'Max Z — top surface': 'Max Z — Oberseite',
      'Center X of cylinder': 'Mittelpunkt X des Zylinders',
      'Center Y of cylinder': 'Mittelpunkt Y des Zylinders',
      'Min Z — bottom of cylinder': 'Min Z — Unterseite des Zylinders',
      'Max Z — top of cylinder': 'Max Z — Oberseite des Zylinders',
      'Radius of cylinder': 'Radius des Zylinders',

      // M and Q panels, cycle list
      'All defined M functions': 'Alle definierten M-Funktionen',
      '— Select M function —': '— M-Funktion wählen —',
      'M function': 'M-Funktion',
      'Unknown M function': 'Unbekannte M-Funktion',
      'Incremental value': 'Inkrementaler Wert',
      'mirrored axes (NO ENT = off)': 'gespiegelte Achsen (NO ENT = aus)',
      'Q parameter': 'Q-Parameter',
      'parameter number': 'Parameternummer',
      'Operation': 'Rechenart',
      'none': 'keine',
      'Assign value': 'Wert zuweisen',
      'Add': 'Addieren',
      'Subtract': 'Subtrahieren',
      'Multiply': 'Multiplizieren',
      'Divide': 'Dividieren',
      'Select cycle:': 'Zyklus wählen:',

      // problems list
      'Validator OFF': 'Prüfung AUS',
      'Validator OFF — turn ON': 'Prüfung AUS — einschalten',
      'Validator ON — turn OFF': 'Prüfung EIN — ausschalten',
      'Enable validation diagnostics and Run/Step blocking': 'Programmprüfung und Sperre von Start/Schritt einschalten',
      'Disable validation diagnostics and Run/Step blocking': 'Programmprüfung und Sperre von Start/Schritt ausschalten',
      'error': 'Fehler',
      'errors': 'Fehler',
      'warning': 'Warnung',
      'warnings': 'Warnungen',
      'Fix': 'Beheben',

      // quick reference
      'Help': 'Hilfe',
      'e.g.': 'z. B.',
      'Quick reference for TNC Sim. On desktop choose <b style="color:var(--text2);">Help → Hover help</b> and move the pointer over any button.': 'Kurzreferenz für TNC Sim. Wähle am Computer <b style="color:var(--text2);">Hilfe → Hilfe beim Überfahren</b> und zeige mit der Maus auf eine Schaltfläche.',
      'Simulation controls': 'Simulation steuern',
      'Views': 'Ansichten',
      'Quality': 'Qualität',
      'Editor': 'Editor',
      'Motion commands': 'Bahnfunktionen',
      'Approach and departure': 'Anfahren und Wegfahren',
      'Program structure': 'Programmaufbau',
      'Q parameters': 'Q-Parameter',

      // canvas
      '⛶ Path': '⛶ Bahn',
      '⛶ Path off': '⛶ Bahn aus',
      'TOOLS USED': 'VERWENDETE WERKZEUGE',

      // tool table
      'Mill': 'Fräser',
      'Drill': 'Bohrer',
      'Countersink': 'Senker',
      'MILL — end mills & ball nose (R/R2 define the cutting shape)': 'FRÄSER — Schaft- und Kugelfräser (R/R2 bestimmen die Schneidenform)',
      'DRILL — twist drills & reamers (R is the real, fixed cutting radius)': 'BOHRER — Spiralbohrer und Reibahlen (R ist der reale, feste Schneidenradius)',
      'COUNTERSINK — chamfer / deburring tools (T-ANGLE + LCUTS required → max Ø; R≈0.001 unless a flat tip is needed)': 'SENKER — Fas- und Entgratwerkzeuge (T-ANGLE + LCUTS nötig → max. Ø; R≈0.001, außer bei flacher Spitze)',
      'Select a tool to edit, or click <b style="color:var(--text2);">+ Add tool</b> to create a new one.': 'Wähle ein Werkzeug zum Bearbeiten oder klicke auf <b style="color:var(--text2);">+ Werkzeug</b>, um ein neues anzulegen.',
      'Choose <b style="color:var(--text2);">Help → Hover help</b>, then point at any column header for an explanation.': 'Wähle <b style="color:var(--text2);">Hilfe → Hilfe beim Überfahren</b> und zeige auf eine Spaltenüberschrift, um sie erklärt zu bekommen.',
      'Edit': 'Bearbeiten',
      'Del': 'Löschen',
      '+ Add tool': '+ Werkzeug',
      'Export': 'Exportieren',
      'Import': 'Importieren',
      'Export as .tnt JSON': 'Als .tnt-JSON exportieren',
      'Import .tnt JSON': '.tnt-JSON importieren',
      'Export / Import is for this simulator only — it saves the table as a .tnt JSON file, not a real control tool table.': 'Export und Import gelten nur für diesen Simulator: Die Tabelle wird als .tnt-JSON-Datei gespeichert, nicht als Werkzeugtabelle einer echten Steuerung.',
      'Delete {t}?': '{t} löschen?',
      'Pre-load tool:': 'Werkzeug bereitstellen:',
      'Pre-load tool in magazine for next TOOL CALL': 'Werkzeug im Magazin für den nächsten TOOL CALL bereitstellen',
      'No tools in Tool Table yet': 'Noch keine Werkzeuge in der Werkzeugtabelle',
      'Select tool': 'Werkzeug wählen',
      'est.': 'ca.',

      // tool form
      'New Tool': 'Neues Werkzeug',
      'Add Tool': 'Werkzeug hinzufügen',
      'Save Changes': 'Änderungen speichern',
      'T — Tool number': 'T — Werkzeugnummer',
      'Tool number used in TOOL CALL': 'Werkzeugnummer für TOOL CALL',
      'TYPE — Tool type': 'TYPE — Werkzeugtyp',
      'NAME — Tool name': 'NAME — Werkzeugname',
      'Max 32 chars, no spaces. E.g. END_MILL_D10': 'Max. 32 Zeichen, ohne Leerzeichen, z. B. END_MILL_D10',
      'L — Tool length (mm)': 'L — Werkzeuglänge (mm)',
      'Distance from spindle gauge to tool tip': 'Abstand von der Spindelnase bis zur Werkzeugspitze',
      'R — Tool radius (mm)': 'R — Werkzeugradius (mm)',
      'Cutting radius = diameter / 2. Used for RL/RR compensation': 'Schneidenradius = Durchmesser / 2. Für die RL/RR-Korrektur',
      'Real, fixed cutting radius (diameter / 2) — the largest radius outside the tip. Does not change with DR.': 'Realer, fester Schneidenradius (Durchmesser / 2) — der größte Radius außerhalb der Spitze. DR ändert ihn nicht.',
      'Usually ≈0.001 (sharp tip). A real value (e.g. 2 mm) gives a flat/truncated tip of that radius — the cone still widens above it to the LCUTS/T-ANGLE diameter. Does not change with DR.': 'Meist ≈0.001 (scharfe Spitze). Ein echter Wert (z. B. 2 mm) ergibt eine flache Spitze mit diesem Radius; der Kegel wird darüber bis zum Durchmesser aus LCUTS/T-ANGLE breiter. DR ändert ihn nicht.',
      'R2 — Corner radius (mm)': 'R2 — Eckenradius (mm)',
      'Radius of rounded cutting corner (toroidal cutter). 0 = flat end mill, R2=R = ball nose': 'Radius der gerundeten Schneidenecke (Torusfräser). 0 = Schaftfräser, R2=R = Kugelfräser',
      'DL — Length oversize': 'DL — Aufmaß Länge',
      'Delta value added to L. Used for wear compensation': 'Deltawert zu L, zum Ausgleich von Verschleiß',
      'DR — Radius oversize': 'DR — Aufmaß Radius',
      'Delta value added to R. Positive = oversize, negative = undersize': 'Deltawert zu R. Positiv = Übermaß, negativ = Untermaß',
      'Not applied for a drill/reamer — has no meaning on a real machine, ignored by the simulator.': 'Gilt nicht für Bohrer und Reibahlen: an der Maschine ohne Bedeutung, der Simulator ignoriert den Wert.',
      'Does NOT change the cone’s physical shape — it only offsets the path (RL/RR, CYCL DEF 208), exactly like a real control. Pair with DL = -DR/tan(T-ANGLE/2) so the cone’s own edge meets that offset path.': 'Ändert die Form des Kegels NICHT, sondern versetzt nur die Bahn (RL/RR, CYCL DEF 208), genau wie eine echte Steuerung. Zusammen mit DL = -DR/tan(T-ANGLE/2) trifft die Kegelkante die versetzte Bahn.',
      'DR2 — R2 oversize': 'DR2 — Aufmaß R2',
      'Delta value added to R2': 'Deltawert zu R2',
      'CUT — Number of teeth': 'CUT — Anzahl der Schneiden',
      'Reference number of cutting edges; stored and exported but not used to change geometry': 'Anzahl der Schneiden als Angabe; wird gespeichert und exportiert, ändert aber die Form nicht',
      'RCUTS — Center-cutting teeth': 'RCUTS — Schneiden über Mitte',
      'Number of teeth that cut across the center. 0 prevents direct Cycle 208 plunging.': 'Anzahl der Schneiden, die über Mitte schneiden. 0 verhindert das direkte Eintauchen in Zyklus 208.',
      'LCUTS — Tooth length (cone height) — required': 'LCUTS — Schneidenlänge (Kegelhöhe) — Pflichtfeld',
      'Required. Cutting-edge height of the cone, measured from the imaginary sharp apex. Max diameter = 2×LCUTS×tan(T-ANGLE/2). For this tool: ⌀{d} mm at full depth.': 'Pflichtfeld. Schneidenhöhe des Kegels ab der gedachten scharfen Spitze. Max. Durchmesser = 2×LCUTS×tan(T-ANGLE/2). Bei diesem Werkzeug: ⌀{d} mm bei voller Tiefe.',
      'Tip is flat/truncated, ⌀{d} mm, then widens to the max ⌀ above.': 'Die Spitze ist flach, ⌀{d} mm, darüber wird der Kegel bis zum max. ⌀ breiter.',
      'LCUTS — Cutting/flute height (mm)': 'LCUTS — Schneiden-/Nutlänge (mm)',
      'Real cutting-edge (flute) length along the tool axis — how deep this drill/reamer can cut. Typical rule of thumb: ~6× diameter for a standard drill (e.g. Ø8 mm → ~48 mm). Above it the shank does not cut: contact with stock is reported as a collision.': 'Reale Schneidenlänge (Nut) entlang der Werkzeugachse: so tief kann der Bohrer oder die Reibahle schneiden. Faustregel: ~6× Durchmesser bei einem Standardbohrer (z. B. Ø8 mm → ~48 mm). Der Schaft darüber schneidet nicht: Berührt er Material, wird eine Kollision gemeldet.',
      'LCUTS — Tooth length': 'LCUTS — Schneidenlänge',
      '(auto: ball radius)': '(automatisch: Kugelradius)',
      'Cutting edge length along tool axis. Above it the shank does not cut: contact with stock is reported as a collision': 'Schneidenlänge entlang der Werkzeugachse. Der Schaft darüber schneidet nicht: Berührt er Material, wird eine Kollision gemeldet',
      'ANGLE — Max ramp angle (°)': 'ANGLE — Max. Eintauchwinkel (°)',
      'Maximum helical plunge angle; Cycle 208 limits Q334 to this tool value when it is greater than 0.': 'Größter Eintauchwinkel auf der Schraubenlinie; Zyklus 208 begrenzt Q334 auf diesen Wert, wenn er größer als 0 ist.',
      'T-ANGLE — Tool point angle (°)': 'T-ANGLE — Spitzenwinkel (°)',
      'Full included angle of tool tip. Drill = 118°, center drill = 142°, countersink — any angle. 0 disables the conical tip (flat end mill / ball nose).': 'Voller Spitzenwinkel. Bohrer = 118°, Zentrierbohrer = 142°, Senker — beliebig. 0 = keine kegelige Spitze (Schaft- oder Kugelfräser).',
      'PITCH — Thread pitch (mm)': 'PITCH — Gewindesteigung (mm)',
      'Optional tap pitch. Cycles 207 and 209 reject Q239 when its magnitude does not match a non-zero PITCH; Cycle 206 warns when Q206 / S does not match it.': 'Steigung des Gewindebohrers (optional). Die Zyklen 207 und 209 lehnen Q239 ab, wenn der Betrag nicht zu PITCH passt; Zyklus 206 warnt, wenn Q206 / S nicht dazu passt.',
      'TL — Tool locked': 'TL — Werkzeug gesperrt',
      'Lock tool to prevent use (e.g. after breakage)': 'Werkzeug sperren, damit es nicht verwendet wird (z. B. nach einem Bruch)',
      'RT — Replacement tool': 'RT — Schwesterwerkzeug',
      'Unlocked replacement tool used automatically when this tool is locked. 0 = none': 'Freies Schwesterwerkzeug, das automatisch einspringt, wenn dieses Werkzeug gesperrt ist. 0 = keins',
      'TIME2 — Max tool life (min)': 'TIME2 — Max. Standzeit (min)',
      'When the completed simulation reaches this cutting-time limit, the tool is locked for the next run. 0 = no limit': 'Erreicht die fertige Simulation diese Schnittzeit, wird das Werkzeug für den nächsten Lauf gesperrt. 0 = keine Grenze',
      'CUR.TIME — Current run cutting time (min)': 'CUR.TIME — Schnittzeit des aktuellen Laufs (min)',
      'Cutting time calculated for the most recently completed simulation.': 'Berechnete Schnittzeit der zuletzt abgeschlossenen Simulation.',
      'DOC — Comment': 'DOC — Kommentar',
      'Free text comment, shown in table': 'Freier Kommentar, erscheint in der Tabelle'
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

  function uiText(source) {
    var m = UI_TEXT[_lang];
    return m && Object.prototype.hasOwnProperty.call(m, source) ? m[source] : source;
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
    t: t, uiText: uiText, getLang: getLang, setLang: setLang, cycleLang: cycleLang,
    applyDom: applyDom, langs: LANGS, names: LANG_NAMES
  };
  window.t = t;   // global shorthand for use inside app.js / panels.js
  window.uiText = uiText;
})();
