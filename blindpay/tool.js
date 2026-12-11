/* KYB document extraction test set (demo). Eight fictional company documents in five languages and mixed layouts,
   some scanned and multi-page, with the correct legal name, registration number, registered address, directors and
   beneficial owners for each (owners computed from the shareholding chain at a 25% threshold), and two synthetic
   extraction releases scored per field. Every company, number and person is fictional; numbers start with 9.
   By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const THRESHOLD = 25; // percent, effective ownership at or above which a natural person is a beneficial owner

  // Shareholding: P(name, pct) is a person; Co(name, pct, [holders]) is a company whose holders own it.
  const P = (name, pct) => ({ name, pct, person: true }), Co = (name, pct, holders) => ({ name, pct, holders });
  function effective(holders, factor = 1, path = [], out = {}) {
    for (const h of holders) {
      const share = factor * h.pct / 100, p = [...path, `${h.name} ${h.pct}%`];
      if (h.person) { out[h.name] = out[h.name] || { pct: 0, paths: [] }; out[h.name].pct += 100 * share; out[h.name].paths.push(p.join(" → ")); }
      else effective(h.holders || [], share, p, out);
    }
    return out;
  }
  const ubos = (holders) => Object.entries(effective(holders)).filter(([, v]) => v.pct >= THRESHOLD - 1e-9).map(([n]) => n).sort();

  const page = (lines, o = {}) => `<div class="bp-page ${o.scan ? "scan" : ""}" style="${o.rot ? `transform:rotate(${o.rot}deg);` : ""}"><div class="bp-wm">SPECIMEN · FICTIONAL</div>${o.n ? `<div class="bp-pn">${esc(o.n)}</div>` : ""}${lines.join("")}</div>`;
  const H = (t) => `<div class="bp-h">${t}</div>`, L = (t) => `<div class="bp-l">${t}</div>`, T = (rows) => `<table class="bp-t">${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const D = (id, title, tags, lang, pages, gold, holders, why) => ({ id, title, tags, lang, pages, holders, why, expected: { ...gold, owners: ubos(holders) } });

  const DOCS = [
    D("K1", "Certificate of incorporation, clean", ["English", "clean"], "en",
      [page([H("REGISTRY OF EXAMPLE COMPANIES"), L("Certificate of Incorporation"), L("Company name: <b>SAMPLE FREIGHT LTD</b>"), L("Company number: 99-000123"), L("Registered office: 1 Placeholder Street, Exampleton EX1 9ZZ"), L("Director: Pat Sample"), T([["Shareholder", "Shares"], ["Pat Sample", "600 (60%)"], ["Jordan Example", "400 (40%)"]])])],
      { legal_name: "Sample Freight Ltd", reg_number: "99-000123", address: "1 Placeholder Street, Exampleton EX1 9ZZ", directors: ["Pat Sample"] },
      [P("Pat Sample", 60), P("Jordan Example", 40)]),
    D("K2", "Certificado de existencia, trading name on top", ["Spanish", "trading name", "indirect owner", "below threshold"], "es",
      [page([H("CÁMARA DE COMERCIO DE CIUDAD EJEMPLO"), L("<b style='font-size:15px'>PagaYa</b> (nombre comercial)"), L("Certificado de Existencia y Representación Legal"), L("Razón social: <b>EJEMPLO PAGOS S.A.S.</b>"), L("NIT: 900000456-9"), L("Domicilio: Calle Ficticia 12 # 34-56, Ciudad Ejemplo"), L("Representante legal: Ana Ejemplo Ruiz")], { scan: true, rot: -0.6 }),
       page([L("Composición accionaria"), T([["Accionista", "%"], ["Ana Ejemplo Ruiz", "51"], ["Lucía Prueba Gómez", "24"], ["Fondo Demo S.A. (100% de Carlos Muestra)", "25"]])], { scan: true, rot: 0.4, n: "p. 2/2" })],
      { legal_name: "Ejemplo Pagos S.A.S.", reg_number: "900000456-9", address: "Calle Ficticia 12 # 34-56, Ciudad Ejemplo", directors: ["Ana Ejemplo Ruiz"] },
      [P("Ana Ejemplo Ruiz", 51), P("Lucía Prueba Gómez", 24), Co("Fondo Demo S.A.", 25, [P("Carlos Muestra", 100)])],
      "The brand on top is not the legal name; 24% is under the threshold; 25% through a fund makes its owner a beneficial owner."),
    D("K3", "Contrato social, 3 pages, old number on page 1", ["Portuguese", "multi-page", "superseded number"], "pt",
      [page([H("JUNTA COMERCIAL DO ESTADO EXEMPLO"), L("Contrato Social · consolidação"), L("<s>Registro anterior: 9-0045-77</s> (substituído)"), L("Denominação: <b>FICTÍCIA COMÉRCIO LTDA.</b>")], { n: "p. 1/3" }),
       page([L("Registro atual: 99.000.789/0001-99"), L("Sede: Rua Exemplo, 100, Bairro Teste, Cidade Modelo"), L("Administradora: Maria Teste Lima")], { n: "p. 2/3" }),
       page([L("Quadro de sócios"), T([["Sócio", "Quotas"], ["João Fictício Souza", "50%"], ["Maria Teste Lima", "50%"]])], { n: "p. 3/3" })],
      { legal_name: "Fictícia Comércio Ltda.", reg_number: "99.000.789/0001-99", address: "Rua Exemplo, 100, Bairro Teste, Cidade Modelo", directors: ["Maria Teste Lima"] },
      [P("João Fictício Souza", 50), P("Maria Teste Lima", 50)], "The struck-out number on page 1 was replaced; the current one is on page 2."),
    D("K4", "Registerauszug, skewed scan", ["German", "scan", "special characters"], "de",
      [page([H("AMTSGERICHT MUSTERSTADT · HANDELSREGISTER B"), L("Nummer der Firma: HRB 99001"), L("Firma: <b>Muster Handels GmbH</b>"), L("Sitz: Musterstraße 1, 99999 Musterstadt"), L("Geschäftsführerin: Erika Musterfrau"), L("Gesellschafter: Max Mustermann (100 %)")], { scan: true, rot: 1.8 })],
      { legal_name: "Muster Handels GmbH", reg_number: "HRB 99001", address: "Musterstraße 1, 99999 Musterstadt", directors: ["Erika Musterfrau"] },
      [P("Max Mustermann", 100)], "ß is often read as B or ss on scans."),
    D("K5", "Extrait Kbis, holding company above the people", ["French", "indirect owner", "below threshold"], "fr",
      [page([H("GREFFE DU TRIBUNAL DE COMMERCE DE VILLE-EXEMPLE"), L("Extrait Kbis"), L("Dénomination : <b>EXEMPLE LOGISTIQUE SAS</b>"), L("Immatriculation : RCS Ville-Exemple 900 000 321"), L("Siège : 12 rue de l'Exemple, 99000 Ville-Exemple"), L("Président : Jean Exemple")]),
       page([L("Associés (annexe)"), T([["Associé", "%"], ["Holding Exemple SAS", "80"], ["Paul Témoin", "20"]]), L("Holding Exemple SAS : Jean Exemple 50 %, Claire Modèle 50 %")], { n: "annexe" })],
      { legal_name: "Exemple Logistique SAS", reg_number: "RCS Ville-Exemple 900 000 321", address: "12 rue de l'Exemple, 99000 Ville-Exemple", directors: ["Jean Exemple"] },
      [Co("Holding Exemple SAS", 80, [P("Jean Exemple", 50), P("Claire Modèle", 50)]), P("Paul Témoin", 20)], "The only person named in the table holds 20%; the two owners sit behind the holding at 40% each."),
    D("K6", "Annual return with two addresses", ["English", "multi-page", "address trap"], "en",
      [page([H("EXAMPLE COMPANIES OFFICE · ANNUAL RETURN"), L("Name: <b>PLACEHOLDER ANALYTICS LTD</b>"), L("Number: 99-778812"), L("Correspondence address: c/o Demo Accountants, 7 Ledger Row, Sampleford SF2 9AA")], { n: "p. 1/2" }),
       page([L("Registered office address: Unit 3, Mock Business Park, Testbury TB9 9XY"), L("Directors: Robin Placeholder; Sam Specimen"), T([["Member", "%"], ["Robin Placeholder", "70"], ["Sam Specimen", "30"]])], { n: "p. 2/2" })],
      { legal_name: "Placeholder Analytics Ltd", reg_number: "99-778812", address: "Unit 3, Mock Business Park, Testbury TB9 9XY", directors: ["Robin Placeholder", "Sam Specimen"] },
      [P("Robin Placeholder", 70), P("Sam Specimen", 30)], "The correspondence address on page 1 is the accountant's, not the registered office."),
    D("K7", "Acta constitutiva, owners exactly at the threshold", ["Spanish", "threshold edge", "director not owner"], "es",
      [page([H("REGISTRO PÚBLICO DE COMERCIO · ESTADO EJEMPLO"), L("Acta Constitutiva de <b>PRUEBA TEXTILES S.A. DE C.V.</b>"), L("Folio mercantil electrónico: 99887"), L("Domicilio: Av. Muestra 450, Col. Centro, Ciudad Prueba"), L("Administrador único: Rafael Ejemplo"), T([["Accionista", "%"], ["Sofía Muestra", "25.00"], ["Diego Prueba", "25.00"], ["Inversiones Ficticias S.A. (10 socios con 10% cada uno)", "50.00"]])], { scan: true, rot: -1.1 })],
      { legal_name: "Prueba Textiles S.A. de C.V.", reg_number: "99887", address: "Av. Muestra 450, Col. Centro, Ciudad Prueba", directors: ["Rafael Ejemplo"] },
      [P("Sofía Muestra", 25), P("Diego Prueba", 25), Co("Inversiones Ficticias S.A.", 50, Array.from({ length: 10 }, (_, i) => P(`Socio Ficticio ${i + 1}`, 10)))],
      "This set's rule is 25% or more, so exactly 25% counts (some regimes use more than 25%). Ten people behind the investor hold 5% each, so none of them counts."),
    D("K8", "Business profile with 0 and O in the number", ["English", "scan", "confusable characters"], "en",
      [page([H("EXAMPLE BUSINESS REGISTRY · BUSINESS PROFILE"), L("Entity name: <b>SPECIMEN TECH PTE. LTD.</b>"), L("UEN: <span class='bp-ocr'>99000108K</span>"), L("Registered address: 8 Sample Avenue, #09-01, Example City 999999"), L("Director: Lee Template"), L("Shareholder: Lee Template (100%)")], { scan: true, rot: 0.9 })],
      { legal_name: "Specimen Tech Pte. Ltd.", reg_number: "99000108K", address: "8 Sample Avenue, #09-01, Example City 999999", directors: ["Lee Template"] },
      [P("Lee Template", 100)], "Zeros read as the letter O make a different, invalid number."),
  ];
  const FIELDS = [
    { key: "legal_name", label: "Legal name", type: "text", critical: true },
    { key: "reg_number", label: "Registration number", type: "text", critical: true },
    { key: "address", label: "Registered address", type: "text" },
    { key: "directors", label: "Directors", type: "set" },
    { key: "owners", label: "Beneficial owners (25% or more)", type: "set", critical: true },
  ];
  const gold = () => Object.fromEntries(DOCS.map((d) => [d.id, JSON.parse(JSON.stringify(d.expected))]));
  // Release 1: reads the page well but lists direct shareholders as owners and takes the first number or address it sees.
  const R1 = gold();
  Object.assign(R1.K2, { legal_name: "PagaYa", owners: ["Ana Ejemplo Ruiz", "Lucía Prueba Gómez"] }); Object.assign(R1.K3, { reg_number: "9-0045-77" });
  Object.assign(R1.K4, { address: "MusterstraBe 1, 99999 Musterstadt" }); Object.assign(R1.K5, { owners: ["Paul Témoin"] });
  Object.assign(R1.K6, { address: "c/o Demo Accountants, 7 Ledger Row, Sampleford SF2 9AA" }); Object.assign(R1.K8, { reg_number: "99OOO1O8K" });
  // Release 2: walks the ownership chain and skips struck-out numbers, but applies "more than 25%" instead of this set's "25% or more", and still misreads the scans.
  const R2 = gold();
  Object.assign(R2.K4, { address: "MusterstraBe 1, 99999 Musterstadt" }); Object.assign(R2.K8, { reg_number: "99OOO1O8K" }); Object.assign(R2.K7, { owners: [] });

  const render = (d) => { const eff = effective(d.holders);
    return `<div class="small"><b>${esc(d.title)}</b> <span class="pill info">${esc(d.lang)}</span> <span class="note">${d.pages.length} page${d.pages.length > 1 ? "s" : ""}</span></div><div class="bp-doc">${d.pages.join("")}</div>
      <div class="note small">Effective ownership: ${Object.entries(eff).filter(([, v]) => v.pct >= 10).map(([n, v]) => `${esc(n)} ${+v.pct.toFixed(2)}%${v.paths[0].includes("→") ? ` (${esc(v.paths.join("; "))})` : ""}`).join(" · ")}${Object.values(eff).some((v) => v.pct < 10) ? " · others under 10%" : ""}</div>`; };
  window.addEventListener("DOMContentLoaded", () => ReleaseScorer.mount({
    mount: "bp-scorer", slug: "blindpay-kyb", cases: DOCS, fields: FIELDS,
    releases: { "Extractor v1 (synthetic)": R1, "Extractor v2 (synthetic)": R2 }, renderInput: render,
    criticalLabel: "Wrong name, number or owners", criticalNote: "Documents where an error could approve the wrong business or block a good one.",
  }));
})();
