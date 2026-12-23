# Design references

## Proposed redesign: the canal lock

Opened on 23 December 2026, before the preview was built. The preview is not in the product yet. Nothing was downloaded into the project.

| Reference | Seen | Taken |
|---|---|---|
| [Welland Canal Illustration](https://dribbble.com/shots/7078323-Welland-Canal-Illustration), Harrison Schell | Lock chambers in perspective, flat light, few colours | The canal cut open along its length, with solid earth below |
| [Water Lock Diagram](https://dribbble.com/shots/4813911-Water-Lock-Diagram), Harrison Schell | Section view, gates, two water levels step by step | One boat and one gate explain the order of events |
| [Neon Narrowboat](https://dribbble.com/shots/3766164-Neon-Narrowboat), Daniel Yeomans | Side-on narrowboat, strong red, turquoise water | The boat's side is a readable surface, so the pass and address are painted there |
| [Wyrley & Essington Canal](https://dribbble.com/shots/832879-Wyrley-Essington-Canal), Mike Jones | Canal signwriting in slab letters | Slab headings on painted boards |
| [Marlune Ocean Data](https://dribbble.com/shots/27980833-Website-Design-Marlune-Ocean-Data), TKV Creatographics (thumbnail only) | A headline partly under water | Water as the divider between what can and can't be read |

Opaque navy water is Zcash and clear turquoise water is BNB Chain. The ZEC crate leaves the boat on the Zcash side, because the coin never crosses. Pinterest refused the request and Behance showed a CAPTCHA, so neither was used.

## Current page

The page's first redesign was done before this collection, so these did not shape it. They are a check on the current page (see screenshot-desktop.png) and a source for small refinements. Each link below was opened on 20 December 2026. Nothing was downloaded.

## 1. Verdiqt, "Sign and tear the lock ticket" (Awwwards)

https://www.awwwards.com/inspiration/sign-and-tear-the-lock-ticket-verdiqt

Seen: a form ends in a ticket with a dashed tear line and two notches. The stub is marked "PULL". In the preview video it comes away and the main part stays.

Take: the tear is the moment of commitment. It happens once, in response to the user, and leaves a changed object behind.

Zatgate does differently: our tear is not a lock-in reward. It separates two audiences, so both halves stay on screen and readable. No pull gesture is required to pay, and there is no motion for people who ask for reduced motion.

## 2. Jimmy Wilson, "Ticket Stub Detail" (Dribbble)

https://dribbble.com/shots/1362306-Ticket-Stub-Detail

Seen: a red stub set in one condensed face. Section, row and seat are very large with tiny captions, split by thin rules. The serial number runs along the edge.

Take: a stub has a clear order of reading. The few facts a person needs are large, and the reference numbers are present but quiet.

Zatgate does differently: we keep horizontal text, our own type and the cream and green palette, with no background pattern. The pass name can grow, while the address and memo hash stay small and in monospace because they are data to be checked.

## 3. Milos Bojkovic, "The Bureau" visual identity (Dribbble)

https://dribbble.com/shots/18191618-The-Bureau-visual-identity

Seen: a wordmark built from black redaction bars on cream. Bars and visible words share one line height and one block width, so the hidden parts read as removed text.

Take: a redaction looks like a redaction when the bar sits exactly where the words would be, at their height and on their baseline.

Zatgate does differently: the bars carry a real meaning, so each keeps a readable "Private" label and the text a screen reader gets. They all have the same length on purpose: the width must not hint at the length of the hidden value.

## 4. Otitoola Emmanuel, "Event checkout" (Dribbble)

https://dribbble.com/shots/24235875-Event-checkout

Seen: a light checkout with the form on the left and an order summary card on the right. The total and the button to continue sit together in that card.

Take: the price should be readable at the point where the person commits.

Zatgate does differently: there is no account, contact form, countdown, coupon or marketing checkbox. The buyer gives one BSC address, and the right column shows who can read what in place of a price breakdown.

## Suggested refinements, at most three

1. Line up the "Private" bars with the text rows of the public half, with the same height and baseline. In the screenshot the Memo label is set in a different, monospaced face from the other two; make all three match.
2. Give the public half a reading order: the pass name larger, the owner address and memo hash unchanged and quiet.
3. Show the selected amount next to the action, for example "Preview the order, 0.001 TAZ". Optional and separate: when the order is previewed, let the lower half shift a few pixels along the perforation once, with no movement under reduced motion.

Note on sources: Behance asked for a CAPTCHA, so no Behance project is cited.

## Hero background

The moving rows of ciphertext with a sweeping viewing key come from how Zcash shielded notes work, not from a reference site. Added after the collection above.
