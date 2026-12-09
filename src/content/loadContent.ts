import areas from '../data/areas.json';
import attacks from '../data/attacks.json';
import combat from '../data/combat.json';
import dialogs from '../data/dialogs.json';
import enemies from '../data/enemies.json';
import equipment from '../data/equipment.json';
import items from '../data/items.json';
import notes from '../data/notes.json';
import quests from '../data/quests.json';
import recipes from '../data/recipes.json';
import statuses from '../data/status-effects.json';
import { ContentRepository } from './ContentRepository';

export function loadContent(): ContentRepository {
  return ContentRepository.create({
    items,
    equipment,
    enemies,
    attacks,
    statuses,
    recipes,
    quests,
    notes,
    dialogs,
    areas,
    combat,
  });
}
