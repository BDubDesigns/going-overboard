/**
 * The "New item!" card: a pop-up for anything you're handed or find for the first time, reused for every
 * item. It shows the item's picture, its name and one line about it, over a dimmed screen, until you tap
 * its button (or press Space, Enter or Esc). DOM only: the words come from the caller (src/data).
 */

export interface ItemCardShow {
  /** The item's picture: an inline <svg> (the view's item icons). */
  icon: string;
  name: string;
  about?: string;
}

export interface ItemCard {
  show(item: ItemCardShow, onClose?: () => void): void;
  /** Closes it as if its button was pressed (runs onClose). */
  close(): void;
  readonly on: boolean;
}

export function createItemCard(doc: Document, words: { title: string; ok: string }): ItemCard {
  const wrap = doc.createElement('div');
  wrap.className = 'icard-wrap hide';
  wrap.dataset['ui'] = '';
  const card = doc.createElement('div');
  card.className = 'icard';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  const title = doc.createElement('div');
  title.className = 'icard-title';
  title.textContent = words.title;
  const pic = doc.createElement('div');
  pic.className = 'icard-pic';
  const name = doc.createElement('h2');
  name.className = 'icard-name';
  const about = doc.createElement('p');
  about.className = 'icard-about';
  const ok = doc.createElement('button');
  ok.className = 'icard-ok';
  ok.textContent = words.ok;
  card.append(title, pic, name, about, ok);
  wrap.appendChild(card);
  doc.body.appendChild(wrap);
  card.setAttribute('aria-label', words.title);

  let open = false;
  let done: (() => void) | undefined;

  const api: ItemCard = {
    show(item, onClose) {
      pic.innerHTML = item.icon;
      name.textContent = item.name;
      about.textContent = item.about ?? '';
      about.classList.toggle('hide', !item.about);
      done = onClose;
      open = true;
      wrap.classList.remove('hide');
      card.classList.remove('in');
      card.getBoundingClientRect(); // restart the pop-in animation
      card.classList.add('in');
    },
    close() {
      if (!open) return;
      open = false;
      wrap.classList.add('hide');
      const cb = done;
      done = undefined;
      cb?.();
    },
    get on() {
      return open;
    },
  };
  // pointerdown, like the game's other buttons, so a tap closes it at once on a phone
  ok.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    api.close();
  });
  ok.addEventListener('click', (e) => {
    if (e.detail === 0) api.close();
  });
  doc.defaultView?.addEventListener(
    'keydown',
    (e) => {
      if (!open || !(e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      api.close();
    },
    true,
  );
  return api;
}
