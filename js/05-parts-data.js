/* Telescope Simulator – 05-parts-data.js
   Classic script (not an ES module) so the page also works when opened straight from disk.
   All files share one global scope and must load in numeric order (see index.html). */
'use strict';
/* =====================================================================
   5. COMPONENT DATA
   ===================================================================== */
const INFO = {
  tube: {
    n: 'Optical tube assembly (OTA)',
    d: 'The sealed aluminium tube, painted off-white on this model, that holds every optical element in a fixed relationship. The black corrector cell closes the front and the black rear cell closes the back, so dust and moving air stay out.',
    p: 'Keep the corrector, secondary, primary and focus mechanism aligned, block stray light, and provide mounting points for the fork, finder and accessories.',
    h: 'The optics fold the light path twice, so an f/10, 2800 mm system fits in a tube roughly half a metre long. The tube is also a thermal mass: until it matches the outside air, warm air currents inside blur the image.',
    i: 'The corrector cell sits on the front, the rear cell closes the back, the dovetail and finder ride on top, and the fork arm holds the tube at its side pivot.',
    subs: [
      ['shell', 'Tube shell', 'Aluminium body with a painted finish.'],
      ['decal', 'Label decal', 'Model and aperture marking (generic on this model).']
    ],
    spec: [
      ['Aperture', '279.4 mm (11 in)'],
      ['Focal length', '2800 mm'],
      ['Focal ratio', 'f/10'],
      ['Tube diameter', '≈ 31 cm (312 mm in the drawing; Ø345 mm at the front ring)'],
      ['Overall length', '651 mm including rear-cell hardware (drawing)'],
      ['Resolution (Dawes)', '≈ 0.42″'],
      ['Mass (OTA)', '≈ 12–13 kg, varies by version']
    ],
    m: [
      'Keep covers on when stored.',
      'Wipe the outside only. Never open the tube.',
      'Allow 30–60 min to cool to outside temperature before serious viewing.'
    ],
    t: [
      [
        'Stars look boiled at high power',
        'Tube currents or poor seeing. Let the scope cool longer or use a cooling fan.'
      ],
      ['Front glass fogs', 'Dew. Fit a dew shield or dew heater strap.']
    ]
  },
  corrector: {
    n: 'Schmidt corrector plate',
    d: 'A thin, nearly flat glass plate across the front. It seals the tube and its centre holds the secondary mirror.',
    p: 'Cancels the spherical aberration of the spherical primary mirror so stars focus to sharp points across a wide, flat field.',
    h: 'A spherical mirror focuses edge rays and centre rays at slightly different points. The corrector has a subtle aspheric figure that bends light by a zone-dependent amount, pre-compensating for that error so every ray meets at one focus.',
    i: 'It is the first optical surface light meets. It carries the secondary holder, and light then travels to the primary, back to the secondary, and out through the primary baffle tube.',
    subs: [
      ['plate', 'Glass plate', 'Optical glass, multi-coated to improve light transmission.'],
      ['cell', 'Retaining cell', 'Black ring that clamps the plate to the tube front.']
    ],
    spec: [
      ['Clear aperture', '279.4 mm'],
      ['Material', 'Optical glass'],
      ['Coatings', 'Multi-coating; varies by model']
    ],
    m: [
      'Use a blower first. Wipe only if needed, with optical tissue and optical-grade fluid, light pressure, straight strokes.',
      'Fit the front cap when not observing.'
    ],
    t: [
      ['Hazy or dim image', 'Dew or dust on the plate. Dry with a dew heater or warm air; clean only if needed.'],
      ['A few dust specks', 'Cosmetic; they do not noticeably hurt the image.']
    ]
  },
  secondary: {
    n: 'Secondary mirror assembly',
    d: 'A small convex mirror in a holder attached to the middle of the corrector plate, facing the primary mirror.',
    p: 'Reflects the converging beam back down the tube and, because it is convex, stretches the focal length: an f/2 primary becomes an f/10 system.',
    h: 'The primary alone would focus about 559 mm away. The convex secondary intercepts that beam early and turns it into a slower beam that focuses about 0.6 m behind the secondary, past the primary, a magnification of about 5×. Its holder blocks roughly one third of the aperture diameter (the central obstruction).',
    i: 'Mounted on the corrector, receives light from the primary, and sends it through the primary baffle tube to the visual back and diagonal. Its three screws are the collimation adjustment.',
    subs: [
      ['holder', 'Holder', 'Black cell hanging from the corrector centre.'],
      ['mirror', 'Convex mirror', 'Small aluminium-coated mirror.'],
      ['screws', 'Collimation screws', 'Three screws that tilt the secondary. Small turns matter.']
    ],
    spec: [
      ['Type', 'Convex hyperbolic/spherical (model: spherical)'],
      ['Magnification', '≈ 5× focal extension'],
      ['Obstruction', '≈ one third of aperture diameter'],
      ['Adjusts', 'Tilt via 3 screws']
    ],
    m: [
      'Collimate when stars show a flare or an uneven defocused pattern.',
      'Move the screws in small steps (about 1/8 turn) and re-check on a star.'
    ],
    t: [
      ['Defocused star is lopsided', 'Collimation is off. Adjust the secondary screws.'],
      ['Image flares after transport', 'Re-check collimation on a bright star at high power.']
    ]
  },
  primary: {
    n: 'Primary mirror',
    d: 'A large concave mirror about 28 cm across near the back of the tube, with a hole at the centre.',
    p: 'Collects light and reflects it forward as a fast converging beam toward the secondary.',
    h: 'Its focal length is about 559 mm (f/2), so it is strongly curved. It rides on the baffle tube and slides a few millimetres when you turn the focus knob.',
    i: 'It receives light that has already passed the corrector, sends it to the secondary, and is moved by the focus mechanism in the rear cell. The central hole lets the final beam out.',
    subs: [
      ['mirror', 'Mirror blank', 'Glass blank with reflective coating and a central hole.'],
      ['cell', 'Mirror cell', 'Support behind the mirror (not user-serviceable).']
    ],
    spec: [
      ['Diameter', '279.4 mm'],
      ['Focal length', '≈ 559 mm (f/2)'],
      ['Central hole', '≈ 6–7 cm in this model'],
      ['Coating', 'Aluminium with protective overcoat']
    ],
    m: [
      'Never remove or touch it. Collimation is done at the secondary.',
      'Keep the tube sealed to protect the coating.'
    ],
    t: [
      [
        'Image jumps when focusing',
        'Mirror shift. Finish focusing in the same direction each time; a separate focuser removes it.'
      ],
      ['Dim image over years', 'Coating ageing. Service by the manufacturer only.']
    ]
  },
  baffle: {
    n: 'Primary baffle tube',
    d: 'A narrow black tube through the middle of the primary mirror, running from near the secondary back to the rear cell.',
    p: 'Stops light from the sky going straight to the eyepiece, and guides the mirror as it slides for focus.',
    h: 'Without it, light would pass the secondary and reach the focus directly, washing out contrast. The final converging beam travels inside the tube.',
    i: 'The primary mirror slides on it; the rear cell holds it at the back; the beam to the diagonal leaves through its rear end.',
    subs: [
      ['tube', 'Baffle tube', 'Inside is flat black with sharp edges.'],
      ['flare', 'Front flare', 'Wider lip that traps stray light.']
    ],
    spec: [
      ['Material', 'Black-finished aluminium'],
      ['Role', 'Stray-light control and mirror guide']
    ],
    m: ['Not user-serviceable.'],
    t: [['Low contrast, glare near bright objects', 'Check for dew, dust, or an off-axis light source.']]
  },
  rearcell: {
    n: 'Rear cell',
    d: 'The rear end of the tube: a cone that holds the primary-mirror focusing mechanism and the threaded port for accessories.',
    p: 'Provides the mounting thread for visual back, diagonal, cameras and reducers, and houses the focus shaft.',
    h: 'The 2-inch Schmidt-Cassegrain (SCT) thread is a standard 2"-24 thread that most accessories use. Different parts screw directly here.',
    i: 'The focus knob turns a shaft in the rear cell, the primary baffle tube passes through it, and the visual back threads onto it.',
    subs: [
      ['cone', 'Rear face', 'Shallow face that carries the accessory port.'],
      [
        'vent',
        'Vents',
        'Louvred vents on the top and bottom of the rear cell that let air and heat move in and out so the mirror can reach outdoor temperature.'
      ],
      [
        'lockknob',
        'Locking knobs',
        'Two cone-shaped knobs that clamp parts of the rear mechanism (see your manual for the exact function).'
      ],
      ['ridge', 'Ridges', 'Raised arcs that stiffen the rear face.'],
      ['screws', 'Rim screws', 'Hold the rear cover on.'],
      ['flange', 'Flange', 'Machined plate that carries the accessory thread.'],
      ['thread', 'SCT thread', '2"-24 threaded port.']
    ],
    spec: [
      ['Thread', '2"-24 SCT'],
      ['Back focus', '≈ 4–5 in behind the flange (varies with focus)']
    ],
    m: ['Keep the port capped when no accessory is fitted.', 'Do not overtighten accessories; hand tight is enough.'],
    t: [['Camera or diagonal will not reach focus', 'Check spacing; each accessory adds to the optical path.']]
  },
  focuser: {
    n: 'Focus knob',
    d: 'A ribbed knob on the rear cell that moves the primary mirror along the baffle tube.',
    p: 'Brings the image into focus for each eyepiece or camera.',
    h: 'Moving the primary by about 1 mm shifts the focus position by roughly 25 mm, because the secondary magnifies longitudinal motion by about M² (5² = 25). This makes focusing sensitive: tiny motions matter.',
    i: 'The knob drives a shaft in the rear cell; the shaft moves the mirror cell along the baffle tube.',
    subs: [
      ['plate', 'Orange plate', 'Anodised orange plate around the knob, the same accent colour as the eyepiece band.'],
      ['knob', 'Knob', 'Ribbed rubber grip.'],
      ['shaft', 'Shaft', 'Leadscrew inside the rear cell.']
    ],
    spec: [
      ['Mirror travel', 'A few mm of mirror motion covers the focus range'],
      ['Longitudinal magnification', '≈ 25×']
    ],
    m: ['Turn gently at the ends of travel.', 'Do not lubricate unless instructed by the manual.'],
    t: [
      ['Stiff or gritty', 'Cold or dirt. Warm up first; service if it persists.'],
      ['Backlash when changing direction', 'Normal. Finish each focus move in the same direction.']
    ]
  },
  cap: {
    n: 'Front lens cap',
    d: 'The black plastic cover that pushes onto the front cell to protect the corrector plate. It has a moulded swirl logo in the centre.',
    p: 'Keeps dust, dew, fingerprints and stray light off the corrector when the telescope is not in use.',
    h: 'It is a simple friction fit over the front cell. With the cap on, no light can enter the tube, so the eyepiece is completely dark.',
    i: 'Fits the front cell. Take it off after the telescope is set up and pointed away from the Sun, and put it back on before packing up while the optics are dry.',
    subs: [['cap', 'Cap', 'Push-on cover for the 11-inch front cell.']],
    spec: [
      ['Fits', 'CPC / EdgeHD 11 front cell (≈ 33 cm)'],
      ['Material', 'Moulded plastic']
    ],
    m: [
      'Let a dewy corrector dry before capping it, so moisture is not trapped.',
      'Store the cap where it will not be stepped on (the table is a good spot).'
    ],
    t: [['Eyepiece is completely black', 'The lens cap is still on.']]
  },
  dew: {
    n: 'Dew shield',
    d: 'A glossy black tube that extends the front of the scope past the corrector plate.',
    p: 'Slows heat loss from the corrector so dew forms later and blocks stray light.',
    h: 'The corrector faces the cold sky and radiates heat. Once it drops below the dew point, water condenses on it. The shield shelters the glass from that open sky.',
    i: 'It slides over the corrector cell. Shown by default here; use the eye icon in Parts to hide it.',
    subs: [
      ['shell', 'Shield', 'Glossy black outer shell.'],
      ['liner', 'Liner', 'Dark felt lining that stops reflections inside the tube.'],
      ['rim', 'Rolled rim', 'Stiffens the open end.']
    ],
    spec: [['Length', '≈ 30–35 cm (model)']],
    m: ['Pair with a heater strap in humid weather.'],
    t: [['Still dewing', 'Add a low-power heater around the corrector cell.']]
  },
  visualback: {
    n: '2-inch visual back',
    d: 'A threaded adapter that screws onto the rear cell and takes 1.25-inch or 2-inch accessories.',
    p: 'Provides a secure, centred connection for a diagonal or eyepiece.',
    h: 'It converts the SCT thread to a 2-inch barrel with a compression ring that grips accessories evenly.',
    i: 'Threads onto the rear cell and holds the diagonal; for imaging it is replaced by a T-adapter or camera adapter.',
    subs: [
      ['body', 'Body', 'Threaded to the SCT port.'],
      ['ring', 'Compression ring', 'Clamps the accessory barrel.']
    ],
    spec: [
      ['Thread to scope', '2"-24 SCT'],
      ['Barrel', '2 in']
    ],
    m: ['Do not overtighten.'],
    t: [['Accessory tilts', 'Check ring tightness; clean barrel.']]
  },
  diagonal: {
    n: 'Star diagonal',
    d: 'A 90° mirror or prism housing that sends the beam toward the eyepiece at a comfortable angle.',
    p: 'Lets you look in from the side when the scope points high.',
    h: 'A 45° mirror folds the focused beam 90°. The image is upright but mirrored left to right. The focal plane lies within the eyepiece barrel.',
    i: 'Sits between visual back and eyepiece. Adds path length, which the focuser compensates.',
    subs: [
      ['housing', 'Housing', 'Black body.'],
      ['mirror', 'Mirror', 'Dielectric-coated flat.'],
      ['barrel', 'Barrel', 'Eyepiece socket.'],
      ['thumbscrew', 'Thumbscrew', 'Locks the eyepiece.']
    ],
    spec: [
      ['Turn', '90°'],
      ['Barrel', '2 in (1.25 in via adapter)'],
      ['Image', 'Upright, mirror-reversed']
    ],
    m: ['Keep mirror covered.', 'Hand-tighten the thumbscrew.'],
    t: [['Cannot reach focus for a camera', 'Remove diagonal and use a direct camera adapter.']]
  },
  power: {
    n: 'Portable power station (12 V)',
    d: 'A rechargeable lithium battery box, like a Jackery Explorer 300 (293 Wh). It sits on the ground and a 12 V cable runs from its car-style DC socket to the 12 V input jack on the telescope’s drive base.',
    p: 'Runs the mount motors and hand controller in the field, away from mains power and safer than a car battery.',
    h: 'The CPC needs 12 V DC. A 300 Wh station gives roughly 10–20 hours of observing: about 7 W idle, 14 W while tracking and 25–30 W while slewing (this sim uses those rough figures and drains the battery with the simulated clock). Using the 12 V DC socket avoids the losses of running a mains adapter from the AC outlets.',
    i: 'Plugs into the 12 V input jack (F) next to the power switch. Recharge it from the wall, a car or a solar panel between nights.',
    subs: [
      ['body', 'Body', 'Battery pack with vents on the orange end panels.'],
      ['panel', 'Front panel', 'Screen (input/output watts and charge %), USB, AC and the 12 V DC socket.'],
      ['plug', '12 V plug', 'Car-socket plug for the telescope cable.'],
      ['cable', 'Power cable', '12 V cable from the station to the drive base.'],
      ['handle', 'Handle', 'Carry handle.']
    ],
    spec: [
      ['Capacity', '293 Wh (Explorer 300 class)'],
      ['12 V DC output', '12 V, 10 A car socket'],
      ['Typical C11 runtime', '≈ 10–20 h, depends on slewing and accessories (dew heaters use a lot more)'],
      ['Size', '≈ 23 × 14 × 17 cm, 3.2 kg']
    ],
    m: [
      'Keep it charged between sessions; lithium packs like 30–80% for storage.',
      'Keep the cable off the walking path so nobody trips.'
    ],
    t: [
      ['Scope resets or GoTo is erratic', 'Low voltage: recharge, or use a shorter / thicker cable.'],
      ['Station turns its DC output off', 'Press the DC button; some units switch off with no load.']
    ]
  },
  kit: {
    n: 'Eyepiece and filter kit (1.25")',
    d: 'Celestron’s 1.25-inch kit in a foam-lined metal case: five Plössl eyepieces (32, 17, 13, 8 and 6 mm), a 2× Barlow lens and seven colour/Moon filters. It sits open on the table beside the scope.',
    p: 'Gives a range of magnifications and lets you try colour filters for planets and a neutral filter for the Moon.',
    h: 'On the C11 (2800 mm) the eyepieces give about 88×, 165×, 215×, 350× and 467×; the Barlow doubles each. Anything above about 660× is beyond the useful limit for an 11-inch, so the 6 mm with the Barlow will look soft.',
    i: 'All the pieces have 1.25-inch barrels, so they fit the 2-inch diagonal through its 1.25-inch adapter. Filters thread onto the eyepiece barrels.',
    subs: [
      ['case', 'Metal case', 'Foam-lined with die-cut slots; lid hinged at the back.'],
      ['eyepieces', 'Plössl eyepieces', '32, 17, 13, 8, 6 mm.'],
      ['barlow', '2× Barlow lens', 'Doubles the magnification of any eyepiece.'],
      ['filters', 'Filters', '#80A blue, #58 green, #56 light green, #25 red, #21 orange, #12 yellow, Moon.']
    ],
    spec: [
      ['Eyepieces', '32, 17, 13, 8, 6 mm Plössl, 1.25 in'],
      ['Barlow', '2×'],
      ['Filters', '#80A, #58, #56, #25, #21, #12, Moon filter'],
      ['Case', 'Metal, foam-lined (size and colour not stated by Celestron)'],
      ['Layout on the table', 'Illustrative: arrangement and case size are the model’s own']
    ],
    m: ['Keep eyepiece caps on in the case.', 'Handle by the barrel.'],
    t: [['Dim image with a filter', 'Filters absorb light: use them on bright targets such as planets and the Moon.']]
  },
  eyepiece: {
    n: 'Eyepiece',
    d: 'The magnifier that you look through, selectable by focal length.',
    p: 'Sets magnification and field of view.',
    h: 'Magnification = telescope focal length ÷ eyepiece focal length. A 25 mm eyepiece gives 2800/25 = 112×. True field = apparent field ÷ magnification. Exit pupil = eyepiece focal length ÷ focal ratio (25/10 = 2.5 mm).',
    i: 'Sits in the diagonal. Swapping it is the simplest way to change what you see; try the eyepiece buttons in Sky or Control.',
    subs: [
      ['barrel', 'Barrel', '1.25-inch silver barrel.'],
      ['body', 'Body', 'Lens housing.'],
      ['eyelens', 'Eye lens', 'Front element.'],
      ['eyecup', 'Eyecup', 'Rubber cup that positions your eye.']
    ],
    spec: [
      ['Sim eyepieces', '40, 25, 13, 9, 6 mm'],
      ['Rule of thumb', 'Max useful ≈ 2× aperture in mm (≈ 560×)'],
      ['Typical on nights of good seeing', '≈ 250–300×']
    ],
    m: ['Keep caps on. Handle by the barrel.'],
    t: [
      ['Black-outs or kidney-bean shadows', 'Eye placement; adjust eyecup.'],
      ['Dim, hazy view', 'Dew or fingerprint on the eye lens.']
    ]
  },
  finder: {
    n: 'Finder scope (9×50)',
    d: 'A small refractor with crosshairs, mounted on a bracket to the dovetail.',
    p: 'Has a wide field (~5°) that helps you aim the main scope and verify alignment stars. On this scope it sits near the rear of the tube, off to one side, so it stays clear of the diagonal.',
    h: 'Because it is aligned to the main tube, an object centred on its crosshairs falls inside the main scope’s narrow field.',
    i: 'Mounted on the dovetail; its three bracket screws set pointing. The Finder pseudo-eyepiece in the Sky tab simulates it.',
    subs: [
      ['tube', 'Tube', 'Black body.'],
      ['objective', 'Objective cell', 'Front lens.'],
      ['bracket', 'Bracket', 'Spring-loaded alignment rings.'],
      ['eyepiece', 'Eyepiece', 'Rear eyepiece with crosshair.']
    ],
    spec: [
      ['Magnification × aperture', '9× 50 mm'],
      ['Field', '≈ 5°'],
      ['Image', 'Inverted (typical)']
    ],
    m: ['Align on a distant target in daylight.'],
    t: [['Crosshairs miss the target', 'Re-align on a distant object using the three screws.']]
  },
  starsense: {
    n: 'StarSense AutoAlign 2 camera (optional)',
    d: 'A small camera (20 mm f/2 lens, 2-megapixel sensor) on a quick-release bracket that looks along the tube and works out where the scope points by recognising star patterns.',
    p: 'Aligns the mount automatically, without you picking stars or knowing the sky.',
    h: 'The camera takes pictures of the sky in a few places. Software matches the star pattern in each picture to a catalogue (plate solving), which gives the true pointing. The mount then corrects its encoder offsets, much like a two-star alignment but done for you.',
    i: 'Fit it with the StarSense 2 button in the toolbar. At start-up the hand controller detects it and offers to align. ALIGN offers Auto Align (the camera does everything) and Manual Align (you point at two or three clear patches of sky and it solves each one). After the first alignment the controller runs Center Calibrate: centre a bright star in the finder (ENTER) and then in a high-power eyepiece (ALIGN) so the camera knows where the eyepiece looks. MENU ▸ StarSense holds Precise GoTo (after each slew the camera nudges the scope so the object sits in the middle), Plate Solve (shows where the tube really points), Center Calibrate, Polar Align (equatorial mounts only), Version, Settings and Factory Reset. It needs a dark sky and refuses while the Sun is high. Never point it at the Sun (it can ruin the sensor) and keep its cover cap on in the day. Here it is simulated, with the menu and flow following the Celestron manual.',
    subs: [
      [
        'clamp',
        'Quick-release shoe',
        'The large bracket slides onto the standard finder base on the rear cell (top left from behind here, opposite the 9x50 finder) and two thumbscrews lock it.'
      ],
      [
        'camera',
        'Camera barrel',
        'Short lens barrel pointing along the tube; the orange rings are an accent and CELESTRON is printed on the side.'
      ],
      ['lens', 'Lens', 'Wide-field lens facing forward along the tube.'],
      [
        'housing',
        'Electronics housing',
        'Tall rounded case standing across the tube. The back carries the USB-C socket (for focusing and updates), the AUX socket, the moon icon and the StarSense badge.'
      ],
      [
        'cable',
        'AUX cable',
        'Plugs into one of the mount’s AUX ports (never the autoguider port) and carries power and data.'
      ]
    ],
    spec: [
      ['Needs', 'Clear sky, level mount, approximate time and location'],
      ['Result here', 'Alignment good to a few arc-minutes (simulated)']
    ],
    m: [
      'Keep the lens clean and dry; use a lens cap when stored.',
      'Set date, time and location correctly before aligning.'
    ],
    t: [
      ['Alignment fails', 'Clouds, dew on the lens or a badly levelled mount can stop the solve.'],
      ['Pointing is off after aligning', 'Check the time, date and location entered in the hand controller.']
    ]
  },
  telrad: {
    n: 'Telrad reflex sight',
    d: 'A zero-magnification finder: you look through a clear window and see a red bullseye projected on the sky.',
    p: 'Gets the scope onto a target quickly, by eye, before you use the 9x50 finder or an eyepiece.',
    h: 'An LED shines through a lens and reflects off the angled window glass, so the circles appear to hang in the sky at infinity. Both eyes stay open and there is no magnification, so the view matches the real sky.',
    i: 'A separate base plate is fixed to the tube and the sight slides onto it, so it can be removed without losing alignment. Three knurled knobs on the back aim the bullseye; the rotary knob on the side is the on/off and brightness control (it runs on two AA cells in the long body).',
    subs: [
      ['base', 'Base plate', 'Mounts to the dovetail.'],
      ['body', 'Body', 'Holds the LED, lens and battery.'],
      ['window', 'Window', 'Angled clear glass that reflects the bullseye.'],
      ['hood', 'Rear tower', 'Tall housing with a pitched roof; the glass sits on its rear slope.']
    ],
    spec: [
      ['Magnification', '1×'],
      ['Typical circles', '0.5°, 2° and 4° (real unit)']
    ],
    m: ['Turn the LED off after use.', 'Wipe the window with a soft cloth only.'],
    t: [
      ['Circles look dim', 'Raise the brightness or replace the battery.'],
      ['Bullseye is off target', 'Re-align on a distant object using the two alignment screws.']
    ]
  },
  dovetail: {
    n: 'Dovetail rail',
    d: 'A tapered metal bar along the top of the tube with two clamps/bolts.',
    p: 'Provides a rigid, adjustable mounting for finders, cameras and guide scopes.',
    h: 'The tapered edges lock into a matching clamp so accessories slide in and tighten without tools.',
    i: 'Used for finders; on equatorial mounts a dovetail on the underside connects the tube to the mount.',
    subs: [
      ['bar', 'Bar', 'Aluminium rail.'],
      ['bolts', 'Bolts', 'Fixings to the tube.']
    ],
    spec: [
      ['Style', 'Vixen ≈ 44 mm / Losmandy D ≈ 75 mm wide'],
      ['Fork mounts', 'The tube usually attaches via fork pivots instead']
    ],
    m: ['Check clamps before slewing.'],
    t: [['Accessory slips', 'Tighten clamp; use a stop screw.']]
  },
  fork: {
    n: 'Fork mount: arms, drive base and azimuth housing (one piece)',
    d: 'On the CPC the drive base, the azimuth housing and both fork arms are one moulded piece that bolts onto, and turns above, the tripod head. The fork rises from the azimuth platform and holds the tube at its balance point. Two-arm forks, as on the CPC series, hold the tube on both sides; a one-arm design hangs it from one side with a drive housing on the other. Use the 2 arms / 1 arm buttons to compare.',
    p: 'Provide the altitude axis for the tube to pitch up and down.',
    h: 'A motor and gear train in an arm (and the drive housing in one-arm mode) pitch the tube about its balance point. A one-arm design needs a very stiff arm and pivot because the tube hangs from one side.',
    i: 'Rotates in azimuth with the base; the tube hangs between the arms. Moving the fork in azimuth and tube in altitude points the scope anywhere above the horizon.',
    subs: [
      [
        'base',
        'Drive base and azimuth housing',
        'Flared base and drum moulded in one piece with both arms. Carries the port panel, power switch and 12 V jack, and turns on the tripod head.'
      ],
      ['arm', 'Fork arm', 'Curved arm that carries the tube (right side, with handle).'],
      ['arm2', 'Second arm', 'Left arm, shown in two-arm mode.'],
      ['handle', 'Carry handle', 'Lift point for moving the mount.'],
      ['pivot', 'Pivot adapter', 'Steel hub where the tube attaches to an arm.'],
      ['altdrive', 'Altitude drive housing', 'One-arm mode: gear housing on the free side of the tube.'],
      ['clutch', 'Clutch knobs', 'Release the drive for manual movement.']
    ],
    spec: [
      ['Altitude travel (sim)', '0–90°'],
      ['Mount type', 'Computerised alt-azimuth fork (1 or 2 arms shown)'],
      ['Fork width', '585 mm at the arms, 607 mm including the handle (CPC Deluxe 11 HD drawing)'],
      ['Axis height', '532 mm above the bottom of the base'],
      ['Height, OTA level', '690 mm base to top of tube'],
      ['Height, OTA vertical', '898 mm base to front of tube'],
      ['Pivot position', '366 mm behind the front of the OTA, 285 mm ahead of the rear end'],
      ['Clearance', '124 mm between the rear of the vertical OTA and the base']
    ],
    m: ['Release or engage clutches only as the manual describes.', 'Check pivot bolts for play.'],
    t: [['Slipping on slews', 'Clutch not tight; rebalance the tube.']]
  },
  base: {
    n: 'Fixed base (azimuth bearing)',
    d: 'The fixed, flared saucer that bolts to the tripod head. The one-piece fork and azimuth drive housing turns on it.',
    p: 'Holds the azimuth bearing and gear that the fork drives against.',
    h: 'A motor and worm gear rotate the fork. Encoders report angle; the hand controller turns encoder counts into sky coordinates after alignment.',
    i: 'Mounts on the tripod head with three bolts. The ports and power switch are on the rotating housing above it, part of the fork.',
    subs: [
      ['drive', 'Drive housing', 'Motor and gears.'],
      ['ring', 'Bearing ring', 'Reduces friction.']
    ],
    spec: [['Azimuth travel (sim)', '360° continuous']],
    m: ['Keep dry.', 'Use clean power supply.'],
    t: [['Jerky motion', 'Low battery; check power supply.']]
  },
  tripod: {
    n: 'Tripod',
    d: 'Three adjustable legs with a head plate and accessory tray.',
    p: 'Supports the whole system rigidly at a comfortable height.',
    h: 'The tray braces the legs. A level tripod makes alignment and tracking easier.',
    i: 'The base bolts to the head; vibration depends on leg extension and the surface underneath.',
    subs: [
      ['head', 'Head plate', 'Tripod head.'],
      ['legs', 'Legs', 'Extend to adjust height.'],
      ['locks', 'Leg locks', 'Clamp the leg extension.'],
      ['tray', 'Accessory tray', 'Black tray with holes for eyepieces; it also braces the legs.'],
      ['feet', 'Feet', 'Rubber feet.']
    ],
    spec: [
      ['Head height', '784 mm legs retracted · 1180 mm extended (CPC Tripod drawing)'],
      ['Footprint', 'Ø958 mm retracted · Ø1310 mm extended'],
      ['Legs', '2-inch stainless steel'],
      ['Whole scope, tube level', 'Altitude axis 1314–1710 mm, top of tube 1473–1869 mm (CPC Deluxe 1100 HD drawing)'],
      ['Support', 'Leg-support bracket / accessory tray on a central rod with a tension knob']
    ],
    m: ['Check leg locks.', 'Place on firm ground.'],
    t: [['Shaky image', 'Shorten legs, check locks, add vibration pads.']]
  },
  handset: {
    n: 'NexStar-style hand controller',
    d: 'A hand-held keypad with a text display, connected by a cable. Click it to open the virtual version.',
    p: 'Controls slewing, GoTo, alignment and tracking.',
    h: 'The controller stores object lists, talks to the mount, and converts encoder positions into sky coordinates after alignment.',
    i: 'Opens the Control tab where you can operate the simulated scope.',
    subs: [
      ['body', 'Body', 'Keypad.'],
      ['cable', 'Cable', 'Coiled cable to the hand control port (A) on the drive base.']
    ],
    spec: [
      ['Display', 'Two lines of 16 characters, red backlight; long text scrolls'],
      [
        'Keys',
        'ALIGN, ENTER, BACK, arrows, SOLAR SYSTEM, STARS, DEEP SKY, IDENTIFY, SKY TOUR, SCROLL ▲▼, MENU, HELP, OPTION (logo), OBJECT INFO, MOTOR SPEED'
      ],
      ['Rates', '1 = ½× sidereal … 9 ≈ 3.5°/s; UP/DOWN reverse at rates 1–6'],
      ['Port', 'RS-232 jack (not simulated)']
    ],
    m: ['Keep the cable strain-relieved.'],
    t: [['No response', 'Check cable and power.']]
  }
};
const GROUPS = [
  ['Optical tube', ['tube', 'corrector', 'cap', 'secondary', 'primary', 'baffle', 'rearcell', 'focuser', 'dew']],
  ['Accessories', ['visualback', 'diagonal', 'eyepiece', 'kit', 'finder', 'telrad', 'starsense', 'dovetail']],
  ['Mount', ['fork', 'power', 'tripod', 'handset']]
];
