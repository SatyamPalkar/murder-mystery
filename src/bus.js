// The only channel between the world and the screens. Event names are listed in design/tech.md.
const handlers = new Map();

export const bus = {
  on(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn); },
  off(name, fn) { handlers.get(name)?.delete(fn); },
  emit(name, data) { for (const fn of [...(handlers.get(name) || [])]) fn(data); },
};
