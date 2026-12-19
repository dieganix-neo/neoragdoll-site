// Unit converter: every everyday conversion (length, weight, temperature,
// volume, speed, data and more). Type a whole conversion ("5 lbs to kg") or
// pick units; both sides can be edited, and every unit in the category is
// listed at once. Exposes window.neoUnits so tool links can carry ?q=...
(() => {
  // f: size of one unit in the category's base unit. Units with to/from are
  // not simple multiples (temperature, fuel economy).
  const U = (id, name, f, aliases = []) => ({ id, name, f, aliases });
  const categories = [
    { id: 'length', name: 'Length', pair: ['in', 'mm'], units: [
      U('mm', 'Millimetres', .001, ['millimeter', 'millimeters', 'millimetre', 'millimetres']),
      U('cm', 'Centimetres', .01, ['centimeter', 'centimeters', 'centimetre', 'centimetres']),
      U('m', 'Metres', 1, ['meter', 'meters', 'metre', 'metres']),
      U('km', 'Kilometres', 1000, ['kilometer', 'kilometers', 'kilometre', 'kilometres', 'kms', 'k']),
      U('in', 'Inches', .0254, ['inch', 'inches', '"', '″']),
      U('ft', 'Feet', .3048, ['foot', 'feet', "'", '′']),
      U('yd', 'Yards', .9144, ['yard', 'yards', 'yds']),
      U('mi', 'Miles', 1609.344, ['mile', 'miles']),
      U('nmi', 'Nautical miles', 1852, ['nautical mile', 'nautical miles', 'nm (nautical)']),
      U('µm', 'Micrometres', 1e-6, ['um', 'micron', 'microns', 'micrometer', 'micrometers', 'micrometre', 'micrometres']),
      U('nm', 'Nanometres', 1e-9, ['nanometer', 'nanometers', 'nanometre', 'nanometres']),
      U('thou', 'Thou (mil)', 2.54e-5, ['mil', 'mils']),
      U('au', 'Astronomical units', 1.495978707e11, ['astronomical unit', 'astronomical units']),
      U('ly', 'Light years', 9.4607304725808e15, ['light year', 'light years', 'lightyear', 'lightyears']),
    ] },
    { id: 'mass', name: 'Weight', pair: ['lb', 'kg'], units: [
      U('mg', 'Milligrams', 1e-6, ['milligram', 'milligrams', 'mgs']),
      U('g', 'Grams', .001, ['gram', 'grams']),
      U('kg', 'Kilograms', 1, ['kilogram', 'kilograms', 'kgs', 'kilo', 'kilos']),
      U('t', 'Tonnes', 1000, ['tonne', 'tonnes', 'metric ton', 'metric tons']),
      U('oz', 'Ounces', .028349523125, ['ounce', 'ounces']),
      U('lb', 'Pounds', .45359237, ['lbs', 'pound', 'pounds', 'lbm']),
      U('st', 'Stone', 6.35029318, ['stone', 'stones']),
      U('ton', 'US tons', 907.18474, ['short ton', 'short tons', 'us ton', 'us tons', 'tons']),
      U('lt', 'UK long tons', 1016.0469088, ['long ton', 'long tons', 'uk ton', 'uk tons']),
      U('ct', 'Carats', .0002, ['carat', 'carats']),
      U('µg', 'Micrograms', 1e-9, ['ug', 'mcg', 'microgram', 'micrograms']),
      U('gr', 'Grains', 6.479891e-5, ['grain', 'grains']),
    ] },
    { id: 'temp', name: 'Temperature', pair: ['°F', '°C'], units: [
      { id: '°C', name: 'Celsius', to: c => c, from: c => c, aliases: ['c', 'celsius', 'centigrade', 'degc', 'deg c', 'degrees c', 'degrees celsius', '℃'] },
      { id: '°F', name: 'Fahrenheit', to: f => (f - 32) * 5 / 9, from: c => c * 9 / 5 + 32, aliases: ['f', 'fahrenheit', 'degf', 'deg f', 'degrees f', 'degrees fahrenheit', '℉'] },
      { id: 'K', name: 'Kelvin', to: k => k - 273.15, from: c => c + 273.15, aliases: ['kelvin', 'kelvins'] },
      { id: '°R', name: 'Rankine', to: r => (r - 491.67) * 5 / 9, from: c => (c + 273.15) * 9 / 5, aliases: ['r', 'rankine'] },
    ] },
    { id: 'volume', name: 'Volume', pair: ['gal', 'L'], units: [
      U('mL', 'Millilitres', .001, ['ml', 'milliliter', 'milliliters', 'millilitre', 'millilitres', 'cc']),
      U('L', 'Litres', 1, ['l', 'liter', 'liters', 'litre', 'litres', 'ltr']),
      U('m³', 'Cubic metres', 1000, ['m3', 'cubic meter', 'cubic meters', 'cubic metre', 'cubic metres']),
      U('cm³', 'Cubic centimetres', .001, ['cm3', 'cubic centimeter', 'cubic centimeters', 'cubic centimetre', 'cubic centimetres']),
      U('tsp', 'Teaspoons (US)', .00492892159375, ['teaspoon', 'teaspoons']),
      U('tbsp', 'Tablespoons (US)', .01478676478125, ['tablespoon', 'tablespoons', 'tbs']),
      U('fl oz', 'Fluid ounces (US)', .0295735295625, ['floz', 'fluid ounce', 'fluid ounces', 'us fl oz']),
      U('cup', 'Cups (US)', .2365882365, ['cups', 'us cup', 'us cups']),
      U('pt', 'Pints (US)', .473176473, ['pint', 'pints', 'us pint', 'us pints']),
      U('qt', 'Quarts (US)', .946352946, ['quart', 'quarts']),
      U('gal', 'Gallons (US)', 3.785411784, ['gallon', 'gallons', 'us gallon', 'us gallons', 'us gal']),
      U('uk fl oz', 'Fluid ounces (UK)', .0284130625, ['uk fluid ounce', 'uk fluid ounces', 'imperial fl oz']),
      U('uk pt', 'Pints (UK)', .56826125, ['uk pint', 'uk pints', 'imperial pint', 'imperial pints']),
      U('uk gal', 'Gallons (UK)', 4.54609, ['uk gallon', 'uk gallons', 'imperial gallon', 'imperial gallons', 'imp gal']),
      U('in³', 'Cubic inches', .016387064, ['in3', 'cubic inch', 'cubic inches', 'cu in']),
      U('ft³', 'Cubic feet', 28.316846592, ['ft3', 'cubic foot', 'cubic feet', 'cu ft']),
    ] },
    { id: 'area', name: 'Area', pair: ['ft²', 'm²'], units: [
      U('mm²', 'Square millimetres', 1e-6, ['mm2', 'sq mm', 'square millimeter', 'square millimeters', 'square millimetre', 'square millimetres']),
      U('cm²', 'Square centimetres', 1e-4, ['cm2', 'sq cm', 'square centimeter', 'square centimeters', 'square centimetre', 'square centimetres']),
      U('m²', 'Square metres', 1, ['m2', 'sq m', 'sqm', 'square meter', 'square meters', 'square metre', 'square metres']),
      U('km²', 'Square kilometres', 1e6, ['km2', 'sq km', 'square kilometer', 'square kilometers', 'square kilometre', 'square kilometres']),
      U('ha', 'Hectares', 1e4, ['hectare', 'hectares']),
      U('ac', 'Acres', 4046.8564224, ['acre', 'acres']),
      U('in²', 'Square inches', .00064516, ['in2', 'sq in', 'square inch', 'square inches']),
      U('ft²', 'Square feet', .09290304, ['ft2', 'sq ft', 'sqft', 'square foot', 'square feet']),
      U('yd²', 'Square yards', .83612736, ['yd2', 'sq yd', 'square yard', 'square yards']),
      U('mi²', 'Square miles', 2589988.110336, ['mi2', 'sq mi', 'square mile', 'square miles']),
    ] },
    { id: 'speed', name: 'Speed', pair: ['mph', 'km/h'], units: [
      U('km/h', 'Kilometres per hour', 1 / 3.6, ['kmh', 'kph', 'kmph', 'km per hour', 'kilometers per hour', 'kilometres per hour']),
      U('mph', 'Miles per hour', .44704, ['mi/h', 'miles per hour']),
      U('m/s', 'Metres per second', 1, ['mps', 'meters per second', 'metres per second']),
      U('kn', 'Knots', 1852 / 3600, ['knot', 'knots', 'kt', 'kts']),
      U('ft/s', 'Feet per second', .3048, ['fps', 'feet per second']),
      U('Mach', 'Mach (sea level, 15 °C)', 340.29, ['mach']),
    ] },
    { id: 'time', name: 'Time', pair: ['h', 'min'], units: [
      U('ns', 'Nanoseconds', 1e-9, ['nanosecond', 'nanoseconds']),
      U('µs', 'Microseconds', 1e-6, ['us', 'microsecond', 'microseconds']),
      U('ms', 'Milliseconds', .001, ['millisecond', 'milliseconds']),
      U('s', 'Seconds', 1, ['sec', 'secs', 'second', 'seconds']),
      U('min', 'Minutes', 60, ['mins', 'minute', 'minutes']),
      U('h', 'Hours', 3600, ['hr', 'hrs', 'hour', 'hours']),
      U('d', 'Days', 86400, ['day', 'days']),
      U('wk', 'Weeks', 604800, ['week', 'weeks']),
      U('mo', 'Months (average)', 2629746, ['month', 'months']),
      U('yr', 'Years (average)', 31556952, ['y', 'year', 'years']),
      U('decade', 'Decades', 315569520, ['decades']),
      U('century', 'Centuries', 3155695200, ['centuries']),
    ] },
    { id: 'data', name: 'Data', pair: ['GB', 'MB'], units: [
      U('bit', 'Bits', .125, ['bits', 'b (bit)']),
      U('B', 'Bytes', 1, ['byte', 'bytes']),
      U('KB', 'Kilobytes', 1e3, ['kb', 'kilobyte', 'kilobytes']),
      U('MB', 'Megabytes', 1e6, ['mb', 'megabyte', 'megabytes']),
      U('GB', 'Gigabytes', 1e9, ['gb', 'gigabyte', 'gigabytes', 'gig', 'gigs']),
      U('TB', 'Terabytes', 1e12, ['tb', 'terabyte', 'terabytes']),
      U('PB', 'Petabytes', 1e15, ['pb', 'petabyte', 'petabytes']),
      U('KiB', 'Kibibytes', 1024, ['kib', 'kibibyte', 'kibibytes']),
      U('MiB', 'Mebibytes', 1024 ** 2, ['mib', 'mebibyte', 'mebibytes']),
      U('GiB', 'Gibibytes', 1024 ** 3, ['gib', 'gibibyte', 'gibibytes']),
      U('TiB', 'Tebibytes', 1024 ** 4, ['tib', 'tebibyte', 'tebibytes']),
      U('Kb', 'Kilobits', 125, ['kbit', 'kilobit', 'kilobits']),
      U('Mb', 'Megabits', 125e3, ['mbit', 'megabit', 'megabits']),
      U('Gb', 'Gigabits', 125e6, ['gbit', 'gigabit', 'gigabits']),
    ] },
    { id: 'rate', name: 'Data speed', pair: ['Mbps', 'MB/s'], units: [
      U('bps', 'Bits per second', .125, ['bit/s']),
      U('Kbps', 'Kilobits per second', 125, ['kbit/s', 'kbps']),
      U('Mbps', 'Megabits per second', 125e3, ['mbit/s', 'mbps']),
      U('Gbps', 'Gigabits per second', 125e6, ['gbit/s', 'gbps']),
      U('B/s', 'Bytes per second', 1, ['bytes per second']),
      U('KB/s', 'Kilobytes per second', 1e3, ['kb/s']),
      U('MB/s', 'Megabytes per second', 1e6, ['mb/s']),
      U('GB/s', 'Gigabytes per second', 1e9, ['gb/s']),
    ] },
    { id: 'pressure', name: 'Pressure', pair: ['psi', 'bar'], units: [
      U('Pa', 'Pascals', 1, ['pa', 'pascal', 'pascals']),
      U('kPa', 'Kilopascals', 1e3, ['kpa', 'kilopascal', 'kilopascals']),
      U('MPa', 'Megapascals', 1e6, ['mpa', 'megapascal', 'megapascals']),
      U('bar', 'Bar', 1e5, ['bars']),
      U('mbar', 'Millibar', 100, ['millibar', 'millibars', 'hpa', 'hPa']),
      U('atm', 'Atmospheres', 101325, ['atmosphere', 'atmospheres']),
      U('psi', 'Pounds per square inch', 6894.757293168, ['lb/in2', 'lb/in²']),
      U('mmHg', 'Millimetres of mercury', 133.322387415, ['mmhg']),
      U('inHg', 'Inches of mercury', 3386.389, ['inhg']),
      U('Torr', 'Torr', 101325 / 760, ['torr']),
    ] },
    { id: 'energy', name: 'Energy', pair: ['kcal', 'kJ'], units: [
      U('J', 'Joules', 1, ['joule', 'joules']),
      U('kJ', 'Kilojoules', 1e3, ['kj', 'kilojoule', 'kilojoules']),
      U('MJ', 'Megajoules', 1e6, ['mj', 'megajoule', 'megajoules']),
      U('cal', 'Calories', 4.184, ['calorie', 'calories']),
      U('kcal', 'Kilocalories (food)', 4184, ['kilocalorie', 'kilocalories', 'Cal', 'food calories']),
      U('Wh', 'Watt hours', 3600, ['wh', 'watt hour', 'watt hours']),
      U('kWh', 'Kilowatt hours', 3.6e6, ['kwh', 'kilowatt hour', 'kilowatt hours']),
      U('BTU', 'British thermal units', 1055.05585262, ['btu', 'btus']),
      U('therm', 'Therms', 105505585.262, ['therms']),
      U('ft·lbf', 'Foot-pounds', 1.3558179483314004, ['ft-lb', 'ft lb', 'ftlb', 'foot pound', 'foot pounds']),
      U('eV', 'Electronvolts', 1.602176634e-19, ['ev', 'electronvolt', 'electronvolts']),
    ] },
    { id: 'power', name: 'Power', pair: ['hp', 'kW'], units: [
      U('W', 'Watts', 1, ['w', 'watt', 'watts']),
      U('kW', 'Kilowatts', 1e3, ['kw', 'kilowatt', 'kilowatts']),
      U('MW', 'Megawatts', 1e6, ['megawatt', 'megawatts']),
      U('hp', 'Horsepower', 745.69987158227, ['horsepower', 'bhp']),
      U('PS', 'Metric horsepower (PS)', 735.49875, ['ps', 'metric horsepower', 'cv']),
      U('BTU/h', 'BTU per hour', .29307107017, ['btu/h', 'btu/hr']),
      U('ft·lbf/s', 'Foot-pounds per second', 1.3558179483314004, ['ft-lb/s']),
    ] },
    { id: 'force', name: 'Force', pair: ['lbf', 'N'], units: [
      U('N', 'Newtons', 1, ['newton', 'newtons']),
      U('kN', 'Kilonewtons', 1e3, ['kn (force)', 'kilonewton', 'kilonewtons']),
      U('lbf', 'Pound-force', 4.4482216152605, ['pound force', 'pounds force']),
      U('kgf', 'Kilogram-force', 9.80665, ['kilogram force', 'kp']),
      U('dyn', 'Dynes', 1e-5, ['dyne', 'dynes']),
    ] },
    { id: 'torque', name: 'Torque', pair: ['lbf·ft', 'N·m'], units: [
      U('N·m', 'Newton metres', 1, ['nm (torque)', 'n m', 'n-m', 'newton meter', 'newton meters', 'newton metre', 'newton metres']),
      U('lbf·ft', 'Pound-feet', 1.3558179483314004, ['lb-ft', 'lb ft', 'lbft', 'pound feet', 'pound-feet']),
      U('lbf·in', 'Pound-inches', .1129848290276167, ['lb-in', 'lb in', 'pound inches']),
      U('kgf·m', 'Kilogram-force metres', 9.80665, ['kgm', 'kgf m']),
    ] },
    { id: 'angle', name: 'Angle', pair: ['°', 'rad'], units: [
      U('°', 'Degrees', 1, ['deg', 'degree', 'degrees']),
      U('rad', 'Radians', 180 / Math.PI, ['radian', 'radians']),
      U('grad', 'Gradians', .9, ['gradian', 'gradians', 'gon']),
      U('′', 'Arcminutes', 1 / 60, ['arcmin', 'arcminute', 'arcminutes']),
      U('″', 'Arcseconds', 1 / 3600, ['arcsec', 'arcsecond', 'arcseconds']),
      U('turn', 'Turns', 360, ['turns', 'rev', 'revolution', 'revolutions']),
    ] },
    { id: 'fuel', name: 'Fuel economy', pair: ['mpg', 'L/100km'], units: [
      // Base unit: km per litre.
      { id: 'mpg', name: 'Miles per gallon (UK)', to: v => v * 1.609344 / 4.54609, from: k => k * 4.54609 / 1.609344, aliases: ['mpg uk', 'uk mpg', 'imperial mpg'] },
      { id: 'US mpg', name: 'Miles per gallon (US)', to: v => v * 1.609344 / 3.785411784, from: k => k * 3.785411784 / 1.609344, aliases: ['mpg us', 'us mpg'] },
      { id: 'L/100km', name: 'Litres per 100 km', to: v => 100 / v, from: k => 100 / k, aliases: ['l/100 km', 'l per 100km', 'l/100'] },
      { id: 'km/L', name: 'Kilometres per litre', to: v => v, from: k => k, aliases: ['kmpl', 'km per litre', 'km per liter'] },
    ] },
    { id: 'freq', name: 'Frequency', pair: ['rpm', 'Hz'], units: [
      U('Hz', 'Hertz', 1, ['hz', 'hertz']),
      U('kHz', 'Kilohertz', 1e3, ['khz', 'kilohertz']),
      U('MHz', 'Megahertz', 1e6, ['mhz', 'megahertz']),
      U('GHz', 'Gigahertz', 1e9, ['ghz', 'gigahertz']),
      U('rpm', 'Revolutions per minute', 1 / 60, ['rev/min']),
    ] },
  ];

  const toBase = (u, v) => (u.to ? u.to(v) : v * u.f);
  const fromBase = (u, v) => (u.from ? u.from(v) : v / u.f);
  const convert = (v, a, b) => fromBase(b, toBase(a, v));

  // Look up a typed unit name. Exact symbols (case matters: Mb vs MB) win,
  // then names and aliases without case.
  const norm = s => s.toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, '').trim();
  function findUnit(text, prefer) {
    const raw = text.trim(), n = norm(raw);
    if (!n) return null;
    const order = prefer ? [prefer, ...categories.filter(c => c !== prefer)] : categories;
    const tests = [
      u => u.id === raw,
      u => u.aliases.includes(raw),
      u => norm(u.id) === n || norm(u.name) === n || u.aliases.some(a => norm(a) === n),
      u => norm(u.name).replace(/ \(.*\)$/, '').replace(/s$/, '') === n.replace(/s$/, ''),
    ];
    // Exact symbols first across every category (so "K" is kelvin, "Mb" megabits),
    // looser matches after that.
    if (prefer) for (const test of tests) { const u = prefer.units.find(test); if (u) return { c: prefer, u }; }
    for (const test of tests) for (const c of order) { const u = c.units.find(test); if (u) return { c, u }; }
    return null;
  }

  function format(x, plain) {
    if (!Number.isFinite(x)) return '—';
    if (x === 0) return '0';
    const ax = Math.abs(x);
    if (ax >= 1e15 || ax < 1e-6) return x.toExponential(6).replace(/\.?0+e/, 'e').replace('e+', 'e');
    const r = Number(x.toPrecision(10));
    return plain ? String(r) : r.toLocaleString('en-GB', { maximumFractionDigits: 10 });
  }
  const parseNum = s => {
    const t = String(s).replace(/[,\s_]/g, '');
    if (!t || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return NaN;
    return Number(t);
  };

  // ---------- UI ----------
  const dialog = document.getElementById('units-dialog');
  if (!dialog) return;
  const $ = s => dialog.querySelector(s);
  const quick = $('#units-quick'), quickOut = $('#units-quick-out'), chips = $('#units-cats');
  const fromIn = $('#units-from'), toIn = $('#units-to'), fromSel = $('#units-from-unit'), toSel = $('#units-to-unit');
  const formula = $('#units-formula'), grid = $('#units-all'), gridTitle = $('#units-all-title');

  const saved = (() => { try { return JSON.parse(localStorage.getItem('neo-units')) || {}; } catch { return {}; } })();
  let cat = categories.find(c => c.id === saved.cat) || categories[0];
  let from = cat.units.find(u => u.id === saved.from) || cat.units.find(u => u.id === cat.pair[0]);
  let to = cat.units.find(u => u.id === saved.to) || cat.units.find(u => u.id === cat.pair[1]);
  let value = Number.isFinite(saved.value) ? saved.value : 1;
  let edited = 'from';

  for (const c of categories) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = c.name;
    b.dataset.cat = c.id;
    b.onclick = () => { setCategory(c); quick.value = ''; showQuick(); render(); };
    chips.append(b);
  }

  function fillSelect(sel, chosen) {
    sel.replaceChildren(...cat.units.map(u => {
      const o = document.createElement('option');
      o.value = u.id;
      o.textContent = `${u.name} (${u.id})`;
      o.selected = u === chosen;
      return o;
    }));
  }
  function setCategory(c, a, b) {
    if (c !== cat || a || b) {
      cat = c;
      from = a || c.units.find(u => u.id === c.pair[0]);
      to = b || c.units.find(u => u.id === c.pair[1]);
      if (to === from) to = c.units.find(u => u !== from);
    }
  }

  function render() {
    for (const b of chips.children) b.classList.toggle('on', b.dataset.cat === cat.id);
    fillSelect(fromSel, from);
    fillSelect(toSel, to);
    const result = convert(value, from, to);
    if (edited === 'from') { if (document.activeElement !== fromIn) fromIn.value = format(value, true); toIn.value = format(result, true); }
    else fromIn.value = format(value, true);
    const one = convert(1, from, to);
    formula.textContent = from.to || to.to
      ? `${format(value)} ${from.id} = ${format(result)} ${to.id}`
      : `1 ${from.id} = ${format(one)} ${to.id}   ·   1 ${to.id} = ${format(1 / one)} ${from.id}`;
    gridTitle.textContent = `${format(value)} ${from.id} in every unit`;
    grid.replaceChildren(...cat.units.map(u => {
      const li = document.createElement('li');
      const v = convert(value, from, u);
      li.className = u === to ? 'on' : u === from ? 'src' : '';
      li.innerHTML = '<b></b><span></span><small>Copy</small>';
      li.querySelector('b').textContent = format(v);
      li.querySelector('span').textContent = `${u.name} · ${u.id}`;
      li.tabIndex = 0;
      li.title = 'Copy';
      const copy = async () => {
        const label = li.querySelector('small');
        try { await navigator.clipboard.writeText(format(v, true)); label.textContent = 'Copied!'; }
        catch { label.textContent = format(v, true); }
        li.classList.add('copied');
        setTimeout(() => { label.textContent = 'Copy'; li.classList.remove('copied'); }, 1400);
      };
      li.onclick = copy;
      li.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); copy(); } };
      return li;
    }));
    try { localStorage.setItem('neo-units', JSON.stringify({ cat: cat.id, from: from.id, to: to.id, value })); } catch {}
  }

  fromIn.addEventListener('input', () => {
    const v = parseNum(fromIn.value);
    if (Number.isNaN(v)) { toIn.value = ''; return; }
    value = v; edited = 'from'; render();
  });
  toIn.addEventListener('input', () => {
    const v = parseNum(toIn.value);
    if (Number.isNaN(v)) { fromIn.value = ''; return; }
    value = convert(v, to, from); edited = 'to'; render();
  });
  fromIn.addEventListener('blur', () => { if (!Number.isNaN(parseNum(fromIn.value))) fromIn.value = format(value, true); });
  fromSel.onchange = () => { from = cat.units.find(u => u.id === fromSel.value); edited = 'from'; render(); };
  toSel.onchange = () => { to = cat.units.find(u => u.id === toSel.value); edited = 'from'; render(); };
  $('#units-swap').onclick = () => {
    const v = convert(value, from, to);
    [from, to] = [to, from];
    value = Number(v.toPrecision(12)); edited = 'from'; render();
  };

  // "5 lbs to kg", "72f in c", "10 km", "5'10" in cm", "3 cups".
  function run(text) {
    const s = text.trim().replace(/^convert\s+/i, '');
    if (!s) return null;
    const feetInches = s.match(/^(\d+(?:\.\d+)?)\s*(?:'|′|ft|feet|foot)\s*(\d+(?:\.\d+)?)\s*(?:"|″|in|inch|inches)?\s*(?:(?:to|in|into|as|=|->|→)\s+(.+))?$/i);
    let v, a, rest, srcText;
    if (feetInches) {
      v = Number(feetInches[1]) * 12 + Number(feetInches[2]);
      srcText = 'in';
      rest = feetInches[3];
    } else {
      const m = s.match(/^([-+]?[\d,]*\.?\d+(?:e[-+]?\d+)?)\s*(.+?)(?:\s+(?:to|in|into|as|=|->|→)\s+(.+))?$/i);
      if (!m) return { error: 'Try something like “5 lbs to kg” or “72 F in C”.' };
      v = parseNum(m[1]);
      srcText = m[2];
      rest = m[3];
    }
    a = findUnit(srcText);
    if (!a) return { error: `I don’t know the unit “${srcText.trim()}”.` };
    let b = rest ? findUnit(rest, a.c) : null;
    if (rest && !b) return { error: `I don’t know the unit “${rest.trim()}”.` };
    if (b && b.c !== a.c) {
      // A symbol used in two categories: read the first unit in the target's category.
      const alt = findUnit(srcText, b.c);
      if (alt && alt.c === b.c) a = alt;
      else return { error: `Can’t convert ${a.c.name.toLowerCase()} to ${b.c.name.toLowerCase()}.` };
    }
    setCategory(a.c, a.u, b ? b.u : (a.u.id === a.c.pair[1] ? a.c.units.find(u => u.id === a.c.pair[0]) : a.c.units.find(u => u.id === a.c.pair[1])));
    if (to === from) to = cat.units.find(u => u !== from);
    value = v; edited = 'from';
    render();
    return { v, from, to };
  }
  function showQuick() {
    const r = quick.value.trim() ? run(quick.value) : null;
    quickOut.classList.toggle('err', !!r?.error);
    if (!r) { quickOut.textContent = ''; return; }
    if (r.error) { quickOut.textContent = r.error; return; }
    quickOut.innerHTML = '';
    const big = document.createElement('b');
    big.textContent = `${format(convert(r.v, r.from, r.to))} ${r.to.id}`;
    quickOut.append(`${format(r.v)} ${r.from.id} = `, big);
  }
  quick.addEventListener('input', showQuick);
  quick.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); quick.blur(); } });

  document.getElementById('units-open').onclick = () => {
    render();
    dialog.showModal();
    if (matchMedia('(pointer:fine)').matches) quick.focus();
  };
  dialog.querySelector('.dismiss').onclick = () => {
    dialog.classList.add('closing');
    setTimeout(() => { dialog.close(); dialog.classList.remove('closing'); }, 180);
  };

  window.neoUnits = {
    query: () => `${format(value, true)} ${from.id} to ${to.id}`,
    run: q => { quick.value = q; showQuick(); },
  };
  render();
})();
