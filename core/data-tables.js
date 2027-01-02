// data-tables -- web implementation; Android port intentionally deferred until acceptance.

var CYCLES = [
  {
    num: 200,
    name: 'Drilling',
    desc: 'Drills a hole with peck drilling support and dwell times.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',     unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-20',   name:'Depth',                unit:'mm',      desc:'Machining depth — negative (e.g. -20)'},
      {q:'Q206', def:'+150',  name:'Feed rate — plunge',   unit:'mm/min',  desc:'Feed rate for drilling (FAUTO = last defined feed)'},
      {q:'Q202', def:'+5',    name:'Plunging depth',       unit:'mm',      desc:'Infeed per peck — 0 or >= |Q201| = single pass'},
      {q:'Q210', def:'+0',    name:'Dwell time at top',    unit:'s',       desc:'Seconds to dwell at clearance after each peck retract'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',   unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance', unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
      {q:'Q211', def:'+0',    name:'Dwell time at depth',  unit:'s',       desc:'Seconds to dwell at bottom of hole'},
      {q:'Q395', def:'+0',    name:'Depth reference',      unit:'',        desc:'0 = tool tip, 1 = cylindrical part (uses tool T-ANGLE)'},
    ]
  },
  {
    num: 201,
    name: 'Reaming',
    desc: 'Reams a pre-drilled hole to exact diameter in one pass.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',     unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-20',   name:'Depth',                unit:'mm',      desc:'Reaming depth — negative (e.g. -20)'},
      {q:'Q206', def:'+80',   name:'Feed rate — reaming',  unit:'mm/min',  desc:'Feed rate for reaming pass (FAUTO = last defined feed)'},
      {q:'Q211', def:'+0',    name:'Dwell time at depth',  unit:'s',       desc:'Seconds to dwell at bottom of hole'},
      {q:'Q208', def:'+0',    name:'Retraction feed rate', unit:'mm/min',  desc:'Feed rate for retract — 0 = same as Q206'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',   unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance', unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
    ]
  },
  {
    num: 203,
    name: 'Universal Drilling',
    desc: 'Drills with decreasing infeeds, chip breaking and dwell times.',
    params: [
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',      desc:'Machining depth — negative (e.g. -20)'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',  desc:'Feed rate for drilling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',      desc:'Infeed per cut — 0 or >= |Q201| = one infeed'},
      {q:'Q210', def:'+0',     name:'Dwell time at top',      unit:'s',       desc:'Seconds at the set-up clearance after each chip removal'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
      {q:'Q212', def:'+0',     name:'Decrement',              unit:'mm',      desc:'Each infeed is this much smaller than the one before'},
      {q:'Q213', def:'+0',     name:'Number of chip breaks',  unit:'',        desc:'Chip breaks before the tool leaves the hole — 0 = leave the hole after every infeed'},
      {q:'Q205', def:'+0',     name:'Minimum plunging depth', unit:'mm',      desc:'With a decrement the infeed never gets smaller than this'},
      {q:'Q211', def:'+0',     name:'Dwell time at depth',    unit:'s',       desc:'Seconds to dwell at the bottom of the hole'},
      {q:'Q208', def:'+99999', name:'Retraction feed rate',   unit:'mm/min',  desc:'Feed rate out of the hole for chip removal — 0 = Q206, FMAX or FAUTO allowed'},
      {q:'Q256', def:'+0.2',   name:'Dist. for chip breaking',unit:'mm',      desc:'Retract for chip breaking; with Q213 > 0 also the distance above the last infeed after chip removal'},
      {q:'Q395', def:'+0',     name:'Depth reference',        unit:'',        desc:'0 = tool tip, 1 = cylindrical part (uses tool T-ANGLE)'},
    ]
  },
  {
    num: 205,
    name: 'Universal Pecking',
    desc: 'Pecks with chip removal, chip breaking, advanced stop distance and a deepened start.',
    params: [
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',      desc:'Machining depth — negative (e.g. -20)'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',  desc:'Feed rate for drilling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',      desc:'Depth between two chip removals — 0 or >= |Q201| = one infeed'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
      {q:'Q212', def:'+0',     name:'Decrement',              unit:'mm',      desc:'Each infeed is this much smaller than the one before'},
      {q:'Q205', def:'+0',     name:'Minimum plunging depth', unit:'mm',      desc:'With a decrement the infeed never gets smaller than this'},
      {q:'Q258', def:'+0.2',   name:'Upper adv. stop distance', unit:'mm',    desc:'Distance above the last infeed after the first chip removal'},
      {q:'Q259', def:'+0.2',   name:'Lower adv. stop distance', unit:'mm',    desc:'Distance above the last infeed after the last chip removal'},
      {q:'Q257', def:'+0',     name:'Depth for chip breaking',unit:'mm',      desc:'Chip breaking after this depth — 0 = no chip breaking'},
      {q:'Q256', def:'+0.2',   name:'Dist. for chip breaking',unit:'mm',      desc:'Retract for chip breaking'},
      {q:'Q211', def:'+0',     name:'Dwell time at depth',    unit:'s',       desc:'Seconds to dwell at the bottom of the hole'},
      {q:'Q379', def:'+0',     name:'Deepened starting point',unit:'mm',      desc:'Depth of a pilot hole below the surface — drilling starts there'},
      {q:'Q253', def:'+750',   name:'Feed rate — pre-positioning', unit:'mm/min', desc:'Feed rate down to the deepened starting point — 0 or FMAX = rapid'},
      {q:'Q208', def:'+99999', name:'Retraction feed rate',   unit:'mm/min',  desc:'Feed rate out of the hole — 0 = Q206, FMAX or FAUTO allowed'},
      {q:'Q395', def:'+0',     name:'Depth reference',        unit:'',        desc:'0 = tool tip, 1 = cylindrical part (uses tool T-ANGLE)'},
      {q:'Q373', def:'+0',     name:'Feed after removal',     unit:'mm/min',  desc:'Feed rate back to the advanced stop distance — 0 = FMAX'},
    ]
  },
  {
    num: 240,
    name: 'Centering',
    desc: 'Centers a hole to a depth or to a diameter of the tool cone.',
    params: [
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q343', def:'+1',     name:'Select diameter/depth',  unit:'',        desc:'0 = to the depth Q201, 1 = to the diameter Q344 (uses tool T-ANGLE)'},
      {q:'Q201', def:'-2',     name:'Depth',                  unit:'mm',      desc:'Depth of the tip — negative; only with Q343 = 0'},
      {q:'Q344', def:'-10',    name:'Centering diameter',     unit:'mm',      desc:'Diameter of the cone at the surface — negative; only with Q343 = 1'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',  desc:'Feed rate for centering (FAUTO = feed of the TOOL CALL)'},
      {q:'Q211', def:'+0',     name:'Dwell time at depth',    unit:'s',       desc:'Seconds to dwell at the bottom'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
      {q:'Q342', def:'+0',     name:'Roughing diameter',      unit:'mm',      desc:'Diameter of a pre-drilled hole — 0 = no hole; the tool starts where its cone touches it'},
      {q:'Q253', def:'+500',   name:'Feed rate — pre-positioning', unit:'mm/min', desc:'Feed rate down to the start in the pre-drilled hole — 0 or FMAX = rapid'},
    ]
  },
  {
    num: 206,
    name: 'Tapping',
    desc: 'Taps with a floating tap holder at Q206; pitch = Q206 / S, M3 = right-hand, M4 = left-hand thread.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',     unit:'mm',      desc:'Incremental distance above surface for rapid approach (guide value: 4 x pitch)'},
      {q:'Q201', def:'-18',   name:'Thread depth',         unit:'mm',      desc:'Thread depth — negative (e.g. -18)'},
      {q:'Q206', def:'+150',  name:'Feed rate — plunge',   unit:'mm/min',  desc:'Tapping feed = S × pitch (FAUTO = feed of the TOOL CALL)'},
      {q:'Q211', def:'+0',    name:'Dwell time at depth',  unit:'s',       desc:'Seconds at the bottom before the spindle reverses (0 to 0.5 s)'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',   unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance', unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
    ]
  },
  {
    num: 207,
    name: 'Rigid Tapping',
    desc: 'Taps without a floating tap holder in one pass. Feed = pitch × RPM.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',     unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-18',   name:'Thread depth',         unit:'mm',      desc:'Thread depth — negative (e.g. -18)'},
      {q:'Q239', def:'+1.25', name:'Thread pitch',         unit:'mm',      desc:'Pitch of thread — positive = right-hand, negative = left-hand'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',   unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance', unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
    ]
  },
  {
    num: 209,
    name: 'Tapping with Chip Breaking',
    desc: 'Taps a thread with periodic chip breaking retract. Feed = pitch × RPM.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',     unit:'mm',      desc:'Incremental distance above surface for rapid approach'},
      {q:'Q201', def:'-15',   name:'Thread depth',         unit:'mm',      desc:'Thread depth — negative (e.g. -15)'},
      {q:'Q239', def:'+1.25', name:'Thread pitch',         unit:'mm',      desc:'Pitch of thread — positive = right-hand, negative = left-hand'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',   unit:'mm',      desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance', unit:'mm',      desc:'Incremental Z height for final retract after cycle'},
      {q:'Q257', def:'+5',    name:'Depth per chip break', unit:'mm',      desc:'Infeed between each chip-breaking retract — 0 = single pass'},
      {q:'Q256', def:'+0.2',  name:'Chip break retract',   unit:'× pitch', desc:'Retract for chip breaking as a MULTIPLE of the pitch Q239 (retract = Q256 × Q239); 0 = full retract out of the hole'},
      {q:'Q336', def:'+0',    name:'Spindle angle',        unit:'deg',     desc:'Spindle orientation angle at positioning (0 = ignored)'},
      {q:'Q403', def:'+1',    name:'Retraction factor',    unit:'×',       desc:'Multiplier for spindle speed and synchronized feed during retraction'},
    ]
  },
  {
    num: 208,
    name: 'Bore Milling',
    desc: 'Helically mills a bore to depth (solid or pre-drilled), one effective-radius path.',
    params: [
      {q:'Q200', def:'+2',    name:'Safety clearance',    unit:'mm',      desc:'Distance above surface for rapid approach'},
      {q:'Q201', def:'-20',   name:'Depth',               unit:'mm',      desc:'Machining depth — negative value (e.g. -20)'},
      {q:'Q206', def:'+150',  name:'Feed rate — plunge',  unit:'mm/min',  desc:'Feed rate for downward cutting'},
      {q:'Q334', def:'+0',    name:'Infeed per pass',     unit:'mm',      desc:'Depth per pass — 0 = single full depth pass'},
      {q:'Q203', def:'+0',    name:'Surface coordinate',  unit:'mm',      desc:'Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',   name:'2nd safety clearance',unit:'mm',      desc:'Z height for final retract'},
      {q:'Q335', def:'+10',   name:'Nominal diameter',    unit:'mm',      desc:'Target bore diameter'},
      {q:'Q342', def:'+0',    name:'Pre-drilled dia.',    unit:'mm',      desc:'Existing hole diameter — 0 if solid material'},
      {q:'Q351', def:'+1',    name:'Milling mode',         unit:'',        desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q370', def:'+1',    name:'Path overlap factor',  unit:'× R',     desc:'Radial stepover factor: Q370 × active tool radius; 0 = automatic path distribution'},
    ]
  },
  {
    num: 251,
    name: 'Rectangular Pocket',
    desc: 'Roughs and finishes a rectangular pocket with corner radius.',
    params: [
      {q:'Q215', def:'+0',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (needs Q368 or Q369)'},
      {q:'Q218', def:'+60',    name:'First side length',      unit:'mm',       desc:'Pocket length, parallel to X before the rotation'},
      {q:'Q219', def:'+20',    name:'Second side length',     unit:'mm',       desc:'Pocket width, parallel to Y before the rotation'},
      {q:'Q220', def:'+0',     name:'Corner radius',          unit:'mm',       desc:'Radius of the pocket corners — 0 = tool radius'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane — 0 = no side finishing'},
      {q:'Q224', def:'+0',     name:'Angle of rotation',      unit:'deg',      desc:'Rotates the pocket about the tool position of the call'},
      {q:'Q367', def:'+0',     name:'Pocket position',        unit:'',         desc:'Tool position of the call: 0 = center, 1 = lower left, 2 = lower right, 3 = upper right, 4 = upper left corner'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q351', def:'+1',     name:'Milling mode',           unit:'',         desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',       desc:'Distance from the surface to the floor — negative (e.g. -20)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per cut — greater than 0; not more than LCUTS of the tool is used'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in the tool axis — 0 = no floor finishing'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate for moving to depth (FAUTO = feed of the TOOL CALL)'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing the side — 0 = one infeed'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Radial stepover factor: Q370 × active tool radius; 1.41 at most'},
      {q:'Q366', def:'+0',     name:'Plunging strategy',      unit:'',         desc:'0 = vertical, 1 = helical, 2 = reciprocating; 0 is the only choice for a tool with ANGLE 0'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate for finishing side and floor (FAUTO = feed of the TOOL CALL)'},
      {q:'Q439', def:'+0',     name:'Feed rate reference',    unit:'',         desc:'0 = tool center path, 1 = cutting edge when finishing the side, 2 = also when finishing the floor, 3 = always'},
    ]
  },
  {
    num: 252,
    name: 'Circular Pocket',
    desc: 'Roughs and finishes a circular pocket.',
    params: [
      {q:'Q215', def:'+0',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (needs Q368 or Q369)'},
      {q:'Q223', def:'+50',    name:'Circle diameter',        unit:'mm',       desc:'Diameter of the finished pocket'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane — 0 = no side finishing'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q351', def:'+1',     name:'Milling mode',           unit:'',         desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',       desc:'Distance from the surface to the floor — negative (e.g. -20)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per cut — greater than 0; not more than LCUTS of the tool is used'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in the tool axis — 0 = no floor finishing'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate for moving to depth (FAUTO = feed of the TOOL CALL)'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing the side — 0 = one infeed'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Radial stepover factor: Q370 × active tool radius; 1.41 at most'},
      {q:'Q366', def:'+0',     name:'Plunging strategy',      unit:'',         desc:'0 = vertical, 1 = helical; 0 is the only choice for a tool with ANGLE 0'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate for finishing side and floor (FAUTO = feed of the TOOL CALL)'},
      {q:'Q439', def:'+0',     name:'Feed rate reference',    unit:'',         desc:'0 = tool center path, 1 = cutting edge when finishing the side, 2 = also when finishing the floor, 3 = always'},
    ]
  },
  {
    num: 253,
    name: 'Slot Milling',
    desc: 'Roughs and finishes a straight slot.',
    params: [
      {q:'Q215', def:'+0',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (needs Q368 or Q369)'},
      {q:'Q218', def:'+60',    name:'Slot length',            unit:'mm',       desc:'Whole slot length including both end arcs'},
      {q:'Q219', def:'+10',    name:'Slot width',             unit:'mm',       desc:'Slot width — equal to the tool diameter = roughing only along the center'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane — 0 = no side finishing'},
      {q:'Q374', def:'+0',     name:'Angle of rotation',      unit:'deg',      desc:'Rotates the slot about the tool position of the call'},
      {q:'Q367', def:'+0',     name:'Slot position',          unit:'',         desc:'Tool position of the call: 0 = center, 1 = left end, 2 = center of the left arc, 3 = center of the right arc, 4 = right end'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q351', def:'+1',     name:'Milling mode',           unit:'',         desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',       desc:'Distance from the surface to the floor — negative (e.g. -20)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per cut — greater than 0; not more than LCUTS of the tool is used'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in the tool axis — 0 = no floor finishing'},
      {q:'Q206', def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate for moving to depth (FAUTO = feed of the TOOL CALL)'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing the side — 0 = one infeed'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q366', def:'+0',     name:'Plunging strategy',      unit:'',         desc:'0 = vertical, 1 or 2 = reciprocating; 0 is the only choice for a tool with ANGLE 0'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate for finishing side and floor (FAUTO = feed of the TOOL CALL)'},
      {q:'Q439', def:'+0',     name:'Feed rate reference',    unit:'',         desc:'0 = tool center path, 1 = cutting edge when finishing the side, 2 = also when finishing the floor, 3 = always'},
    ]
  },
  {
    num: 256,
    name: 'Rectangular Stud',
    desc: 'Mills a rectangular stud from the outside, from the blank size inwards.',
    params: [
      {q:'Q218', def:'+60',    name:'First side length',      unit:'mm',       desc:'Stud length, parallel to X before the rotation'},
      {q:'Q424', def:'+75',    name:'Blank side length 1',    unit:'mm',       desc:'Blank length parallel to Q218 — not smaller than Q218'},
      {q:'Q219', def:'+20',    name:'Second side length',     unit:'mm',       desc:'Stud width, parallel to Y before the rotation'},
      {q:'Q425', def:'+60',    name:'Blank side length 2',    unit:'mm',       desc:'Blank width parallel to Q219 — not smaller than Q219'},
      {q:'Q220', def:'+0',     name:'Radius / chamfer',       unit:'mm',       desc:'Positive = corner radius, negative = chamfer of this length at every corner, 0 = sharp corners'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane — 0 = no side finishing'},
      {q:'Q224', def:'+0',     name:'Angle of rotation',      unit:'deg',      desc:'Rotates the stud about the tool position of the call'},
      {q:'Q367', def:'+0',     name:'Stud position',          unit:'',         desc:'Tool position of the call: 0 = center, 1 = lower left, 2 = lower right, 3 = upper right, 4 = upper left corner'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q351', def:'+1',     name:'Milling mode',           unit:'',         desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',       desc:'Distance from the surface to the floor — negative (e.g. -20)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per cut — greater than 0; not more than LCUTS of the tool is used'},
      {q:'Q206', def:'+3000',  name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate for moving to depth beside the blank (FAUTO, FMAX allowed)'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Stepover = Q370 × active tool radius (up to 1.9999); corners get extra laps where needed'},
      {q:'Q437', def:'+0',     name:'Approach position',      unit:'',         desc:'0 = 2 mm right of the blank, 1 = lower left, 2 = lower right, 3 = upper right, 4 = upper left corner (spiral path)'},
      {q:'Q215', def:'+1',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (needs Q368 or Q369)'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in the tool axis — 0 = no floor finishing'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing the side — 0 = one infeed'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate for finishing side and floor (FAUTO = feed of the TOOL CALL)'},
    ]
  },
  {
    num: 257,
    name: 'Circular Stud',
    desc: 'Mills a circular stud from the outside on a spiral, from the blank diameter inwards.',
    params: [
      {q:'Q223', def:'+50',    name:'Finished part diameter', unit:'mm',       desc:'Diameter of the finished stud'},
      {q:'Q222', def:'+52',    name:'Blank diameter',         unit:'mm',       desc:'Diameter of the blank — not smaller than Q223'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane — 0 = no side finishing'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q351', def:'+1',     name:'Milling mode',           unit:'',         desc:'+1 or 0 = climb (down) milling, -1 = conventional (up) milling; spindle direction is taken into account'},
      {q:'Q201', def:'-20',    name:'Depth',                  unit:'mm',       desc:'Distance from the surface to the floor — negative (e.g. -20)'},
      {q:'Q202', def:'+5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per cut — greater than 0; not more than LCUTS of the tool is used'},
      {q:'Q206', def:'+3000',  name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate for moving to depth beside the blank (FAUTO, FMAX allowed)'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Stepover = Q370 × active tool radius (up to 1.9999)'},
      {q:'Q376', def:'-1',     name:'Starting angle',         unit:'deg',      desc:'Polar angle of the approach about the stud center; -1 = automatic (the simulator starts at 0°, on +X)'},
      {q:'Q215', def:'+1',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (needs Q368 or Q369)'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in the tool axis — 0 = no floor finishing'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing the side — 0 = one infeed'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate for finishing side and floor (FAUTO = feed of the TOOL CALL)'},
    ]
  },
  {
    num: 233,
    name: 'Face Milling',
    desc: 'Face-mills a rectangle from Q227 down to Q386 in infeeds; optional side walls (limits) and finishing.',
    params: [
      {q:'Q215', def:'+0',     name:'Machining operation',    unit:'',         desc:'0 = roughing and finishing, 1 = roughing only, 2 = finishing only (floor with Q369, a wall with Q368)'},
      {q:'Q389', def:'+2',     name:'Milling strategy',       unit:'',         desc:'0/1 = meander with stepover outside / at the edge, 2/3 = line by line with overtravel / at the edge, 4 = helical from the outside inwards'},
      {q:'Q350', def:'+1',     name:'Milling direction',      unit:'',         desc:'1 = paths along X, 2 = paths along Y'},
      {q:'Q218', def:'+60',    name:'First side length',      unit:'mm',       desc:'Length in X; the sign gives the direction from the start corner'},
      {q:'Q219', def:'+20',    name:'Second side length',     unit:'mm',       desc:'Length in Y; the sign gives the direction from the start corner'},
      {q:'Q227', def:'+0',     name:'Starting point in 3rd axis', unit:'mm',   desc:'Absolute Z of the workpiece surface the infeeds count from'},
      {q:'Q386', def:'-1',     name:'End point in 3rd axis',  unit:'mm',       desc:'Absolute Z of the finished surface — below Q227; equal to Q227 = cycle not run'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in Z, milled in the last infeed at Q385 — 0 = none'},
      {q:'Q202', def:'+5',     name:'Maximum plunging depth', unit:'mm',       desc:'Largest infeed — greater than 0; the infeeds are equal; not more than LCUTS of the tool'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Largest stepover = Q370 × tool radius (up to 1.9999); the paths are spaced evenly'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate of the last infeed and of the side finishing (FAUTO allowed)'},
      {q:'Q253', def:'+750',   name:'Feed rate — pre-positioning', unit:'mm/min', desc:'Feed rate for stepovers outside the surface and the next infeed (FMAX, FAUTO allowed)'},
      {q:'Q357', def:'+2',     name:'Safety clearance to the side', unit:'mm', desc:'Distance of the tool from the surface edge at the start and the end of the paths'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above Q227 for rapid approach'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height above Q227 for the final retract'},
      {q:'Q347', def:'+0',     name:'1st limit',              unit:'',         desc:'Side with a wall: 0 = none, -1/+1 = negative/positive X end, -2/+2 = negative/positive Y end (not with Q389=4)'},
      {q:'Q348', def:'+0',     name:'2nd limit',              unit:'',         desc:'See Q347'},
      {q:'Q349', def:'+0',     name:'3rd limit',              unit:'',         desc:'See Q347'},
      {q:'Q220', def:'+0',     name:'Corner radius',          unit:'mm',       desc:'Radius of the approach and departure arcs at a wall (Q389 = 2 or 3)'},
      {q:'Q368', def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Allowance left at a wall by roughing and finished by Q215 = 0 or 2'},
      {q:'Q338', def:'+0',     name:'Infeed for finishing',   unit:'mm',       desc:'Infeed per cut when finishing a wall — 0 = one infeed'},
      {q:'Q367', def:'-1',     name:'Surface position',       unit:'',         desc:'Tool position of the call: -1 = start corner, 0 = center, 1 = lower left, 2 = lower right, 3 = upper right, 4 = upper left corner'},
    ]
  },
  {
    num: 232,
    name: 'Face Milling',
    desc: 'Face-mills a rectangle from the start point Q225/Q226, from Q227 down to Q386 in infeeds.',
    params: [
      {q:'Q389', def:'+2',     name:'Milling strategy',       unit:'',         desc:'0 = meander, stepover outside, 1 = meander, stepover at the edge, 2 = line by line'},
      {q:'Q225', def:'+0',     name:'Starting point in 1st axis', unit:'mm',   desc:'Absolute X of the start corner of the surface'},
      {q:'Q226', def:'+0',     name:'Starting point in 2nd axis', unit:'mm',   desc:'Absolute Y of the start corner of the surface'},
      {q:'Q227', def:'+2.5',   name:'Starting point in 3rd axis', unit:'mm',   desc:'Absolute Z of the workpiece surface the infeeds count from'},
      {q:'Q386', def:'+0',     name:'End point in 3rd axis',  unit:'mm',       desc:'Absolute Z of the finished surface — below Q227; equal to Q227 = cycle not run'},
      {q:'Q218', def:'+150',   name:'First side length',      unit:'mm',       desc:'Length in X; the sign gives the direction of the first path'},
      {q:'Q219', def:'+75',    name:'Second side length',     unit:'mm',       desc:'Length in Y; the sign gives the direction of the first stepover'},
      {q:'Q202', def:'+5',     name:'Maximum plunging depth', unit:'mm',       desc:'Largest infeed; the infeeds are equal — 0 = one infeed'},
      {q:'Q369', def:'+0',     name:'Allowance for floor',    unit:'mm',       desc:'Finishing allowance in Z, milled in the last infeed at Q385 — 0 = none'},
      {q:'Q370', def:'+1',     name:'Path overlap factor',    unit:'× R',      desc:'Largest stepover = Q370 × (R − R2 of the tool), up to 1.999; the paths are spaced evenly'},
      {q:'Q207', def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate for milling (FAUTO = feed of the TOOL CALL)'},
      {q:'Q385', def:'+500',   name:'Feed rate — finishing',  unit:'mm/min',   desc:'Feed rate of the last infeed (FAUTO allowed)'},
      {q:'Q253', def:'+750',   name:'Feed rate — pre-positioning', unit:'mm/min', desc:'Feed rate for approaching and stepovers outside the surface (FMAX, FAUTO allowed)'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above Q227 (Q389 = 2: above the current infeed)'},
      {q:'Q357', def:'+2',     name:'Safety clearance to the side', unit:'mm', desc:'Distance of the tool from the surface edge at the start and the end of the paths'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height above Q227 for the final retract'},
    ]
  },
  {
    num: 220,
    name: 'Polar Pattern',
    desc: 'Runs the last machining cycle at points on a circle. Acts at once, without CYCL CALL.',
    params: [
      {q:'Q216', def:'+50',    name:'Center in 1st axis',     unit:'mm',       desc:'X coordinate of the pitch circle center'},
      {q:'Q217', def:'+50',    name:'Center in 2nd axis',     unit:'mm',       desc:'Y coordinate of the pitch circle center'},
      {q:'Q244', def:'+60',    name:'Pitch circle diameter',  unit:'mm',       desc:'Diameter of the circle with the points'},
      {q:'Q245', def:'+0',     name:'Starting angle',         unit:'deg',      desc:'Angle of the first point, counted from the X axis'},
      {q:'Q246', def:'+360',   name:'Stopping angle',         unit:'deg',      desc:'End of the arc with the points — not used when Q247 is not 0'},
      {q:'Q247', def:'+0',     name:'Stepping angle',         unit:'deg',      desc:'Angle between two points — 0 = from Q245, Q246 and Q241; negative = clockwise'},
      {q:'Q241', def:'+8',     name:'Number of repetitions',  unit:'',         desc:'Number of points'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q301', def:'+1',     name:'Move to clearance',      unit:'',         desc:'Height between the machining positions: 0 = safety clearance, 1 = 2nd safety clearance'},
      {q:'Q365', def:'+0',     name:'Type of traverse',       unit:'',         desc:'Move between the points: 0 = straight line, 1 = on the pitch circle'},
    ]
  },
  {
    num: 221,
    name: 'Cartesian Pattern',
    desc: 'Runs the last machining cycle at points in lines and columns. Acts at once, without CYCL CALL.',
    params: [
      {q:'Q225', def:'+15',    name:'Starting point in 1st axis', unit:'mm',       desc:'X coordinate of the first point'},
      {q:'Q226', def:'+15',    name:'Starting point in 2nd axis', unit:'mm',       desc:'Y coordinate of the first point'},
      {q:'Q237', def:'+10',    name:'Spacing in 1st axis',    unit:'mm',       desc:'Distance between the columns'},
      {q:'Q238', def:'+8',     name:'Spacing in 2nd axis',    unit:'mm',       desc:'Distance between the lines'},
      {q:'Q242', def:'+6',     name:'Number of columns',      unit:'',         desc:'Points in one line'},
      {q:'Q243', def:'+4',     name:'Number of lines',        unit:'',         desc:'Number of lines'},
      {q:'Q224', def:'+0',     name:'Angle of rotation',      unit:'deg',      desc:'Rotates the whole pattern about the starting point'},
      {q:'Q200', def:'+2',     name:'Safety clearance',       unit:'mm',       desc:'Incremental distance above surface for rapid approach'},
      {q:'Q203', def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q204', def:'+50',    name:'2nd safety clearance',   unit:'mm',       desc:'Incremental Z height for final retract after cycle'},
      {q:'Q301', def:'+1',     name:'Move to clearance',      unit:'',         desc:'Height between the machining positions: 0 = safety clearance, 1 = 2nd safety clearance'},
    ]
  },
  // Cycles 7, 8 and 10 have sub-blocks CYCL DEF 7.1, 7.2 ... instead of Q rows.
  {
    num: 7,
    name: 'Datum Shift',
    desc: 'Moves the datum for all following blocks. Acts at once, without CYCL CALL; X+0 Y+0 Z+0 resets it.',
    params: [],
    subBlocks: ['X+0', 'Y+0', 'Z+0']
  },
  {
    num: 8,
    name: 'Mirroring',
    desc: 'Mirrors the working plane about the active datum. Acts at once; a sub-block without an axis resets it.',
    params: [],
    subBlocks: ['X']
  },
  {
    num: 10,
    name: 'Rotation',
    desc: 'Rotates the working plane about the active datum. Acts at once; ROT+0 resets it.',
    params: [],
    subBlocks: ['ROT+0']
  },
  // Contour train: 14 names the label of the contour subprogram, 270 sets the
  // approach, 25 mills along the contour (cycles manual pp. 283, 304-310).
  {
    num: 14,
    name: 'Contour',
    desc: 'Lists the labels of the contour subprograms, e.g. CONTOUR LABEL1 /2 /3. Acts at once, without CYCL CALL.',
    params: [],
    subBlocks: ['CONTOUR LABEL1']
  },
  {
    num: 270,
    name: 'Contour Train Data',
    desc: 'Approach, departure and radius compensation for Cycle 25. Acts at once; define it before Cycle 25.',
    params: [
      {q:'Q390', def:'+1',     name:'Type of approach',       unit:'',         desc:'1 = tangential arc, 2 = tangential line, 3 = right angle, 0 and 4 = no approach or departure'},
      {q:'Q391', def:'+1',     name:'Radius compensation',    unit:'',         desc:'0 = R0, 1 = RL, 2 = RR; the contour subprogram then has no RL or RR'},
      {q:'Q392', def:'+5',     name:'Approach radius',        unit:'mm',       desc:'Radius of the approach and departure arc (Q390=1)'},
      {q:'Q393', def:'+90',    name:'Center angle',           unit:'deg',      desc:'Angular length of the approach arc (Q390=1)'},
      {q:'Q394', def:'+0',     name:'Distance from aux. point', unit:'mm',     desc:'Length of the approach line (Q390=2 or 3)'},
    ]
  },
  {
    num: 25,
    name: 'Contour Train',
    desc: 'Mills along the open or closed contour of the first label of Cycle 14.',
    params: [
      {q:'Q1',   def:'-20',    name:'Milling depth',          unit:'mm',       desc:'Incremental depth from the surface Q5, negative'},
      {q:'Q3',   def:'+0',     name:'Allowance for side',     unit:'mm',       desc:'Finishing allowance in the working plane'},
      {q:'Q5',   def:'+0',     name:'Surface coordinate',     unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q7',   def:'+50',    name:'Clearance height',       unit:'mm',       desc:'Absolute Z height for positioning and for the final retract'},
      {q:'Q10',  def:'-5',     name:'Plunging depth',         unit:'mm',       desc:'Infeed per pass; its sign has no effect'},
      {q:'Q11',  def:'+150',   name:'Feed rate — plunge',     unit:'mm/min',   desc:'Feed rate in the tool axis'},
      {q:'Q12',  def:'+500',   name:'Feed rate — milling',    unit:'mm/min',   desc:'Feed rate in the working plane'},
      {q:'Q15',  def:'+1',     name:'Climb or up-cut',        unit:'',         desc:'+1 = climb, -1 = up-cut, 0 = back and forth in alternating infeeds'},
      {q:'Q18',  def:'+0',     name:'Coarse roughing tool',   unit:'',         desc:'Number of the tool that roughed the contour before; only the material it left is milled. 0 = whole contour'},
      {q:'Q446', def:'+0.01',  name:'Residual material',      unit:'mm',       desc:'Residual material up to this thickness is left (Q18)'},
      {q:'Q447', def:'+10',    name:'Connection distance',    unit:'mm',       desc:'Areas closer than this are milled without lifting off (Q18)'},
      {q:'Q448', def:'+2',     name:'Path extension',         unit:'mm',       desc:'Extension of the path at both ends of an area (Q18)'},
    ]
  },
  // Contour pocket: 20 is the data for 21 to 24, they all use the subcontours of
  // Cycle 14 (cycles manual pp. 280-303).
  {
    num: 20,
    name: 'Contour Data',
    desc: 'Depth, allowances and clearances for Cycles 21 to 24. Acts at once; define it before them.',
    params: [
      {q:'Q1',    def:'-20',     name:'Milling depth',           unit:'mm',       desc:'Incremental depth from the surface Q5, negative'},
      {q:'Q2',    def:'+1',      name:'Path overlap factor',     unit:'',         desc:'Stepover = Q2 x tool radius, up to 1.9999'},
      {q:'Q3',    def:'+0.2',    name:'Allowance for side',      unit:'mm',       desc:'Finishing allowance in the working plane'},
      {q:'Q4',    def:'+0.1',    name:'Allowance for floor',     unit:'mm',       desc:'Finishing allowance for the floor'},
      {q:'Q5',    def:'+0',      name:'Surface coordinate',      unit:'mm',       desc:'Absolute Z coordinate of workpiece surface'},
      {q:'Q6',    def:'+2',      name:'Safety clearance',        unit:'mm',       desc:'Incremental distance of the tool from the surface before it plunges'},
      {q:'Q7',    def:'+50',     name:'Clearance height',        unit:'mm',       desc:'Absolute Z height for positioning and for the final retract'},
      {q:'Q8',    def:'+0',      name:'Rounding radius',         unit:'mm',       desc:'Rounds the inside corners of the outermost path of the tool center, 0 = none'},
      {q:'Q9',    def:'+1',      name:'Direction of rotation',   unit:'',         desc:'+1 = climb, -1 = up-cut, for pockets and islands'},
    ]
  },
  {
    num: 21,
    name: 'Pilot Drilling',
    desc: 'Drills where Cycle 22 plunges into the pocket of Cycle 14. Needs the data of Cycle 20.',
    params: [
      {q:'Q10',   def:'-5',      name:'Plunging depth',          unit:'mm',       desc:'Infeed per cut; its sign has no effect'},
      {q:'Q11',   def:'+150',    name:'Feed rate — plunge',      unit:'mm/min',   desc:'Feed rate in the tool axis'},
      {q:'Q13',   def:'+0',      name:'Rough-out tool',          unit:'',         desc:'Number of the tool that Cycle 22 will use; 0 = the current tool'},
    ]
  },
  {
    num: 22,
    name: 'Rough-Out',
    desc: 'Roughs the pocket of Cycle 14 around its islands. Needs the data of Cycle 20.',
    params: [
      {q:'Q10',   def:'-5',      name:'Plunging depth',          unit:'mm',       desc:'Infeed per pass; its sign has no effect'},
      {q:'Q11',   def:'+150',    name:'Feed rate — plunge',      unit:'mm/min',   desc:'Feed rate in the tool axis'},
      {q:'Q12',   def:'+500',    name:'Feed rate — milling',     unit:'mm/min',   desc:'Feed rate in the working plane'},
      {q:'Q18',   def:'+0',      name:'Coarse roughing tool',    unit:'',         desc:'Number of the tool that roughed the pocket before; only the material it left is milled. 0 = whole pocket'},
      {q:'Q19',   def:'+0',      name:'Feed rate — reciprocation', unit:'mm/min',   desc:'Feed rate of the helical or reciprocating plunge with ANGLE of the tool; 0 = vertical plunge at Q11'},
      {q:'Q208',  def:'+99999',  name:'Retraction feed rate',    unit:'mm/min',   desc:'Feed rate out of the pocket; 0 = feed rate Q12'},
      {q:'Q401',  def:'+100',    name:'Feed rate factor',        unit:'%',        desc:'Milling feed rate where the tool cuts with its full width'},
      {q:'Q404',  def:'+0',      name:'Fine roughing strategy',  unit:'',         desc:'Between the places with Q18: 0 = along the contour at depth, 1 = retract to the safety clearance'},
    ]
  },
  {
    num: 23,
    name: 'Floor Finishing',
    desc: 'Mills the floor allowance Q4 of the pocket of Cycle 14 down to the depth Q1. Needs the data of Cycle 20.',
    params: [
      {q:'Q11',   def:'+150',    name:'Feed rate — plunge',      unit:'mm/min',   desc:'Feed rate in the tool axis and on the approach arc'},
      {q:'Q12',   def:'+500',    name:'Feed rate — milling',     unit:'mm/min',   desc:'Feed rate in the working plane'},
      {q:'Q208',  def:'+99999',  name:'Retraction feed rate',    unit:'mm/min',   desc:'Feed rate out of the pocket; 0 = feed rate Q12'},
    ]
  },
  {
    num: 24,
    name: 'Side Finishing',
    desc: 'Mills the side allowance Q3 along every contour of Cycle 14. Needs the data of Cycle 20.',
    params: [
      {q:'Q9',    def:'+1',      name:'Direction of rotation',   unit:'',         desc:'+1 = climb (counterclockwise in a pocket with M3), -1 = up-cut'},
      {q:'Q10',   def:'+5',      name:'Plunging depth',          unit:'mm',       desc:'Infeed per pass; its sign has no effect'},
      {q:'Q11',   def:'+150',    name:'Feed rate — plunge',      unit:'mm/min',   desc:'Feed rate in the tool axis'},
      {q:'Q12',   def:'+500',    name:'Feed rate — milling',     unit:'mm/min',   desc:'Feed rate in the working plane'},
      {q:'Q14',   def:'+0',      name:'Allowance for side',      unit:'mm',       desc:'Allowance that stays after finishing; smaller than Q3 of Cycle 20'},
      {q:'Q438',  def:'-1',      name:'Rough-out tool',          unit:'',         desc:'Number of the tool that roughed the pocket; -1 = the tool of the last Cycle 22, 0 = not roughed'},
    ]
  },
  {
    num: 247,
    name: 'Presetting',
    desc: 'Activates a preset and resets datum shift, mirroring and rotation.',
    params: [
      {q:'Q339', def:'+0',    name:'Preset number',        unit:'',        desc:'Number in the preset table, 0 to 65535; the simulator has one preset only'},
    ]
  }
];

var Q_FEED_PARAMS = []; // no FMAX on any cycle feed param

var Q_FAUTO_PARAMS = ['Q206','Q207','Q208','Q209','Q212','Q213','Q385']; // Q popup outside a cycle; inside one cycleAutoFeedParameter decides

var TOOL_CUT_COLORS = [
  [0.95, 0.55, 0.20], // tool 1: orange
  [0.25, 0.75, 0.45], // tool 2: green
  [0.25, 0.55, 0.95], // tool 3: blue
  [0.90, 0.25, 0.30], // tool 4: red
  [0.70, 0.25, 0.90], // tool 5: purple
  [0.15, 0.80, 0.80], // tool 6: cyan
  [0.90, 0.80, 0.10], // tool 7: yellow
  [0.90, 0.35, 0.70], // tool 8: pink
];

var LESSONS = [
{
  id:'L01', title:'Program skeleton & BLK FORM (the blank)',
  card:{
    lead:'A program is a list of <b>blocks</b>, one per line, between BEGIN PGM and END PGM. <b>BLK FORM</b> describes the raw blank so the control can draw it.',
    syntax:[
      { code:'BEGIN PGM name MM', text:'First line: program name and unit. The control writes it, together with the matching END PGM line, when the program is created.' },
      { code:'BLK FORM 0.1 Z X.. Y.. Z..', text:'Spindle axis and the MIN corner of the blank: the smallest X, Y and Z.' },
      { code:'BLK FORM 0.2 X.. Y.. Z..', text:'The MAX corner of the blank: the largest X, Y and Z.',
        figure:function(){ return learnFigFrom(learnSvgBlank(100, 80, 20)); } },
      { code:'; text', text:'A comment. The control ignores everything after the semicolon.' }
    ],
    example:'BEGIN PGM BLOCK MM\n; blank 60 x 50 x 10\nBLK FORM 0.1 Z X+0 Y+0 Z-10\nBLK FORM 0.2 X+60 Y+50 Z+0\nEND PGM BLOCK MM',
    rules:[
      'The name after <code>BEGIN PGM</code> and <code>END PGM</code> is the same.',
      'With the datum on the top face the blank reaches from a negative Z up to <code>Z+0</code>. With the datum on the bottom face it reaches from <code>Z+0</code> up to a positive Z.',
      'Both <code>BLK FORM</code> lines belong together and come before any machining.'
    ],
    mistakes:[
      'MIN and MAX corner swapped — every MIN value must be smaller than its MAX value, otherwise there is no blank.',
      'Positive depth in <code>0.1</code> while <code>0.2</code> ends at <code>Z+0</code> — the blank would have to hang above its own top face.',
      'Axis letter missing after <code>0.1</code> — the control does not know which axis the spindle is on.'
    ],
    refs:[
      { doc:'klartext', page:93, label:'Structure of an NC program in HEIDENHAIN Klartext' },
      { doc:'klartext', page:94, label:'Defining the workpiece blank: BLK FORM' },
      { doc:'klartext', page:200, label:'Adding comments' }
    ]
  },
  muteProbs:[/No TOOL CALL/i, /no (cutting|tool) (moves?|movement)/i],
  slides:[
    { html:function(){ return ''
      + '<p>A program is plain text, one <b>block</b> per line. It always opens and closes with the same name; <code>MM</code> = millimetres:</p>'
      + learnSnippet('BEGIN PGM PLATE MM\n;  ...your blocks go here...\nEND PGM PLATE MM')
      + '<p>The control writes these two lines <b>automatically</b> when you create a program — you never type them yourself. Everything after <code>;</code> is a <b>comment</b> — the control ignores it.</p>'; } },
    { html:function(){ return ''
      + '<p><b>BLK FORM</b> = the raw blank, given by two corners: <code>0.1</code> MIN (bottom), <code>0.2</code> MAX (top). Top face at <code>Z+0</code>, depth in <b>negative Z</b>:</p>'
      + learnSvgBlank(100, 80, 20)
      + learnSnippet('BLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0')
      + '<p>The <code>Z</code> after <code>0.1</code> is the <b>spindle axis</b>. Zero can also sit at the <b>bottom</b>: <code>0.1 \u2026 Z+0</code>, <code>0.2 \u2026 Z+20</code>.</p>'; } },
    { html:function(){ return ''
      + '<p>The complete skeleton — the smallest valid program:</p>'
      + learnSnippet('BEGIN PGM PLATE MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\n; tool + moves come next lesson\nEND PGM PLATE MM')
      + '<p>Now write it yourself \u2014 start the <b>practice</b> below. Your blank appears in 3D as you type.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Add a comment to the program \u2014 e.g. describe the blank',
      answerPrefix:'; ',
      hints:[
        'A comment is a note for a human; the control skips it. Which character starts one? The reference shows it.',
        'The highlighted line already starts with <code>;</code> \u2014 type your note right after it. Everything after the semicolon is free text.',
        'Complete the highlighted line so it reads:<br><code>; blank 100 x 80 x 20</code>'
      ],
      solRepl:['BLK FORM 0.1','; blank 100 x 80 x 20\nBLK FORM 0.1'],
      starter:'BEGIN PGM FIRST MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\n\nEND PGM FIRST MM',
      checks:[
        {t:'has_comment', label:'Program contains a comment (text after ;)',
         hint:'Everything after a semicolon is a comment. Write your note after the ; in the highlighted line, e.g.  ; blank 100 x 80 x 20'},
        {t:'begin_end', label:'Program skeleton still valid',
         hint:'Keep BEGIN PGM / END PGM and both BLK FORM lines untouched.'},
        {t:'blk', dx:100, dy:80, dz:20, label:'Blank unchanged (100 \u00d7 80 \u00d7 20 mm)',
         hint:'Only add a comment line \u2014 the BLK FORM lines stay as they are.'}
      ]
    },
    {
      prompt:'Add BLK FORM for a 90 \u00d7 40 \u00d7 15 mm blank (top face at Z+0)',
      hints:[
        'The blank always takes <b>two</b> lines: corner 0.1 = MIN (bottom), corner 0.2 = MAX (top). Watch the 3D view \u2014 it appears the moment both lines are valid.',
        'Line 0.1 also carries the spindle axis letter and the <b>negative</b> depth: <code>BLK FORM 0.1 Z X+0 Y+0 Z-?</code><br>Line 0.2 carries the far corner: <code>BLK FORM 0.2 X+? Y+? Z+0</code>',
        'Top face at Z+0 and 15 mm deep means the bottom sits at Z-15:<br><code>BLK FORM 0.1 Z X+0 Y+0 Z-15</code><br><code>BLK FORM 0.2 X+90 Y+40 Z+0</code>'
      ],
      sol:'BLK FORM 0.1 Z X+0 Y+0 Z-15\nBLK FORM 0.2 X+90 Y+40 Z+0',
      starter:'BEGIN PGM PLATE MM\n; add the two BLK FORM lines here\n\nEND PGM PLATE MM',
      checks:[
        {t:'begin_end', name:'PLATE', label:'Program skeleton intact (BEGIN/END)',
         hint:'Don\u2019t delete or change the BEGIN PGM / END PGM lines \u2014 the control generates them for you.'},
        {t:'blk', dx:90, dy:40, dz:15, label:'Blank is 90 \u00d7 40 mm, 15 mm deep (Z-15 \u2192 Z+0)',
         hint:'Two BLK FORM lines: 0.1 Z X+0 Y+0 Z-15 and 0.2 X+90 Y+40 Z+0.'},
        {t:'blk_axis', label:'Spindle axis Z declared in BLK FORM 0.1',
         hint:'The axis letter goes right after 0.1: BLK FORM 0.1 Z \u2026'}
      ]
    },
    {
      prompt:'Add BLK FORM with Z+0 at the BOTTOM of the blank: 100 \u00d7 100 \u00d7 20 mm, top face at Z+20',
      hints:[
        'Same two lines as before \u2014 only the datum moved. If zero is at the bottom face, is any part of the blank still in negative Z?',
        'The whole blank now lives in <b>positive</b> Z: the MIN corner sits at <code>Z+0</code> and the MAX corner 20 mm above it.',
        '<code>BLK FORM 0.1 Z X+0 Y+0 Z+0</code><br><code>BLK FORM 0.2 X+100 Y+100 Z+20</code>'
      ],
      sol:'BLK FORM 0.1 Z X+0 Y+0 Z+0\nBLK FORM 0.2 X+100 Y+100 Z+20',
      starter:'BEGIN PGM BOTTOM MM\n; blank 100 x 100 x 20, zero at the bottom face\n\nEND PGM BOTTOM MM',
      checks:[
        {t:'begin_end', label:'Program skeleton valid',
         hint:'Keep BEGIN PGM BOTTOM MM \u2026 END PGM BOTTOM MM.'},
        {t:'blk', dx:100, dy:100, dz:20, top:20, label:'Blank 100 \u00d7 100 \u00d7 20 with Z+0 at the bottom (Z+0 \u2192 Z+20)',
         hint:'Corner 0.1 sits at Z+0, corner 0.2 at Z+20 \u2014 the whole blank lives in positive Z.'},
        {t:'blk_axis', label:'Spindle axis Z declared in BLK FORM 0.1',
         hint:'BLK FORM 0.1 Z X+0 Y+0 Z+0'}
      ]
    }
  ]
},
{
  id:'L02', title:'Tool & spindle \u2014 TOOL CALL, S, F, M3/M8',
  card:{
    lead:'<b>TOOL CALL</b> puts a tool from the tool table into the spindle and sets speed and feed. <b>M functions</b> then switch the spindle and the coolant.',
    syntax:[
      { code:'TOOL CALL n Z S.. F.. DL.. DR..', text:'Tool number, spindle axis, spindle speed in rpm and feed rate in mm/min. The optional <code>DL</code> and <code>DR</code> shift the tool length and radius for this call only; the tool table stays unchanged.',
        figure:function(){ return learnFigFrom(learnSvgToolCall()); } },
      { code:'M3 / M5', text:'Spindle on clockwise / spindle stop.' },
      { code:'M8 / M9', text:'Coolant on / coolant off.' }
    ],
    example:'TOOL CALL 2 Z S4000 F400\nM3\nM8\n; machining\nM5\nM9',
    rules:[
      'The tool number must exist in the tool table. Length and radius come from there, not from the program.',
      'The feed from <code>TOOL CALL</code> stays active until a block programs another <code>F</code>.',
      'Order: tool call, spindle and coolant on, machining, spindle and coolant off.'
    ],
    mistakes:[
      'Cutting moves before <code>M3</code> — the tool is pushed into the material with a standing spindle.',
      '<code>S</code> and <code>F</code> mixed up — a feed of 3000 mm/min with 500 rpm overloads the tool.',
      'Tool number of a different tool — the control uses that tool’s length and radius for every move.'
    ],
    refs:[
      { doc:'klartext', page:133, label:'Calling the tool data' },
      { doc:'klartext', page:127, label:'Spindle speed S' },
      { doc:'klartext', page:126, label:'Feed rate F' },
      { doc:'klartext', page:233, label:'Miscellaneous functions for program run inspection, spindle and coolant' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p><b>TOOL CALL</b> loads a tool from the tool table: tool number, spindle axis <code>Z</code>, spindle speed <code>S</code> in rpm and default feed <code>F</code> in mm/min:</p>'
      + learnSnippet('TOOL CALL 1 Z S3000 F500')
      + '<p>Tool <code>1</code> is the D10 end mill \u2014 see the <b>Tools</b> tab.</p>'; } },
    { html:function(){ return ''
      + learnSvgToolCall()
      + '<p>Every word has a job. <b>DL</b> and <b>DR</b> are optional delta values: they change the tool length and radius for this call only. Length <b>L</b> and radius <b>R</b> themselves always come from the tool table.</p>'; } },
    { html:function(){ return ''
      + '<p><b>M functions</b> switch machine states:</p>'
      + learnSnippet('M3  ; spindle ON (clockwise)\nM8  ; coolant ON\n;   ...machining...\nM5  ; spindle OFF\nM9  ; coolant OFF')
      + '<p>Typical order: <b>TOOL CALL \u2192 M3 M8 \u2192 machining \u2192 M5 M9</b>. Cutting with the spindle off breaks tools.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Call tool 1 (D10 end mill) with spindle 3000 rpm and feed 500',
      hints:[
        "A tool is loaded on one line that starts with <code>TOOL CALL</code> — the reference shows the shape.",
        "Fill in <code>TOOL CALL 1 Z S… F…</code>: the spindle axis is Z, then the speed and the feed.",
        "<code>TOOL CALL 1 Z S3000 F500</code>"
      ],
      sol:'TOOL CALL 1 Z S3000 F500',
      starter:'BEGIN PGM TOOLS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\n; call the tool here\n\nEND PGM TOOLS MM',
      checks:[
        {t:'toolcall', T:1, S:3000, F:500, label:'TOOL CALL 1 Z with S3000 and F500',
         hint:'One line: TOOL CALL 1 Z S3000 F500'}
      ]
    },
    {
      prompt:'Switch the spindle and the coolant ON, after the tool call',
      hints:[
        "Machine states flip with <b>M-functions</b>, one per line — see the reference.",
        "A line with just <code>M3</code> (spindle on), then a line with just <code>M8</code> (coolant on), below the TOOL CALL.",
        "<code>M3</code><br><code>M8</code>"
      ],
      sol:'M3\nM8',
      starter:'BEGIN PGM TOOLS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\n; >>> write here\n\nEND PGM TOOLS MM',
      checks:[
        {t:'uses', re:/\bM3\b/, label:'Spindle ON \u2014 M3', hint:'Add a block with just M3.'},
        {t:'uses', re:/\bM8\b/, label:'Coolant ON \u2014 M8', hint:'Add a block with just M8.'},
        {t:'order', a:/TOOL\s+CALL/i, b:/\bM3\b/, label:'M3 comes after the TOOL CALL',
         hint:'First load the tool, then start the spindle.'}
      ]
    },
    {
      prompt:'Prepare the D6.8 drill (tool 4): tool call with S2500 F150, spindle and coolant ON, and both OFF at the end',
      hints:[
        "Follow the usual order: load the tool, switch things on, machine, switch them off.",
        "<code>TOOL CALL 4 Z S2500 F150</code>, then <code>M3</code> and <code>M8</code>; finish with <code>M5</code>, then <code>M9</code>.",
        "<code>TOOL CALL 4 Z S2500 F150</code><br><code>M3</code><br><code>M8</code><br>…<br><code>M5</code><br><code>M9</code>"
      ],
      sol:'TOOL CALL 4 Z S2500 F150\nM3\nM8\n; ...drilling here...\nM5\nM9',
      starter:'BEGIN PGM TOOLS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\n; >>> write here\n\nEND PGM TOOLS MM',
      checks:[
        {t:'toolcall', T:4, S:2500, F:150, label:'TOOL CALL 4 Z with S2500 and F150',
         hint:'TOOL CALL 4 Z S2500 F150'},
        {t:'uses', re:/\bM3\b/, label:'M3 \u2014 spindle ON', hint:'Start the spindle after the tool call.'},
        {t:'uses', re:/\bM8\b/, label:'M8 \u2014 coolant ON', hint:'Coolant on before drilling.'},
        {t:'order', a:/\bM3\b/, b:/\bM5\b/, label:'M5 \u2014 spindle OFF at the end',
         hint:'After the work is done: M5 (and M9).'},
        {t:'order', a:/\bM8\b/, b:/\bM9\b/, label:'M9 \u2014 coolant OFF at the end',
         hint:'Switch the coolant off with M9 after M5.'}
      ]
    }
  ]
},
{
  id:'L03', title:'First moves \u2014 L blocks, FMAX & safe approach',
  card:{
    lead:'An <b>L</b> block moves the tool in a straight line to the programmed point. <b>FMAX</b> is for positioning in free space, <b>F</b> for every move that touches material.',
    syntax:[
      { code:'L X.. Y.. Z.. FMAX', text:'Straight line at rapid traverse. For positioning only.',
        figure:function(){ return learnFigFrom(learnSvgApproach()) + learnFigFrom(learnSvgSafeRetract()); } },
      { code:'L Z.. F..', text:'Straight line at the given feed rate in mm/min. This is a cutting move.' }
    ],
    example:'L X+30 Y+25 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F200\nL X+70 F300\nL Z+50 FMAX',
    rules:[
      'Write only the coordinates that change. The others keep their last value.',
      '<code>FMAX</code> applies only to the block it stands in. Afterwards the last numeric <code>F</code> is active again.',
      'Safe approach: rapid high above the part, rapid down to about 2 mm above the surface, then feed into the material.'
    ],
    mistakes:[
      '<code>FMAX</code> on a move that ends below the surface — the tool hits the material at rapid traverse.',
      'X, Y and Z in one rapid block close to the part — the tool travels diagonally and can cross a clamp or the blank.',
      'No retract before the next positioning move — the tool is dragged through the part at depth.'
    ],
    refs:[
      { doc:'klartext', page:161, label:'Straight line L' },
      { doc:'klartext', page:126, label:'Feed rate F' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>An <b>L</b> block moves in a straight line to the target. <code>FMAX</code> = rapid \u2014 positioning only, <b>never cutting</b>. <code>F</code> = feed for cutting:</p>'
      + learnSnippet('L X+50 Y+40 Z+50 FMAX\nL Z+2 FMAX\nL Z-3 F200')
      + '<p>Coordinates are <b>modal</b> \u2014 write only what changes.</p>'; } },
    { html:function(){ return ''
      + learnSvgApproach()
      + '<p>The safe pattern: rapid <b>high above</b> the part \u2192 rapid down to <b>+2 mm</b> above the surface \u2192 <b>feed</b> into the material. Never rapid through stock or through space that has not been proven clear; a below-surface rapid is safe only in a known, already cleared path.</p>'; } },
    { html:function(){ return ''
      + '<p>Retracting straight <b>up</b> with FMAX is fine \u2014 the path above you is already cut:</p>'
      + learnSvgSafeRetract()
      + learnSnippet('L X+20 Y+40 Z+50 FMAX\nL Z+2 FMAX\nL Z-3 F200\nL X+80 F300\nL Z+50 FMAX'); } }
  ],
  tasks:[
    {
      prompt:'Move rapid to X+20 Y+40 at safe height Z+50 — beside the blank, which starts at X+30',
      hints:[
        "A straight move is an <code>L</code> block; <code>FMAX</code> makes it a rapid — fast positioning, no cutting.",
        "One line: <code>L</code> then the target <code>X.. Y.. Z..</code> then <code>FMAX</code>.",
        "<code>L X+20 Y+40 Z+50 FMAX</code>"
      ],
      sol:'L X+20 Y+40 Z+50 FMAX',
      starter:'BEGIN PGM MOVES MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\n; >>> write here\n\nM5\nM9\nEND PGM MOVES MM',
      checks:[
        {t:'reach', rapid:true, x:20, y:40, z:50, label:'Rapid move ends at X+20 Y+40 Z+50',
         hint:'L X+20 Y+40 Z+50 FMAX'}
      ]
    },
    {
      prompt:'Descend rapid to Z+2, then feed with F200 to Z-3 beside the blank',
      hints:[
        "Two moves: drop fast to just above the surface, then go below it slowly with a feed. The tool goes down <b>beside</b> the blank, not into it.",
        "<code>L Z+2 FMAX</code> hovers 2 mm up; <code>L Z-3 F…</code> feeds below the surface level next to the blank.",
        "<code>L Z+2 FMAX</code><br><code>L Z-3 F200</code>"
      ],
      sol:'L Z+2 FMAX\nL Z-3 F200',
      starter:'BEGIN PGM MOVES MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+20 Y+40 Z+50 FMAX\n; >>> write here\n\nM5\nM9\nEND PGM MOVES MM',
      checks:[
        {t:'reach', rapid:true, x:20, y:40, z:2, label:'Rapid stops at Z+2 above the surface',
         hint:'L Z+2 FMAX \u2014 X and Y are modal, no need to repeat them.'},
        {t:'reach', cut:true, x:20, y:40, z:-3, label:'Feed move down reaches Z-3',
         hint:'L Z-3 F200 \u2014 below the surface always with F, never FMAX.'},
        {t:'no_rapid_below_top', label:'No rapid move below the surface',
         hint:'The move below Z+0 must use F200, not FMAX.'}
      ]
    },
    {
      prompt:'Cut into the blank with feed F300 to X+80 (stay at Z-3), then retract FMAX to Z+50',
      hints:[
        "A real cutting move has a feed and no <code>FMAX</code>; the tool enters the blank from the side. Then jump clear with a rapid in Z.",
        "<code>L X+80 F300</code> cuts in from the side at depth; <code>L Z+50 FMAX</code> lifts out fast.",
        "<code>L X+80 F300</code><br><code>L Z+50 FMAX</code>"
      ],
      sol:'L X+80 F300\nL Z+50 FMAX',
      starter:'BEGIN PGM MOVES MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+20 Y+40 Z+50 FMAX\nL Z+2 FMAX\nL Z-3 F200\n; >>> write here\n\nM5\nM9\nEND PGM MOVES MM',
      checks:[
        {t:'reach', cut:true, x:80, y:40, z:-3, label:'Cut reaches X+80 at Z-3',
         hint:'L X+80 F300 \u2014 Z stays where it is.'},
        {t:'reach', rapid:true, x:80, y:40, z:50, label:'Retract to Z+50 with FMAX',
         hint:'L Z+50 FMAX \u2014 straight up out of the slot is safe.'},
        {t:'no_rapid_below_top', label:'No rapid descending below the surface',
         hint:'Only the retract (upward) may be FMAX.'}
      ]
    }
  ]
},
{
  id:'L04', title:'Incremental moves \u2014 IX / IY',
  card:{
    lead:'<b>Incremental</b> coordinates give a distance from the current position instead of a point on the drawing. The tool goes down beside the blank and cuts into it from the side, as in lesson 3, then moves on step by step with IX and IY.',
    syntax:[
      { code:'L X.. Y.. F..', text:'Absolute move: X and Y are positions measured from the datum.' },
      { code:'L IX.. IY.. F..', text:'Incremental move: the value is the distance to travel from where the tool stands now.',
        figure:function(){ return learnFigFrom(learnSvgToolpath('BEGIN PGM D MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nL X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL IX+60 F300\nL IY-20\nL IX-30\nL IY-20\nL IX+30\nEND PGM D MM', true)); } }
    ],
    example:'L X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL IX+60 F300\nL IY-20\nL IX-30\nL Z+50 FMAX',
    rules:[
      'The <code>I</code> belongs to one coordinate. A block may mix absolute and incremental values.',
      'An increment always counts from the end point of the previous block.',
      'The cut is as wide as the tool. A slot of an exact width is milled in practice with the slot cycle (CYCL DEF 253) and a smaller tool; the simulator does not support that cycle yet.'
    ],
    mistakes:[
      '<code>IX+20</code> read as a position \u2014 two such blocks move 40 mm, not to X+20.',
      'Sign of the increment forgotten \u2014 <code>IX-30</code> moves back, <code>IX+30</code> moves further on.',
      'Wrong start point \u2014 every following incremental position shifts by the same error.'
    ],
    refs:[
      { doc:'klartext', page:91, label:'Absolute and incremental workpiece positions' },
      { doc:'klartext', page:161, label:'Straight line L' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>As in lesson 3 the tool goes down <b>beside</b> the blank and cuts into it from the side with a feed:</p>'
      + learnSnippet('L X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL X+80 F300'); } },
    { html:function(){ return ''
      + '<p><b>Incremental</b> coordinates <code>IX/IY</code> move <b>relative to the current position</b> \u2014 each step counts from where the previous block ended:</p>'
      + learnSvgToolpath('BEGIN PGM D MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nL X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL IX+60 F300\nL IY-20\nL IX-30\nL IY-20\nL IX+30\nEND PGM D MM', true)
      + learnSnippet('L IX+60 F300\nL IY-20\nL IX-30\nL IY-20\nL IX+30'); } },
    { html:function(){ return ''
      + '<p>The same path in absolute coordinates needs every end point worked out from the drawing:</p>'
      + learnSnippet('L X+80 F300\nL Y+40\nL X+50\nL Y+20\nL X+80')
      + '<p>Incremental steps are easier when the drawing gives distances between features rather than positions.</p>'; } }
  ],
  tasks:[
    {
      prompt:'The tool stands at Z+2 beside the blank. Feed down to Z-2 with F150, then cut into the blank with the incremental move IX+60 and F300',
      hints:[
        "Down with a feed beside the blank, as in lesson 3. Then <code>IX</code> gives the distance to travel, not a position.",
        "<code>L Z-2 F150</code>, then from X+20 a step of +60 in X ends at X+80: <code>L IX+60 F\u2026</code>",
        "<code>L Z-2 F150</code><br><code>L IX+60 F300</code>"
      ],
      sol:'L Z-2 F150\nL IX+60 F300',
      starter:'BEGIN PGM INCR MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\n; >>> write here\n\nL Z+50 FMAX\nM5\nM9\nEND PGM INCR MM',
      checks:[
        {t:'uses', re:/\bIX\+60\b/, label:'Incremental IX+60 used',
         hint:'L IX+60 F300 \u2014 the I prefix makes it a distance.'},
        {t:'reach', cut:true, x:80, y:60, z:-2, label:'Cut ends at X+80 Y+60 at Z-2',
         hint:'From X+20, IX+60 lands at X+80.'},
        {t:'no_rapid_below_top', label:'No rapid below the surface',
         hint:'Both moves below Z+0 need a feed.'},
        {t:'min_z', z:-2, label:'Depth is exactly 2 mm',
         hint:'Check the sign and value: Z-2.'}
      ]
    },
    {
      prompt:'Continue with incremental moves: IY-20, then IX-30 (still at Z-2)',
      hints:[
        "<code>IX</code>/<code>IY</code> are <b>relative</b> steps \u2014 from where you are now, not an absolute point.",
        "<code>L IY-20</code> steps -20 in Y; <code>L IX-30</code> then steps -30 in X. F300 stays active.",
        "<code>L IY-20</code><br><code>L IX-30</code>"
      ],
      sol:'L IY-20\nL IX-30',
      starter:'BEGIN PGM INCR MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL IX+60 F300\n; >>> write here\n\nL Z+50 FMAX\nM5\nM9\nEND PGM INCR MM',
      checks:[
        {t:'uses', re:/\bIY-20\b/, label:'Incremental IY-20 used',
         hint:'L IY-20 \u2014 the I prefix makes it relative.'},
        {t:'uses', re:/\bIX-30\b/, label:'Incremental IX-30 used',
         hint:'L IX-30 \u2014 negative increment moves back in X.'},
        {t:'reach', cut:true, x:80, y:40, z:-2, label:'First step ends at X+80 Y+40',
         hint:'From (80,60), IY-20 lands at (80,40).'},
        {t:'reach', cut:true, x:50, y:40, z:-2, label:'Second step ends at X+50 Y+40',
         hint:'From (80,40), IX-30 lands at (50,40).'}
      ]
    },
    {
      prompt:'Finish the path with IY-20, then IX+30',
      hints:[
        "A negative increment moves back: <code>IY-20</code> goes 20 mm towards Y\u2212.",
        "From (50,40): <code>L IY-20</code> lands at Y+20, then <code>L IX+30</code> at X+80.",
        "<code>L IY-20</code><br><code>L IX+30</code>"
      ],
      sol:'L IY-20\nL IX+30',
      starter:'BEGIN PGM INCR MM\nBLK FORM 0.1 Z X+30 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+20 Y+60 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL IX+60 F300\nL IY-20\nL IX-30\n; >>> write here\n\nL Z+50 FMAX\nM5\nM9\nEND PGM INCR MM',
      checks:[
        {t:'uses', re:/\bIY-20\b[\s\S]*\bIY-20\b/, label:'Second incremental IY-20 used',
         hint:'L IY-20 \u2014 negative increment moves back in Y.'},
        {t:'uses', re:/\bIX\+30\b/, label:'Incremental IX+30 used',
         hint:'L IX+30 \u2014 the I prefix makes it relative.'},
        {t:'reach', cut:true, x:50, y:20, z:-2, label:'Third step ends at X+50 Y+20',
         hint:'From (50,40), IY-20 lands at (50,20).'},
        {t:'reach', cut:true, x:80, y:20, z:-2, label:'Last step ends at X+80 Y+20',
         hint:'From (50,20), IX+30 lands at (80,20).'}
      ]
    }
  ]
},
{
  id:'L05', title:'Arcs \u2014 CC + C and CR',
  /* Reference card: replaces the slide carousel. `slides` stays as fallback
     content. Manual pages refer to the English editions in LEARN_MANUALS
     (core/learn-tutorial.js); the German cards with German pages live in
     web/i18n-lessons-de.js. */
  card:{
    lead:'An arc starts where the previous block ended. You either name its <b>centre</b> (CC, then C) or its <b>radius</b> (CR).',
    syntax:[
      { code:'CC X.. Y..', text:'Sets the circle centre. The tool does not move. The centre stays valid until the next CC.' },
      { code:'C X.. Y.. DR\u00b1', text:'Arc around the last CC to the end point. Start and end must lie at the same distance from the centre.',
        figure:function(){ return learnFigFrom(learnSvgArcCC()); } },
      { code:'CR X.. Y.. R\u00b1.. DR\u00b1', text:'Arc to the end point with a given radius. No CC needed. The same start, end and radius still allow two arcs.',
        figure:function(){ return learnFigFrom(learnSvgArcCRCompare()); } }
    ],
    example:'L X+20 Y+45 F300\nCC X+35 Y+45\nC X+50 Y+45 DR-\nCR X+80 Y+45 R+15 DR-',
    rules:[
      '<code>DR-</code> turns clockwise, <code>DR+</code> counter-clockwise, seen from above.',
      'On <code>CR</code> the sign of R picks the arc: <code>R+</code> is the short one (up to 180\u00b0), <code>R-</code> the long one.',
      'A full circle is a <code>C</code> block whose end point equals its start point. <code>CR</code> cannot close a full circle in one block.'
    ],
    mistakes:[
      '<code>C</code> without a <code>CC</code> before it \u2014 the control has no centre to turn around.',
      'Wrong <code>DR</code> sign \u2014 the tool takes the other way round the circle and cuts where it should not.',
      '<code>CR</code> radius smaller than half the distance to the end point \u2014 no such arc exists.'
    ],
    refs:[
      { doc:'klartext', page:164, label:'Circle center CC' },
      { doc:'klartext', page:165, label:'Circular arc C around circle center CC' },
      { doc:'klartext', page:167, label:'Circular arc CR with fixed radius' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p><b>CC</b> sets the circle centre; <b>C</b> then cuts along that circle to the end point. Direction: <code>DR+</code> = counter-clockwise, <code>DR-</code> = clockwise:</p>'
      + learnSvgArcCC()
      + learnSnippet('CC X+35 Y+45\nC X+50 Y+45 DR-')
      + '<p>Here <code>DR-</code> (clockwise) goes over the top of the circle.</p>'; } },
    { html:function(){ return ''
      + '<p><b>CR</b> needs no centre \u2014 just the end point and the radius. The sign of R picks the arc: <code>R+</code> \u2264 180\u00b0, <code>R-</code> &gt; 180\u00b0:</p>'
      + learnSvgArcCRCompare()
      + learnSnippet('CR X+80 Y+45 R+15 DR-'); } },
    { html:function(){ return ''
      + '<p>Arc blocks chain freely with straight blocks. In the practice you will mill a small closed shape from two arcs and two lines \u2014 follow the three steps and <b>run the simulation at the end</b> to see what you made.</p>'
      + learnSnippet('L ...        ; line\nCC ... / C ... ; arc by centre\nCR ...       ; arc by radius\nL ...        ; line')
      + '<p>Direction reminder: <code>DR+</code> counter-clockwise, <code>DR-</code> clockwise.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Below the last L block add CC X+35 Y+45 (circle centre), then a C block to X+50 Y+45 with clockwise direction DR-',
      hints:[
        "A <code>C</code> arc needs a centre first: <code>CC</code> marks it, then <code>C</code> swings to the end. <code>DR-</code> = clockwise.",
        "<code>CC X+35 Y+45</code> sets the centre; then <code>C X+50 Y+45 DR-</code> arcs there.",
        "<code>CC X+35 Y+45</code><br><code>C X+50 Y+45 DR-</code>"
      ],
      sol:'CC X+35 Y+45\nC X+50 Y+45 DR-',
      starter:'BEGIN PGM ARCS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL Y+10 F300\nL X+20 Y+45\n; write the arc below (keep the lines above!)\n\nM5\nM9\nEND PGM ARCS MM',
      checks:[
        {t:'uses', re:/CC\s+X\+35\s+Y\+45/, label:'Centre set: CC X+35 Y+45',
         hint:'CC only sets the centre \u2014 it does not move the tool.'},
        {t:'reach', cut:true, x:35, y:60, tol:1, label:'Arc goes over the top (through X+35 Y+60)',
         hint:'C X+50 Y+45 DR- \u2014 DR- is clockwise, over the top of the circle.'},
        {t:'reach', cut:true, x:50, y:45, z:-2, label:'Arc ends at X+50 Y+45',
         hint:'The end point goes on the C block.'}
      ]
    },
    {
      prompt:'Continue with CR: radius 15 to X+80 Y+45, again over the top (DR-)',
      hints:[
        "<code>CR</code> draws an arc by its <b>radius</b> instead of a centre — handy when you know R, not the centre.",
        "<code>CR</code> then the end <code>X.. Y..</code>, the radius <code>R+15</code>, and the direction <code>DR-</code>.",
        "<code>CR X+80 Y+45 R+15 DR-</code>"
      ],
      sol:'CR X+80 Y+45 R+15 DR-',
      starter:'BEGIN PGM ARCS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL Y+10 F300\nL X+20 Y+45\nCC X+35 Y+45\nC X+50 Y+45 DR-\n; >>> write here\n\nM5\nM9\nEND PGM ARCS MM',
      checks:[
        {t:'uses', re:/\bCR\b/, label:'CR block used (radius arc, no centre)',
         hint:'CR X+80 Y+45 R+15 DR-'},
        {t:'reach', cut:true, x:65, y:60, tol:1, label:'Arc goes over the top (through X+65 Y+60)',
         hint:'DR- makes the arc pass over the top; DR+ would dip below.'},
        {t:'reach', cut:true, x:80, y:45, z:-2, label:'Arc ends at X+80 Y+45',
         hint:'End point and radius both go on the CR block.'}
      ]
    },
    {
      prompt:'Close the shape: cut a straight line back to X+50 Y+10, retract with FMAX to Z+50 \u2014 then press Run and look at what you milled',
      hints:[
        "Finish the outline with a straight move back, then lift clear.",
        "<code>L X+50 Y+10</code> closes the shape; <code>L Z+50 FMAX</code> retracts.",
        "<code>L X+50 Y+10</code><br><code>L Z+50 FMAX</code>"
      ],
      sol:'L X+50 Y+10\nL Z+50 FMAX',
      starter:'BEGIN PGM ARCS MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL Y+10 F300\nL X+20 Y+45\nCC X+35 Y+45\nC X+50 Y+45 DR-\nCR X+80 Y+45 R+15 DR-\n; >>> write here\n\nM5\nM9\nEND PGM ARCS MM',
      checks:[
        {t:'sequence', items:[/CR\s+X\+80\s+Y\+45[^\n]*/, /L\s+X\+50\s+Y\+10(?:\s|$)/], label:'Shape closed after the arcs at X+50 Y+10',
         hint:'L X+50 Y+10 \u2014 a plain straight block.'},
        {t:'sequence', items:[/CR\s+X\+80\s+Y\+45[^\n]*/, /L\s+X\+50\s+Y\+10(?:\s|$)/, /L\s+Z\+50\s+FMAX/], label:'Retract after closing with FMAX to Z+50',
         hint:'L Z+50 FMAX \u2014 straight up.'},
        {t:'no_rapid_below_top', label:'No rapid descending below the surface',
         hint:'Only the upward retract may be FMAX.'}
      ]
    }
  ]
},
{
  id:'L06', title:'Corners \u2014 RND rounding & CHF chamfer',
  card:{
    lead:'<b>RND</b> rounds a corner, <b>CHF</b> cuts it off with a straight chamfer. You program the sharp corner and put one extra block between its two moves.',
    syntax:[
      { code:'RND R..', text:'Rounding arc with radius R. It joins both neighbouring contour elements tangentially.',
        figure:function(){ return learnFigFrom(learnSvgCorner()) + learnFigFrom(learnSvgRndDetail()); } },
      { code:'CHF ..', text:'Chamfer between two straight lines. The value is the length cut off each line, measured from the corner.',
        figure:function(){ return learnFigFrom(learnSvgChfDetail()); } }
    ],
    example:'L X+60 F300\nRND R8\nL Y+50\nCHF 5\nL X+10',
    rules:[
      'The block stands alone between the move into the corner and the move out of it.',
      'Both neighbouring moves still name the sharp corner point. The control works out where the arc or chamfer starts and ends.',
      '<code>CHF</code> works only between two straight lines. <code>RND</code> also works next to arcs.'
    ],
    mistakes:[
      '<code>RND</code> or <code>CHF</code> as the last contour block — without a following move there is no corner to work on.',
      'Radius or chamfer longer than one of the two lines — it does not fit into the corner.',
      'Corner coordinates shortened by hand as well — the corner is then cut twice as far as intended.'
    ],
    refs:[
      { doc:'klartext', page:163, label:'Rounded corners RND' },
      { doc:'klartext', page:162, label:'Inserting a chamfer between two straight lines' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + learnSvgCorner()
      + '<p><b>RND</b> replaces a sharp corner with an arc of radius R; <b>CHF</b> cuts it off with a straight 45\u00b0-style chamfer. Both go on their <b>own block between two straight moves</b>.</p>'; } },
    { html:function(){ return ''
      + '<p>The rounding block just names the radius \u2014 the control computes the tangent arc itself:</p>'
      + learnSvgRndDetail()
      + learnSnippet('L X+70 F300\nRND R10\nL Y+60'); } },
    { html:function(){ return ''
      + '<p><b>CHF</b> works the same way \u2014 the number is the chamfer side length in mm:</p>'
      + learnSvgChfDetail()
      + learnSnippet('L X+70 F300\nCHF 8\nL Y+60'); } }
  ],
  tasks:[
    {
      prompt:'Round the corner: insert RND R10 between the two straight moves',
      hints:[
        "<code>RND</code> rounds the corner <b>between</b> two straight moves — it sits on its own line between them.",
        "A single line <code>RND R…</code> with the radius, placed between the two <code>L</code> blocks.",
        "<code>RND R10</code>"
      ],
      sol:'RND R10',
      starter:'BEGIN PGM CORNER MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X-10 Y+20 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL X+70 F300\n; >>> write here\n\nL Y+60\nM5\nM9\nEND PGM CORNER MM',
      checks:[
        {t:'uses', re:/RND\s+R10\b/, label:'RND R10 on its own block',
         hint:'Write RND R10 on the empty line between L X+70 and L Y+60.'},
        {t:'reach', cut:true, x:67.07, y:22.93, tol:1, label:'Corner replaced by an arc',
         hint:'The arc is tangent to both lines \u2014 no code change needed on them.'},
        {t:'reach', cut:true, x:70, y:60, z:-2, label:'Path still ends at X+70 Y+60',
         hint:'Keep the L Y+60 block as it is.'}
      ]
    },
    {
      prompt:'Now cut the same corner with a chamfer instead: insert CHF 8',
      hints:[
        "<code>CHF</code> slices a straight <b>chamfer</b> across the corner instead of rounding it.",
        "One line <code>CHF …</code> with the chamfer width, again between the two straight moves.",
        "<code>CHF 8</code>"
      ],
      sol:'CHF 8',
      starter:'BEGIN PGM CORNER MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X-10 Y+20 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\nL X+70 F300\n; >>> write here\n\nL Y+60\nM5\nM9\nEND PGM CORNER MM',
      checks:[
        {t:'uses', re:/CHF\s+8\b/, label:'CHF 8 on its own block',
         hint:'CHF 8 between the two straight moves.'},
        {t:'reach', cut:true, x:66, y:24, tol:1, label:'Corner cut by a straight chamfer',
         hint:'The chamfer runs from X+62 Y+20 to X+70 Y+28.'},
        {t:'reach', cut:true, x:70, y:60, z:-2, label:'Path still ends at X+70 Y+60',
         hint:'Keep the L Y+60 block as it is.'}
      ]
    },
    {
      prompt:'Mill an L-shaped path with BOTH: X+70 (RND R10), up to Y+60 (CHF 8), then left to X+20',
      hints:[
        "Each insert lives between the two moves that form its corner — so move, insert, move, insert, move.",
        "<code>L X+70 F300</code>, then <code>RND R10</code>, then <code>L Y+60</code>, then <code>CHF 8</code>, then <code>L X+20</code>.",
        "<code>L X+70 F300</code><br><code>RND R10</code><br><code>L Y+60</code><br><code>CHF 8</code><br><code>L X+20</code>"
      ],
      sol:'L X+70 F300\nRND R10\nL Y+60\nCHF 8\nL X+20',
      starter:'BEGIN PGM CORNER MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X-10 Y+20 Z+50 FMAX\nL Z+2 FMAX\nL Z-2 F150\n; >>> write here\n\nM5\nM9\nEND PGM CORNER MM',
      checks:[
        {t:'uses', re:/RND\s+R10\b/, label:'First corner rounded with RND R10',
         hint:'L X+70 F300, then RND R10, then L Y+60.'},
        {t:'uses', re:/CHF\s+8\b/, label:'Second corner chamfered with CHF 8',
         hint:'After L Y+60: CHF 8, then L X+20.'},
        {t:'reach', cut:true, x:66, y:56, tol:1, label:'Chamfer cut at the second corner',
         hint:'The chamfer runs from X+70 Y+52 to X+62 Y+60.'},
        {t:'reach', cut:true, x:20, y:60, z:-2, label:'Path ends at X+20 Y+60',
         hint:'Last block: L X+20.'}
      ]
    }
  ]
},
{
  id:'L07', title:'Radius compensation \u2014 RL / RR / R0',
  card:{
    lead:'Without compensation the <b>tool centre</b> follows the programmed line. With <b>RL</b> or <b>RR</b> you program the finished contour and the control keeps the centre one tool radius beside it.',
    syntax:[
      { code:'L X.. Y.. RL F..', text:'Tool to the left of the contour, seen in the direction of travel.',
        figure:function(){ return learnFigFrom(learnSvgComp()) + learnFigFrom(learnSvgCompPath()); } },
      { code:'L X.. Y.. RR F..', text:'Tool to the right of the contour, seen in the direction of travel.' },
      { code:'L X.. Y.. R0', text:'Compensation off. The tool centre moves to the programmed point again.' }
    ],
    example:'L X-10 Y+30 R0 FMAX\nL X+0 RL F300\nL X+60\nL X+70 R0',
    rules:[
      'The radius comes from the tool table. The program contains only drawing dimensions.',
      'Switch compensation on in a straight block outside the material and off again after the tool has left the contour.',
      '<code>RL</code> and <code>RR</code> stay active until <code>R0</code>.'
    ],
    mistakes:[
      '<code>RL</code> and <code>RR</code> swapped — the tool runs on the wrong side and cuts a full diameter into the part.',
      'Compensation switched on while the tool already touches the wall — the sideways shift leaves a mark in the contour.',
      '<code>R0</code> forgotten — the following positioning moves are still shifted by the radius.'
    ],
    refs:[
      { doc:'klartext', page:139, label:'Tool radius compensation' },
      { doc:'klartext', page:131, label:'Tool radius R' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + learnSvgComp()
      + '<p>Without compensation you program the tool <b>centre</b> \u2014 half the cutter eats into your wall. With <b>RL/RR</b> you program the <b>contour</b> and the control shifts the path by the tool radius from the table.</p>'; } },
    { html:function(){ return ''
      + '<p>Activate compensation on the first contour block, approaching from <b>outside</b> the material; cancel with <b>R0</b> after leaving:</p>'
      + learnSnippet('L X+50 Y-10 Z-2 FMAX R0\nL Y+0 RL F300\nL Y+80\nL Y+90 R0')
      + '<p><code>RL</code> = tool <b>left</b> of the path, <code>RR</code> = right \u2014 looking along the direction of motion.</p>'; } },
    { html:function(){ return ''
      + '<p>For motion in Y+, <code>RL</code> puts the tool centre on the <b>left</b> of the programmed contour. With T1 = D10 (R5), the centre runs at X+45 while the cutter edge touches the programmed wall X+50:</p>'
      + learnSvgCompPath()
      + '<p>You still program the required wall at X+50. The control calculates the 5 mm centre offset from the tool table.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Press Run and watch the cutter bite 5 mm into the part \u2014 then add RR to the L Y+0 block and Run again: now it skims just 1 mm off the edge',
      hints:[
        "Compensation offsets the tool by its radius so the <b>edge</b> follows your line. <code>RR</code> = tool on the right of the path.",
        "Add <code>RR</code> to the existing move, right after the coordinate: <code>L Y+0 RR F300</code>.",
        "<code>L Y+0 RR F300</code>"
      ],
      starter:'BEGIN PGM COMP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+51 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX R0\nL Z-2 FMAX\nL Y+0 F300\nL Y+90\nL Z+50 R0 FMAX\nM5\nM9\nEND PGM COMP MM',
      solRepl:['L Y+0 F300','L Y+0 RR F300'],
      checks:[
        {t:'uses', re:/Y\+0[^\n]*\bRR\b/, label:'RR added to the L Y+0 block',
         hint:'Just add one word: L Y+0 RR F300'},
        {t:'reach', cut:true, x:55, y:40, tol:1, label:'Tool centre at X+55 \u2014 only the 1 mm lip beyond X+50 is removed',
         hint:'RR puts the tool to the RIGHT of the +Y motion; without it the centre sat ON the line and ate 5 mm of the part.'}
      ]
    },
    {
      prompt:'Cancel the compensation: add a block L Y+90 R0 after the contour',
      hints:[
        "<code>R0</code> switches compensation <b>off</b> — back to the tool centre on the path.",
        "A move that ends in <code>R0</code>: <code>L Y+90 R0</code>.",
        "<code>L Y+90 R0</code>"
      ],
      starter:'BEGIN PGM COMP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+51 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX R0\nL Z-2 FMAX\nL Y+0 RR F300\nL Y+80\n; >>> write here\n\nL Z+50 FMAX\nM5\nM9\nEND PGM COMP MM',
      sol:'L Y+90 R0',
      checks:[
        {t:'order', a:/\bRR\b/, b:/Y\+90[^\n]*\bR0\b|\bR0\b[^\n]*Y\+90/, label:'R0 on the Y+90 block, after RR',
         hint:'L Y+90 R0 \u2014 the tool ramps back onto the programmed line.'},
        {t:'reach', x:50, y:90, tol:1, label:'Tool returns to the programmed line at Y+90',
         hint:'With R0 the target is no longer offset.'}
      ]
    },
    {
      prompt:'Add the contour blocks: L Y+0 RL F300 (activates left compensation), then L Y+80, and cancel with L Y+90 R0 \u2014 the tool now works on the other side of the wall',
      hints:[
        "<code>RL</code> puts the tool on the <b>left</b> of the path — the other side of the wall from RR.",
        "Turn it on <code>L Y+0 RL F300</code>, keep cutting <code>L Y+80</code>, turn it off <code>L Y+90 R0</code>.",
        "<code>L Y+0 RL F300</code><br><code>L Y+80</code><br><code>L Y+90 R0</code>"
      ],
      starter:'BEGIN PGM COMP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X+50 Y-10 Z+50 FMAX R0\nL Z-2 FMAX\n; >>> write here\n\nM5\nM9\nEND PGM COMP MM',
      sol:'L Y+0 RL F300\nL Y+80\nL Y+90 R0',
      checks:[
        {t:'uses', re:/\bRL\b/, label:'Left compensation RL activated',
         hint:'L Y+0 RL F300 \u2014 contour blocks, then cancel with R0.'},
        {t:'reach', cut:true, x:45, y:40, tol:1, label:'Tool centre runs at X+45 \u2014 left of the +Y motion',
         hint:'RL = tool on the LEFT of the motion, so at X+45 for the wall X+50.'}
      ]
    }
  ]
},
{
  id:'L08', title:'Drilling \u2014 CYCL DEF 200 + M99',
  card:{
    lead:'A <b>cycle</b> is a ready-made machining routine. You define it once with its Q parameters and then call it at every position where it should run.',
    syntax:[
      { code:'CYCL DEF 200', text:'Defines the drilling cycle. The definition alone does not move the tool.',
        figure:function(){ return learnFigFrom(learnSvgPeckDrill()); } },
      { code:'Q201=-..', text:'Hole depth, measured from the surface <code>Q203</code>. Negative means into the material.' },
      { code:'Q202=+..', text:'Depth of one peck. The drill retracts after each peck until <code>Q201</code> is reached.' },
      { code:'L X.. Y.. FMAX M99', text:'Moves to the position and runs the last defined cycle there once.' }
    ],
    example:'CYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-12 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+4 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nL X+25 Y+20 FMAX M99',
    rules:[
      '<code>Q200</code> is the distance above the surface where the feed move starts. <code>Q204</code> is the height the tool returns to after the hole.',
      '<code>M99</code> is valid only in its own block. Every hole needs its own block with <code>M99</code>.',
      'The cycle stays defined until the next <code>CYCL DEF</code>.'
    ],
    mistakes:[
      '<code>Q201</code> without the minus sign — the sign gives the working direction, so the cycle does not drill into the part.',
      '<code>M99</code> forgotten — the tool only moves to the position and nothing is drilled.',
      '<code>Q204</code> too low — on the way to the next hole the tool can hit a clamp.'
    ],
    refs:[
      { doc:'cycles', page:78, label:'Cycle 200 DRILLING' },
      { doc:'cycles', page:52, label:'Calling a cycle with M89/M99' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + learnSvgPeckDrill()
      + '<p>A <b>cycle</b> is a canned routine driven by Q parameters. Cycle <b>200</b> drills with pecking \u2014 define it once, call it at each hole.</p>'; } },
    { html:function(){ return ''
      + '<p>Depth <code>Q201</code> is <b>negative</b>, measured from the surface <code>Q203</code>:</p>'
      + learnSnippet('CYCL DEF 200\n  Q200=+2   ;clearance\n  Q201=-10  ;depth\n  Q206=+150 ;plunge feed\n  Q202=+5   ;peck depth\n  Q210=+0 ;dwell at top\n  Q203=+0   ;surface Z\n  Q204=+30  ;2nd clearance\n  Q211=+0')
      + '<p><code>Q200</code> is the small approach gap above the hole. <code>Q204</code> (<b>2nd set-up clearance</b>) is how high the tool retracts <b>after</b> the hole \u2014 high enough to travel safely over clamps and fixtures to the next position.</p>'; } },
    { html:function(){ return ''
      + '<p>The cycle runs where you <b>call</b> it: <code>M99</code> on a positioning block drills at that XY. One block per hole:</p>'
      + learnSnippet('L X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nL X+70 Y+50 FMAX M99')
      + '<p>(<code>M89</code> would call it after <b>every</b> block until cancelled by M99.)</p>'; } }
  ],
  tasks:[
    {
      prompt:'Define cycle 200: depth 10 mm, peck 5 mm, clearance 2 mm, surface at Z+0',
      hints:[
        "A <b>cycle</b> is defined once, then fired at each position. <code>CYCL DEF 200</code> is drilling; its <code>Q</code> values are depth, peck, clearance… (see the example in the reference).",
        "The ones that matter: <code>Q201</code>=depth -10, <code>Q202</code>=peck 5, <code>Q200</code>=clearance 2, <code>Q203</code>=surface 0.",
        "Type the <code>CYCL DEF 200</code> block as in the reference example, with <code>Q201=-10</code>, <code>Q202=+5</code>, <code>Q200=+2</code>, <code>Q203=+0</code>."
      ],
      sol:'CYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0',
      starter:'BEGIN PGM DRILL MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\n; define the cycle here\n\nM5\nM9\nEND PGM DRILL MM',
      checks:[
        {t:'uses', re:/CYCL\s+DEF\s+200\b/, label:'CYCL DEF 200 defined',
         hint:'Start with the line: CYCL DEF 200'},
        {t:'uses', re:/Q201\s*=\s*-10\b/, label:'Depth Q201 = -10',
         hint:'Depth is negative: Q201=-10.'},
        {t:'uses', re:/Q202\s*=\s*\+?5\b/, label:'Peck Q202 = +5',
         hint:'Q202=+5 \u2014 the drill retracts after every 5 mm.'},
        {t:'uses', re:/Q200\s*=\s*\+?2\b/, label:'Clearance Q200 = +2',
         hint:'Q200=+2 above the surface.'},
        {t:'cycle_param', num:200, q:'Q203', value:0, label:'Surface Q203 = +0',
         hint:'Q203=+0 sets the workpiece surface at Z0.'}
      ]
    },
    {
      prompt:'Drill one hole at X+30 Y+30 by calling the cycle with M99',
      hints:[
        "The cycle only <i>defines</i> the drilling — <code>M99</code> at a position actually fires it there.",
        "Rapid to the spot and tack on <code>M99</code>: <code>L X+30 Y+30 FMAX M99</code>.",
        "<code>L X+30 Y+30 FMAX M99</code>"
      ],
      sol:'L X+30 Y+30 FMAX M99',
      starter:'BEGIN PGM DRILL MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; >>> write here\n\nM5\nM9\nEND PGM DRILL MM',
      checks:[
        {t:'uses', re:/\bM99\b/, label:'Cycle called with M99',
         hint:'M99 goes on the positioning block itself.'},
        {t:'reach', cut:true, x:30, y:30, z:-10, tol:0.4, label:'Hole bottom at X+30 Y+30 Z-10',
         hint:'L X+30 Y+30 FMAX M99'}
      ]
    },
    {
      prompt:'Add three more holes: X+70 Y+30, X+70 Y+50 and X+30 Y+50',
      hints:[
        "Same trick, three more spots — one <code>M99</code> line each.",
        "A line per hole: <code>L X.. Y.. FMAX M99</code> for (70,30), (70,50), (30,50).",
        "<code>L X+70 Y+30 FMAX M99</code><br><code>L X+70 Y+50 FMAX M99</code><br><code>L X+30 Y+50 FMAX M99</code>"
      ],
      sol:'L X+70 Y+30 FMAX M99\nL X+70 Y+50 FMAX M99\nL X+30 Y+50 FMAX M99',
      starter:'BEGIN PGM DRILL MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nL X+30 Y+30 FMAX M99\n; >>> write here\n\nM5\nM9\nEND PGM DRILL MM',
      checks:[
        {t:'reach', cut:true, x:70, y:30, z:-10, tol:0.4, label:'Hole at X+70 Y+30 drilled',
         hint:'L X+70 Y+30 FMAX M99'},
        {t:'reach', cut:true, x:70, y:50, z:-10, tol:0.4, label:'Hole at X+70 Y+50 drilled',
         hint:'One positioning block with M99 per hole.'},
        {t:'reach', cut:true, x:30, y:50, z:-10, tol:0.4, label:'Hole at X+30 Y+50 drilled',
         hint:'L X+30 Y+50 FMAX M99'}
      ]
    }
  ]
},
{
  id:'L09', title:'Subprograms & a first variable \u2014 LBL + Q',
  card:{
    lead:'A <b>subprogram</b> is a labelled group of blocks you can run again from elsewhere. A <b>Q parameter</b> is a named number you write in place of a value.',
    syntax:[
      { code:'LBL 1', text:'Marks the start of the subprogram. Any number from 1 upward can be used.',
        figure:function(){ return learnFigFrom(learnSvgLblFlow()); } },
      { code:'LBL 0', text:'Marks the end of a subprogram.' },
      { code:'CALL LBL 1', text:'Runs the blocks between <code>LBL 1</code> and <code>LBL 0</code>, then continues with the block after the call.' },
      { code:'Q1 = ..', text:'Stores a number in Q1. Written as <code>Q201=+Q1</code> or <code>Z+Q1</code>, the parameter stands in for that number.' }
    ],
    example:'Q1 = -5\nLBL 1\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=+Q1 ;depth from Q1\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nL X+25 Y+20 FMAX M99\nL X+55 Y+20 FMAX M99\nLBL 0\nQ1 = -12\nCALL LBL 1',
    rules:[
      'A label that stands in the normal program flow runs once where it is written. Each <code>CALL LBL</code> runs it again.',
      '<code>LBL 0</code> only ends a subprogram. It cannot be called.',
      'A Q parameter must have its value before the block that uses it. Keep your own parameters in Q1 to Q99; the cycles use the numbers from Q200.',
      'A cycle takes over the value of Q1 when its <code>CYCL DEF</code> runs. In the example the definition stands inside the label, so the call drills the same holes again with the new depth.'
    ],
    mistakes:[
      '<code>LBL 0</code> forgotten — the subprogram never ends and the call returns from the wrong place.',
      '<code>CALL LBL</code> with a number that is not defined — the control cannot find the label.',
      '<code>Z-Q1</code> with a negative Q1 — the two signs cancel and the tool goes up instead of down.'
    ],
    refs:[
      { doc:'klartext', page:252, label:'Labeling subprograms and program section repeats' },
      { doc:'klartext', page:253, label:'Subprograms' },
      { doc:'klartext', page:281, label:'Part families — Q parameters in place of numerical values' },
      { doc:'klartext', page:277, label:'Q parameter types' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>A <b>subprogram</b> is a named block of code: <code>LBL 1</code> opens it, <code>LBL 0</code> closes it. Everything between is the body:</p>'
      + learnSnippet('LBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0')
      + '<p>Here the body drills two holes \u2014 a reusable pattern.</p>'; } },
    { html:function(){ return ''
      + '<p><b>CALL LBL 1</b> runs the body again from anywhere \u2014 typically after changing the tool or the cycle. Same positions, no copy-pasting:</p>'
      + learnSvgLblFlow()
      + learnSnippet('CYCL DEF 200      ; spot drill, shallow\n...\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\n\nCYCL DEF 200      ; drill, deep\n...\nCALL LBL 1        ; same holes again')
      + '<p>Change a hole position once \u2014 every call uses the new one.</p>'; } },
    { html:function(){ return ''
      + '<p>A <b>Q variable</b> stores a number you can reuse. Define it, then write it instead of the value:</p>'
      + learnSnippet('Q1 = -6           ; cutting depth\n...\nL Z+Q1 F150       ; down to Q1 = -6\nL X+80 F300')
      + '<p>One edit at the top changes the whole program \u2014 the start of parametric programming.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Wrap the two drilling blocks into a subprogram: put LBL 1 above them and LBL 0 below them',
      hints:[
        "A <b>subprogram</b> is a labelled block you can reuse. <code>LBL 1</code> opens it, <code>LBL 0</code> closes it.",
        "Write <code>LBL 1</code> in the empty highlighted line above the two drilling blocks and <code>LBL 0</code> in the empty one below them.",
        "<code>LBL 1</code><br><code>L X+30 Y+30 FMAX M99</code><br><code>L X+70 Y+30 FMAX M99</code><br><code>LBL 0</code>"
      ],
      starter:'BEGIN PGM SUB MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-5 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; wrap the two blocks below into LBL 1 ... LBL 0\n\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\n\nM5\nM9\nEND PGM SUB MM',
      solRepl:['L X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99','LBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0'],
      checks:[
        {t:'uses', re:/^\s*LBL\s+1\s*$/m, label:'LBL 1 opens the subprogram',
         hint:'LBL 1 goes on its own block, just above the first hole.'},
        {t:'order', a:/\bLBL\s+1\b/, b:/\bLBL\s+0\b/, label:'LBL 0 closes it after the holes',
         hint:'LBL 0 on its own block, just below the second hole.'},
        {t:'reach', cut:true, x:30, y:30, z:-5, tol:0.4, label:'Both holes still drilled',
         hint:'Wrapping must not change the blocks themselves.'}
      ]
    },
    {
      prompt:'A deeper drilling cycle is already defined below \u2014 drill the same two holes again with CALL LBL 1',
      hints:[
        "Once a label exists, <code>CALL LBL 1</code> runs that block again — no retyping the holes.",
        "A single line does it.",
        "<code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM SUB MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-5 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-15 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; >>> write here\n\nM5\nM9\nEND PGM SUB MM',
      sol:'CALL LBL 1',
      checks:[
        {t:'uses', re:/CALL\s+LBL\s+1\b/, label:'Subprogram called with CALL LBL 1',
         hint:'One block: CALL LBL 1 \u2014 after the second cycle definition.'},
        {t:'reach', cut:true, x:30, y:30, z:-15, tol:0.4, label:'Hole X+30 drilled to the new depth Z-15',
         hint:'The call runs the same positions with the deeper cycle.'},
        {t:'reach', cut:true, x:70, y:30, z:-15, tol:0.4, label:'Hole X+70 drilled to the new depth Z-15',
         hint:'Both holes come from the one CALL.'}
      ]
    },
    {
      prompt:'Define a variable Q1 = -6 and use it as the cutting depth: go down beside the blank with L Z+Q1 F150, then mill into it to X+80 with F300',
      hints:[
        "A <b>Q parameter</b> is a variable: set it once, then write <code>Q1</code> wherever that number goes.",
        "Define <code>Q1 = -6</code>, go down with <code>L Z+Q1 F…</code> beside the blank, then mill <code>L X+80 F…</code>.",
        "<code>Q1 = -6</code><br><code>L Z+Q1 F150</code><br><code>L X+80 F300</code>"
      ],
      starter:'BEGIN PGM QVAR MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nL X-10 Y+40 Z+50 FMAX\nL Z+2 FMAX\n; >>> write here\n\nM5\nM9\nEND PGM QVAR MM',
      sol:'Q1 = -6\nL Z+Q1 F150\nL X+80 F300',
      checks:[
        {t:'uses', re:/Q1\s*=\s*-6\b/, label:'Variable defined: Q1 = -6',
         hint:'One block: Q1 = -6 (before it is used).'},
        {t:'uses', re:/Z\+?Q1\b/, label:'Depth written as Z+Q1, not as a number',
         hint:'L Z+Q1 F150 \u2014 the control substitutes -6.'},
        {t:'reach', cut:true, x:80, y:40, z:-6, label:'Milled to X+80 at depth 6 mm',
         hint:'After going down: L X+80 F300.'},
        {t:'min_z', z:-6, label:'Deepest point is exactly Q1 = -6',
         hint:'Check the sign: Q1 = -6, used as Z+Q1.'}
      ]
    }
  ]
},
{
  id:'L10', title:'Polar coordinates \u2014 CC pole + LP',
  card:{
    lead:'Polar coordinates give a point by its <b>distance</b> and <b>angle</b> from a pole instead of X and Y. They fit everything that is dimensioned around a centre.',
    syntax:[
      { code:'CC X.. Y..', text:'Sets the pole. The tool does not move.' },
      { code:'LP PR.. PA..', text:'Straight line to the point at radius PR and angle PA from the pole.',
        figure:function(){ return learnFigFrom(learnSvgPolar()) + learnFigFrom(learnSvgBoltCircle()); } }
    ],
    example:'CC X+40 Y+30\nLP PR+20 PA+0 FMAX M99\nLP PA+90 FMAX M99\nLP PA+180 FMAX M99',
    rules:[
      'In the XY plane <code>PA</code> is measured from the X+ axis. Positive angles turn counter-clockwise.',
      'The pole stays valid until the next <code>CC</code>.',
      '<code>PR</code> and <code>PA</code> keep their last value. Write only the one that changes.'
    ],
    mistakes:[
      '<code>LP</code> without a <code>CC</code> before it — there is no pole to measure from.',
      'Angle counted clockwise — the point lands mirrored about the X axis.',
      'Old pole still active for a new pattern — the whole pattern is drilled around the wrong centre.'
    ],
    refs:[
      { doc:'klartext', page:174, label:'Path contours — Polar coordinates' },
      { doc:'klartext', page:175, label:'Datum for polar coordinates: pole CC' },
      { doc:'klartext', page:175, label:'Straight line LP' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>Some patterns are round by nature. <b>CC</b> (<i>Circle Centre</i>) sets the pole; <b>LP</b> (<i>Line Polar</i>) then moves by <b>PR</b> (<i>Polar Radius</i>) and <b>PA</b> (<i>Polar Angle</i>):</p>'
      + learnSnippet('CC X+50 Y+40      ; the pole\nLP PR+25 PA+0     ; 25 mm from pole, angle 0\u00b0')
      + '<p><code>PA</code> is measured from the X+ axis, counter-clockwise. <code>PA+0</code> = to the right, <code>PA+90</code> = straight up.</p>'; } },
    { html:function(){ return ''
      + learnSvgPolar()
      + '<p>The same picture written as code \u2014 first the Circle Centre, then the point by Polar Radius and Polar Angle:</p>'
      + learnSnippet('CC X+50 Y+40\nLP PR+25 PA+40')
      + '<p>On the machine keyboard: type <b>L</b>, then press <b>P</b> \u2014 the block switches to polar input.</p>'; } },
    { html:function(){ return ''
      + learnSvgBoltCircle()
      + '<p>A <b>bolt circle</b> is then just one line per hole \u2014 same Polar Radius, angles stepped by 120\u00b0:</p>'
      + learnSnippet('CC X+50 Y+40\nLP PR+25 PA+0 FMAX M99\nLP PR+25 PA+120 FMAX M99\nLP PR+25 PA+240 FMAX M99'); } },
    { html:function(){ return ''
      + '<p>The pole stays active until you set a new <code>CC</code>. PR and PA are modal too \u2014 you can repeat just the part that changes.</p>'
      + learnSnippet('CC X+50 Y+40\nLP PR+12 PA+60 FMAX M99\nLP PA+180 FMAX M99   ; PR stays 12\nLP PA+300 FMAX M99')
      + '<p>No triangle maths, no calculator \u2014 the control does the trigonometry.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Set the pole CC X+50 Y+40 and drill one hole at PR+25 PA+0 (call the cycle with M99)',
      hints:[
        "Polar coordinates place points by <b>radius + angle</b> from a pole. <code>CC</code> sets the pole; <code>LP</code> is a polar move.",
        "<code>CC X+50 Y+40</code> sets the centre; <code>LP PR+25 PA+0 FMAX M99</code> drills 25 mm out at 0°.",
        "<code>CC X+50 Y+40</code><br><code>LP PR+25 PA+0 FMAX M99</code>"
      ],
      starter:'BEGIN PGM POLAR MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; >>> write here\n\nM5\nM9\nEND PGM POLAR MM',
      sol:'CC X+50 Y+40\nLP PR+25 PA+0 FMAX M99',
      checks:[
        {t:'uses', re:/CC\s+X\+50\s+Y\+40/, label:'Pole set: CC X+50 Y+40',
         hint:'CC on its own block \u2014 it only defines the pole.'},
        {t:'reach', cut:true, x:75, y:40, z:-10, tol:0.5, label:'Hole at PR+25 PA+0 \u2192 X+75 Y+40',
         hint:'LP PR+25 PA+0 FMAX M99 \u2014 angle 0\u00b0 points along X+.'}
      ]
    },
    {
      prompt:'Add two more holes on the same circle: PA+120 and PA+240 (PR stays +25)',
      hints:[
        "Same radius — just spin the <b>angle</b>. <code>PA</code> is the angle.",
        "Keep <code>PR+25</code>, set <code>PA</code> to +120 and +240, each with <code>FMAX M99</code>.",
        "<code>LP PR+25 PA+120 FMAX M99</code><br><code>LP PR+25 PA+240 FMAX M99</code>"
      ],
      starter:'BEGIN PGM POLAR MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nCC X+50 Y+40\nLP PR+25 PA+0 FMAX M99\n; >>> write here\n\nM5\nM9\nEND PGM POLAR MM',
      sol:'LP PR+25 PA+120 FMAX M99\nLP PR+25 PA+240 FMAX M99',
      checks:[
        {t:'reach', cut:true, x:37.5, y:61.65, z:-10, tol:0.5, label:'Hole at PA+120 drilled',
         hint:'LP PR+25 PA+120 FMAX M99'},
        {t:'reach', cut:true, x:37.5, y:18.35, z:-10, tol:0.5, label:'Hole at PA+240 drilled',
         hint:'LP PR+25 PA+240 FMAX M99'}
      ]
    },
    {
      prompt:'Drill a second, smaller circle: three holes at PR+12, angles PA+60, PA+180 and PA+300',
      hints:[
        "A tighter ring: smaller radius, three fresh angles.",
        "Three <code>LP PR+12 PA.. FMAX M99</code> lines at 60°, 180°, 300°.",
        "<code>LP PR+12 PA+60 FMAX M99</code><br><code>LP PR+12 PA+180 FMAX M99</code><br><code>LP PR+12 PA+300 FMAX M99</code>"
      ],
      starter:'BEGIN PGM POLAR MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-10 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+5 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nCC X+50 Y+40\nLP PR+25 PA+0 FMAX M99\nLP PR+25 PA+120 FMAX M99\nLP PR+25 PA+240 FMAX M99\n; >>> write here\n\nM5\nM9\nEND PGM POLAR MM',
      sol:'LP PR+12 PA+60 FMAX M99\nLP PR+12 PA+180 FMAX M99\nLP PR+12 PA+300 FMAX M99',
      checks:[
        {t:'reach', cut:true, x:56, y:50.39, z:-10, tol:0.5, label:'Hole at PR+12 PA+60 drilled',
         hint:'LP PR+12 PA+60 FMAX M99'},
        {t:'reach', cut:true, x:38, y:40, z:-10, tol:0.5, label:'Hole at PR+12 PA+180 drilled',
         hint:'PA+180 points along X\u2212 from the pole.'},
        {t:'reach', cut:true, x:56, y:29.61, z:-10, tol:0.5, label:'Hole at PR+12 PA+300 drilled',
         hint:'LP PR+12 PA+300 FMAX M99'}
      ]
    }
  ]
},
{
  id:'L11', title:'Bore milling \u2014 CYCL DEF 208',
  card:{
    lead:'Cycle <b>208</b> mills a round hole that is larger than the tool. The tool spirals down along a helix and widens the hole to the programmed diameter.',
    syntax:[
      { code:'CYCL DEF 208', text:'Defines bore milling. It is called at the hole centre, like every cycle.',
        figure:function(){ return learnFigFrom(learnSvgCycle208()); } },
      { code:'Q335=+..', text:'Finished hole diameter.' },
      { code:'Q334=+..', text:'How far the tool goes down in one turn of the helix.' },
      { code:'Q342=+..', text:'Diameter of a hole that already exists. 0 means the cycle starts in solid material.',
        figure:function(){ return learnFigFrom(learnSvgCounterboreClear()); } }
    ],
    example:'CYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-6 ;depth\n  Q206=+150 ;plunge feed rate\n  Q334=+2 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+24 ;nominal diameter\n  Q342=+0 ;pre-drilled diameter\n  Q351=+1 ;milling mode\n  Q370=+1 ;path overlap factor\nL X+40 Y+30 FMAX M99',
    rules:[
      '<code>Q335</code> is a diameter, not a radius.',
      '<code>Q351=+1</code> is climb milling, <code>Q351=-1</code> up-cut milling.',
      'To change the hole size, change <code>Q335</code>. The path is recalculated by the cycle.'
    ],
    mistakes:[
      'Radius entered in <code>Q335</code> — the hole comes out half as large as intended.',
      'Cycle called at the rim instead of the centre — the whole hole is shifted by its radius.',
      '<code>Q334</code> too large for the tool — the helix is too steep and the tool is overloaded.'
    ],
    refs:[
      { doc:'cycles', page:106, label:'Cycle 208 BORE MILLING' },
      { doc:'cycles', page:52, label:'Calling a cycle with M89/M99' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>Cycle <b>208</b> mills a round hole <b>bigger than the tool</b>: it spirals down helically, then widens in rings to the target diameter <code>Q335</code>:</p>'
      + learnSvgCycle208()
      + '<p>The helix makes the first opening down to <code>Q201</code>. At the floor, finishing rings expand outward until the D10 tool produces the requested D30 bore.</p>'; } },
    { html:function(){ return ''
      + '<p><b>Q335</b> — target bore <b>diameter</b><br><b>Q334</b> — depth per helix <b>turn</b><br><b>Q342</b> — <b>pre-drilled</b> hole diameter (0 = solid)<br><b>Q351</b> — +1 climb, -1 conventional</p>'
      + learnSnippet('CYCL DEF 208\n  Q200=+2   ;clearance\n  Q201=-8   ;depth\n  Q206=+150 ;plunge feed\n  Q334=+2   ;infeed per helix turn\n  Q203=+0   ;surface Z\n  Q204=+30  ;2nd clearance\n  Q335=+30  ;bore DIAMETER\n  Q342=+0   ;pre-drilled dia (0 = solid)\n  Q351=+1   ;+1 climb milling\n  Q370=+1   ;path overlap factor'); } },
    { html:function(){ return ''
      + '<p>Typical use: a <b>counterbore</b> for a screw head in an existing \u00d86.6 hole \u2014 the head sinks flush:</p>'
      + learnSvgCounterboreClear()
      + learnSnippet('CYCL DEF 208\n  Q200=+2   ;clearance\n  Q201=-6   ;head depth\n  Q206=+150\n  Q334=+2\n  Q203=+0\n  Q204=+30\n  Q335=+11  ;head diameter\n  Q342=+6.6 ;the drilled hole\n  Q351=+1\n  Q370=+1   ;path overlap factor\nL X+50 Y+40 FMAX M99')
      + '<p>Called with <code>M99</code> at the hole centre, like every cycle.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Define cycle 208 for bore milling: diameter 30 mm, 8 mm deep, 2 mm per helix turn, clearance 2 mm, surface at Z+0, climb milling',
      hints:[
        "<code>CYCL DEF 208</code> mills a round bore by helixing down. Q values set diameter, depth, infeed per turn… (see the example in the reference).",
        "Watch <code>Q201</code>=-8 depth, <code>Q334</code>=2 per turn, <code>Q335</code>=30 diameter, <code>Q351</code>=+1 climb, <code>Q370</code>=+1 path overlap.",
        "Type the <code>CYCL DEF 208</code> block as in the reference example, with <code>Q201=-8</code>, <code>Q334=+2</code>, <code>Q335=+30</code>, <code>Q351=+1</code> and <code>Q370=+1</code>."
      ],
      starter:'BEGIN PGM POCKET MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\n; define the cycle here\n\nM5\nM9\nEND PGM POCKET MM',
      sol:'CYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-8 ;depth\n  Q206=+150 ;plunge feed rate\n  Q334=+2 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+30 ;nominal DIAMETER\n  Q342=+0 ;pre-drilled diameter\n  Q351=+1\n  Q370=+1 ;path overlap factor',
      checks:[
        {t:'cycle_def', num:208, label:'CYCL DEF 208 defined',
         hint:'Start with the line: CYCL DEF 208'},
        {t:'cycle_param', num:208, q:'Q335', value:30, label:'Bore diameter Q335 = +30',
         hint:'Q335 is the DIAMETER, not the radius.'},
        {t:'cycle_param', num:208, q:'Q201', value:-8, label:'Depth Q201 = -8',
         hint:'Depth is negative: Q201=-8.'},
        {t:'cycle_param', num:208, q:'Q334', value:2, label:'Helix infeed Q334 = +2',
         hint:'Q334=+2 \u2014 2 mm deeper per turn.'},
        {t:'cycle_param', num:208, q:'Q200', value:2, label:'Clearance Q200 = +2',
         hint:'Q200=+2 above the surface.'},
        {t:'cycle_param', num:208, q:'Q203', value:0, label:'Surface Q203 = +0',
         hint:'Q203=+0 sets the surface at Z0.'},
        {t:'cycle_param', num:208, q:'Q351', value:1, label:'Climb milling Q351 = +1',
         hint:'Q351=+1 selects climb milling.'},
        {t:'cycle_param', num:208, q:'Q370', value:1, label:'Path overlap Q370 = +1',
         hint:'Q370 × tool radius sets the radial stepover.'}
      ]
    },
    {
      prompt:'Mill the bore: position to the centre X+50 Y+40 and call the cycle with M99',
      hints:[
        "The cycle knows the bore shape — you just take the tool to the centre and fire it with <code>M99</code>.",
        "One line.",
        "<code>L X+50 Y+40 FMAX M99</code>"
      ],
      starter:'BEGIN PGM POCKET MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nCYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-8 ;depth\n  Q206=+150 ;plunge feed rate\n  Q334=+2 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+30 ;nominal DIAMETER\n  Q342=+0 ;pre-drilled diameter\n  Q351=+1 ;milling mode (+1 climb)\n  Q370=+1 ;path overlap factor\n; >>> write here\n\nM5\nM9\nEND PGM POCKET MM',
      sol:'L X+50 Y+40 FMAX M99',
      checks:[
        {t:'uses', re:/\bM99\b/, label:'Cycle called with M99',
         hint:'L X+50 Y+40 FMAX M99'},
        {t:'reach', cut:true, x:60, y:40, tol:0.8, label:'Tool reaches the D30 wall (centre path at R10)',
         hint:'With a D10 tool the centre circles at R15\u22125 = 10 mm from the middle.'},
        {t:'min_z', z:-8, label:'Bore floor at Z-8',
         hint:'The depth comes from Q201.'}
      ]
    },
    {
      prompt:'Enlarge the bore to D40 by changing ONE parameter, then check the new wall',
      hints:[
        "The bore diameter is a single parameter — change it and the bore grows.",
        "Find <code>Q335=+30</code> (the nominal diameter) and make it +40.",
        "<code>Q335=+40</code>"
      ],
      starter:'BEGIN PGM POCKET MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nCYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-8 ;depth\n  Q206=+150 ;plunge feed rate\n  Q334=+2 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+30 ;nominal DIAMETER\n  Q342=+0 ;pre-drilled diameter\n  Q351=+1 ;milling mode (+1 climb)\n  Q370=+1 ;path overlap factor\nL X+50 Y+40 FMAX M99\nM5\nM9\nEND PGM POCKET MM',
      solRepl:['Q335=+30','Q335=+40'],
      checks:[
        {t:'uses', re:/Q335\s*=\s*\+?40\b/, label:'Diameter changed: Q335 = +40',
         hint:'Only Q335 changes \u2014 that is the point of cycles.'},
        {t:'reach', cut:true, x:65, y:40, tol:0.8, label:'Tool reaches the new D40 wall (centre path at R15)',
         hint:'R20 wall \u2212 R5 tool = centre circles at 15 mm.'}
      ]
    }
  ]
},
{
  id:'L20', title:'Precision hole \u2014 spot, drill, ream (cycle 201)',
  card:{
    lead:'A precise hole is made in three steps: <b>centre drill</b>, <b>drill</b>, <b>reamer</b>. All three tools go to the same positions, so the positions are written once in a subprogram.',
    syntax:[
      { code:'CYCL DEF 201', text:'Defines reaming: feed in to the depth, optional dwell, feed out again.',
        figure:function(){ return learnFigFrom(learnSvgPrecisionChain()); } },
      { code:'Q208=+..', text:'Feed rate for the way out of the hole.' },
      { code:'Q211=+..', text:'Dwell time at the bottom, in seconds.' },
      { code:'CALL LBL 1', text:'Runs the hole positions again with the tool and cycle that are active now.' }
    ],
    example:'CYCL DEF 201\n  Q200=+2 ;set-up clearance\n  Q201=-18 ;depth\n  Q206=+80 ;plunge feed rate\n  Q211=+0 ;dwell at bottom\n  Q208=+400 ;retraction feed rate\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\nCALL LBL 1',
    rules:[
      'Each tool needs its own <code>CYCL DEF</code> before its holes are called. <code>M99</code> always runs the cycle defined last.',
      'The drilled hole is slightly smaller than the reamer. The reamer removes only that small allowance.',
      'The reamer leaves the hole at the feed rate <code>Q208</code>, not at rapid traverse.'
    ],
    mistakes:[
      'New tool, old cycle — the reamer is driven with the pecking of the drilling cycle.',
      'Reaming a position that was not drilled — the reamer cannot cut into solid material.',
      'Positions typed again for each tool — one typing error and the three tools no longer meet in the same hole.'
    ],
    refs:[
      { doc:'cycles', page:82, label:'Cycle 201 REAMING' },
      { doc:'cycles', page:78, label:'Cycle 200 DRILLING' },
      { doc:'klartext', page:253, label:'Subprograms' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>A drill on a flat face <b>wanders</b> \u2014 a precise hole (like \u00d87 H7) starts with a <b>centre drill</b> making a small dimple, then the drill, then a <b>reamer</b> for the final size:</p>'
      + learnSvgPrecisionChain()
      + learnSnippet('T3 CENTER_D6   ; spot ~2 mm\nT4 DRILL_D6_8  ; drill through\nT6 REAMER_7H7  ; ream to size')
      + '<p>The drill is 6.8 \u2014 the reamer removes the last 0.2 mm and is used to finish the bore to the specified H7 tolerance. The result still depends on the tool, setup and cutting conditions.</p>'; } },
    { html:function(){ return ''
      + '<p>All three tools visit the <b>same positions</b> \u2014 exactly what LBL is for. One label, three calls:</p>'
      + learnSnippet('LBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\n; ...tool change + new cycle...\nCALL LBL 1')
      + '<p>On machines that support tool preselection, <code>TOOL DEF 4</code> after a tool call can prepare the next tool and shorten the change. The exact behaviour depends on the machine tool builder.</p>'; } },
    { html:function(){ return ''
      + '<p><b>Cycle 201</b> (reaming) moves gently: feed in, optional dwell, and \u2014 crucially \u2014 feeds <b>out</b> too (<code>Q208</code>), never rapid, so the reamer does not scratch the finished bore:</p>'
      + learnSnippet('CYCL DEF 201\n  Q200=+2   ;clearance\n  Q201=-21  ;depth\n  Q206=+80  ;feed in\n  Q211=+0   ;dwell\n  Q208=+500 ;feed OUT\n  Q203=+0   ;surface\n  Q204=+30  ;2nd clearance'); } }
  ],
  tasks:[
    {
      prompt:'Spot-drill both positions: write LBL 1 with L X+30 Y+30 FMAX M99 and L X+70 Y+30 FMAX M99, closed by LBL 0',
      hints:[
        "Both spots get reused three times (spot, drill, ream), so wrap them in a subprogram once: <code>LBL 1</code> … <code>LBL 0</code>.",
        "<code>LBL 1</code>, then the two <code>L X.. Y.. FMAX M99</code> lines, then <code>LBL 0</code>.",
        "<code>LBL 1</code><br><code>L X+30 Y+30 FMAX M99</code><br><code>L X+70 Y+30 FMAX M99</code><br><code>LBL 0</code>"
      ],
      starter:'BEGIN PGM HOLE7 MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 3 Z S3000 F120\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-2 ;depth\n  Q206=+120 ;plunge feed rate\n  Q202=+2 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; >>> write here\n\nM5\nM9\nEND PGM HOLE7 MM',
      sol:'LBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0',
      checks:[
        {t:'uses', re:/^\s*LBL\s+1\s*$/m, label:'Positions live in LBL 1 \u2026 LBL 0',
         hint:'The other tools will reuse this label.'},
        {t:'reach', cut:true, x:30, y:30, z:-2, tol:0.4, label:'Spot at X+30 Y+30, 2 mm deep',
         hint:'The shallow cycle 200 above does the spotting.'},
        {t:'reach', cut:true, x:70, y:30, z:-2, tol:0.4, label:'Spot at X+70 Y+30, 2 mm deep',
         hint:'One M99 block per position.'}
      ]
    },
    {
      prompt:'Drill through with T4: the tool change and the deep cycle are ready \u2014 run the positions again with CALL LBL 1',
      hints:[
        "Tool and deep cycle are ready — just replay the positions.",
        "One line reuses the label.",
        "<code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM HOLE7 MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 3 Z S3000 F120\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-2 ;depth\n  Q206=+120 ;plunge feed rate\n  Q202=+2 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-24 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\n; >>> write here\n\nM5\nM9\nEND PGM HOLE7 MM',
      sol:'CALL LBL 1',
      checks:[
        {t:'uses', re:/CALL\s+LBL\s+1\b/, label:'Positions reused with CALL LBL 1',
         hint:'One block \u2014 no copying of the coordinates.'},
        {t:'reach', cut:true, x:30, y:30, z:-24, tol:0.5, label:'Hole X+30 drilled through (Z-24)',
         hint:'Depth -24 breaks through the 20 mm plate.'},
        {t:'reach', cut:true, x:70, y:30, z:-24, tol:0.5, label:'Hole X+70 drilled through (Z-24)',
         hint:'Both holes come from the one CALL.'}
      ]
    },
    {
      prompt:'Ream to 7H7 with T6: define cycle 201 \u2014 depth 21 mm, feed in 80, feed OUT 500, clearance 2 mm, surface at Z+0, no dwell \u2014 and run the positions with CALL LBL 1',
      hints:[
        "Reaming is <code>CYCL DEF 201</code>: like drilling but with a separate <b>retract feed</b> (Q208) for a clean bore. Then reuse the holes.",
        "Set <code>Q201</code>=-21, <code>Q206</code>=80 in, <code>Q208</code>=500 out, <code>Q200</code>=2; finish with <code>CALL LBL 1</code>.",
        "Type the <code>CYCL DEF 201</code> block as in the reference example (<code>Q201=-21</code>, <code>Q206=+80</code>, <code>Q208=+500</code>, <code>Q200=+2</code>), then <code>CALL LBL 1</code>."
      ],
      starter:'BEGIN PGM HOLE7 MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 3 Z S3000 F120\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-2 ;depth\n  Q206=+120 ;plunge feed rate\n  Q202=+2 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-24 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nCALL LBL 1\nTOOL CALL 6 Z S500 F80\nM3\nM8\n; >>> write here\n\nM5\nM9\nEND PGM HOLE7 MM',
      sol:'CYCL DEF 201\n  Q200=+2 ;set-up clearance\n  Q201=-21 ;depth\n  Q206=+80 ;plunge feed rate\n  Q211=+0 ;dwell at bottom\n  Q208=+500 ;retraction feed rate\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\nCALL LBL 1',
      checks:[
        {t:'cycle_def', num:201, after:/TOOL\s+CALL\s+6\b/, label:'Reaming cycle 201 defined after T6',
         hint:'Start with: CYCL DEF 201'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q201', value:-21, label:'Reaming depth Q201 = -21',
         hint:'Q201=-21 belongs to the cycle 201 after TOOL CALL 6.'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q206', value:80, label:'Feed in Q206 = +80',
         hint:'Q206=+80 is the reaming feed into the bore.'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q208', value:500, label:'Retract feed Q208 = +500 (feed out, never rapid)',
         hint:'Q208 protects the finished bore on the way out.'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q200', value:2, label:'Clearance Q200 = +2',
         hint:'Q200=+2 belongs to the reaming cycle.'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q203', value:0, label:'Surface Q203 = +0',
         hint:'Q203=+0 sets the real workpiece surface.'},
        {t:'cycle_param', num:201, after:/TOOL\s+CALL\s+6\b/, q:'Q211', value:0, label:'Dwell Q211 = +0',
         hint:'No dwell: Q211=+0.'},
        {t:'order', a:/CYCL\s+DEF\s+201\b/, b:/CALL\s+LBL\s+1\b/, label:'CALL LBL 1 runs both positions after cycle 201',
         hint:'Place CALL LBL 1 after the complete cycle 201 definition.'}
      ]
    }
  ]
},
{
  id:'L21', title:'Tapping \u2014 CYCL DEF 209',
  card:{
    lead:'In tapping, spindle rotation and feed are tied together by the thread <b>pitch</b>: one turn moves the tap one pitch deeper. Cycle <b>209</b> also breaks the chip by backing off on the way down.',
    syntax:[
      { code:'CYCL DEF 209', text:'Defines tapping with chip breaking.',
        figure:function(){ return learnFigFrom(learnSvgThreadCycle()); } },
      { code:'Q239=+..', text:'Thread pitch in mm. The sign selects a right-hand (+) or left-hand (−) thread.' },
      { code:'Q257=+..', text:'Depth after which the chip is broken.' },
      { code:'Q256=+..', text:'How far the tap backs off, as a factor of the pitch. 0 retracts it completely out of the hole.' }
    ],
    example:'CYCL DEF 209\n  Q200=+2 ;set-up clearance\n  Q201=-12 ;thread depth\n  Q239=+1 ;thread pitch\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q257=+4 ;depth for chip breaking\n  Q256=+0.5 ;distance for chip breaking\n  Q336=+0 ;angle of spindle\n  Q403=+1 ;rpm factor for retraction\nL X+25 Y+20 FMAX M99',
    rules:[
      'The feed results from spindle speed and pitch. The <code>F</code> from the tool call does not set it.',
      'The core hole is drilled first. Rule of thumb: drill diameter = thread diameter − pitch.',
      'The core hole must be deeper than the thread depth <code>Q201</code>.'
    ],
    mistakes:[
      '<code>Q239</code> that does not match the tap — the thread is torn out or the tap breaks.',
      'Thread depth equal to the hole depth — the tap runs into the bottom of the hole.',
      'Drilling cycle still defined — <code>M99</code> runs the drilling cycle with the tap.'
    ],
    refs:[
      { doc:'cycles', page:139, label:'Cycle 209 TAPPING W/ CHIP BRKG' },
      { doc:'cycles', page:52, label:'Calling a cycle with M89/M99' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p><b>Tapping</b> cuts a thread: the spindle and the feed are locked together by the <b>pitch</b> \u2014 one revolution = exactly one pitch deeper. Cycle <b>209</b> also breaks chips by backing off:</p>'
      + learnSvgThreadCycle()
      + learnSnippet('CYCL DEF 209 TAPPING\n  Q200=+2    ;set-up clearance\n  Q201=-15   ;thread depth\n  Q239=+1.25 ;PITCH (M8 = 1.25)\n  Q203=+0    ;surface coordinate\n  Q204=+30   ;2nd set-up clearance\n  Q257=+4    ;depth for chip breaking\n  Q256=+0.5  ;retract = 0.5 x pitch\n  Q336=+0    ;spindle orientation\n  Q403=+1    ;retraction speed factor')
      + '<p><code>Q257</code>: chip break every 4 mm. <code>Q256=0.5</code> retracts by 0.5 × pitch (= 0.625 mm here); 0 means a full retract. <code>Q403</code> scales synchronized retract speed/feed.</p>'; } },
    { html:function(){ return ''
      + '<p>Before tapping you must <b>pre-drill</b> the core hole. Rule of thumb: <b>drill \u00d8 = thread size \u2212 pitch</b>.</p>'
      + '<p>So an <b>M8</b> thread (pitch 1.25) needs a <b>\u00d86.8</b> core hole (8 \u2212 1.25 \u2248 6.75, rounded to the standard 6.8 drill) \u2014 exactly the holes from the last lesson. Tap = T7:</p>'
      + learnSnippet('TOOL CALL 7 Z S200 F250\n; core hole \u00d8 = 8 \u2212 1.25 \u2248 6.8 mm\n; feed = S \u00d7 pitch = 200 \u00d7 1.25')
      + '<p>The control synchronises spindle and feed for you \u2014 but the numbers must make sense.</p>'; } },
    { html:function(){ return ''
      + '<p>Called like every cycle \u2014 <code>M99</code> at the position, or the label you already have:</p>'
      + learnSnippet('CALL LBL 1   ; taps every position in the label'); } }
  ],
  tasks:[
    {
      prompt:'Define the tapping cycle: CYCL DEF 209 with depth per chip break = +4, retract factor = +0.5, set-up clearance = +2, thread depth = -15, thread pitch = +1.25, surface = +0, 2nd clearance = +30, orientation = 0 and retract speed factor = 1',
      hints:[
        "Tapping cuts a thread — <code>CYCL DEF 209</code>. The spindle syncs to the <b>pitch</b>, so the pitch sets the feed, not F.",
        "Key values: <code>Q201</code>=-15 thread depth, <code>Q239</code>=1.25 pitch, <code>Q257</code>=4 chip-break, <code>Q200</code>=2.",
        "Type <code>CYCL DEF 209</code>, then enter each Q parameter on its own line in the order shown in the reference example."
      ],
      starter:'BEGIN PGM TAP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-18 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nTOOL CALL 7 Z S200 F250\n; define cycle 209 here\n\nM5\nM9\nEND PGM TAP MM',
      sol:'CYCL DEF 209 ;Tapping with Chip Breaking\n  Q200=+2 ;Safety clearance [mm]\n  Q201=-15 ;Thread depth [mm]\n  Q239=+1.25 ;Thread pitch [mm/rev]\n  Q203=+0 ;Surface coordinate [mm]\n  Q204=+30 ;2nd safety clearance [mm]\n  Q257=+4 ;Depth per chip break [mm]\n  Q256=+0.5 ;Chip break retract [× pitch]\n  Q336=+0 ;Spindle angle [deg]\n  Q403=+1 ;Retraction factor [×]',
      checks:[
        {t:'cycle_def', num:209, after:/TOOL\s+CALL\s+7\b/, label:'Tapping cycle 209 defined after T7',
         hint:'First line: CYCL DEF 209. Enter Q257 and Q256 on their own parameter lines.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q239', value:1.25, label:'Pitch Q239 = +1.25 (M8)',
         hint:'The pitch of M8 is 1.25 mm.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q201', value:-15, label:'Thread depth Q201 = -15',
         hint:'Depth is negative, like every cycle.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q257', value:4, label:'Chip-break depth Q257 = +4',
         hint:'Q257=+4: back off after each 4 mm of tapping.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q256', value:0.5, label:'Chip-break retract factor Q256 = +0.5 × pitch',
         hint:'Q256=+0.5 retracts by 0.5 × Q239, the thread pitch.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q200', value:2, label:'Clearance Q200 = +2',
         hint:'Q200=+2 above the surface.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q203', value:0, label:'Surface Q203 = +0',
         hint:'Q203=+0 sets the surface at Z0.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q204', value:30, label:'2nd clearance Q204 = +30',
          hint:'Q204=+30 is the final retract height.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q336', value:0, label:'Spindle orientation Q336 = 0',
          hint:'Q336=+0 leaves the orientation at zero.'},
        {t:'cycle_param', num:209, after:/TOOL\s+CALL\s+7\b/, q:'Q403', value:1, label:'Retraction factor Q403 = +1',
          hint:'Q403=+1 keeps synchronized retract speed equal to the tapping speed.'}
      ]
    },
    {
      prompt:'Tap the first hole: position to X+30 Y+30 and call the cycle with M99',
      hints:[
        "Just like drilling — go to the hole and fire the cycle with <code>M99</code>.",
        "One positioning line with <code>M99</code>.",
        "<code>L X+30 Y+30 FMAX M99</code>"
      ],
      starter:'BEGIN PGM TAP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-18 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nTOOL CALL 7 Z S200 F250\nCYCL DEF 209 ;Tapping with Chip Breaking\n  Q200=+2 ;Safety clearance [mm]\n  Q201=-15 ;Thread depth [mm]\n  Q239=+1.25 ;Thread pitch [mm/rev]\n  Q203=+0 ;Surface coordinate [mm]\n  Q204=+30 ;2nd safety clearance [mm]\n  Q257=+4 ;Depth per chip break [mm]\n  Q256=+0.5 ;Chip break retract [× pitch]\n  Q336=+0 ;Spindle angle [deg]\n  Q403=+1 ;Retraction factor [×]\n; >>> write here\n\nM5\nM9\nEND PGM TAP MM',
      sol:'L X+30 Y+30 FMAX M99',
      checks:[
        {t:'order', a:/CYCL\s+DEF\s+209\b/, b:/L\s+X\+30\s+Y\+30[^\n]*\bM99\b/, label:'Cycle 209 called at X+30 Y+30 with M99',
         hint:'L X+30 Y+30 FMAX M99 after the cycle 209 definition.'}
      ]
    },
    {
      prompt:'Tap both holes in one go: instead of a single M99 call, run both stored positions with CALL LBL 1',
      hints:[
        "Both positions already live in <code>LBL 1</code> — reuse them instead of the single call.",
        "One line calls the label.",
        "<code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM TAP MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-18 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\nTOOL CALL 7 Z S200 F250\nCYCL DEF 209 ;Tapping with Chip Breaking\n  Q200=+2 ;Safety clearance [mm]\n  Q201=-15 ;Thread depth [mm]\n  Q239=+1.25 ;Thread pitch [mm/rev]\n  Q203=+0 ;Surface coordinate [mm]\n  Q204=+30 ;2nd safety clearance [mm]\n  Q257=+4 ;Depth per chip break [mm]\n  Q256=+0.5 ;Chip break retract [× pitch]\n  Q336=+0 ;Spindle angle [deg]\n  Q403=+1 ;Retraction factor [×]\n; >>> write here\n\nM5\nM9\nEND PGM TAP MM',
      sol:'CALL LBL 1',
      checks:[
        {t:'order', a:/CYCL\s+DEF\s+209\b/, b:/CALL\s+LBL\s+1\b/, label:'Label reused after cycle 209 for tapping',
         hint:'CALL LBL 1 \u2014 the same two stored positions, now with cycle 209 active.'}
      ]
    }
  ]
},
{
  id:'L22', title:'Chamfering \u2014 countersink & the DL/DR trick',
  card:{
    lead:'A 90° countersink breaks sharp edges. <b>Delta values</b> in the tool call shift its length (DL) and radius (DR) for this one call, without changing the tool table.',
    syntax:[
      { code:'TOOL CALL 5 Z S.. F.. DL-2 DR+2', text:'Calls the countersink with a length offset and a radius offset.',
        figure:function(){ return learnFigFrom(learnSvgChamfer()); } },
      { code:'CYCL DEF 200 … Q203=+2', text:'Hole smaller than the countersink: dip in like a drill. Raising the surface by 2 cancels <code>DL-2</code>.',
        figure:function(){ return learnFigFrom(learnSvgChamferMethods()); } },
      { code:'CYCL DEF 208 … Q342=+..', text:'Hole larger than the countersink: mill around the rim. <code>Q342</code> is the diameter of the existing hole.' },
      { code:'L X.. Y.. RL', text:'Contour edge: run the contour once more with radius compensation, 1 mm below the top.' }
    ],
    example:'TOOL CALL 5 Z S15000 F500 DL-2 DR+2\nM3\nL X-10 Y+20 Z-1 FMAX R0\nL X+0 RL F500\nL X+60\nL X+70 R0',
    rules:[
      'A positive delta value is an oversize, a negative one an undersize.',
      'Delta values from <code>TOOL CALL</code> apply until the next tool call.',
      '<code>DL-2 DR+2</code> fits tool 5 as it is set up in this simulator. On a machine, check the tool reference point and the signs before cutting.'
    ],
    mistakes:[
      '<code>DL</code> and <code>DR</code> left out — the chamfer gets a different size or the cone misses the edge.',
      '<code>Q203</code> left at +0 together with <code>DL-2</code> — the countersink dips 2 mm too deep.',
      'Dipping into a hole wider than the countersink — the cone never touches the rim.'
    ],
    refs:[
      { doc:'klartext', page:131, label:'Delta values for lengths and radii' },
      { doc:'klartext', page:133, label:'Calling the tool data' },
      { doc:'klartext', page:139, label:'Tool radius compensation' },
      { doc:'cycles', page:106, label:'Cycle 208 BORE MILLING' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>The <b>90\u00b0 countersink</b> (T5) breaks sharp edges. Its reference point is the <b>tip</b>, so in the table R \u2248 0. The trick to a 1 \u00d7 45\u00b0 chamfer:</p>'
      + learnSvgChamfer()
      + learnSnippet('TOOL CALL 5 Z S15000 F500 DL-2 DR+2')
      + '<p>In this simulator\u2019s configured T5 setup, <code>DR+2</code> shifts the <b>path</b> 2 mm away from the edge and <code>DL-2</code> lowers the reference point 2 mm, producing the shown 1 mm chamfer. On a real machine, verify the tool reference, measured geometry and compensation signs before machining.</p>'; } },
    { html:function(){ return ''
      + '<p><b>Hole edges \u2014 two ways.</b> The fast way: let the 90\u00b0 countersink <b>dip in like a drill</b> with a plain <code>CYCL DEF 200</code>. Only works if the hole is <b>smaller than the countersink diameter</b>, so the cone reaches the rim:</p>'
      + learnSvgChamferMethods()
      + learnSnippet('TOOL CALL 5 Z S2000 F2000 DL-2 DR+2\nCYCL DEF 200\n  Q201=-4   ;dip 4 mm from the tip\n  Q203=+2   ;surface +2 cancels DL-2\n  ...\nCALL LBL 1')
      + '<p><code>DL-2</code> drops the tip 2 mm and <code>Q203=+2</code> raises the surface by the same 2 mm \u2014 they cancel, so the 4 mm dip starts at the real top. The cone width at that depth sets the chamfer.</p>'
      + '<p>For a <b>bigger hole</b> the cone can no longer reach the rim by dipping \u2014 then mill the edge with <code>CYCL DEF 208</code> and set <code>Q342</code> to the existing hole diameter. That tells the cycle about the pre-machined opening and changes its path and plausibility checks:</p>'
      + learnSnippet('CYCL DEF 208\n  Q201=-1   ;just the edge\n  Q335=+7   ;target\n  Q342=+6.8 ;pre-drilled!\n  ...')
      + '<p>Drilling is quicker; milling is the choice once the bore is wider than the tool.</p>'; } },
    { html:function(){ return ''
      + '<p><b>Contour edges</b>: simply run the contour once more with T5 \u2014 same blocks, same RL, just 1 mm below the top:</p>'
      + learnSnippet('TOOL CALL 5 Z S15000 F500 DL-2 DR+2\nL X+50 Y-10 Z-1 FMAX R0\nL Y+0 RL F500\nL Y+80\nL Y+90 R0')
      + '<p>The compensation offsets the cone by DR, the edge gets a clean 1 \u00d7 45\u00b0.</p>'; } }
  ],
  tasks:[
    {
      prompt:'Deburr the drilled hole with the countersink: call T5 with DL-2 DR+2 (any feed/speed, e.g. S2000 F2000), switch on M3 and M8, then a drilling CYCL DEF 200 that dips 4 mm from the tip \u2014 set Q203=+2 so the +2 surface cancels the DL-2, and CALL LBL 1',
      hints:[
        "The 90° countersink deburrs by <b>dipping</b> like a drill. The <code>DL/DR</code> deltas shift the tip and path so the cone meets the rim at 1 mm.",
        "Call <code>TOOL CALL 5 Z S… F… DL-2 DR+2</code> with <code>M3</code> and <code>M8</code>, then a <code>CYCL DEF 200</code> with <code>Q201=-4</code> and <code>Q203=+2</code> (the +2 cancels DL-2), then <code>CALL LBL 1</code>.",
        "<code>TOOL CALL 5 Z S2000 F2000 DL-2 DR+2</code><br><code>M3</code><br><code>M8</code><br>a <code>CYCL DEF 200</code> block with <code>Q201=-4</code>, <code>Q203=+2</code><br><code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM CHAMF MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-24 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+8 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nLBL 1\nL X+30 Y+30 FMAX M99\nL X+70 Y+30 FMAX M99\nLBL 0\n; chamfer tool call + drilling cycle go below\n\n\nM5\nM9\nEND PGM CHAMF MM',
      sol:'TOOL CALL 5 Z S2000 F2000 DL-2 DR+2\nM3\nM8\nCYCL DEF 200\n  Q200=+2 ;set-up clearance\n  Q201=-4 ;depth\n  Q206=+150 ;plunge feed rate\n  Q202=+4 ;plunging depth\n  Q210=+0 ;dwell at top\n  Q203=+2 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q211=+0 ;dwell at bottom\nCALL LBL 1',
      checks:[
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DL-2\b/, label:'T5 called with DL-2',
         hint:'TOOL CALL 5 Z S2000 F2000 DL-2 DR+2 \u2014 any feed/speed is fine.'},
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DR\+2\b/, label:'\u2026and DR+2 \u2014 the pair makes the 1 mm chamfer',
         hint:'Both deltas on the same TOOL CALL block.'},
        {t:'sequence', items:[/TOOL\s+CALL\s+5\b/, /\bM(?:3|13)\b/, /CALL\s+LBL\s+1\b/], label:'Spindle on again with M3 after the tool change',
         hint:'TOOL CALL stops the spindle \u2014 switch it on with M3 before the cycle runs.'},
        {t:'cycle_def', num:200, after:/TOOL\s+CALL\s+5\b/, label:'Drilling cycle 200 defined after T5',
         hint:'The countersink just dips into the hole like a drill.'},
        {t:'cycle_param', num:200, after:/TOOL\s+CALL\s+5\b/, q:'Q203', value:2, label:'Q203=+2 belongs to the countersink cycle',
         hint:'Surface +2 and DL-2 cancel \u2014 the 4 mm depth then starts from the real top.'},
        {t:'cycle_param', num:200, after:/TOOL\s+CALL\s+5\b/, q:'Q201', value:-4, label:'Q201=-4 \u2014 4 mm dip from the tip',
         hint:'That 4 mm dip is what makes the chamfer with a 90\u00b0 cone.'},
        {t:'cycle_param', num:200, after:/TOOL\s+CALL\s+5\b/, q:'Q200', value:2, label:'Clearance Q200 = +2',
         hint:'Use Q200=+2 in the countersink cycle.'},
        {t:'cycle_param', num:200, after:/TOOL\s+CALL\s+5\b/, q:'Q206', value:150, label:'Plunge feed Q206 = +150',
         hint:'Use Q206=+150 in the countersink cycle.'},
        {t:'cycle_param', num:200, after:/TOOL\s+CALL\s+5\b/, q:'Q211', value:0, label:'Dwell Q211 = +0',
         hint:'No dwell: Q211=+0.'},
        {t:'order', a:/TOOL\s+CALL\s+5\b/, b:/CALL\s+LBL\s+1\b/, label:'CALL LBL 1 runs the chamfer after T5',
         hint:'Reuse the same label as the drilling pass.'}
      ]
    },
    {
      prompt:'Deburr the milled hole (bigger than the tool): call T5 with DL-2 DR+2 (any feed/speed, e.g. S15000 F500), switch on M3 and M8, then write CYCL DEF 208 for the edge-break \u2014 Q201=-1 for a 1 mm chamfer and Q342 = the milled hole diameter \u2014 and CALL LBL 1',
      hints:[
        "When the hole is wider than the tool, the cone cannot reach by dipping — mill the rim with <code>CYCL DEF 208</code> and tell the cycle the existing bore diameter with <code>Q342</code>.",
        "Call <code>TOOL CALL 5 … DL-2 DR+2</code> with <code>M3</code> and <code>M8</code>, then <code>CYCL DEF 208</code> with <code>Q201=-1</code> and <code>Q342=+10</code> (the milled diameter), then <code>CALL LBL 1</code>.",
        "<code>TOOL CALL 5 Z S15000 F500 DL-2 DR+2</code><br><code>M3</code><br><code>M8</code><br>a <code>CYCL DEF 208</code> block with <code>Q201=-1</code>, <code>Q342=+10</code>, <code>Q335=+10</code>, <code>Q351=+1</code>, <code>Q370=+1</code><br><code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM CHAMF MM\nBLK FORM 0.1 Z X+0 Y+0 Z-20\nBLK FORM 0.2 X+100 Y+80 Z+0\nTOOL CALL 4 Z S2500 F150\nM3\nM8\nCYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-15 ;depth\n  Q206=+150 ;plunge feed rate\n  Q334=+4 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+10 ;hole diameter\n  Q342=+0 ;pre-drilled diameter\n  Q351=+1 ;milling mode (+1 climb)\n  Q370=+1 ;path overlap factor\nLBL 1\nL X+50 Y+40 FMAX M99\nLBL 0\n; chamfer tool call + cycle go below\n\n\nM5\nM9\nEND PGM CHAMF MM',
      sol:'TOOL CALL 5 Z S15000 F500 DL-2 DR+2\nM3\nM8\nCYCL DEF 208\n  Q200=+2 ;set-up clearance\n  Q201=-1 ;depth\n  Q206=+300 ;plunge feed rate\n  Q334=+1 ;infeed per helix turn\n  Q203=+0 ;surface coordinate\n  Q204=+30 ;2nd set-up clearance\n  Q335=+10 ;nominal diameter\n  Q342=+10 ;milled hole diameter\n  Q351=+1 ;milling mode (+1 climb)\n  Q370=+1 ;path overlap factor\nCALL LBL 1',
      checks:[
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DL-2\b/, label:'T5 called with DL-2',
         hint:'TOOL CALL 5 Z S15000 F500 DL-2 DR+2 \u2014 any feed/speed is fine.'},
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DR\+2\b/, label:'\u2026and DR+2 \u2014 the pair makes the 1 mm chamfer',
         hint:'Both deltas on the same TOOL CALL block.'},
        {t:'sequence', items:[/TOOL\s+CALL\s+5\b/, /\bM(?:3|13)\b/, /CALL\s+LBL\s+1\b/], label:'Spindle on again with M3 after the tool change',
         hint:'TOOL CALL stops the spindle \u2014 switch it on with M3 before the cycle runs.'},
        {t:'cycle_def', num:208, after:/TOOL\s+CALL\s+5\b/, label:'Deburring cycle 208 defined after T5',
         hint:'A second CYCL DEF 208, this time just for the edge break.'},
        {t:'cycle_param', num:208, after:/TOOL\s+CALL\s+5\b/, q:'Q201', value:-1, label:'Q201=-1 \u2014 the edge break is 1 mm deep',
         hint:'Just the rim, not the full hole \u2014 Q201=-1.'},
        {t:'cycle_param', num:208, after:/TOOL\s+CALL\s+5\b/, q:'Q342', value:10, tol:0.002, label:'Q342 = milled hole diameter (10 or 9.999)',
         hint:'Q342 must match the diameter the hole was milled to — use +10 or +9.999.'},
        {t:'cycle_param', num:208, after:/TOOL\s+CALL\s+5\b/, q:'Q335', value:10, label:'Nominal diameter Q335 = +10',
         hint:'Q335=+10 keeps the target diameter on the existing rim.'},
        {t:'cycle_param', num:208, after:/TOOL\s+CALL\s+5\b/, q:'Q351', value:1, label:'Climb milling Q351 = +1',
         hint:'Use Q351=+1 for climb milling.'},
        {t:'cycle_param', num:208, after:/TOOL\s+CALL\s+5\b/, q:'Q370', value:1, label:'Path overlap Q370 = +1',
         hint:'Use Q370=+1 for one active-radius stepover.'},
        {t:'order', a:/TOOL\s+CALL\s+5\b/, b:/CALL\s+LBL\s+1\b/, label:'CALL LBL 1 runs the chamfer after T5',
         hint:'Reuse the same label as the milling pass.'}
      ]
    },
    {
      prompt:'Chamfer the whole outside contour with T5 (any feed/speed): approach clear of the blank at R0, plunge to Z-1, keep DL-2 DR+2 on the tool call, then run the four walls of the 50\u00d750 block with RL and cancel R0 leaving the part',
      hints:[
        "Chamfering a contour = run the same walls once more with the countersink, 1 mm below the top, using <code>RL</code>.",
        "From the approach, turn comp on <code>L X+15 RL F500</code>, walk the four walls, then cancel <code>R0</code> after leaving the block.",
        "<code>L X+15 RL F500</code><br><code>L Y+65</code><br><code>L X+65</code><br><code>L Y+15</code><br><code>L X+10</code><br><code>L X+0 R0</code>"
      ],
      starter:'BEGIN PGM CHAMF MM\nBLK FORM 0.1 Z X+15 Y+15 Z-20\nBLK FORM 0.2 X+65 Y+65 Z+0\n; the raw part is the 50\u00d750 block itself \u2014 chamfer its top edge\nTOOL CALL 5 Z S15000 F500 DL-2 DR+2\nM3\nM8\n; approach OUTSIDE the blank at R0, then plunge to Z-1\nL X+0 Y+15 Z+50 FMAX R0\nL Z-1 FMAX\n; >>> run the contour here\n\n\nL Z+50 FMAX R0\nM5\nM9\nEND PGM CHAMF MM',
      sol:'L X+15 RL F500\nL Y+65\nL X+65\nL Y+15\nL X+10\nL X+0 R0',
      checks:[
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DL-2\b[^\n]*DR\+2\b/, label:'T5 with DL-2 DR+2 for the 1 mm chamfer',
         hint:'Already in the starter \u2014 keep DL-2 DR+2 on the tool call.'},
        {t:'uses', re:/\bRL\b/, label:'Contour cut with RL compensation',
         hint:'Activate RL on the first wall block: L X+15 RL F500.'},
        {t:'reach', cut:true, x:13, y:40, z:-1, tol:0.7, label:'Left edge chamfered (tip path 2 mm off the X+15 wall)',
         hint:'DR+2 offsets the cone path outward \u2014 the 90\u00b0 edge meets the material corner at 1 mm.'},
        {t:'reach', cut:true, x:40, y:67, z:-1, tol:0.7, label:'Top edge chamfered (Y+65 corner reached)',
         hint:'L Y+65 then L X+65 walks the full block edge.'},
        {t:'order', a:/\bRL\b/, b:/R0\b/, label:'Compensation cancelled with R0 after leaving the part',
         hint:'Finish with L X+0 R0 clear of the block.'}
      ]
    }
  ]
},
{
  id:'L23', free:true, title:'Parametric contour \u2014 one profile, milled then chamfered',
  card:{
    lead:'Write a contour <b>once</b> in a subprogram and let a Q parameter set its depth. A second tool then repeats the same path with one changed number.',
    syntax:[
      { code:'Q1 = ..', text:'The depth for the next run of the contour.' },
      { code:'L Z+Q1 ..', text:'Inside the subprogram the depth is written as the parameter, not as a number.' },
      { code:'LBL 1 … LBL 0', text:'The contour. Written in the program flow, it runs once at this place.',
        figure:function(){ return learnFigFrom(learnSvgPartProfile()); } },
      { code:'CALL LBL 1', text:'Runs the same contour again with the tool and the Q1 value that are active now.',
        figure:function(){ return learnFigFrom(learnSvgFinalPasses()); } }
    ],
    example:'Q1 = -2\nLBL 1\nL X+20 Y+30 Z+2 FMAX\nL Z+Q1 F150\nL X+60 F300\nL Z+2 FMAX\nLBL 0\nQ1 = -4\nCALL LBL 1',
    rules:[
      'The parameter is read when the block runs. Set <code>Q1</code> before the label or the call that uses it.',
      'If the subprogram switches radius compensation on with <code>RL</code> or <code>RR</code>, it switches it off with <code>R0</code> before <code>LBL 0</code>. Every run then starts and ends without compensation.',
      'Z values are positions from the datum. If the top of the blank is not at Z+0, the depth is not the same number as the amount removed.'
    ],
    mistakes:[
      '<code>Q1</code> changed after <code>CALL LBL</code> — the contour has already run with the old depth.',
      'No <code>CALL LBL</code> for the second tool — the label runs only once, where it is written.',
      'Contour ends where it started — without a short overlap a small mark stays at the start point.'
    ],
    refs:[
      { doc:'klartext', page:253, label:'Subprograms' },
      { doc:'klartext', page:281, label:'Part families — Q parameters in place of numerical values' },
      { doc:'klartext', page:139, label:'Tool radius compensation' }
    ]
  },
  slides:[
    { html:function(){ return ''
      + '<p>Here is the part from the <b>drawing</b>: a 90\u00d790 profile with one <b>R15</b> rounded corner and a <b>15\u00d745\u00b0</b> chamfer. The blank is 100\u00d7100 with <b>5 mm of stock</b> \u2014 top at Z+5, floor at Z0:</p>'
      + learnSvgPartProfile(); } },
    { html:function(){ return ''
      + '<p><b>The idea:</b> write the profile <b>once</b> in a subprogram and let a single variable <code>Q1</code> set the depth. Same path, milled deep then chamfered shallow:</p>'
      + learnSnippet('LBL 1\nL X+10 Y-10 Z+50 FMAX R0  ; approach outside\nL Z+Q1 FMAX          ; plunge to Q1\nL X+5 RL F500        ; comp on\nL Y+95               ; up\nRND R15              ; round corner\nL X+95               ; across\nL Y+5                ; down\nCHF 15               ; chamfer corner\nL X-5                ; bottom wall out past the start (overlap)\nL Z+50 FMAX R0       ; retract + comp off\nLBL 0')
      + '<p>Change the tool and one number \u2014 that is the whole job.</p>'; } },
    { html:function(){ return ''
      + '<p><b>Milling pass:</b> call the mill, set the floor depth, and place the profile in <code>LBL 1</code> right after it. The label <b>runs where it is written</b>, so the mill cuts it once \u2014 Q1=0 shaves off all 5 mm:</p>'
      + learnSvgFinalPasses()
      + learnSnippet('TOOL CALL 1 Z S3000 F500\nQ1 = +0\nLBL 1\n  ... profile ...\nLBL 0')
      + '<p><b>Chamfer pass:</b> below it, swap to the 90\u00b0 countersink with <code>DL-2 DR+2</code>, and this time <b>CALL</b> the same label. The top of the part is at Z+5, so <code>Q1=+4</code> dips the cone 1 mm below the surface \u2014 a clean edge break with no need to rewrite the profile:</p>'
      + learnSnippet('TOOL CALL 5 Z S15000 F500 DL-2 DR+2\nQ1 = +4        ; 1 mm below the Z+5 top\nCALL LBL 1'); } }
  ],
  tasks:[
    {
      prompt:'Write the profile yourself \u2014 the mill T1 is already called. Set Q1 = +0, then place the profile in LBL 1 \u2026 LBL 0 (it runs where you write it, so no CALL is needed here). Steps: approach X+10 Y-10 R0 \u00b7 plunge Z+Q1 \u00b7 X+5 RL \u00b7 Y+95 \u00b7 RND R15 \u00b7 X+95 \u00b7 Y+5 \u00b7 CHF 15 \u00b7 X-5 \u00b7 Z+50 R0.',
      hints:[
        "One profile in a subprogram, its depth driven by <code>Q1</code>. It runs where written (fall-through), so no CALL here — just build <code>LBL 1 … LBL 0</code>.",
        "Order: <code>Q1 = +0</code>, <code>LBL 1</code>, approach <code>X+10 Y-10 R0</code>, plunge <code>Z+Q1</code>, <code>X+5 RL</code>, <code>Y+95</code>, <code>RND R15</code>, <code>X+95</code>, <code>Y+5</code>, <code>CHF 15</code>, <code>X-5</code>, retract <code>Z+50 R0</code>, <code>LBL 0</code>.",
        "<code>Q1 = +0</code><br><code>LBL 1</code><br><code>L X+10 Y-10 Z+50 FMAX R0</code><br><code>L Z+Q1 FMAX</code><br><code>L X+5 F500 RL</code><br><code>L Y+95</code><br><code>RND R15</code><br><code>L X+95</code><br><code>L Y+5</code><br><code>CHF 15</code><br><code>L X-5</code><br><code>L Z+50 FMAX R0</code><br><code>LBL 0</code>"
      ],
      starter:'BEGIN PGM PART MM\nBLK FORM 0.1 Z X+0 Y+0 Z+0\nBLK FORM 0.2 X+100 Y+100 Z+5\nTOOL CALL 1 Z S3000 F500\nM3\nM8\n\nM5\nM9\nEND PGM PART MM',
      sol:'Q1 = +0\nLBL 1\nL X+10 Y-10 Z+50 FMAX R0\nL Z+Q1 FMAX\nL X+5 F500 RL\nL Y+95\nRND R15\nL X+95\nL Y+5\nCHF 15\nL X-5\nL Z+50 FMAX R0\nLBL 0',
      checks:[
        {t:'uses', re:/Q1\s*=\s*\+?0\b/, label:'Depth variable set: Q1 = +0',
         hint:'Q1 = +0 before the profile.'},
        {t:'uses', re:/LBL\s+1\b[\s\S]*LBL\s+0\b/, label:'Profile wrapped in LBL 1 \u2026 LBL 0',
         hint:'LBL 1 opens the subprogram, LBL 0 closes it.'},
        {t:'uses', re:/Y-10[^\n]*\bR0\b/, label:'Approach outside the blank at R0',
         hint:'L X+10 Y-10 Z+50 FMAX R0.'},
        {t:'uses', re:/L\s+Z\+Q1\b/, label:'Plunge to the variable depth Z+Q1',
         hint:'L Z+Q1 FMAX.'},
        {t:'uses', re:/\bRL\b/, label:'Profile cut with RL compensation',
         hint:'L X+5 RL F500 turns comp on.'},
        {t:'uses', re:/RND\s+R15\b/, label:'R15 rounded corner',
         hint:'RND R15 after L Y+95.'},
        {t:'uses', re:/CHF\s+15\b/, label:'15\u00d745\u00b0 chamfer',
         hint:'CHF 15 between L Y+5 and L X-5.'},
        {t:'uses', re:/Z\+50[^\n]*\bR0\b/, label:'Comp cancelled on the retract (Z+50 R0)',
         hint:'L Z+50 FMAX R0 \u2014 keep comp on until the tool is clear, cancel on the retract.'},
        {t:'reach', cut:true, x:0, y:50, z:0, tol:0.9, label:'Left wall cut to the floor (tool centre X+0)',
         hint:'The D10 tool runs 5 mm outside the X+5 wall.'}
      ]
    },
    {
      prompt:'Milling pass: the profile is already in LBL 1 below. Call the end mill (T1) and set Q1 to the floor depth +0 \u2014 the profile runs straight after (it sits right below, so no CALL is needed). Blank top Z+5 \u2192 cutting to Z0 shaves off all 5 mm of stock.',
      hints:[
        "The profile is written below and runs by fall-through — you only need the tool and the depth in front of it.",
        "Call the mill <code>TOOL CALL 1 Z S3000 F500</code> (with <code>M3</code>/<code>M8</code>) and set <code>Q1 = +0</code> so it cuts to the Z0 floor.",
        "<code>TOOL CALL 1 Z S3000 F500</code><br><code>M3</code><br><code>M8</code><br><code>Q1 = +0</code>"
      ],
      starter:'BEGIN PGM PART MM\nBLK FORM 0.1 Z X+0 Y+0 Z+0\nBLK FORM 0.2 X+100 Y+100 Z+5\n; >>> call the mill and set the depth:\n\nLBL 1\nL X+10 Y-10 Z+50 FMAX R0\nL Z+Q1 FMAX\nL X+5 F500 RL\nL Y+95\nRND R15\nL X+95\nL Y+5\nCHF 15\nL X-5\nL Z+50 FMAX R0\nLBL 0\nM5\nM9\nEND PGM PART MM',
      sol:'TOOL CALL 1 Z S3000 F500\nM3\nM8\nQ1 = +0',
      checks:[
        {t:'toolcall', T:1, S:3000, F:500, label:'End mill T1 called (S3000 F500)',
         hint:'TOOL CALL 1 Z S3000 F500'},
        {t:'uses', re:/Q1\s*=\s*\+?0\b/, label:'Q1 = 0 \u2014 depth set to the floor',
         hint:'Q1 = +0 before the profile runs.'},
        {t:'reach', cut:true, x:0, y:50, z:0, tol:0.9, label:'Wall milled to the Z0 floor (5 mm stock removed)',
         hint:'With Q1=0 the plunge reaches Z0 and clears the 5 mm above it.'},
        {t:'reach', cut:true, x:100, y:50, z:0, tol:0.9, label:'Right wall milled through as well',
         hint:'The single profile walks all four sides.'}
      ]
    },
    {
      prompt:'Chamfer pass: the mill already runs the profile once (it is defined in LBL 1 right after the mill). Below it, call the 90\u00b0 countersink (T5) with DL-2 DR+2, set Q1 to +4 \u2014 the top of the part is at Z+5, so +4 dips the cone 1 mm below the surface for the edge break \u2014 and CALL LBL 1 to reuse the same profile',
      hints:[
        "Reuse the exact same profile with a different tool and depth — this time you must <code>CALL</code> it, since it already ran once above.",
        "Call <code>TOOL CALL 5 … DL-2 DR+2</code>, set <code>Q1 = +4</code> (1 mm below the Z+5 top), then <code>CALL LBL 1</code>.",
        "<code>TOOL CALL 5 Z S15000 F500 DL-2 DR+2</code><br><code>M3</code><br><code>M8</code><br><code>Q1 = +4</code><br><code>CALL LBL 1</code>"
      ],
      starter:'BEGIN PGM PART MM\nBLK FORM 0.1 Z X+0 Y+0 Z+0\nBLK FORM 0.2 X+100 Y+100 Z+5\nTOOL CALL 1 Z S3000 F500\nM3\nM8\nQ1 = +0\nLBL 1\nL X+10 Y-10 Z+50 FMAX R0\nL Z+Q1 FMAX\nL X+5 F500 RL\nL Y+95\nRND R15\nL X+95\nL Y+5\nCHF 15\nL X-5\nL Z+50 FMAX R0\nLBL 0\n; >>> add the chamfer pass here:\n\nM5\nM9\nEND PGM PART MM',
      sol:'TOOL CALL 5 Z S15000 F500 DL-2 DR+2\nM3\nM8\nQ1 = +4\nCALL LBL 1',
      checks:[
        {t:'uses', re:/TOOL\s+CALL\s+5\s+Z[^\n]*DL-2\b[^\n]*DR\+2\b/, label:'Countersink T5 with DL-2 DR+2',
         hint:'TOOL CALL 5 Z S15000 F500 DL-2 DR+2 \u2014 any feed/speed is fine.'},
        {t:'uses', re:/Q1\s*=\s*\+?4\b/, label:'Q1 = +4 \u2014 1 mm below the Z+5 top surface',
         hint:'Top is Z+5, so +4 gives a 1 mm edge break.'},
        {t:'uses', re:/CALL\s+LBL\s+1\b/, label:'Same profile reused with CALL LBL 1',
         hint:'The very same label \u2014 only the tool and depth changed.'},
        {t:'reach', cut:true, x:3, y:50, z:4, tol:0.9, label:'Left edge chamfered at Z+4 (cone offset ~2 mm)',
         hint:'DR+2 offsets the cone; the 90\u00b0 edge breaks the top corner.'},
        {t:'reach', cut:true, x:97, y:50, z:4, tol:0.9, label:'Right edge chamfered too \u2014 full profile reused',
         hint:'CALL LBL 1 runs the whole contour with the countersink.'}
      ]
    }
  ]
},
];
