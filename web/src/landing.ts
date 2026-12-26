import './fonts.ts';
import './style.css';
import { el, wireCopyButtons } from './dom.ts';
import { startExamples } from './examples.ts';
import { startHero } from './hero.ts';
import { ScrollTrigger, startEntrances, startSmoothScroll, wirePause } from './motion.ts';
import { startSheet } from './sheet.ts';
import { startShortPayment } from './short.ts';
import { loadWalk, startWalk } from './walk.ts';

wirePause();
const lenis = startSmoothScroll();
startWalk(lenis);
startSheet();
startShortPayment();
startExamples();
wireCopyButtons(el('copy-status'));
startEntrances('.sheet, .editor, table, .term, .readers h2, .short h2, .build h2, .proof h2, .trust h2');
// The first screen changes height with its messages, which moves every pinned scene below it.
new ResizeObserver(() => ScrollTrigger.refresh()).observe(el('order'));
void startHero().then(loadWalk);
