// Забирає розклад зі сторінки школи й віддає його сайту в простому форматі
const URL_SCHOOL = "https://client.rozklad.org/files/rozklad/rr/r_2122.html";

exports.handler = async () => {
  try {
    const r = await fetch(URL_SCHOOL);
    const html = await r.text();
    const m = html.match(/var\s+data\s*=\s*(\{[\s\S]*?\})\s*;\s*(?:\r?\n|<\/script>)/);
    if (!m) throw new Error("data not found");
    const d = JSON.parse(m[1]);

    // час уроків: "1 <small>.08:00-08:45</small>" -> {"1":"08:00-08:45"}
    const times = {};
    const src = d.unums_c || d.unums_t || {};
    Object.values(src).forEach((v) => {
      const s = String(v);
      const n = s.match(/^\s*(\d+)/);
      const t = s.match(/(\d{1,2})[:.](\d{2})\s*-\s*(\d{1,2})[:.](\d{2})/);
      if (n && t) times[n[1]] = t[1].padStart(2, "0") + ":" + t[2] + "-" + t[3].padStart(2, "0") + ":" + t[4];
    });

    const items = (list) => {
      const out = [];
      list.forEach((e) => {
        const subj = d.predms[e.p] || "?";
        const wk = e.pn === 1 ? "тиж. А" : e.pn === 2 ? "тиж. Б" : "";
        const ns = e.nums || [];
        const whole = ns.filter((n) => !n.g);
        const groups = ns.filter((n) => n.g);
        if (whole.length || !groups.length) {
          const rooms = whole.map((n) => d.auds[n.a]).filter(Boolean).join(" / ");
          out.push([subj, wk, rooms]);
        }
        groups.forEach((n) => {
          const label = [wk, "гр" + n.g].filter(Boolean).join(" · ");
          out.push([subj, label, d.auds[n.a] || ""]);
        });
      });
      return out;
    };

    const ids = (d.classes_sort && d.classes_sort.length ? d.classes_sort : Object.keys(d.classes)).map(String);
    const classes = ids.filter((id) => d.classes[id]).map((id) => {
      const c = d.classes[id];
      const days = [1, 2, 3, 4, 5].map((day) => {
        const slots = (c.roz && c.roz[day]) || {};
        return Object.keys(slots)
          .map(Number)
          .sort((a, b) => a - b)
          .filter((n) => Array.isArray(slots[n]) && slots[n].length)
          .map((n) => ({ n, e: items(slots[n]) }));
      });
      return { id, name: c.name, days };
    });

    const up = html.match(/оновлено\s+([\d.]+\s+[\d:]+)/);
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=300" },
      body: JSON.stringify({ updated: up ? up[1] : "", times, classes }),
    };
  } catch (e) {
    return { statusCode: 500, body: JSON.stringify({ error: String(e) }) };
  }
};
