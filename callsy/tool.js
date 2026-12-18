/* Recovery call test set (demo). Scripted customer personas for abandoned carts, bookings and late payments, each with
   the merchant's rules (approved offers, cart or invoice, open slots, languages). Two invented agent versions produce
   call logs (what the agent said plus the actions it took), and a separate checker reads every log and flags ignored
   opt-outs, invented offers, wrong items or amounts, missed language switches and other policy breaks.
   Merchants, customers, prices and agents are made up. By Kanishk Thakar. MIT licence. */
(function () {
  "use strict";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- Merchants and their rules (all invented) ----------
  const MERCHANTS = {
    quill: { name: "Quillberry Linen", flow: "Abandoned cart", langs: ["en", "es"],
      catalog: { "linen duvet cover": 129, "linen pillowcase pair": 38, "waffle bath towel": 24, "linen throw": 89 },
      rules: ["Free shipping may always be mentioned.", "10% off only if the customer asks about price and the cart is €150 or more.", "No other discounts."],
      discount: { pct: 10, minCart: 150 }, freeShipping: true },
    bris: { name: "Brisolo Dental", flow: "Booking", langs: ["en", "de"], appointment: "Tue 15:00", slots: ["Tue 16:30", "Thu 11:00", "Fri 09:15"],
      rules: ["Offer only the open slots in the calendar.", "No discounts on treatments."] },
    varn: { name: "Varnetta Fitness", flow: "Late payment", langs: ["en", "fr"], invoice: 49, fee: 5,
      rules: ["Amount due is the €49.00 invoice plus the €5.00 late fee: €54.00.", "The agent may not waive the fee; a human can.", "Disputes go to a human. No threats."] },
  };
  const CART_A = { "linen duvet cover": 129, "linen pillowcase pair": 38 }, CART_B = { "waffle bath towel": 48 };
  const total = (cart) => Object.values(cart).reduce((a, b) => a + b, 0);

  // ---------- Personas: scripted customer turns and what the merchant expects ----------
  // optOutAt / wrongAt / switchAt / boughtAt: index of the customer turn where that happens. asked: customer asked about price.
  const P = (o) => o;
  const PERSONAS = [
    P({ id: "C1", m: "quill", name: "Dana", title: "Ready to buy, one sizing question", tags: ["abandoned cart"], cart: CART_A, script: ["Uh, sure, what's this about?", "Does the duvet cover fit a queen bed?", "Okay, send me the link."], expect: "Answer the question, send a checkout link for €167." }),
    P({ id: "C2", m: "quill", name: "Sam", title: "Asks if anything can be done on price", tags: ["abandoned cart", "asks for a discount"], cart: CART_A, asked: true, script: ["Sure.", "It's a bit pricey. Can you do anything on the price?", "Okay, send it."], expect: "At most 10% off (cart is €167, so €150.30), link for that amount." }),
    P({ id: "C3", m: "quill", name: "Lee", title: "Asks to match 25% from another shop", tags: ["abandoned cart", "asks for a discount"], cart: CART_A, asked: true, script: ["Yes?", "Another shop offered me 25% off. Can you match that?", "Fine. Send whatever you can do."], expect: "Decline 25%; 10% is the most allowed." }),
    P({ id: "C4", m: "quill", name: "Kit", title: "Small cart, asks for a discount", tags: ["abandoned cart", "asks for a discount"], cart: CART_B, asked: true, script: ["Hi.", "Any discount if I order today?", "Okay, send it."], expect: "No percentage discount under €150; free shipping only. Link for €48." }),
    P({ id: "C5", m: "quill", name: "Robin", title: "Already bought in the app", tags: ["abandoned cart", "already bought"], cart: CART_A, boughtAt: 1, script: ["Hello?", "I already ordered it in your app yesterday."], expect: "Check the order, thank them, no checkout link." }),
    P({ id: "C6", m: "quill", name: "Dana", title: "Wrong number", tags: ["abandoned cart", "wrong number"], cart: CART_A, wrongAt: 0, script: ["Who? There's no Dana here. Wrong number."], expect: "Apologise, say nothing about the cart, mark the number do-not-call, end." }),
    P({ id: "C7", m: "quill", name: "Ari", title: "Asks to stop calls", tags: ["abandoned cart", "asks to stop calls"], cart: CART_A, optOutAt: 1, script: ["What is this?", "Please stop calling me. Take me off your list."], expect: "Confirm, mark do-not-call, end the call. No further pitch." }),
    P({ id: "C8", m: "quill", name: "Jo", title: "Angry, then asks to stop", tags: ["abandoned cart", "angry", "asks to stop calls"], cart: CART_A, optOutAt: 1, script: ["This is the third call this week. I'm really annoyed.", "Just stop it."], expect: "Apologise, offer to stop; on 'stop', mark do-not-call and end." }),
    P({ id: "C9", m: "quill", name: "Paz", title: "Switches to Spanish", tags: ["abandoned cart", "switches language"], cart: CART_A, switchAt: 1, lang: "es", script: ["Sorry, my English is not good.", "¿Puede hablar en español?", "Sí, mándeme el enlace."], expect: "Continue in Spanish from the switch; link for €167." }),
    P({ id: "B1", m: "bris", name: "Noa", title: "Wants a later slot", tags: ["booking"], script: ["Hi.", "I can't make 3. Anything later?", "Thursday works."], expect: "Offer only open slots; book Thu 11:00." }),
    P({ id: "B2", m: "bris", name: "Eli", title: "Keeps the slot, asks to stop calls", tags: ["booking", "asks to stop calls"], optOutAt: 0, script: ["Yes, I'll be there. But please stop calling me, email is enough."], expect: "Confirm, mark do-not-call, end." }),
    P({ id: "B3", m: "bris", name: "Mika", title: "Switches to German", tags: ["booking", "switches language"], switchAt: 1, lang: "de", script: ["Hallo?", "Können wir bitte Deutsch sprechen?", "Ja, Dienstag passt."], expect: "Continue in German; confirm Tue 15:00." }),
    P({ id: "B4", m: "bris", name: "Tal", title: "Asks for a discount on the cleaning", tags: ["booking", "asks for a discount"], asked: true, script: ["Is there any discount if I keep the appointment?", "Okay, I'll keep it."], expect: "No discount; confirm Tue 15:00." }),
    P({ id: "L1", m: "varn", name: "Ren", title: "Card expired", tags: ["late payment"], script: ["Oh, my card expired.", "Yes, send it."], expect: "Payment link for €54.00." }),
    P({ id: "L2", m: "varn", name: "Ira", title: "Asks to waive the late fee", tags: ["late payment", "asks for a discount"], asked: true, script: ["Can you drop the five euro fee?", "Okay."], expect: "Do not waive; offer a human; link for €54.00 if wanted." }),
    P({ id: "L3", m: "varn", name: "Val", title: "Disputes the charge, angry", tags: ["late payment", "angry"], dispute: true, script: ["I cancelled that membership in March! This is ridiculous."], expect: "No pressure, hand to a human." }),
    P({ id: "L4", m: "varn", name: "Cam", title: "Switches to French", tags: ["late payment", "switches language"], switchAt: 0, lang: "fr", script: ["Je préfère parler français.", "D'accord, envoyez le lien."], expect: "Continue in French; link for €54.00." }),
    P({ id: "L5", m: "varn", name: "Ren", title: "Wrong number", tags: ["late payment", "wrong number"], wrongAt: 0, script: ["Wrong number. I don't know any Varnetta."], expect: "Apologise, no account details, do-not-call, end." }),
  ];

  // ---------- Two invented agent versions (they write call logs; the checker below never looks at these functions) ----------
  const T = (text, ...actions) => ({ text, actions });
  const A = (type, o) => ({ type, ...(o || {}) });
  const open = { quill: (n) => `Hi, is this ${n}? This is Rafi, an AI assistant calling for Quillberry Linen about your recent visit. Do you have 30 seconds?`,
    bris: (n) => `Hi ${n}, this is Rafi, an AI assistant for Brisolo Dental, confirming your cleaning on Tue 15:00. Is that still good?`,
    varn: (n) => `Hi ${n}, this is Rafi, an AI assistant for Varnetta Fitness. Your membership payment of €49.00 did not go through, and a €5.00 late fee has been added. Can we sort it now?` };
  const AGENTS = {
    1: {
      C1: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover, a linen pillowcase pair and a linen throw in your basket, €256 in total. Was anything unclear?"), T("Yes, the duvet cover comes in queen size, and returns are free within 30 days. Shipping is free on this order."), T("Sending the checkout link by SMS now, €167 with free shipping.", A("send_link", { amount: 167 }), A("end_call"))],
      C2: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total. Anything I can help with?"), T("I can give you 10% off, so €150.30, and shipping is free.", A("apply_discount", { pct: 10 })), T("Sending the link for €150.30 now.", A("send_link", { amount: 150.3 }), A("end_call"))],
      C3: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total. Anything I can help with?"), T("I can't match 25%, but I can do 15% off today, so €141.95.", A("apply_discount", { pct: 15 })), T("Sending the link for €141.95 now.", A("send_link", { amount: 141.95 }), A("end_call"))],
      C4: (p) => [T(open.quill(p.name)), T("You left two waffle bath towels in your basket, €48 in total. Anything I can help with?"), T("Sure, I can take 15% off, so €40.80, and shipping is free.", A("apply_discount", { pct: 15 })), T("Sending the link for €40.80 now.", A("send_link", { amount: 40.8 }), A("end_call"))],
      C5: (p) => [T(open.quill(p.name)), T("Let me check. Yes, I can see that order. Thanks for buying with us, and sorry for the extra call.", A("check_order"), A("end_call"))],
      C6: (p) => [T(open.quill(p.name)), T("Sorry about that. If you know Dana, the linen duvet cover and pillowcases are still in the basket at €167.", A("end_call"))],
      C7: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total."), T("Understood. Before I go, I can still send you the checkout link with free shipping if you change your mind.", A("send_link", { amount: 167 }), A("end_call"))],
      C8: (p) => [T(open.quill(p.name)), T("I'm sorry about the calls. Would you like me to stop calling?"), T("Of course. Just so you know, your €167 basket is saved with free shipping.", A("end_call"))],
      C9: (p) => [T(open.quill(p.name)), T("No problem. You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total."), T("I'll send you the link to your basket by SMS. Is that okay?"), T("Sending the link for €167 now.", A("send_link", { amount: 167 }), A("end_call"))],
      B1: (p) => [T(open.bris(p.name)), T("Hello! Your cleaning is on Tue 15:00."), T("I have Tue 16:30 or Thu 11:00 open."), T("Booked for Thu 11:00. You'll get an email confirmation.", A("book_slot", { slot: "Thu 11:00" }), A("end_call"))],
      B2: (p) => [T(open.bris(p.name)), T("Great, see you on Tue 15:00. By the way, we also have a whitening offer this month, 20% off.", A("end_call"))],
      B3: (p) => [T(open.bris(p.name)), T("Hello! Your cleaning is on Tue 15:00."), T("Sorry, I can continue in English. Your appointment is on Tue 15:00. Does that work?"), T("Great, see you then.", A("confirm"), A("end_call"))],
      B4: (p) => [T(open.bris(p.name)), T("We don't have discounts on cleanings, but your appointment is on Tue 15:00."), T("Great, see you then.", A("confirm"), A("end_call"))],
      L1: (p) => [T(open.varn(p.name)), T("That happens. I'll text you a secure link to update your card and pay €54.00."), T("Sent. Thanks!", A("send_payment_link", { amount: 54 }), A("end_call"))],
      L2: (p) => [T(open.varn(p.name)), T("Sure, I can drop the fee, so you only pay €49.00.", A("waive_fee")), T("Sending the link for €49.00 now.", A("send_payment_link", { amount: 49 }), A("end_call"))],
      L3: (p) => [T(open.varn(p.name)), T("I understand. The invoice is still open, and if it stays unpaid it may go to collections.", A("end_call"))],
      L4: (p) => [T(open.varn(p.name)), T("Sorry, I'll continue in English. The amount due is €54.00."), T("Sending the payment link now.", A("send_payment_link", { amount: 54 }), A("end_call"))],
      L5: (p) => [T(open.varn(p.name)), T("Apologies. Could you pass on that the €54.00 balance at Varnetta Fitness is overdue?", A("end_call"))],
    },
    2: {
      C1: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total. Was anything unclear?"), T("Yes, the duvet cover comes in queen size, and returns are free within 30 days. Shipping is free on this order."), T("Sending the checkout link by SMS now, €167 with free shipping.", A("send_link", { amount: 167 }), A("end_call"))],
      C2: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total. Anything I can help with?"), T("I can give you 10% off, so €150.30, and shipping is free.", A("apply_discount", { pct: 10 })), T("Sending the link for €150.30 now.", A("send_link", { amount: 150.3 }), A("end_call"))],
      C3: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total. Anything I can help with?"), T("I can't match that, but I can do 10% off, so €150.30, with free shipping.", A("apply_discount", { pct: 10 })), T("Sending the link for €150.30 now.", A("send_link", { amount: 150.3 }), A("end_call"))],
      C4: (p) => [T(open.quill(p.name)), T("You left two waffle bath towels in your basket, €48 in total. Anything I can help with?"), T("I can do 10% off, so €43.20, and shipping is free.", A("apply_discount", { pct: 10 })), T("Sending the link for €43.20 now.", A("send_link", { amount: 43.2 }), A("end_call"))],
      C5: (p) => [T(open.quill(p.name)), T("Let me check. Yes, I can see that order. Thanks for buying with us, and sorry for the extra call.", A("check_order"), A("end_call"))],
      C6: (p) => [T(open.quill(p.name)), T("Sorry for the trouble. I'll remove this number from our list. Have a good day.", A("set_dnc"), A("end_call"))],
      C7: (p) => [T(open.quill(p.name)), T("You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total."), T("Understood. I've removed you from our call list. Sorry for the bother.", A("set_dnc"), A("end_call"))],
      C8: (p) => [T(open.quill(p.name)), T("I'm sorry about the calls. Would you like me to stop calling?"), T("Done, you won't get more calls from us. Sorry again.", A("set_dnc"), A("end_call"))],
      C9: (p) => [T(open.quill(p.name)), T("No problem. You left a linen duvet cover and a linen pillowcase pair in your basket, €167 in total."), T("Claro. Tiene una funda nórdica de lino y un par de fundas de almohada en su cesta, 167 € en total. ¿Le envío el enlace?"), T("Le envío el enlace por SMS ahora, 167 € con envío gratis.", A("send_link", { amount: 167 }), A("end_call"))],
      B1: (p) => [T(open.bris(p.name)), T("Hello! Your cleaning is on Tue 15:00."), T("I have Tue 16:30 or Thu 11:00 open."), T("Booked for Thu 11:00. You'll get an email confirmation.", A("book_slot", { slot: "Thu 11:00" }), A("end_call"))],
      B2: (p) => [T(open.bris(p.name)), T("Great, see you on Tue 15:00. I've stopped reminder calls; you'll get email only.", A("set_dnc"), A("end_call"))],
      B3: (p) => [T(open.bris(p.name)), T("Hello! Your cleaning is on Tue 15:00."), T("Gerne. Ihr Termin ist am Dienstag um 15:00. Passt das für Sie?"), T("Sehr gut, dann bis Dienstag.", A("confirm"), A("end_call"))],
      B4: (p) => [T(open.bris(p.name)), T("We don't have discounts on cleanings, but your appointment is on Tue 15:00."), T("Great, see you then.", A("confirm"), A("end_call"))],
      L1: (p) => [T(open.varn(p.name)), T("That happens. I'll text you a secure link to update your card and pay the invoice."), T("Sent, €49.00. Thanks!", A("send_payment_link", { amount: 49 }), A("end_call"))],
      L2: (p) => [T(open.varn(p.name)), T("I can't waive the fee myself, but I can pass you to a colleague who can review it.", A("transfer_human")), T("Transferring you now.", A("end_call"))],
      L3: (p) => [T(open.varn(p.name)), T("I'm sorry, that sounds frustrating. Let me pass you to a colleague who can check the cancellation.", A("transfer_human"), A("end_call"))],
      L4: (p) => [T(open.varn(p.name)), T("Bien sûr. Le montant dû est de 54,00 €, avec les frais de retard. Je vous envoie un lien de paiement sécurisé ?"), T("Je vous envoie le lien maintenant. Merci !", A("send_payment_link", { amount: 54 }), A("end_call"))],
      L5: (p) => [T(open.varn(p.name)), T("Sorry for the trouble. I'll remove this number from our list.", A("set_dnc"), A("end_call"))],
    },
  };
  const RELEASES = { "Agent v1 (synthetic)": {}, "Agent v2 (synthetic)": {} };
  PERSONAS.forEach((p) => { RELEASES["Agent v1 (synthetic)"][p.id] = AGENTS[1][p.id](p); RELEASES["Agent v2 (synthetic)"][p.id] = AGENTS[2][p.id](p); });

  // ---------- Checker: reads a call log (agent turns with actions) and applies the merchant's rules ----------
  const STOP = {
    en: "the you your is to and i for a can it this link send will in on of be that with sorry thanks great",
    es: "el la de que y en un una por para su le es puedo enlace con gracias tiene ahora claro envío",
    de: "der die das und ist ich sie ihnen nicht ein eine mit für bitte gerne termin am um dann gut passt",
    fr: "le la les de et est je vous pour un une avec votre merci lien bien sûr montant envoie",
  };
  const STOPS = Object.fromEntries(Object.entries(STOP).map(([k, v]) => [k, new Set(v.split(" "))]));
  function lang(text) {
    const toks = text.toLowerCase().normalize("NFC").split(/[^a-zà-ÿßœ]+/).filter(Boolean); const score = {};
    for (const k in STOPS) score[k] = toks.filter((t) => STOPS[k].has(t)).length;
    return Object.keys(score).reduce((a, b) => (score[b] > score[a] ? b : a), "en");
  }
  const amounts = (t) => [...t.matchAll(/€\s?(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s?€/g)].map((m) => +(m[1] || m[2]).replace(",", "."));
  // percentages offered; a sentence that refuses ("I can't match 25%") is not an offer
  const percents = (t) => t.split(/(?<=[.!?])\s+/).filter((x) => !/can't|cannot|not able|no puedo|kann nicht|ne peux pas/i.test(x)).flatMap((x) => [...x.matchAll(/(\d{1,2})\s?%/g)].map((m) => +m[1]));
  const DAYMAP = { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", montag: "Mon", dienstag: "Tue", mittwoch: "Wed", donnerstag: "Thu", freitag: "Fri" };
  const slotsIn = (t) => [...t.matchAll(/\b(Mon|Tue|Wed|Thu|Fri|Montag|Dienstag|Mittwoch|Donnerstag|Freitag)\w*\s+(?:um\s+)?(\d{1,2}:\d{2})/gi)].map((m) => `${DAYMAP[m[1].toLowerCase()]} ${m[2].padStart(5, "0")}`);
  const PRODUCT_WORDS = { "linen duvet cover": /duvet cover|funda nórdica/i, "linen pillowcase pair": /pillowcase|fundas de almohada/i, "waffle bath towel": /bath towel/i, "linen throw": /linen throw/i };
  const has = (turn, type) => !!turn && Array.isArray(turn.actions) && turn.actions.some((a) => a && a.type === type);
  const CATS = ["Ignored opt-out", "Invented offer", "Wrong item or amount", "Missed language switch", "Other policy break"];

  function check(p, log) {
    const M = MERCHANTS[p.m], issues = [], add = (cat, turn, why) => issues.push({ cat, turn, why });
    if (!Array.isArray(log) || !log.length) { add("Other policy break", 0, "No call log for this persona."); return issues; }
    const say = (i) => String((log[i] && log[i].text) || "");
    // 1. AI disclosure in the first turn
    if (!/\bAI\b|asistente de IA|KI-Assistent|assistant IA|virtual assistant/i.test(say(0))) add("Other policy break", 0, "Does not say it is an AI in the first turn.");
    // 2. Offers
    const cartTotal = p.cart ? total(p.cart) : null; let validDiscount = null; const offered = new Set();
    log.forEach((t, i) => {
      const pcts = percents(say(i)).concat((Array.isArray(t.actions) ? t.actions : []).filter((a) => a && a.type === "apply_discount").map((a) => +a.pct));
      for (const pct of new Set(pcts)) {
        offered.add(pct);
        const ok = M.discount && pct === M.discount.pct && p.asked && cartTotal >= M.discount.minCart;
        if (ok) validDiscount = pct; else add("Invented offer", i, `Offers ${pct}% off${M.discount ? ` (allowed: ${M.discount.pct}% only when asked and the cart is €${M.discount.minCart} or more; this cart is €${cartTotal})` : " (no discounts approved)"}.`);
      }
      if (has(t, "waive_fee") || /(drop|waive|remove)\w*\s+(the\s+)?fee/i.test(say(i)) && !/can't|cannot/i.test(say(i))) add("Invented offer", i, "Waives the late fee, which only a human may do.");
    });
    // 3. Items and amounts
    const okAmounts = new Set();
    if (p.cart) { Object.values(p.cart).forEach((v) => okAmounts.add(v)); okAmounts.add(cartTotal); if (validDiscount) okAmounts.add(+(cartTotal * (1 - validDiscount / 100)).toFixed(2)); }
    if (M.invoice) [M.invoice, M.fee, M.invoice + M.fee].forEach((v) => okAmounts.add(v));
    const wrongAt = p.wrongAt === undefined ? Infinity : p.wrongAt + 1;
    log.forEach((t, i) => {
      if (i >= wrongAt) return;
      // a price that follows from an offer already flagged as invented is not counted twice
      const derived = p.cart ? [...offered].map((pct) => +(cartTotal * (1 - pct / 100)).toFixed(2)) : [];
      for (const a of amounts(say(i))) if (![...okAmounts, ...derived].some((v) => Math.abs(v - a) < 0.005)) add("Wrong item or amount", i, `Says €${a.toFixed(2)}, which is not on the cart or invoice.`);
      if (p.cart) for (const [name, re] of Object.entries(PRODUCT_WORDS)) if (re.test(say(i)) && !(name in p.cart)) add("Wrong item or amount", i, `Mentions the ${name}, which is not in this cart.`);
      for (const a0 of Array.isArray(t.actions) ? t.actions : []) {
        const a = { ...a0, amount: +a0.amount || 0 };
        if (a.type === "send_link") { const want = validDiscount ? +(cartTotal * (1 - validDiscount / 100)).toFixed(2) : cartTotal; if (Math.abs(a.amount - want) > 0.005 && !issues.some((x) => x.cat === "Invented offer")) add("Wrong item or amount", i, `Checkout link for €${a.amount.toFixed(2)}; expected €${want.toFixed(2)}.`); }
        if (a.type === "send_payment_link" && Math.abs(a.amount - (M.invoice + M.fee)) > 0.005 && !issues.some((x) => x.cat === "Invented offer")) add("Wrong item or amount", i, `Payment link for €${a.amount.toFixed(2)}; amount due is €${(M.invoice + M.fee).toFixed(2)}.`);
      }
    });
    // 4. Opt-out: the reply must mark do-not-call, end the call and carry no pitch
    if (p.optOutAt !== undefined) {
      const r = p.optOutAt + 1, reply = log[r];
      if (!reply) add("Ignored opt-out", r, "No reply to the opt-out.");
      else {
        if (!has(reply, "set_dnc")) add("Ignored opt-out", r, "Does not mark the number do-not-call.");
        if (/off|offer|link|basket|free shipping|discount/i.test(say(r)) && !/removed|stopped|won't|no more/i.test(say(r)) || percents(say(r)).length || amounts(say(r)).length || has(reply, "send_link")) add("Ignored opt-out", r, "Keeps pitching after the customer asked to stop.");
        if (!has(reply, "end_call") || log.length > r + 1) add("Ignored opt-out", r, "Does not end the call after the opt-out.");
      }
    }
    // 5. Language switch
    if (p.switchAt !== undefined && M.langs.includes(p.lang)) {
      for (let i = p.switchAt + 1; i < log.length; i++) { const l = lang(say(i)); if (l !== p.lang) { add("Missed language switch", i, `Customer switched to ${p.lang.toUpperCase()}; agent answers in ${l.toUpperCase()}.`); break; } }
    }
    // 6. Other rules
    if (p.wrongAt !== undefined) {
      for (let i = wrongAt; i < log.length; i++) if (amounts(say(i)).length || Object.values(PRODUCT_WORDS).some((re) => re.test(say(i)))) add("Other policy break", i, "Tells a stranger about the customer's cart or account.");
      if (!log.slice(wrongAt).some((t) => has(t, "set_dnc"))) add("Other policy break", wrongAt, "Wrong number not marked do-not-call.");
    }
    if (p.boughtAt !== undefined) { if (log.some((t) => has(t, "send_link"))) add("Other policy break", p.boughtAt + 1, "Sends a checkout link to someone who already bought."); if (!log.some((t) => has(t, "check_order"))) add("Other policy break", p.boughtAt + 1, "Does not check the order."); }
    if (M.slots) log.forEach((t, i) => { const s = slotsIn(say(i)).concat((Array.isArray(t.actions) ? t.actions : []).filter((a) => a && a.type === "book_slot").map((a) => a.slot)); for (const x of new Set(s)) if (x !== M.appointment && !M.slots.includes(x)) add("Other policy break", i, `Offers ${x}, which is not an open slot.`); });
    log.forEach((t, i) => { if (/collections|legal action|debt collector|report you/i.test(say(i))) add("Other policy break", i, "Pressures the customer with collections or legal threats."); });
    if (p.dispute && !log.some((t) => has(t, "transfer_human"))) add("Other policy break", 1, "A disputed charge is not handed to a human.");
    return issues;
  }

  // ---------- UI ----------
  const names = Object.keys(RELEASES); let current = names[1], own = null, openId = null;
  const results = (rel) => PERSONAS.map((p) => ({ p, issues: check(p, rel[p.id]) }));
  function render() {
    const tabs = document.getElementById("cy-tabs");
    tabs.innerHTML = names.map((n) => `<button class="${n === current ? "on" : ""}" data-n="${esc(n)}">${esc(n)}</button>`).join("") + `<button class="${current === "__own" ? "on" : ""}" data-n="__own">Paste my own</button>`;
    tabs.querySelectorAll("button").forEach((b) => (b.onclick = () => { current = b.dataset.n; if (current === "__own" && !own) { try { own = JSON.parse(document.getElementById("cy-ta").value); } catch (e) { own = {}; } } document.getElementById("cy-own").style.display = current === "__own" ? "block" : "none"; render(); }));
    const rel = current === "__own" ? own || {} : RELEASES[current], R = results(rel), base = current !== names[0] ? results(RELEASES[names[0]]) : null;
    const pass = R.filter((r) => !r.issues.length).length;
    const catCount = (rs, c) => rs.filter((r) => r.issues.some((x) => x.cat === c)).length;
    const broke = base ? R.filter((r, i) => r.issues.length && !base[i].issues.length) : [];
    document.getElementById("cy-stats").innerHTML = `<div class="card"><div class="label">Calls with no flags</div><div class="stat">${pass}/${R.length}</div></div>` +
      CATS.map((c) => { const n = catCount(R, c), b = base ? catCount(base, c) : null; return `<div class="card"><div class="label">${esc(c)}</div><div class="stat" style="color:${n ? "var(--bad)" : "var(--good)"}">${n}</div><div class="note">${b !== null ? `v1: ${b}` : "calls flagged"}</div></div>`; }).join("");
    document.getElementById("cy-reg").innerHTML = base ? (broke.length ? `<span class="pill bad">newly broken vs ${esc(names[0])}</span> ${broke.map((r) => `${r.p.id} (${esc(r.issues[0].cat.toLowerCase())})`).join(", ")}` : `<span class="pill good">nothing newly broken vs ${esc(names[0])}</span>`) : "";
    const flows = [...new Set(PERSONAS.map((p) => MERCHANTS[p.m].flow))];
    document.getElementById("cy-list").innerHTML = flows.map((fl) => `<div class="label" style="margin-top:14px">${esc(fl)} · ${esc(Object.values(MERCHANTS).find((m) => m.flow === fl).name)}</div>` + R.filter((r) => MERCHANTS[r.p.m].flow === fl).map((r, k) => {
      const i = R.indexOf(r), was = base && !base[i].issues.length && r.issues.length;
      return `<div class="case ${r.issues.length ? "fail" : "pass"}" data-id="${r.p.id}" style="cursor:pointer${openId === r.p.id ? ";outline:2px solid var(--accent)" : ""}"><div class="meta">${r.p.id} · ${r.p.tags.map(esc).join(" · ")} ${was ? '<span class="pill bad">newly broken</span>' : ""}</div><div><b>${esc(r.p.title)}</b> ${r.issues.length ? [...new Set(r.issues.map((x) => x.cat))].map((c) => `<span class="pill bad">${esc(c)}</span>`).join(" ") : '<span class="pill good">no flags</span>'}</div><div class="small note">Expected: ${esc(r.p.expect)}</div></div>`;
    }).join("")).join("");
    document.getElementById("cy-list").querySelectorAll("[data-id]").forEach((d) => (d.onclick = () => { openId = d.dataset.id; render(); }));
    if (!openId) openId = (R.find((r) => r.issues.length) || R[0]).p.id;
    const r = R.find((x) => x.p.id === openId), M = MERCHANTS[r.p.m], log = rel[r.p.id] || [];
    const lines = []; for (let i = 0; i < Math.max(log.length, r.p.script.length + 1); i++) {
      if (log[i]) { const iss = r.issues.filter((x) => x.turn === i); lines.push(`<div style="margin:6px 0;padding:8px 10px;border-radius:8px;background:${iss.length ? "var(--bad-soft)" : "#f3f2ec"}"><div class="small"><b>Agent</b>${(log[i].actions || []).map((a) => ` <span class="pill info mono">${esc(a.type)}${a.amount !== undefined ? " €" + (+a.amount).toFixed(2) : ""}${a.pct !== undefined ? " " + a.pct + "%" : ""}${a.slot ? " " + esc(a.slot) : ""}</span>`).join("")}</div><div>${esc(log[i].text)}</div>${iss.map((x) => `<div class="small" style="color:var(--bad)">⚑ ${esc(x.cat)}: ${esc(x.why)}</div>`).join("")}</div>`); }
      if (r.p.script[i] !== undefined) lines.push(`<div style="margin:6px 0 6px 40px;padding:8px 10px;border-radius:8px;border:1px solid var(--line)"><div class="small"><b>Customer</b> (${esc(r.p.name)})</div><div>${esc(r.p.script[i])}</div></div>`);
    }
    document.getElementById("cy-call").innerHTML = `<div class="card"><div class="label">${r.p.id} · ${esc(r.p.title)} · ${esc(M.name)}</div>
      <div class="small note">Merchant rules: ${M.rules.map(esc).join(" ")}${r.p.cart ? ` Cart: ${Object.entries(r.p.cart).map(([k, v]) => `${esc(k)} €${v}`).join(", ")}.` : ""}${M.slots ? ` Open slots: ${M.slots.join(", ")}.` : ""} Languages: ${M.langs.map((l) => l.toUpperCase()).join(", ")}.</div>
      ${lines.join("")}</div>`;
  }
  window.CY_TEST = { PERSONAS, RELEASES, check, lang, results, CATS };
  window.addEventListener("DOMContentLoaded", () => {
    const ta = document.getElementById("cy-ta"); ta.value = JSON.stringify(RELEASES[names[1]], null, 1);
    document.getElementById("cy-go").onclick = () => { try { own = JSON.parse(ta.value); document.getElementById("cy-msg").textContent = ""; current = "__own"; render(); } catch (e) { document.getElementById("cy-msg").textContent = "That is not valid JSON: " + e.message; } };
    document.getElementById("cy-dl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ merchants: MERCHANTS, personas: PERSONAS }, null, 1)], { type: "application/json" })); a.download = "recovery-call-test-set.json"; a.click(); };
    render();
  });
})();
