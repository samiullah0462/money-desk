/** "130*2+250" -> 510. Returns NaN for anything but plain arithmetic. */
export function calc(text) {
  const e = String(text).replace(/[\s,]/g, '');
  if (!/^[\d.+\-*/()]+$/.test(e) || /\*\*|\/\//.test(e)) return NaN;
  try { return Function('"use strict";return (' + e + ')')(); } catch (err) { return NaN; }
}
