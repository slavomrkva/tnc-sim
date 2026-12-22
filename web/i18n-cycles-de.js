/* i18n-cycles-de.js — web-only German overlay for the CYCLES table (core/data-tables.js).
 * Mutates cycle/parameter *names* in place before the cycle picker or Q popups read
 * them, so both the picker dropdown and the auto-inserted CYCL DEF comments come out
 * localized. CYCL DEF numbers, Q-numbers and default values (Klartext) are untouched.
 */
(function () {
  if (!window.I18N || I18N.getLang() !== 'de') return;
  if (typeof CYCLES === 'undefined') return;

  var CYCLE_NAMES_DE = {
    200: 'Bohren',
    201: 'Reiben',
    203: 'Universal-Bohren',
    205: 'Universal-Tiefbohren',
    240: 'Zentrieren',
    206: 'Gewindebohren',
    207: 'Gewindebohren ohne Ausgleichsfutter',
    209: 'Gewindebohren mit Spanbruch',
    208: 'Bohrfräsen',
    251: 'Rechtecktasche',
    252: 'Kreistasche',
    253: 'Nutenfräsen',
    256: 'Rechteckzapfen',
    257: 'Kreiszapfen',
    220: 'Muster Kreis',
    221: 'Muster Linien',
    7:   'Nullpunkt',
    8:   'Spiegelung',
    10:  'Drehung',
    247: 'Bezugspunkt setzen'
  };

  var PARAM_NAMES_DE = {
    'Safety clearance':      'Sicherheits-Abstand',
    'Depth':                 'Tiefe',
    'Feed rate — plunge':    'Vorschub Zustellung',
    'Plunging depth':        'Zustelltiefe',
    'Dwell time at top':     'Verweilzeit oben',
    'Surface coordinate':    'Oberflächen-Koordinate',
    '2nd safety clearance':  '2. Sicherheits-Abstand',
    'Dwell time at depth':   'Verweilzeit unten',
    'Depth reference':       'Tiefenbezug',
    'Feed rate — reaming':   'Vorschub Reiben',
    'Retraction feed rate':  'Vorschub Rückzug',
    'Thread depth':          'Gewindetiefe',
    'Thread pitch':          'Gewindesteigung',
    'Depth per chip break':  'Zustelltiefe Spanbruch',
    'Chip break retract':    'Rückzug Spanbruch',
    'Spindle angle':         'Spindelwinkel',
    'Retraction factor':     'Rückzugfaktor',
    'Decrement':             'Abnahmebetrag',
    'Number of chip breaks': 'Anzahl Spanbrüche',
    'Minimum plunging depth': 'Minimale Zustelltiefe',
    'Dist. for chip breaking': 'Rückzug bei Spanbruch',
    'Upper adv. stop distance': 'Oberer Vorhalteabstand',
    'Lower adv. stop distance': 'Unterer Vorhalteabstand',
    'Depth for chip breaking': 'Bohrtiefe bis Spanbruch',
    'Deepened starting point': 'Vertiefter Startpunkt',
    'Feed rate — pre-positioning': 'Vorschub Vorpositionieren',
    'Feed after removal':    'Vorschub nach Entspanen',
    'Select diameter/depth': 'Auswahl Durchmesser/Tiefe',
    'Centering diameter':    'Zentrierdurchmesser',
    'Roughing diameter':     'Vorbohrdurchmesser',
    'Infeed per pass':       'Zustellung pro Schnitt',
    'Nominal diameter':      'SOLL-Durchmesser',
    'Pre-drilled dia.':      'Vorbohrdurchmesser',
    'Milling mode':          'Frässtrategie',
    'Path overlap factor':   'Bahnüberlappungsfaktor',
    'Preset number':         'Bezugspunkt-Nummer',
    'Machining operation':   'Bearbeitungs-Umfang',
    'First side length':     '1. Seiten-Länge',
    'Second side length':    '2. Seiten-Länge',
    'Corner radius':         'Eckenradius',
    'Circle diameter':       'Kreisdurchmesser',
    'Slot length':           'Nutlänge',
    'Slot width':            'Nutbreite',
    'Allowance for side':    'Aufmaß Seite',
    'Allowance for floor':   'Aufmaß Tiefe',
    'Angle of rotation':     'Drehlage',
    'Pocket position':       'Taschenlage',
    'Slot position':         'Nutlage',
    'Blank side length 1':   'Rohteil-Seitenlänge 1',
    'Blank side length 2':   'Rohteil-Seitenlänge 2',
    'Radius / chamfer':      'Radius / Fase',
    'Stud position':         'Zapfenlage',
    'Approach position':     'Anfahrposition',
    'Finished part diameter': 'Fertigteil-Durchmesser',
    'Blank diameter':        'Rohteil-Durchmesser',
    'Feed rate — milling':   'Vorschub Fräsen',
    'Feed rate — finishing': 'Vorschub Schlichten',
    'Feed rate reference':   'Bezug Vorschub',
    'Infeed for finishing':  'Zustellung Schlichten',
    'Plunging strategy':     'Eintauchen',
    'Center in 1st axis':    'Mitte 1. Achse',
    'Center in 2nd axis':    'Mitte 2. Achse',
    'Pitch circle diameter': 'Teilkreis-Durchmesser',
    'Starting angle':        'Startwinkel',
    'Stopping angle':        'Endwinkel',
    'Stepping angle':        'Winkelschritt',
    'Number of repetitions': 'Anzahl Bearbeitungen',
    'Move to clearance':     'Fahren auf sichere Höhe',
    'Type of traverse':      'Verfahrart',
    'Starting point in 1st axis': 'Startpunkt 1. Achse',
    'Starting point in 2nd axis': 'Startpunkt 2. Achse',
    'Spacing in 1st axis':   'Abstand 1. Achse',
    'Spacing in 2nd axis':   'Abstand 2. Achse',
    'Number of columns':     'Anzahl Spalten',
    'Number of lines':       'Anzahl Zeilen'
  };

  CYCLES.forEach(function (cyc) {
    if (CYCLE_NAMES_DE[cyc.num]) cyc.name = CYCLE_NAMES_DE[cyc.num];
    cyc.params.forEach(function (p) {
      if (PARAM_NAMES_DE[p.name]) p.name = PARAM_NAMES_DE[p.name];
    });
  });
})();
