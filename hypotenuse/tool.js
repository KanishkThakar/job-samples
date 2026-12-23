/* Catalog completeness checker (demo). Five invented product rows, three channel attribute lists (simplified
   placeholders, not the channels' full specs), and a simple rule for which gaps AI can fill: an attribute word
   found in the description, or an image alt that can be drafted from an image, versus a gap that needs a human. */
(function () {
  const $ = (id) => document.getElementById(id);
  const FIELDS = ["title", "brand", "colour", "size", "material", "description", "image_alt"];
  const CH = {
    "Google Shopping": ["title", "brand", "colour", "size", "description", "image_alt"],
    "Amazon": ["title", "brand", "colour", "size", "material", "description"],
    "Shopify": ["title", "description", "image_alt"]
  };
  const SAMPLE = [
    { title: "Ridgeline Trail Jacket", brand: "Northvale", colour: "", size: "M", material: "", description: "Waterproof shell in forest green with a recycled nylon outer.", image_alt: "" },
    { title: "Everyday Crew Tee", brand: "", colour: "White", size: "", material: "Cotton", description: "Soft cotton tee, regular fit.", image_alt: "White crew neck tee, front" },
    { title: "Harbor Canvas Tote", brand: "Saltmere", colour: "Navy", size: "One size", material: "", description: "Heavy canvas tote with leather handles.", image_alt: "" },
    { title: "Stride Running Sock 3-Pack", brand: "Pacefield", colour: "", size: "", material: "", description: "", image_alt: "" },
    { title: "Linen Lounge Pant", brand: "Calder & Co", colour: "Sand", size: "L", material: "Linen", description: "Relaxed linen pant in sand with an elastic waist.", image_alt: "Sand linen pant on model" }
  ];
  const COLOURS = ["black","white","navy","green","forest green","red","blue","grey","gray","sand","beige","brown","pink","yellow"];
  const MATS = ["cotton","linen","nylon","recycled nylon","polyester","wool","canvas","leather","denim","silk"];
  const SIZES = ["xs","s","m","l","xl","one size"];
  let rows = JSON.parse(JSON.stringify(SAMPLE));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function fillable(r, f) {
    const d = (r.description || "").toLowerCase();
    if (f === "colour") { const c = COLOURS.find((x) => d.includes(x)); return c ? "AI can fill from the description (" + c + ")" : null; }
    if (f === "material") { const m = MATS.filter((x) => d.includes(x)).sort((a, b) => b.length - a.length)[0]; return m ? "AI can fill from the description (" + m + ")" : null; }
    if (f === "image_alt") return "AI can draft from the image (a person checks it)";
    if (f === "description" && r.title) return "AI can draft from title and attributes (a person checks it)";
    return null;
  }
  function render() {
    const ch = $("cc-ch").value, req = CH[ch]; let have = 0, need = 0, ai = 0, hum = 0;
    let h = '<table class="cc-t"><thead><tr><th>#</th>' + FIELDS.map((f) => "<th>" + f.replace("_", " ") + (req.includes(f) ? " *" : "") + "</th>").join("") + "<th>Complete</th></tr></thead><tbody>";
    rows.forEach((r, i) => {
      let rh = 0;
      h += "<tr><td>" + (i + 1) + "</td>" + FIELDS.map((f) => {
        const v = r[f] || "", isReq = req.includes(f);
        let cls = "", tip = "";
        if (isReq) { need++; if (v.trim()) { have++; rh++; } else { const a = fillable(r, f); if (a) { ai++; cls = "ai"; tip = a; } else { hum++; cls = "hu"; tip = "Needs a human"; } } }
        return '<td class="' + cls + '"><input data-r="' + i + '" data-f="' + f + '" value="' + esc(v) + '" aria-label="row ' + (i + 1) + " " + f + '">' + (tip ? '<span class="cc-tip">' + tip + "</span>" : "") + "</td>";
      }).join("") + "<td><b>" + Math.round((rh / req.length) * 100) + "%</b></td></tr>";
    });
    h += "</tbody></table>";
    $("cc-out").innerHTML = h;
    $("cc-stats").innerHTML = '<div class="card"><div class="label">Catalog complete for ' + esc(ch) + "</div><b class=\"cc-big\">" + Math.round((have / need) * 100) + '%</b></div><div class="card"><div class="label">Gaps</div><b class="cc-big">' + (need - have) + '</b><p class="note">' + ai + " AI can fill \u00b7 " + hum + " need a human</p></div>";
    $("cc-out").querySelectorAll("input").forEach((el) => (el.onchange = () => { rows[+el.dataset.r][el.dataset.f] = el.value; render(); }));
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("cc-ch").innerHTML = Object.keys(CH).map((k) => "<option>" + k + "</option>").join("");
    $("cc-ch").onchange = render; $("cc-reset").onclick = () => { rows = JSON.parse(JSON.stringify(SAMPLE)); render(); };
    render();
  });
})();
