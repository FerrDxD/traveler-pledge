import type { GameEvents } from '../../src/core/Events';

const valid: GameEvents['enemy:killed'] = { enemyId: 'slime-1', defId: 'slime' };
void valid;

// @ts-expect-error event names are a closed union
type InvalidEvent = GameEvents['enemy:spawned'];
// @ts-expect-error enemy:killed requires both string identifiers
const invalidPayload: GameEvents['enemy:killed'] = { enemyId: 3 };
void (null as unknown as InvalidEvent);
void invalidPayload;
