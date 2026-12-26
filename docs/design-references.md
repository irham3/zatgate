# Design references

## The concrete lock (current design)

Opened on 26 December 2026 at 1280x800, first screen only. Nothing was downloaded into the project.

| Reference | Seen | Taken |
|---|---|---|
| [Better Stack](https://betterstack.com/) | Large left headline, one lit object behind it, thin frames | One physical scene carries the first screen, and the rest stays quiet |
| [T3 Code](https://t3.codes/) | Product windows layered over each other, almost no colour | Real product windows sit on top of the scene |
| [Stripe Checkout](https://stripe.com/payments/checkout) | A checkout beside its results | The checkout and its outcome are shown side by side |
| [Polar](https://polar.sh/) | Neutral developer billing page, few words | Short copy, one action per state |

Type is Radio Canada Big, with Spline Sans Mono for code and data. Icons are Phosphor. The lock on the landing page is modelled in Blender and rendered with Cycles, and the checkout plays the same films. GSAP ScrollTrigger drives the pinned walk, Motion handles what enters or swaps, and Lenis the page scroll.

The render uses scanned CC0 materials: [concrete_wall_006](https://polyhaven.com/a/concrete_wall_006) and [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) from Poly Haven, and [Metal012](https://ambientcg.com/view?id=Metal012) from ambientCG.

### What each object stands for

| Object in the scene | Real thing | What its movement means |
|---|---|---|
| Dark, opaque water | Zcash's shielded pool | You can't see into it |
| Clear water | BNB Chain | Anyone can see the bed |
| Boat | The order | Moving right is the order going through |
| Teal container | The payment | The crane sets it on the quay on the Zcash side, and it stays there. The full event pass carries three |
| Cabin on the quay | The merchant's watcher | Nothing moves it |
| Second gate | The contract's check | It opens once the order is accepted |
| Card on the deck | The pass | It is the only thing that leaves on the BNB Chain side |

Teal is used for the private payment: the container, the pay button and the paid amount. It also colours the lower half of the logo.

## The painted canal (23 December 2026)

Opened on 23 December 2026, before the design was built. Nothing was downloaded into the project.

| Reference | Seen | Taken |
|---|---|---|
| [Welland Canal Illustration](https://dribbble.com/shots/7078323-Welland-Canal-Illustration), Harrison Schell | Lock chambers in perspective, flat light, few colours | The canal cut open along its length, with solid earth below |
| [Water Lock Diagram](https://dribbble.com/shots/4813911-Water-Lock-Diagram), Harrison Schell | Section view, gates, two water levels step by step | One boat and one gate explain the order of events |
| [Neon Narrowboat](https://dribbble.com/shots/3766164-Neon-Narrowboat), Daniel Yeomans | Side-on narrowboat, strong red, turquoise water | The boat's side is a readable surface, so the pass and address are painted there |
| [Wyrley & Essington Canal](https://dribbble.com/shots/832879-Wyrley-Essington-Canal), Mike Jones | Canal signwriting in slab letters | Slab headings on painted boards |
| [Marlune Ocean Data](https://dribbble.com/shots/27980833-Website-Design-Marlune-Ocean-Data), TKV Creatographics (thumbnail only) | A headline partly under water | Water as the divider between what can and can't be read |

Opaque navy water is Zcash and clear turquoise water is BNB Chain. The ZEC crate leaves the boat on the Zcash side, because the coin never crosses. Pinterest refused the request and Behance showed a CAPTCHA, so neither was used.

### What each object stood for

| Object in the scene | Real thing | What its movement means |
|---|---|---|
| Navy, opaque water | Zcash's shielded pool | You can't see into it |
| Turquoise, clear water | BNB Chain | Anyone can see the bed |
| Boat and the person on it | The buyer and their order | Moving right is the order going through |
| ZEC crate | The payment, 0.001 ZEC each | It is lifted off on the Zcash side and stays there |
| Striped cover | Encryption | Drawn over the cargo when an outsider looks |
| Person with the lantern, by the house | The merchant's watcher and its viewing key | The lantern grows when the merchant reads |
| Gate | The merchant's check | It opens for a full, unused payment |
| Stall | The shop's contract | The pass leaves it only after the check |
| Pass card | The minted token | It lands on the boat |
| Three people on the bank | Anyone reading BNB Chain | They wave when their column is selected |
| Trees, hills, ducks, smoke, wheels | Nothing | Background |

### Cold read

Readers were fresh agents who saw only neutral screenshots of the first screen, desktop and phone. "Covered" means the logo, headline and intro were hidden.

| Round | Product | Who it is for | Subject when covered | What confused them |
|---|---|---|---|---|
| 1, design preview | Right | Right | Right: private ZEC checkout, public pass | What the pass is for, an unlabelled slider, "Pay" against "Try the checkout", the boat cut off on a phone |
| 2, built site | Right | Right | Right, same as above | "Pass is at" as a label, what the day pass opens, no merchant label on a phone |

After round 1 the button became "Watch a payment", the slider got a label and the phone view got wider. After round 2 the row became "Pass holder" and the first line says the shop sells event passes. These last wording changes were not read again. Wrong or unsure guesses that remain: whether the merchant and the contract are one party, and what the wheels do.

## The previous ticket design

These were collected for the ticket page that the canal replaced. Each link below was opened on 20 December 2026. Nothing was downloaded.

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

Note: Behance asked for a CAPTCHA, so no Behance project is cited.
