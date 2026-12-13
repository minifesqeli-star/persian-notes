import { createTouchNavigation, hasPenContact, routePenInput } from '../components/pen/penInput';
import { penStore } from '../components/pen/penStore';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function equal(actual: unknown, expected: unknown, message: string) {
  check(JSON.stringify(actual) === JSON.stringify(expected), message + ': ' + JSON.stringify(actual));
}
const input = (pointerType: string, button = 0, buttons = 1) => ({ pointerType, button, buttons });
equal(routePenInput(input('pen'), 'auto', 'menu'), 'draw', 'Pen tip draws');
equal(routePenInput(input('touch'), 'auto', 'menu'), 'navigate', 'Automatic touch navigates');
equal(routePenInput(input('touch'), 'pen-touch', 'menu'), 'draw', 'Finger ink requires opt-in');
equal(routePenInput(input('mouse'), 'auto', 'menu'), 'draw', 'Mouse drawing fallback');
equal(routePenInput(input('mouse'), 'pen', 'menu'), 'ignore', 'Pen-only mode is strict');
equal(routePenInput(input('mouse', 2, 2), 'auto', 'menu'), 'ignore', 'Mouse right click is not a stylus button');
equal(routePenInput(input('pen', 5, 0), 'auto', 'menu'), 'erase', 'Reported inverted pen erases');
equal(routePenInput(input('pen', 0, 32), 'auto', 'menu'), 'erase', 'Reported eraser buttons mask takes priority');
equal(routePenInput(input('pen', 2, 2), 'auto', 'menu'), 'menu', 'Barrel button opens quick menu');
equal(routePenInput(input('pen', 0, 3), 'auto', 'eraser'), 'erase', 'Configured barrel button selects temporary eraser');
equal(routePenInput(input('pen', 2, 2), 'auto', 'off'), 'ignore', 'Disabled barrel button causes no ink');
equal(routePenInput(input('pen', 2, 3), 'auto', 'off'), 'draw', 'Disabled barrel button does not swallow normal tip contact');

check(!hasPenContact({ pressure: 0, buttons: 2 }), 'Hovering with the barrel button held cannot erase');
check(hasPenContact({ pressure: 0.3, buttons: 2 }), 'Pressure indicates real tip contact while barrel button is held');
check(hasPenContact({ pressure: 0, buttons: 3 }), 'Primary button mask covers pens that omit pressure');

const position = (x: number, y: number) => ({ x, y });
const nav = createTouchNavigation();
check(nav.begin(1, position(100, 100), false, false).consume, 'One finger is captured for navigation');
check(!nav.move(1, position(104, 100)).motion, 'Resting hand movement stays below threshold');
equal(nav.move(1, position(112, 100)).motion, { x: 112, y: 100, dx: 12, dy: 0, scale: 1 }, 'One finger pans after threshold');
check(!nav.interrupt(), 'Pen down cancels a touch pan without discarding pen ink');
equal(nav.move(1, position(190, 100)), { consume: true }, 'Contact that started before pen remains blocked');
check(nav.begin(2, position(150, 100), true, true).consume, 'Touch starting while pen owns the surface is blocked');
check(nav.finish(1) && nav.finish(2), 'Blocked touches finish without reaching the ink surface');

equal(nav.begin(4, position(100, 100), true, false).consume, false, 'Explicit finger mode allows a single draft');
equal(nav.begin(5, position(120, 100), true, false), { consume: true, cancelInk: true, capture: [4, 5] }, 'Second finger claims the draft for pinch');
equal(nav.move(5, position(140, 100)).motion, { x: 120, y: 100, dx: 10, dy: 0, scale: 2 }, 'Pinch reports the new centroid and scale');
check(nav.begin(6, position(200, 200), true, false).consume, 'Extra contact is blocked');
check(nav.finish(5), 'Pinch contact finishes inside navigation');
equal(nav.move(4, position(110, 110)).motion, { x: 110, y: 110, dx: 10, dy: 10, scale: 1 }, 'Remaining finger pans without restarting ink');
nav.clear();
equal(nav.move(4, position(120, 120)), { consume: false }, 'Blur or mode change clears old contacts');

penStore.set({ tool: 'pencil' });
penStore.set({ tool: 'eraser', width: 7 });
penStore.set({ tool: 'marker' });
equal(penStore.previousTool(), 'eraser', 'Previous writing tool is available');
equal(penStore.eraserWidth(), 7, 'Temporary eraser uses independent eraser preset');
equal(penStore.get().tool, 'marker', 'Temporary eraser lookup keeps selected tool');
console.log('Phase 4 input checks passed: modality, buttons, palm interruption, touch takeover, pinch, and eraser preset');
