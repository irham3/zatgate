import './fonts.ts';
import './style.css';
import './scene.css';
import { el, wireCopyButtons } from './dom.ts';
import { startExamples } from './examples.ts';
import { startHero } from './hero.ts';
import { startEntrances, startSmoothScroll } from './motion.ts';
import { startSheet } from './sheet.ts';
import { startSystems } from './systems.ts';
import { startWalk } from './walk.ts';

const lenis = startSmoothScroll();
startWalk(lenis);
startSheet();
startExamples();
startSystems();
wireCopyButtons(el('copy-status'));
startEntrances('.sheet, .editor, .term, .readers h2, .build h2, .service h2');
startHero();
