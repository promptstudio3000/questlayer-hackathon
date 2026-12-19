const sites = [
  {
    city: "Praha",
    name: "Týnský chrám",
    key: "tyn",
    area: "Staré Město",
    left: "Staroměstské náměstí",
    right: "Celetná",
    lat: 50.0877107,
    lon: 14.4227077,
    source: "https://cs.wikipedia.org/wiki/Kostel_Matky_Boží_před_Týnem",
    id: 379512802,
    angle: -18,
    scale: 1,
    omit: [379512802],
  },
  {
    city: "Brno",
    name: "Katedrála sv. Petra a Pavla",
    key: "petrov",
    area: "Petrov",
    left: "Denisovy sady",
    right: "Zelný trh",
    lat: 49.1910158,
    lon: 16.6074871,
    source:
      "https://www.gotobrno.cz/wp-content/uploads/2024/07/TIC-VYHLIDKY-CZ-25-WEB.pdf#page=6",
    id: 32877797,
    angle: 4,
    scale: 1,
    omit: [32877797],
  },
  {
    city: "Plzeň",
    name: "Katedrála sv. Bartoloměje",
    key: "plzen",
    area: "Vnitřní Město",
    left: "Radnice",
    right: "Velká synagoga",
    lat: 49.747483,
    lon: 13.3775675,
    source:
      "https://cs.wikipedia.org/wiki/Katedrála_svatého_Bartoloměje_(Plzeň)",
    id: 25129860,
    angle: -16,
    scale: 1,
    omit: [],
  },
  {
    city: "České Budějovice",
    name: "Černá věž",
    key: "cerna",
    area: "Historické centrum",
    left: "Katedrála sv. Mikuláše",
    right: "Samsonova kašna",
    lat: 48.9755204,
    lon: 14.4756879,
    source: "https://cs.wikipedia.org/wiki/Černá_věž_(České_Budějovice)",
    id: 452697060,
    angle: 13,
    scale: 1,
    omit: [452697060],
  },
  {
    city: "Karlovy Vary",
    name: "Chrám sv. Petra a Pavla",
    key: "kv",
    area: "Westend",
    left: "Sadová kolonáda",
    right: "Diana",
    lat: 50.2246698,
    lon: 12.8748965,
    source:
      "https://cs.wikipedia.org/wiki/Chrám_svatého_Petra_a_Pavla_(Karlovy_Vary)",
    id: 248040589,
    angle: -31,
    scale: 1,
    omit: [248040589],
  },
  {
    city: "Ústí nad Labem",
    name: "Hrad Střekov",
    key: "strekov",
    area: "Střekov",
    left: "Labe",
    right: "Větruše",
    lat: 50.6392962,
    lon: 14.0507265,
    source: "https://cs.wikipedia.org/wiki/Střekov_(hrad)",
    id: 279534506,
    angle: 92,
    scale: 0.93,
    omit: [279534506, 279534511, 279534508, 322853920, 639744174, 641286937],
  },
  {
    city: "Liberec",
    name: "Ještěd",
    key: "jested",
    area: "Ještědský hřbet",
    left: "Výpřež",
    right: "Horní Hanychov",
    lat: 50.7326824,
    lon: 14.9846261,
    source: "https://cs.wikipedia.org/wiki/Ještěd_(hotel_a_vysílač)",
    id: 1175710377,
    angle: 0,
    scale: 1,
    omit: [1175710377],
  },
  {
    city: "Hradec Králové",
    name: "Bílá věž",
    key: "bila",
    area: "Velké náměstí",
    left: "Svatý Duch",
    right: "Malé náměstí",
    lat: 50.209008,
    lon: 15.8307882,
    source: "https://cs.wikipedia.org/wiki/Bílá_věž_(Hradec_Králové)",
    id: 48761993,
    angle: 6,
    scale: 1,
    omit: [48761993],
  },
  {
    city: "Pardubice",
    name: "Zelená brána",
    key: "zelena",
    area: "Staré Město",
    left: "Pernštýnské náměstí",
    right: "Třída Míru",
    lat: 50.0380049,
    lon: 15.7779347,
    source: "https://www.vychodni-cechy.info/pardubice/13_8743_zelena-brana/",
    id: 45818106,
    angle: 65,
    scale: 0.93,
    omit: [45818106],
  },
  {
    city: "Jihlava",
    name: "Brána Matky Boží",
    key: "jih",
    area: "Vnitřní Město",
    left: "Masarykovo náměstí",
    right: "Hradby",
    lat: 49.394734,
    lon: 15.5871069,
    source: "https://cs.wikipedia.org/wiki/Brána_Matky_Boží",
    id: "n495952450",
    angle: 70,
    scale: 0.76,
    omit: [40611709],
  },
  {
    city: "Olomouc",
    name: "Katedrála sv. Václava",
    key: "ol",
    area: "Václavské náměstí",
    left: "Přemyslovský hrad",
    right: "Dóm",
    lat: 49.5977298,
    lon: 17.2625806,
    source: "https://cs.wikipedia.org/wiki/Katedrála_svatého_Václava",
    id: 397092392,
    angle: 23,
    scale: 1,
    omit: [397092392, 52957335],
  },
  {
    city: "Ostrava",
    name: "Nová radnice",
    key: "ova",
    area: "Moravská Ostrava",
    left: "Komenského sady",
    right: "Ostravice",
    lat: 49.8416572,
    lon: 18.2917459,
    source: "https://cs.wikipedia.org/wiki/Nová_radnice_(Ostrava)",
    id: "r6827528",
    angle: 70,
    scale: 1.08,
    omit: [4006827528000],
  },
  {
    city: "Zlín",
    name: "Baťův mrakodrap",
    key: "bata",
    area: "Tovární areál",
    left: "Budova 14",
    right: "Náměstí Práce",
    lat: 49.2230504,
    lon: 17.6584381,
    source: "https://cs.wikipedia.org/wiki/Baťův_mrakodrap",
    id: 34334173,
    angle: -21,
    scale: 1,
    omit: [34334173],
  },
  {
    city: "Karlštejn",
    name: "Hrad Karlštejn",
    key: "karl",
    area: "Český kras",
    left: "Budňany",
    right: "Berounka",
    lat: 49.9394993,
    lon: 14.1880356,
    source: "https://cs.wikipedia.org/wiki/Karlštejn",
    id: 443238530,
    angle: 101,
    scale: 1,
    omit: [443238530, 443238531, 453018679, 453018680, 495183275, 453018671],
  },
  {
    city: "Český Krumlov",
    name: "Zámecká věž",
    key: "krum",
    area: "Latrán",
    left: "Vltava",
    right: "Plášťový most",
    lat: 48.8126479,
    lon: 14.3152485,
    source: "https://cs.wikipedia.org/wiki/Český_Krumlov_(hrad_a_zámek)",
    id: 39231549,
    angle: 24,
    scale: 1,
    omit: [39231549],
  },
  {
    city: "Hluboká nad Vltavou",
    name: "Zámek Hluboká",
    key: "hlub",
    area: "Podhradí",
    left: "Zámecký park",
    right: "Vltava",
    lat: 49.050844,
    lon: 14.4416751,
    source: "https://cs.wikipedia.org/wiki/Hluboká_(zámek)",
    id: "r444348",
    angle: 58,
    scale: 1.16,
    omit: [4000444348000],
  },
  {
    city: "Troskovice",
    name: "Trosky",
    key: "trosky",
    area: "Český ráj",
    left: "Baba",
    right: "Panna",
    lat: 50.5162571,
    lon: 15.2308474,
    source: "https://cs.wikipedia.org/wiki/Trosky_(hrad)",
    id: 48163828,
    angle: 3,
    scale: 1.33,
    omit: [371824404],
  },
  {
    city: "Kutná Hora",
    name: "Chrám sv. Barbory",
    key: "barb",
    area: "Údolí Vrchlice",
    left: "Jezuitská kolej",
    right: "Hrádek",
    lat: 49.9449354,
    lon: 15.2636395,
    source: "https://cs.wikipedia.org/wiki/Chrám_svaté_Barbory",
    id: 103176953,
    angle: -5,
    scale: 1,
    omit: [103176953],
  },
  {
    city: "Loket",
    name: "Hrad Loket",
    key: "loket",
    area: "Slavkovský les",
    left: "Ohře",
    right: "Černá věž",
    lat: 50.1871969,
    lon: 12.7542306,
    source: "https://cs.wikipedia.org/wiki/Loket_(hrad)",
    id: "r319032",
    angle: -28,
    scale: 1.12,
    omit: [4000319032000],
  },
  {
    city: "Bouzov",
    name: "Hrad Bouzov",
    key: "bouz",
    area: "Bouzovská vrchovina",
    left: "Podhradí",
    right: "Hradní park",
    lat: 49.7050462,
    lon: 16.8894734,
    source: "https://cs.wikipedia.org/wiki/Bouzov_(hrad)",
    id: 331183877,
    angle: -10,
    scale: 1,
    omit: [4004646080000],
  },
  {
    city: "Hřensko",
    name: "Pravčická brána",
    key: "brana",
    area: "České Švýcarsko",
    left: "Sokolí hnízdo",
    right: "Mezní Louka",
    lat: 50.8837102,
    lon: 14.2812525,
    source: "https://cs.wikipedia.org/wiki/Pravčická_brána",
    id: "n251874927",
    angle: -6,
    scale: 1,
    omit: [],
  },
  {
    city: "Adršpach",
    name: "Starosta a Starostová",
    key: "adr",
    area: "Adršpašské skály",
    left: "Starosta",
    right: "Starostová",
    lat: 50.6128314,
    lon: 16.1127675,
    source: "https://mapcarta.com/N4431752035",
    id: "n4431752035",
    angle: -8,
    scale: 1.32,
    omit: [],
  },
  {
    city: "Prachov",
    name: "Prachovské skály",
    key: "prach",
    area: "Český ráj",
    left: "Císařská chodba",
    right: "Vyhlídka Českého ráje",
    lat: 50.4671378,
    lon: 15.284085,
    source: "https://cs.wikipedia.org/wiki/Prachovské_skály",
    id: "n2886665344",
    angle: -35,
    scale: 1,
    omit: [],
  },
  {
    city: "Kamenický Šenov",
    name: "Panská skála",
    key: "panska",
    area: "České středohoří",
    left: "Prácheň",
    right: "Jezírko",
    lat: 50.7694685,
    lon: 14.4849238,
    source: "https://cs.wikipedia.org/wiki/Panská_skála_(Kamenický_Šenov)",
    id: "n287092401",
    angle: 0,
    scale: 1,
    omit: [],
  },
  {
    city: "Pec pod Sněžkou",
    name: "Sněžka",
    key: "snez",
    area: "Krkonoše",
    left: "Česká poštovna",
    right: "Kaple sv. Vavřince",
    lat: 50.7360676,
    lon: 15.7394543,
    source: "https://cs.wikipedia.org/wiki/Sněžka",
    id: "n1850303773",
    angle: -14,
    scale: 1,
    omit: [],
  },
];
// Static metric models. Horizontal axes point east and south, third axis is up.
// Local coordinates, independent of style, map projection and rendering backend.
function sculpt(kind, detail = true) {
  const faces = [],
    tau = 2 * Math.PI,
    { sin, cos, abs, min, max } = Math;
  const cream = 0xffecc4,
    stone = 0xc6ac90,
    trim = 0x705568,
    dark = 0x413455,
    roof = 0xb7494c,
    tile = 0xe57555,
    slate = 0x554775,
    copper = 0x40998e,
    lead = 0x61728b,
    glass = 0x404573,
    white = 0xfff6df,
    gold = 0xf6bb48,
    red = 0xd36c47;
  let seed = 441;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function tri(a, b, c, color) {
    faces.push([a, b, c, color]);
  }
  function quad(a, b, c, d, p) {
    tri(a, b, c, p);
    tri(c, d, a, p);
  }
  function rings(A, B, color, cap = true) {
    for (let i = 0; i < A.length; i++) {
      const j = (i + 1) % A.length;
      tri(A[i], A[j], B[j], color);
      if (B[j][0] !== B[i][0] || B[j][1] !== B[i][1])
        tri(A[i], B[j], B[i], color);
    }
    if (cap)
      for (let i = 1; i < B.length - 1; i++) tri(B[0], B[i], B[i + 1], color);
  }
  const rect = (x, z, y, w, d) => [
    [x - w / 2, z - d / 2, y],
    [x + w / 2, z - d / 2, y],
    [x + w / 2, z + d / 2, y],
    [x - w / 2, z + d / 2, y],
  ];
  function box(x, z, y, w, d, h, p, k = 1, l = k) {
    rings(rect(x, z, y, w, d), rect(x, z, y + h, w * k, d * l), p, k * l > 0);
  }
  function round(x, z, y, r, h, p, t = r, n = detail ? 12 : 8, ratio = 1) {
    const ring = (s, u) =>
      Array.from({ length: n }, (_, i) => [
        x + cos(((i + 0.5) * tau) / n) * s,
        z + sin(((i + 0.5) * tau) / n) * s * ratio,
        u,
      ]);
    rings(ring(r, y), ring(t, y + h), p, t > 0);
  }
  function lathe(x, z, y, r, h, p, profile, n = detail ? 12 : 8) {
    for (let i = 1; i < profile.length; i++) {
      const [a, b] = profile[i - 1],
        [u, v, c] = profile[i];
      round(x, z, y + h * a, r * b, h * (u - a), c ?? p, r * v, n);
    }
  }
  function finial(x, z, h, s = 1, cross = false) {
    round(x, z, h, 0.16 * s, 2.1 * s, gold, 0.12 * s, 5);
    round(x, z, h + 0.32 * s, 0.37 * s, 0.52 * s, gold, 0.29 * s, 6);
    if (cross) box(x, z, h + 1.4 * s, 1.42 * s, 0.15 * s, 0.22 * s, gold);
  }
  function onion(x, z, y, r, h, p = copper) {
    lathe(x, z, y, r, h, p, [
      [0, 0.54],
      [0.16, 0.85],
      [0.36, 1],
      [0.57, 0.82],
      [0.8, 0.33],
      [1, 0.09],
    ]);
    finial(x, z, y + h, min(1.6, r * 0.4), true);
  }
  function windows(x, z, y, w, d, h, n, m, color = glass, arched = false) {
    if (!detail) return;
    for (let side = 0; side < 4; side++) {
      const L = side % 2 ? d : w,
        count = side % 2 ? Math.max(1, Math.round((n * d) / w)) : n;
      const point = (u, t) =>
        [
          [x + u, z - d / 2 - 0.055, t],
          [x + w / 2 + 0.055, z + u, t],
          [x - u, z + d / 2 + 0.055, t],
          [x - w / 2 - 0.055, z - u, t],
        ][side];
      for (let j = 0; j < m; j++)
        for (let i = 0; i < count; i++) {
          const u = L * ((i + 0.5) / count - 0.5),
            s = (L / count) * (arched ? 0.255 : 0.214),
            a = y + ((j + 0.17) * h) / m,
            b = y + ((j + (arched ? 0.69 : 0.79)) * h) / m;
          quad(
            point(u - s, a),
            point(u + s, a),
            point(u + s, b),
            point(u - s, b),
            color,
          );
          if (arched)
            tri(
              point(u - s, b),
              point(u + s, b),
              point(u, b + (h / m) * 0.22),
              color,
            );
          if (arched && h / m > 6) {
            const t = min(0.14, s * 0.14);
            quad(
              point(u - t, a + 0.1),
              point(u + t, a + 0.1),
              point(u + t, b),
              point(u - t, b),
              stone,
            );
          }
        }
    }
  }
  function clock(x, z, y, w, r) {
    const pts = (s, u, h, o) =>
      [
        [x + u, z - w / 2 - o, y + h],
        [x + w / 2 + o, z + u, y + h],
        [x - u, z + w / 2 + o, y + h],
        [x - w / 2 - o, z - u, y + h],
      ][s];
    for (let j = 0; j < 4; j++) {
      for (const [v, c, o] of [
        [1.12, gold, 0.08],
        [1, dark, 0.115],
      ]) {
        const P = (i) =>
          pts(j, r * v * cos((tau * i) / 12), r * v * sin((tau * i) / 12), o);
        for (let i = 1; i < 11; i++) tri(P(0), P(i), P(i + 1), c);
      }
      for (const [a, b] of [
        [0.66, 0.44],
        [-0.38, 0.54],
      ])
        tri(
          pts(j, -r * 0.1, -r * 0.06, 0.155),
          pts(j, r * 0.06, r * 0.11, 0.155),
          pts(j, r * a, r * b, 0.155),
          cream,
        );
    }
  }
  function roofed(x, z, y, w, d, h, p, c = roof, top = 6, levels = 2) {
    box(x, z, y, w, d, h, p);
    box(x, z, y + h - 0.45, w + 0.7, d + 0.7, 0.64, white);
    if (top > 0)
      box(
        x,
        z,
        y + h + 0.19,
        w + 1.15,
        d + 1.15,
        top,
        c,
        w > d ? 0.78 : 0,
        w > d ? 0 : 0.78,
      );
    windows(x, z, y + 0.8, w, d, h - 1, Math.max(2, Math.round(w / 4)), levels);
  }
  function belfry(
    x,
    z,
    y,
    w,
    h,
    top,
    p = cream,
    c = slate,
    peers = 0,
    clocked = true,
  ) {
    box(x, z, y, w, w, h, p);
    for (const t of [0.09, 0.51, 0.73, 0.975])
      box(
        x,
        z,
        y + h * t,
        w * 1.1,
        w * 1.1,
        w * 0.068,
        t === 0.09 ? stone : cream,
      );
    windows(x, z, y + h * 0.75, w, w, h * 0.205, 2, 1, dark, true);
    windows(x, z, y + h * 0.15, w, w, h * 0.34, 1, 2, glass, true);
    if (clocked) clock(x, z, y + h * 0.62, w, min(w * 0.27, h * 0.08));
    box(x, z, y + h, w * 1.14, w * 1.14, top * 0.22, c, 0.57);
    round(x, z, y + h + top * 0.22, w * 0.38, top * 0.78, c, 0, 8);
    finial(x, z, y + h + top, 1, true);
    if (peers)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          let tx = x + a * w * 0.43,
            tz = z + b * w * 0.43;
          box(tx, tz, y + h - 1, w * 0.17, w * 0.17, top * 0.13 + 1, stone);
          round(tx, tz, y + h + top * 0.13, w * 0.14, top * 0.24, c, 0, 6);
          finial(tx, tz, y + h + top * 0.37, 0.51);
          if (peers === 2) {
            tx = x + a * w * 0.205;
            tz = z + b * w * 0.205;
            round(tx, tz, y + h + top * 0.34, w * 0.113, top * 0.24, c, 0, 6);
            finial(tx, tz, y + h + top * 0.58, 0.5);
          }
        }
  }
  function gate(x, z, y, w, d, h, c) {
    const gap = w * 0.45,
      leg = (w - gap) * 0.5;
    for (const s of [-1, 1]) box(x + s * (w - leg) * 0.5, z, y, leg, d, h, c);
    box(x, z, y + h * 0.69, gap, d, 0.31 * h, c);
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 10,
        b = (Math.PI * (i + 1)) / 10;
      function pt(t, s, outer) {
        return [
          x + cos(t) * gap * 0.5,
          z + (s * d) / 2,
          y + h * (outer ? 0.694 : 0.39 + 0.3 * sin(t)),
        ];
      }
      for (const s of [-1, 1])
        quad(
          pt(a, s, false),
          pt(b, s, false),
          pt(b, s, true),
          pt(a, s, true),
          c,
        );
      quad(
        pt(a, -1, false),
        pt(b, -1, false),
        pt(b, 1, false),
        pt(a, 1, false),
        stone,
      );
    }
  }
  function turret(x, z, y, r, h, c = red, p = cream, alt = 1) {
    round(x, z, y, r, h, p);
    round(x, z, y + h * 0.82, r * 1.13, h * 0.14, stone, r * 1.13);
    round(x, z, y + h * 0.96, r * 1.18, h * 0.04, cream, r * 1.18);
    round(x, z, y + h, r * 1.29, r * alt * 2.35, c, 0);
    finial(x, z, y + h + r * alt * 2.35, 0.67);
  }
  function merlons(x, z, y, w, d, p) {
    box(x, z, y, w + 1, d + 1, 0.75, p);
    for (const s of [-1, 1])
      for (let i = 0; i < Math.floor(w / 2); i++)
        box(
          x - w / 2 + i * 2 + 0.5,
          z + s * d * 0.5,
          y + 0.7,
          1.18,
          1,
          1.35,
          p,
        );
    for (const s of [-1, 1])
      for (let i = 1; i < Math.floor(d / 2); i++)
        box(
          x + (s * w) / 2,
          z - d / 2 + i * 2 + 0.5,
          y + 0.7,
          1,
          1.18,
          1.35,
          p,
        );
  }
  function crag(x, z, y, r, h, ratio = 0.83, rock = 0xc38d66, n = 9) {
    let A;
    const a = Array.from({ length: n }, (_, i) => [
      (tau * i) / n,
      0.82 + rand() * 0.28,
    ]);
    const lean = (rand() - 0.5) * 0.49;
    for (const [v, f] of [
      [0, 1.16],
      [0.27, 1],
      [0.49, 0.89],
      [0.58, 0.85],
      [0.67, 0.9],
      [0.85, 0.88],
      [0.94, 0.8],
      [1, 0.51],
    ]) {
      const B = a.map(([t, b]) => [
        x + r * (b * f * cos(t) + lean * v),
        z + r * ratio * (b * f * sin(t) + 0.1 * sin(6 * v)),
        y + h * (v + (v > 0 ? 0.047 * (rand() - 0.5) : 0)),
      ]);
      if (A)
        rings(A, B, v === 1 ? 0xe2bf91 : v === 0.58 ? 0x997064 : rock, v === 1);
      A = B;
    }
  }
  function nave(x, z, w, d, h, c, p = cream) {
    box(x, z, 0, w, d, h, p);
    box(x, z, h - 0.3, w + 1, d + 1, 0.68, white);
    box(x, z, h + 0.38, w + 1.6, d + 1.6, d * 0.59, c, 0.91, 0);
    windows(x, z, h * 0.23, w, d, h * 0.74, Math.round(w / 6), 1, glass, true);
    for (const s of [-1, 1]) {
      box(x, z + s * d * 0.57, 0, w * 0.91, d * 0.19, h * 0.43, p);
      box(
        x,
        z + s * d * 0.57,
        h * 0.43,
        w * 0.94,
        d * 0.245,
        d * 0.16,
        c,
        1,
        0,
      );
      for (let i = -3; i <= 3; i++) {
        const px = x + (w * i) / 8;
        box(px, z + s * d * 0.68, 0, 1.1, d * 0.12, h * 0.61, stone, 0.68);
        box(px, z + s * d * 0.68, h * 0.61, 1.5, 2.5, 3, c, 0);
      }
    }
    round(x + w * 0.45, z, 0, d * 0.47, h * 0.94, p, d * 0.47, 8);
    round(x + w * 0.45, z, h * 0.94, d * 0.51, d * 0.56, c, 0.9, 8);
  }
  function manor(x, z, y, w, d, h, c = red) {
    roofed(
      x,
      z,
      y,
      w,
      d,
      h,
      cream,
      c,
      d * 0.38,
      Math.max(2, Math.round(h / 4.5)),
    );
    if (detail)
      for (let i = -2; i <= 2; i++)
        box(x + i * w * 0.155, z + d * 0.33, y + h + 1, 1.6, 1.4, 2.6, stone);
  }
  switch (kind) {
    case "tyn":
      nave(3, 0, 45, 21, 30, slate, 0xe6c6a0);
      belfry(-18, -10, 0, 9.3, 46, 32, stone, slate, 2, false);
      belfry(-18, 10, 0, 10.5, 46, 32, stone, slate, 2, false);
      for (let i = -3; i <= 3; i++)
        box(-19, i * 1.63, 29, 2.4, 1.3, 18 - abs(i) * 3, cream);
      break;
    case "petrov":
      nave(-4, 0, 55, 18, 26, lead, 0xe9cd9f);
      for (const s of [-1, 1])
        belfry(12, 11 * s, 0, 9, 47, 35, 0xe9cd9f, slate, 1, false);
      round(-6, 0, 35, 1.6, 13, slate, 0);
      finial(-6, 0, 48, 1);
      break;
    case "plzen":
      nave(0, 0, 54, 23, 26, 0x854d50, 0xeacbb0);
      belfry(-22, -7, 0, 11.7, 62, 38, stone, copper, 1);
      box(-22, 8, 0, 10, 10, 25, stone);
      box(-22, 8, 25, 11, 11, 8, slate, 0.1);
      break;
    case "ol":
      nave(0, 0, 70, 21, 27, lead, 0xe7d2be);
      for (const s of [-1, 1])
        belfry(-30, 9 * s, 0, 9, 36, 28, cream, lead, 1, false);
      belfry(12, 13, 0, 12, 56, 43, stone, lead, 1);
      break;
    case "cerna":
    case "bila": {
      const black = kind === "cerna",
        p = black ? 0x846968 : 0xfff0d1,
        H = black ? 50 : 48;
      const w = black ? 11.6 : 10.4;
      box(0, 0, 0, w, w, H, p);
      for (let i = 1; i < 7; i++)
        box(0, 0, (i * H) / 7, w + 0.47, w + 0.47, 0.53, black ? stone : cream);
      windows(0, 0, 3, w, w, 25, 1, 4, glass, true);
      windows(0, 0, H - 11, w, w, 9, 2, 1, dark, true);
      clock(0, 0, H - 16, w, 2.62);
      box(0, 0, H - 1, w + 2.7, w + 2.7, 0.85, trim);
      for (const x of [-1, 1])
        for (let i = -3; i <= 3; i++) {
          box(x * (w / 2 + 0.92), i * 1.9, H - 0.24, 0.28, 0.29, 2.7, white);
          box(i * 1.9, x * (w / 2 + 0.92), H - 0.24, 0.29, 0.28, 2.7, white);
        }
      box(0, 0, H + 2.25, w + 2.5, w + 2.5, 3.8, copper, 0.57);
      round(0, 0, H + 6, 3, 4.5, trim, 3, 8);
      onion(0, 0, H + 10.5, 4.7, black ? 8.7 : 10.45, copper);
      break;
    }
    case "zelena":
      gate(0, 0, 0, 10.4, 9, 8, stone);
      belfry(0, 0, 8, 10.4, 25, 24, 0xf3d4b8, copper, 2);
      gate(0, 10, 0, 14, 9, 8, cream);
      roofed(0, 10, 8, 14, 9, 6.3, cream, red, 4.3, 1);
      break;
    case "jih":
      gate(0, 0, 0, 11, 10, 7.6, 0xf0cd91);
      roofed(0, 0, 7.6, 11, 10, 12.5, 0xf0cd91, red, 1.1, 3);
      for (const s of [-1, 1])
        for (let i = -3; i <= 3; i++) {
          box(i * 1.58, s * 4.85, 20, 1.53, 0.61, 2.7 - abs(i) * 0.45, cream);
          round(i * 1.58, s * 4.85, 22.7 - abs(i) * 0.45, 0.64, 1.1, red, 0, 5);
        }
      for (const s of [-1, 1]) {
        box(s * 11, 0, 0, 11, 2, 6, stone);
        box(s * 11, 0, 6, 11.3, 3, 1.5, red, 1, 0);
      }
      break;
    case "kv":
      roofed(0, 0, 0, 21, 21, 11, white, copper, 3);
      box(0, 0, 10, 14, 14, 5, white);
      for (const x of [-1, 1])
        for (const z of [-1, 1]) {
          round(8 * x, 8 * z, 10, 3.6, 7, white, 3.6, 8);
          round(8 * x, 8 * z, 16, 3.96, 1, 0x77bcd9);
          onion(8 * x, 8 * z, 17, 3.4, 6.5, gold);
        }
      round(0, 0, 15, 5.25, 8, white);
      round(0, 0, 22.3, 5.7, 0.8, 0x71b0d7);
      onion(0, 0, 23, 6.1, 11, gold);
      gate(-15, 0, 0, 8, 6, 7, white);
      belfry(-15, 0, 7, 7.9, 12, 9, white, copper, 0, false);
      break;
    case "jested":
      lathe(
        0,
        0,
        0,
        16.5,
        98,
        white,
        [
          [0, 0.99],
          [0.043, 1, stone],
          [0.069, 0.985, dark],
          [0.079, 0.98, cream],
          [0.114, 0.919, glass],
          [0.127, 0.908, white],
          [0.168, 0.841, glass],
          [0.18, 0.83, white],
          [0.235, 0.705, 0xe1e5ef],
          [0.295, 0.577],
          [0.36, 0.45],
          [0.43, 0.345],
          [0.525, 0.233],
          [0.65, 0.141],
          [0.76, 0.1, lead],
          [0.88, 0.063],
          [1, 0.013],
        ],
        detail ? 32 : 12,
      );
      if (detail)
        for (let i = 0; i < 32; i++) {
          const a = (tau * i) / 32;
          for (const [h, r, t] of [
            [6.7, 16.2, 4.3],
            [12.1, 15, 5],
          ])
            box(cos(a) * r, sin(a) * r, h, 0.28, 0.26, t, white);
        }
      box(-20, 0, 3.6, 11, 4, 1, stone);
      break;
    case "ova":
      roofed(0, 0, 0, 80, 14, 18, cream, copper, 2.2, 4);
      for (const s of [-1, 1])
        roofed(s * 34, -12, 0, 13, 35, 21, cream, copper, 1.4, 5);
      box(0, 0, 18, 11, 11, 48, 0x4ca196);
      windows(0, 0, 20, 11, 11, 34, 4, 1, glass);
      clock(0, 0, 59, 11, 3.26);
      box(0, 0, 66, 15, 15, 1, cream);
      box(0, 0, 67, 10, 10, 6, glass);
      box(0, 0, 73, 14, 14, 1.3, copper);
      box(0, 0, 74.3, 9, 9, 4, copper, 0.3);
      round(0, 0, 78, 0.32, 8, gold, 0.12, 6);
      break;
    case "bata":
      box(0, 0, 0, 78, 20, 69, 0xb54937);
      windows(0, 0, 1, 78, 20, 67, 24, 15, 0x537a8b);
      for (let i = 1; i <= 16; i++)
        box(0, 0, 4.28 * i, 78.6, 20.6, 0.47, cream);
      for (let i = -6; i <= 6; i++)
        for (const s of [-1, 1])
          box(i * 6.4, s * 10.15, 0, 0.62, 0.5, 69, cream);
      box(0, 0, 69, 79, 21, 0.9, white);
      box(-19, 0, 69.8, 29, 14, 7.6, 0xb54937);
      windows(-19, 0, 70, 29, 14, 6, 8, 1);
      box(21, 0, 70, 18, 16, 5.2, cream);
      break;
    case "barb":
      box(0, 0, 0, 60, 25, 24, cream);
      windows(0, 0, 9, 60, 25, 14, 11, 1, glass, true);
      for (const s of [-1, 1]) {
        box(0, 15 * s, 0, 60, 6, 11, stone);
        box(0, 15 * s, 11, 61, 7, 5, copper, 1, 0);
        for (let i = -5; i <= 5; i++) {
          const x = i * 5.45;
          box(x, 19 * s, 0, 1.4, 2, 19, cream, 0.72);
          round(x, 19 * s, 19, 0.98, 6, stone, 0, 5);
          const rib = (u, j) => [x, (19 - u * 6.7) * s, 16 + 6 * u + j];
          quad(rib(0, 0), rib(1, 0), rib(1, 1.45), rib(0, 1.45), cream);
        }
      }
      for (const i of [-1, 0, 1]) {
        let u = 24;
        for (const [a, b, h] of [
          [1, 0.7, 3],
          [0.7, 0.42, 4],
          [0.42, 0.19, 4],
          [0.19, 0.065, 5],
          [0.065, 0, 6],
        ]) {
          box(i * 20, 0, u, 20.6 * a, 26 * a, h, 0x458983, b / a);
          u += h;
        }
        finial(i * 20, 0, u, 0.87, true);
      }
      break;
    case "krum":
      manor(-15, -6, 0, 27, 12, 13);
      round(0, 0, 0, 6.3, 22, 0xe0a47d);
      for (let i = 0; i < 4; i++) {
        round(0, 0, 6 + i * 5, 6.5, 0.57, cream);
        if (i === 3) round(0, 0, 21.6, 6.65, 7, 0xebca8d);
      }
      round(0, 0, 28.6, 7.45, 1.2, stone);
      round(0, 0, 29.8, 5.9, 6.3, 0xeab785);
      for (let i = 0; i < 16; i++)
        box(
          cos((i * tau) / 16) * 6.8,
          sin((i * tau) / 16) * 6.8,
          29,
          0.48,
          0.48,
          6.7,
          cream,
        );
      round(0, 0, 35.6, 7.8, 2.6, copper, 4.1);
      onion(0, 0, 38.2, 5.4, 8.6);
      round(0, 0, 46.6, 1.8, 3.1, trim);
      onion(0, 0, 49.5, 2.35, 3.7);
      break;
    case "karl":
      for (const [x, z, w, d, h] of [
        [-32, -7, 27, 19, 43],
        [-3, 0, 20, 16, 29],
        [26, 5, 39, 14, 18],
      ]) {
        const foot = x < -10 ? 12 : x < 10 ? 5 : 1;
        box(x, z, -0.6, w + 4, d + 4, foot + 0.6, 0x92745f, 0.92);
        manor(x, z, foot, w, d, h, slate);
        for (const a of [-1, 1])
          for (const b of [-1, 1])
            turret(
              x + a * (w * 0.5 - 0.85),
              z + b * (d * 0.5 - 0.8),
              h + foot - 4,
              1.35,
              6.8,
              slate,
              cream,
              1.56,
            );
      }
      for (const [x, z, w, d] of [
        [-20, 14, 36, 3],
        [15, 21, 39, 3],
        [-40, 8, 3, 20],
        [-2, 17, 3, 12],
        [39, 17, 3, 12],
      ]) {
        box(x, z, 0, w, d, 8, stone);
        merlons(x, z, 8, w, d, cream);
      }
      manor(-30, 9, 0, 22, 10, 12, slate);
      turret(37, 20, 0, 4.2, 12.5, slate);
      turret(-40, 14, 0, 4.9, 14, slate);
      gate(9, 22, 0, 8, 4, 8, stone);
      break;
    case "strekov":
    case "trosky": {
      const a = kind === "trosky";
      for (const [x, z, r, h] of a
        ? [
            [-35, 3, 16, 33],
            [37, -3, 13, 49],
          ]
        : [
            [-14, 0, 23, 11],
            [15, 0, 16, 8],
          ]) {
        crag(x, z, 0, r, h, 0.8, 0x776877, 11);
        if (a)
          for (const d of [-1, 1])
            crag(
              x + d * 10,
              z + 4,
              -0.08,
              r * 0.55,
              h * (0.45 + rand() * 0.28),
              0.92,
              0x7d6a64,
              7,
            );
        if (a && x > 0) {
          box(x, z, h * 0.93, 9, 10, 12, stone);
          box(x - 2, z, h * 0.93 + 12, 5, 9, 5, stone);
          windows(x, z, h, 9, 10, 10, 2, 2);
        } else {
          round(x, z, h * 0.91, 7, 13, stone, 6.7, 11);
          round(x, z, h * 0.91 + 13, 5.7, 0.3, dark);
          round(x, z, h * 0.91 + 13.3, 4.7, 3.8, stone, 4.4, 7);
        }
      }
      for (let j = -4; j <= 4; j++) {
        const H = (a ? 8 : 7) + 2.4 * (abs(j) + 1);
        box(j * 6, 1, 0, 6.4, 3, H, stone);
        box(j * 6, 2, H, 3, 1.8, 2, stone);
      }
      if (!a) {
        manor(0, 9, 0, 33, 12, 12, red);
        box(23, 9, 0, 6, 9, 18, stone);
        windows(23, 9, 8, 6, 9, 9, 2, 1);
      }
      break;
    }
    case "hlub":
      for (const [x, z, w, d, h] of [
        [0, 0, 68, 16, 20],
        [-28, -11, 13, 32, 20],
        [28, -11, 13, 32, 20],
        [0, -23, 54, 10, 17],
      ]) {
        roofed(x, z, 0, w, d, h, white, slate, 0, 3);
        merlons(x, z, h, w, d, white);
      }
      for (const s of [-1, 1])
        for (const t of [-1, 1]) {
          const x = 32 * s,
            z = t > 0 ? 8 : -25;
          round(x, z, 0, 4.7, 24, white);
          round(x, z, 24, 5.2, 1.45, cream);
          for (let i = 0; i < 12; i++)
            box(
              x + cos((tau * i) / 12) * 4.6,
              z + sin((tau * i) / 12) * 4.6,
              25,
              0.9,
              0.9,
              1.8,
              white,
            );
        }
      box(-12, 2, 18, 12, 12, 30, white);
      windows(-12, 2, 21, 12, 12, 25, 3, 3, glass, true);
      merlons(-12, 2, 48, 12, 12, white);
      clock(-12, 2, 40, 12, 3);
      for (const s of [-1, 1])
        for (const t of [-1, 1])
          round(-12 + s * 5.8, 2 + t * 5.8, 42, 1.4, 10, white);
      break;
    case "bouz":
      manor(-11, 0, 0, 36, 16, 19);
      manor(20, 0, 0, 14, 35, 17);
      manor(4, -17, 0, 35, 14, 20);
      turret(7, -8, 3, 7, 41, red, cream, 1.04);
      turret(25, 13, 0, 5, 17, red);
      turret(-27, 5, 0, 5.4, 23, red);
      for (const i of [-1, 1]) turret(-9 + i * 9, 8, 11, 2, 9, roof);
      gate(8, 15, 0, 10, 5, 9, cream);
      break;
    case "loket":
      manor(0, 10, 0, 48, 12, 15);
      manor(19, 0, 0, 12, 30, 15);
      manor(0, -12, 0, 40, 13, 15);
      manor(-20, 0, 0, 12, 22, 13);
      turret(-22, -7, 0, 5.6, 14);
      box(6, 7, 0, 10, 10, 26, stone);
      box(6, 7, 26, 11, 11, 7, red, 0);
      windows(6, 7, 16, 10, 10, 9, 2, 2);
      break;
    case "brana":
      crag(-22, 0, -1.7, 10, 22, 0.86, 0xc28361);
      crag(22, 0, -1, 10.5, 23, 0.85, 0xbd845d);
      for (let i = 0; i < 24; i++) {
        const pt = (j, side, k) => {
          const a = (Math.PI * j) / 24;
          return [
            (k ? 19 : 13.25) * cos(a),
            side * (k ? 4.45 : 3.85),
            k ? 15.6 + 3.1 * sin(a) + 0.21 * cos(a * 7) : 1.2 + 14.8 * sin(a),
          ];
        };
        for (const s of [-1, 1])
          quad(
            pt(i, s, 0),
            pt(i + 1, s, 0),
            pt(i + 1, s, 1),
            pt(i, s, 1),
            i % 4 ? 0xd4a172 : 0xc3916c,
          );
        for (const k of [0, 1])
          quad(
            pt(i, -1, k),
            pt(i + 1, -1, k),
            pt(i + 1, 1, k),
            pt(i, 1, k),
            k ? 0xdca67a : 0x9b6552,
          );
      }
      break;
    case "adr":
      crag(-11, 2, 0, 8.9, 42, 0.95);
      crag(-10, 1, 39, 6.6, 14, 1);
      crag(9, -3, 0, 9.3, 47, 0.88);
      crag(9, -3, 42, 7.3, 17, 0.92);
      crag(18, -7, 0, 7, 32, 0.88);
      crag(-22, 3, 0, 6, 22);
      break;
    case "prach":
      for (const s of [-1, 1])
        for (let i = -2; i <= 2; i++)
          crag(
            s * (9 + rand() * 9),
            i * 12,
            0,
            6.8 + rand() * 3,
            22 + rand() * 35,
            1,
            0xbf926c,
            8,
          );
      break;
    case "panska":
      for (let i = -12; i <= 12; i++)
        for (let j = -5; j <= 5; j++) {
          const x = i * 0.99 + (j & 1 ? 0.495 : 0),
            z = j * 0.865,
            d = Math.hypot(x * 0.8, z * 1.49);
          if (d > 9 + rand()) continue;
          const h = max(0.65, 12.2 - d * 1.2 + rand() * 1.7);
          round(
            x,
            z,
            0,
            0.544,
            h,
            [0x5f5973, 0x6a6779, 0x847b89, 0x79778b][Math.floor(rand() * 4)],
            0.55,
            6,
          );
          round(x, z, h, 0.55, 0.13, 0xb0a7ac, 0.5, 6);
        }
      break;
    case "snez":
      for (const [x, z, r, y] of [
        [-6, 1, 10, 2],
        [-1, -5, 9, 6],
        [4, 2, 7, 11],
      ]) {
        round(x, z, 0, r * 0.5, y, stone);
        lathe(x, z, y, r, 5, lead, [
          [0, 0.54],
          [0.28, 1],
          [0.5, 0.9, glass],
          [0.65, 0.97, white],
          [1, 0.44],
        ]);
      }
      round(4, 2, 16, 0.21, 5, trim);
      round(20, 2, 0, 4.6, 6, stone);
      round(20, 2, 6, 4.9, 4, slate, 0.3);
      finial(20, 2, 10, 1, true);
      box(-21, -5, 0, 9, 6, 6, trim);
      windows(-21, -5, 2, 9, 6, 4, 3, 1, cream);
      break;
    case "post":
      round(0, 0, 0, 0.09, 3.4, trim, 0.09, 6);
      box(0, 0, 3.35, 0.55, 0.45, 0.21, red, 0, 1);
      for (const [s, h, col] of [
        [1, 2.85, cream],
        [-1, 2.48, cream],
        [1, 2.1, gold],
      ]) {
        box(s * 0.53, 0, h, 1.09, 0.17, 0.3, col);
        for (const j of [-1, 1])
          tri(
            [1.06 * s, j * 0.085, h],
            [1.06 * s, j * 0.085, h + 0.3],
            [1.31 * s, j * 0.085, h + 0.15],
            col,
          );
        box(0.89 * s, 0, h + 0.075, 0.16, 0.19, 0.15, s === 1 ? red : glass);
      }
      break;
    case "cliff":
      crag(0, 0, -2, 4, 14, 0.6, 0xb08c79, 7);
      break;
    case "rock":
      crag(0, 0, -0.8, 3.5, 10, 0.88, 0xb08c79, 7);
      break;
    case "watch":
      turret(0, 0, 0, 3.3, 14, copper, stone);
      break;
    case "dome":
      onion(0, 0, 0, 3.2, 6.9, copper);
      break;
    case "chapel":
      belfry(0, 0, 0, 3.6, 6, 5, cream, red, 0, false);
      break;
    case "church":
      belfry(0, 0, 0, 6.6, 12, 14, stone, copper, 0, true);
      break;
    case "obelisk":
      box(0, 0, 0, 2.9, 2.9, 1.2, stone);
      box(0, 0, 1.2, 1.3, 1.3, 6.6, cream, 0.6);
      box(0, 0, 7.8, 0.78, 0.78, 0.93, cream, 0);
      break;
    default:
      throw Error("Unknown landmark " + kind);
  }
  return faces;
}

// Optional scene tools for the QuestLayer map. Provide the application's
// own THREE and MapLibre bindings. Never create a second map or player.
function declutter(input, width, height, blocked = [], limit = 5) {
  const placed = [],
    free = (b, c) =>
      b.x + b.w + 6 < c.x ||
      c.x + c.w + 6 < b.x ||
      b.y + b.h + 6 < c.y ||
      c.y + c.h + 6 < b.y;
  const used = blocked.slice();
  for (const a of input.slice().sort((x, y) => x.rank - y.rank)) {
    if (placed.length >= limit) break;
    const { u, v, w, h } = a;
    if (u < 0 || u > width || v < 0 || v > height || w > width - 12) continue;
    const offsets = a.post
      ? [
          [0, 18],
          [-w * 0.57, 6],
          [w * 0.57, 6],
          [0, -h - 24],
        ]
      : [
          [0, -h - 15],
          [-w * 0.58, -h - 6],
          [w * 0.58, -h - 6],
          [0, 16],
          [0, -h - 42],
          [0, 42],
          [-w * 0.59, 19],
          [w * 0.59, 19],
        ];
    for (const [dx, dy] of offsets) {
      const b = {
        x: Math.max(6, Math.min(width - w - 6, Math.round(u + dx - w / 2))),
        y: Math.round(v + dy),
        w,
        h,
      };
      if (b.y < 4 || b.y + h > height - 4 || !used.every((p) => free(p, b)))
        continue;
      placed.push({ ...a, ...b });
      used.push(b);
      break;
    }
  }
  return placed;
}
// Frame only a user's deliberate choice. Do not assign player position,
// request GPS or interfere with map follow and heading while walking.
function setView(map, view, instant = false) {
  const pitch = { plan: 20, city: 44, hills: 58 }[view];
  if (pitch === undefined) throw Error("Unknown view");
  const target = { pitch: Math.min(map.getMaxPitch(), pitch) };
  if (
    instant ||
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  )
    map.jumpTo(target);
  else map.easeTo({ ...target, duration: 430 });
}
// Local XYZ elevation source shared with the web client.
function terrainSession(map, tiles, credit) {
  if (
    map.getTerrain() ||
    !tiles?.length ||
    !credit ||
    map.getProjection().type !== "mercator"
  )
    return () => {};
  const id = "ql-relief-08";
  const shade = id + "-shade";
  if (map.getSource(id) || map.getSource(shade) || map.getLayer?.(shade))
    return () => {};
  const off = () => {
    if (map.getLayer?.(shade)) map.removeLayer(shade);
    if (
      map.getSource(shade) &&
      map.getTerrain()?.source !== shade &&
      map.getStyle
    )
      map.removeSource(shade);
    if (map.getTerrain()?.source === id) map.setTerrain(null);
    if (map.getSource(id) && map.getTerrain()?.source !== id)
      map.removeSource(id);
  };
  try {
    const dem = {
      type: "raster-dem",
      encoding: "terrarium",
      tileSize: 256,
      tiles,
      minzoom: 8,
      maxzoom: 11,
      bounds: [12, 48.45, 19, 51.15],
      attribution: credit,
    };
    map.addSource(id, dem);
    map.setTerrain({ source: id, exaggeration: 1.1 });
    // MapLibre requires separate DEM source caches for terrain and hillshade.
    // Both use the same local URLs. Put shading below roads, text and quests.
    const before = map
      .getStyle?.()
      .layers?.find(
        (l) =>
          l.type === "line" ||
          l.type === "symbol" ||
          l.type === "fill-extrusion" ||
          l.type === "custom",
      );
    if (before) {
      map.addSource(shade, { ...dem });
      map.addLayer(
        {
          id: shade,
          source: shade,
          type: "hillshade",
          paint: {
            "hillshade-exaggeration": 0.33,
            "hillshade-shadow-color": "#433462",
            "hillshade-highlight-color": "#ffefb4",
            "hillshade-accent-color": "#66506e",
          },
        },
        before.id,
      );
    }
  } catch (e) {
    off();
    throw e;
  }
  return off;
}
// When terrain is active, pass this sampling grid with a scene job so
// the worker never accesses MapLibre or the DOM. Heights are in the same
// Mercator reference plane as the existing meshes.
function sampleGrid(map, geographic, focus) {
  if (!map.getTerrain()) return;
  const [x, z] = focus,
    step = 40,
    side = 31,
    values = new Float32Array(side * side);
  const localDEM = map.getTerrain()?.source === "ql-relief-08";
  const pending = [];
  const left = x - 600,
    top = z - 600;
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const p = geographic([left + i * step, top + j * step]);
      const h = map.queryTerrainElevation(p);
      if (h == null || !Number.isFinite(h) || (localDEM && h === 0)) {
        if (!localDEM) return;
        values[j * side + i] = NaN;
        continue;
      }
      pending.push(j * side + i);
      values[j * side + i] =
        (h * Math.cos((49.747447 * Math.PI) / 180)) /
        Math.cos((p[1] * Math.PI) / 180);
    }
  // Outside the currently drawn DEM tiles MapLibre can still return 0.
  // No point in the Czech DEM is at sea level. Extend the nearest valid
  // sample while loading, then invalidate on the next terrain idle event.
  if (!pending.length) return;
  if (pending.length < values.length)
    for (let k = 0; k < pending.length; k++) {
      const i = pending[k];
      for (const j of [
        i - side,
        i + side,
        ...(i % side ? [i - 1] : []),
        ...(i % side < side - 1 ? [i + 1] : []),
      ]) {
        if (Number.isNaN(values[j])) {
          values[j] = values[i];
          pending.push(j);
        }
      }
    }
  return { left, top, step, side, values };
}
function ground(grid, x, z) {
  if (!grid) return 0;
  const { step, side, left, top, values: v } = grid;
  const clamp = (n) => Math.min(side - 1.00001, Math.max(0, n));
  const u = clamp((x - left) / step),
    s = clamp((z - top) / step);
  const i = Math.floor(u),
    j = Math.floor(s),
    k = i + j * side;
  const a = u - i,
    b = s - j;
  return (
    (v[k] * (1 - a) + v[k + 1] * a) * (1 - b) +
    (v[k + side] * (1 - a) + v[k + side + 1] * a) * b
  );
}
// Render relative to a local anchor as in model.ts. No scene furniture,
// artificial trees or pedestal from the model viewer is stored here.
function emitMonument(
  triangle,
  key,
  x,
  z,
  base,
  heading = 0,
  scale = 1,
  detail = true,
  shade = 1,
) {
  const sn = Math.sin(heading),
    cs = Math.cos(heading);
  const point = ([a, b, h]) => [
    x + scale * (a * cs - b * sn),
    z + scale * (a * sn + b * cs),
    base + scale * h,
  ];
  for (const [A, B, C, k] of sculpt(key, detail)) {
    const a = point(A),
      b = point(B),
      c = point(C);
    const p = b[0] - a[0],
      q = b[1] - a[1],
      r = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2];
    const nx = q * w - r * v,
      nz = r * u - p * w,
      ny = p * v - q * u,
      len = Math.hypot(nx, nz, ny);
    if (len < 0.000001) continue;
    const lambert = Math.max(
      -0.54,
      Math.min(1, (-0.5 * nx + 0.4 * nz + 0.8 * ny) / len),
    );
    triangle(a, b, c, k, shade * (0.75 + 0.32 * lambert));
  }
}
// Compress a mapped cliff or rampart to short segments without placing
// fabricated pinnacles at a random coordinate. The polyline itself controls
// the contour. Use measured height when the OSM record has a height tag.
function emitRim(triangle, feature, elev, focus, radius = 370) {
  if (!["cliff", "citywalls"].includes(feature.k) || !feature.g) return;
  const path = feature.g,
    stone = feature.k === "cliff",
    h = Math.max(1.2, Math.min(90, feature.h || (stone ? 7 : 4)));
  for (let i = 2; i < path.length; i += 2) {
    const a = path[i - 2] / 10,
      b = path[i - 1] / 10,
      c = path[i] / 10,
      d = path[i + 1] / 10;
    const length = Math.hypot(c - a, d - b);
    if (
      length < 0.1 ||
      length > 1000 ||
      Math.hypot((a + c) / 2 - focus[0], (b + d) / 2 - focus[1]) >
        radius + length / 2
    )
      continue;
    const n = Math.ceil(length / 9),
      s = stone ? Math.min(h * 0.18, 3) : 0.45;
    const P = (u, t) => {
      const x = a + (c - a) * u,
        z = b + (d - b) * u,
        slope = s * t;
      return [
        x + ((d - b) / length) * slope,
        z - ((c - a) / length) * slope,
        elev(x, z) - 0.35 + t * h,
      ];
    };
    for (let j = 0; j < n; j++) {
      const u = j / n,
        v = (j + 1) / n;
      for (const [lo, hi, color] of stone
        ? [
            [0, 0.46, 0x92705d],
            [0.46, 0.53, 0xab8063],
            [0.53, 0.92, 0xcc9468],
            [0.92, 1, 0xe2b285],
          ]
        : [
            [0, 0.87, 0xbaa392],
            [0.87, 1, 0xd4c0a3],
          ]) {
        const x = P(u, lo),
          y = P(v, lo),
          z = P(v, hi),
          w = P(u, hi);
        triangle(x, y, z, color, 0.82);
        triangle(z, w, x, color, 0.86);
      }
    }
  }
}
// The scenic-extract.mjs records are in survey decimetres and are read
// from the local cache only. This same index can be serialized in Node.
function groupScenery(rows, size = 4000) {
  const groups = new Map(),
    seen = new Set();
  for (const item of rows) {
    if (
      !Number.isFinite(item.x) ||
      !Number.isFinite(item.z) ||
      seen.has(item.id)
    )
      continue;
    seen.add(item.id);
    const id =
      Math.floor(item.x / 10 / size) + "_" + Math.floor(item.z / 10 / size);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  return groups;
}
function nearScenery(groups, focus, radius = 500, size = 4000) {
  const rows = [],
    [x, z] = focus;
  for (
    let i = Math.floor((x - radius) / size);
    i <= Math.floor((x + radius) / size);
    i++
  )
    for (
      let j = Math.floor((z - radius) / size);
      j <= Math.floor((z + radius) / size);
      j++
    ) {
      for (const f of groups.get(i + "_" + j) || []) {
        const d = Math.hypot(f.x / 10 - x, f.z / 10 - z);
        if (d <= radius) rows.push({ ...f, d });
      }
    }
  return rows.sort((a, b) => a.d - b.d);
}
function renderFeatures(triangle, records, grid, focus, detail = true) {
  const elev = (x, z) => ground(grid, x, z);
  const positions = [];
  for (const f of records) {
    if (f.k === "cliff" || f.k === "citywalls") {
      emitRim(triangle, f, elev, focus);
      continue;
    }
    const x = f.x / 10,
      z = f.z / 10;
    let key = {
      guide: "post",
      rock: "rock",
      stone: "rock",
      monument: "obelisk",
    }[f.k];
    if (!key || (!detail && key === "post") || positions.length >= 96) continue;
    if (
      positions.some(
        (p) =>
          p.k === key &&
          Math.hypot(p.x - x, p.z - z) < (key === "post" ? 3 : 1.5),
      )
    )
      continue;
    const scale =
      key === "rock"
        ? Math.min(3, Math.max(0.15, (f.h || (f.dx || 15) / 10) / 9))
        : 1;
    emitMonument(triangle, key, x, z, elev(x, z), 0, scale, detail);
    positions.push({ x, z, k: key });
  }
  return positions;
}
export {
  sites,
  sculpt,
  declutter,
  setView,
  terrainSession,
  sampleGrid,
  ground,
  emitMonument,
  emitRim,
  groupScenery,
  nearScenery,
  renderFeatures,
};
