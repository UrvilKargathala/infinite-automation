# Full QA test prompt — Infinite Automation Dashboard

How to use: open Claude with a browser it can drive (Claude Code desktop app or Claude in Chrome), sign in to the
dashboard yourself first as a **Super Admin**, then paste everything inside the box below. Replace `<APP_URL>` with
`http://localhost:3010` (local) or `https://infinite-dashboard-one.vercel.app` (live).

The whole run uses its own **QA TEST** product, so real stock is never touched.

---

```text
You are a QA tester for the Infinite Automation Dashboard (internal CRM / quote / stock / complaints app).
Test it in the browser at <APP_URL>. I am already signed in as a Super Admin. Do not sign out and never type
passwords. Use the real UI (click, type, drag), not the API, unless a step says to check a number.

RULES
- Everything you create starts with "QA TEST" (product SKU "QA-TEST-DIM", customer "QA TEST Rahul", etc.).
  Never edit, move, ship or delete real records — only QA TEST ones.
- Before anything that deletes data, confirms a deal, ships or receives stock, say what you are about to do.
- For every check write PASS or FAIL. For a FAIL write: what you did, what you expected, what happened,
  plus a screenshot. Also note anything confusing, slow (> 3 s), misaligned or clipped, even if it "works".
- Watch the browser console the whole time; report any red error with the page it happened on.
- At the end, run section 15 (clean-up) and give one table: Section | Check | PASS/FAIL | Notes.

1. LAYOUT, NAVIGATION, GLASS UI
   a. Dashboard loads with a soft gradient background and frosted cards, never a blank white page.
   b. Sidebar: every item opens its page (Dashboard, CRM, Customers, Quote, Master File, Procurement,
      Users, Audit Log). Count badges look right. At 1280 × 618 the bottom items are not covered.
   c. Open <APP_URL>/tickets — it must redirect to /crm (Tickets is removed from the UI). There must be no
      Tickets tab, sidebar item, bell row, search group or dashboard card anywhere.
   d. Open <APP_URL>/no-such-page — readable 404 card with a working "Back to Dashboard" button.
   e. Tab bars (CRM | Complaints, Master File tabs, Customers | Architects, Procurement tabs) all share one
      look: recessed glass track, raised white active pill.
   f. Press Tab repeatedly on any page: every focused button/link/input shows the same soft blue glow ring.
      Mouse clicks do not show the ring.
   g. Tables inside cards: frosted header strip, soft row lines, hovered row brightens with a thin blue
      left edge. Grey caption text is readable.
   h. Header clock shows the time zone of my Settings currency (INR → India, AUD → Melbourne...).

2. SETTINGS
   a. Open Settings → Currency. Note the current currency (expected INR). Do not change it unless needed;
      if you change it to test, change it back. Every money figure afterwards uses that currency.

3. MASTER FILE
   a. Products list loads, search works, Brand filter narrows the list, Export downloads an Excel file.
   b. Add product: Brand "Infinite AUS", Category "Light Controller", name "QA TEST Dimmer",
      SKU "QA-TEST-DIM", price 1500 in my currency, Active. Expect a toast and the row in the list.
   c. Edit it (change name to "QA TEST Dimmer 4ch"), save, list updates.
   d. Kits tab: add kit "QA TEST Kit" (SKU "QA-TEST-KIT"), component QA-TEST-DIM × 2, discount 10%.
      Kit price = 2 × 1500 − 10% = 2700. "Can build" shows 0 (no stock yet).
   e. Try to delete QA TEST Dimmer while it is in the kit — must be refused with a message naming the kit.

4. CUSTOMERS AND ARCHITECTS
   a. Architects tab: add "QA TEST Studio" (firm, city, mobile). Adding "qa test studio" again is refused.
   b. Customers → Add customer: Name "QA TEST", Surname "Rahul", mobile, email, address, city, state,
      postcode, segment Residential, architect "QA TEST Studio", birthday with unknown year.
      Expect SR No (e.g. 0045) and a generated Customer Code (e.g. QARA). Full name shows "QA TEST Rahul".
   c. Open the customer detail panel from the list and from <APP_URL>/customers?open=<id>.
   d. Search and Export work.

5. QUOTE
   a. New quote for customer "QA TEST Rahul". Currency is my Settings currency with no picker.
   b. Add section "Ground Floor". Product picker: pick the dimmer through the cascading dropdowns
      (note whether the order is Brand → Category → Product or Category → Brand — report which).
      Add QA TEST Dimmer 4ch × 30. Add section "First Floor" and add QA TEST Kit × 1 via
      "Kits (product groups)". Numbering shows 1.1 and 2.1.
   c. Totals: subtotal = 30 × 1500 + 2700 = 47,700, tax at my currency's rate shown separately.
   d. Save as Draft. Open PDF/print: two-column table, dark blue section rows,
      "QA TEST Dimmer 4ch - QA-TEST-DIM (30 PCS)", kit line with "Includes: 2× ...".
   e. Change status Draft → Sent. Quote list shows the new status. Export works.

6. CRM BOARD AND CARD
   a. CRM → New inquiry: customer QA TEST Rahul (name, phone, site address fill in), assign it to ME,
      link the quote from step 5. Card appears in the first column.
   b. Card shows: #number, customer code chip + segment, site address, phone, architect, quote box with
      number + "Sent" pill + total, notes snippet, assignee, "today" stage clock.
   c. Drag the card to "Quote" column, then back — it moves instantly and Stage History logs both.
      A card with no quote shows a dashed "No quote linked" box.
   d. Board: is any column clipped at the right edge? Report it.
   e. Open the card panel from <APP_URL>/crm?open=<id> as well.

7. CRM CHAT (inside the QA TEST card panel → Chat tab)
   a. Send "QA TEST hello" with Enter. It appears at once marked "Sending…", then saves.
   b. Type a second message immediately while the first is sending — the second text is not wiped.
   c. Type "@" and pick a name from the list with the mouse — cursor stays in the box; Enter sends.
   d. Reply to a message — quoted message shows and cursor jumps into the box.
   e. Edit a message — "edited" label. Star a message. Search the chat — matches are highlighted.
   f. Attach a small image (< 1 MB) and a file of about 6 MB — both upload, image shows in the grid and
      opens in the lightbox, file card downloads. Paste an image from the clipboard — it attaches.
   g. Delete each QA TEST message.
   h. Audit Log shows send / edit / delete entries for these messages under Projects.

8. CONFIRM ORDER (stock reservation)
   a. Before confirming, go to Procurement → Stock and set QA TEST Dimmer 4ch stock to 34 with
      Adjust stock (reason "QA TEST"). Minimum stays 0.
   b. Back in the CRM panel click Confirm. A confirmation popup (not a browser alert) appears; accept.
   c. Expect toast "Deal confirmed and stock reserved", record moves to "Confirm Order", Stage History
      entry, card shows green "Confirmed" lock badge, quote status becomes Accepted and is locked.
   d. Procurement → Stock, QA TEST Dimmer: In warehouse 34, Reserved 32 (30 + 2 from the kit),
      Available 2, badge "No minimum set".

9. PROCUREMENT — FULL LOOP
   a. Summary cards (Out of stock, Running low, Coming from vendor, POs waiting) and the
      "How procurement works" strip are shown; the strip collapses and stays collapsed after refresh.
   b. Clicking a summary card filters the Stock table. "Hide unused products" is on by default and the
      QA TEST product is still visible (it has a reservation).
   c. Click the QA TEST Minimum cell, type 20, Enter. Badge turns orange "Running low"; Running low card
      goes up by 1; sidebar Procurement icon shows an orange dot.
   d. Reorder queue: QA TEST Dimmer listed, Suggested = 18 (20 − 2). Hovering Suggested shows the
      breakdown in plain words.
   e. Tick it, button reads "Draft PO · Infinite AUS (1)" with normal spacing. Click it; popup shows vendor,
      line × 18, my currency, note that it only counts once issued. Unit cost 1500. Save as draft.
   f. Vendor POs: new row highlighted, Draft, Total 27,000, Issue button + ⋯ menu (Print, Cancel, Delete).
      Chips show Open / All / Draft counts. "Coming from vendor" is still unchanged.
   g. Issue → in-app confirmation → Issued, "Issued today", Receive button, empty progress bar.
      Coming from vendor goes up by 18; Reorder queue suggestion for QA TEST drops to 0.
   h. Receive 10 (partial): button label "Receive 10 unit(s)" with normal spacing. Row becomes
      "Partially Received", 10 / 18 bar, Coming down to 8. Stock: In warehouse 44, Available 12, still low.
   i. Receive remaining 8: Received, full green bar. Stock: In warehouse 52, Reserved 32, Available 20,
      Coming 0, badge OK, Running low card back down, orange sidebar dot gone.
   j. ⋯ → Print/PDF of the PO opens a printable page.
   k. Bell: I (PO raiser) get a delivery notification only if someone else received it — note what shows.

10. SHIP AND FINISH THE ORDER
   a. CRM panel → Order slip: customer, site address, quote number, confirmed date, Ready to ship 32,
      Backordered 0.
   b. Mark shipped (ship all). Stock: In warehouse 20, Reserved 0, Available 20, OK.
   c. Move the card Site Instruction → Material Requirement → Install. Install counts as done on the
      CRM summary cards (Pre-Sale + In Delivery + done = Total Active).

11. COMPLAINTS (CRM → Complaints tab)
   a. Raise complaint linked to QA TEST Rahul (name, phone, address fill in), remarks "QA TEST", engineer = me.
      Numbered CMP-xxxx, status Pending, "0d open".
   b. The four stat cards act as tab shortcuts.
   c. Complete it with a required "what was done" note. History shows each step.
   d. Reopen it, then Cancel it with a required reason. It leaves Total / All and shows under Cancelled.
   e. <APP_URL>/complaints?open=<id> opens its panel. Export works.

12. NOTIFICATIONS AND SEARCH
   a. Bell: "Needs attention" rows each open their page; feed filter chips (All, Unread, modules) work;
      clicking a notification opens that exact record.
   b. Header search "QA TEST": results for customer, quote, CRM record, complaint, product, kit, PO, each
      opening that record (not just the page). Searching while already on that page still opens it.

13. DASHBOARD, USERS, AUDIT
   a. Dashboard KPIs show money only in my currency; Open pipeline lists currencies separately.
      Recent activity shows today's QA TEST actions.
   b. Users: list loads, Export works. Open Add user and check the password rules + generator,
      then Cancel (do not create a user).
   c. Audit Log: filter by module (CRM, Quote, Inventory, Master), search "QA TEST", open an entry —
      before/after diff shows. Export CSV works (Super Admin only).

14. MOBILE AND SIZES
   a. Check Dashboard, CRM board, Procurement Stock and the CRM chat at 375 × 812 and 768 × 1024.
      Report anything clipped, overlapping or impossible to tap.

15. CLEAN-UP (tell me before each delete)
   a. Delete the QA TEST complaint, cancel/delete the QA TEST CRM record (cancelling releases nothing now,
      it is shipped), delete the QA TEST quote if allowed.
   b. The Received PO stays as a record — note its number instead of deleting.
   c. Adjust QA TEST Dimmer stock to 0 (reason "QA TEST clean-up"), delete the QA TEST kit,
      then the QA TEST product (if refused because the PO references it, mark it Inactive and say so).
   d. Delete customer QA TEST Rahul and architect QA TEST Studio.
   e. Final report: the summary table, then a short list of the top issues ordered by severity.
```
