/* 问心阁 · 星盘与真太阳时计算（依赖 astronomy-engine，MIT） */
(function (G) {
  const A = () => G.Astronomy;
  const SIGNS = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'];
  const norm = x => ((x % 360) + 360) % 360, rad = Math.PI / 180;
  /* 取某时区在某 UTC 时刻的偏移（分钟），用浏览器自带时区库，含中国 1986–1991 夏令时 */
  function tzOffset(tz, utcMs) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {}; f.formatToParts(new Date(utcMs)).forEach(x => p[x.type] = x.value);
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUTC - utcMs) / 60000);
  }
  function localToUTC(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let off = tzOffset(tz, guess); off = tzOffset(tz, guess - off * 60000);
    return { date: new Date(guess - off * 60000), offset: off };
  }
  function signOf(lon) { const l = norm(lon), i = Math.floor(l / 30); return { sign: SIGNS[i], deg: l - i * 30, lon: l }; }
  function ascendant(date, lat, lon) {
    const gast = A().SiderealTime(date);               // 格林尼治视恒星时（小时）
    const ramc = norm(gast * 15 + lon) * rad;
    const T = (date.getTime() / 864e5 + 2440587.5 - 2451545) / 36525;
    const eps = (23.439291 - 0.0130042 * T) * rad;
    const asc = Math.atan2(Math.cos(ramc), -(Math.sin(ramc) * Math.cos(eps) + Math.tan(lat * rad) * Math.sin(eps)));
    return norm(asc / rad);
  }
  /* 真太阳时 = 太阳时角 + 12 小时 */
  function trueSolar(date, lon) {
    const eq = A().Equator(A().Body.Sun, date, new (A().Observer)(0, 0, 0), true, true);
    const ha = ((A().SiderealTime(date) + lon / 15 - eq.ra) % 24 + 48) % 24;
    const tst = (ha + 12) % 24;
    const lmt = ((date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600 + lon / 15) % 24 + 24) % 24;
    let eot = (tst - lmt) * 60; if (eot > 720) eot -= 1440; if (eot < -720) eot += 1440;
    // 真太阳时的日期：以 UTC + 经度换算的平太阳时日期为准，再加均时差
    const ms = date.getTime() + (lon / 15) * 3600e3 + eot * 60e3;
    const t = new Date(ms);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), eot };
  }
  function chart(o) { // o: {y,m,d,h,mi, tz, lat, lon, timeKnown}
    const { date, offset } = localToUTC(o.y, o.m, o.d, o.timeKnown ? o.h : 12, o.timeKnown ? o.mi : 0, o.tz);
    const sun = signOf(A().SunPosition(date).elon);
    const moonLon = A().EclipticGeoMoon(date).lon;
    const moon = signOf(moonLon);
    const res = { utc: date, offset, sun, moon, timeKnown: !!o.timeKnown };
    if (!o.timeKnown) {
      // 时间不详：检查当天月亮是否跨星座
      const d0 = localToUTC(o.y, o.m, o.d, 0, 0, o.tz).date, d1 = new Date(d0.getTime() + 864e5 - 6e4);
      const a = signOf(A().EclipticGeoMoon(d0).lon).sign, b = signOf(A().EclipticGeoMoon(d1).lon).sign;
      res.moonSure = a === b; res.moonRange = [a, b];
      const s0 = signOf(A().SunPosition(d0).elon).sign, s1 = signOf(A().SunPosition(d1).elon).sign;
      res.sunSure = s0 === s1; res.sunRange = [s0, s1];
    } else {
      res.moonSure = res.sunSure = true;
      const asc = ascendant(date, o.lat, o.lon);
      res.asc = signOf(asc); res.desc = signOf(asc + 180);
      res.tst = trueSolar(date, o.lon);
    }
    return res;
  }
  G.WXChart = { chart, trueSolar, localToUTC, ascendant, signOf, SIGNS, tzOffset };
})(typeof window !== 'undefined' ? window : globalThis);
