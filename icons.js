// Original simple SVG icons for each crop (not game art). viewBox 0 0 32 32.
const ICONS = {
  carrot: `
    <path d="M9 12 L23 10 L13 29 Z" fill="#f08a24" stroke="#a85512" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M13 15 l4 -.6 M12.5 19 l3 -.5 M13.5 23 l2 -.3" stroke="#a85512" stroke-width="1.1" stroke-linecap="round"/>
    <path d="M16 11 C13 6 11 5 9 3 M16.5 11 C17 6 17 4 18 2 M17 11 C20 7 22 6 25 5" stroke="#4f9a3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`,
  pumpkin: `
    <ellipse cx="16" cy="19" rx="13" ry="10" fill="#e0601b" stroke="#8f3a0c" stroke-width="1.2"/>
    <ellipse cx="16" cy="19" rx="6" ry="10" fill="none" stroke="#8f3a0c" stroke-width="1.2"/>
    <path d="M16 9 C16 6 17 4 19 3" stroke="#4f7a2a" stroke-width="2.6" fill="none" stroke-linecap="round"/>`,
  corn: `
    <ellipse cx="16" cy="14" rx="6" ry="11" fill="#f2d03b" stroke="#a88a12" stroke-width="1.2"/>
    <path d="M12 8 h8 M11 12 h10 M11 16 h10 M12 20 h8 M14 4 v20 M18 4 v20" stroke="#c9a21a" stroke-width=".9"/>
    <path d="M16 30 C9 26 7 20 9 13 C11 20 13 23 16 25 C19 23 21 20 23 13 C25 20 23 26 16 30 Z" fill="#6aa84f" stroke="#3f7a2a" stroke-width="1.1"/>`,
  asparagus: `
    <path d="M10 30 L11 9 Q11.5 5 12.5 9 L13.5 30 Z" fill="#7fb84a" stroke="#3f7a2a" stroke-width="1"/>
    <path d="M15 30 L15.5 5 Q16.5 1 17.5 5 L18 30 Z" fill="#8fc85a" stroke="#3f7a2a" stroke-width="1"/>
    <path d="M19.5 30 L20.5 10 Q21.5 6 22.5 10 L22.5 30 Z" fill="#7fb84a" stroke="#3f7a2a" stroke-width="1"/>
    <path d="M9 24 h15" stroke="#9c6b3a" stroke-width="2.4"/>`,
  potato: `
    <path d="M6 18 C4 10 12 5 19 7 C27 9 30 16 26 22 C22 28 9 27 6 18 Z" fill="#c09060" stroke="#7a5530" stroke-width="1.2"/>
    <circle cx="12" cy="14" r="1.1" fill="#7a5530"/><circle cx="20" cy="12" r="1.1" fill="#7a5530"/>
    <circle cx="17" cy="20" r="1.1" fill="#7a5530"/><circle cx="23" cy="18" r="1" fill="#7a5530"/>`,
  eggplant: `
    <path d="M20 9 C27 11 28 22 21 28 C15 32 6 28 6 22 C6 16 12 15 14 12 C15 10 17 8 20 9 Z" fill="#7b4fa8" stroke="#46276a" stroke-width="1.2"/>
    <path d="M13 12 C16 8 21 7 24 10 C22 10 21 11 20 12 C18 11 16 11 13 12 Z" fill="#5a9a3a" stroke="#3f7a2a" stroke-width="1"/>
    <path d="M21 8 L24 3" stroke="#3f7a2a" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M10 20 C10 18 11 17 12 16" stroke="#b08ad8" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  tomato: `
    <circle cx="16" cy="18" r="11" fill="#e03b3b" stroke="#8c1a1a" stroke-width="1.2"/>
    <path d="M16 9 L13 6 L15 10 L9 9 L14 11.5 L12 14 L16 12 L20 14 L18 11.5 L23 9 L17 10 L19 6 Z" fill="#4f9a3a" stroke="#2f6a22" stroke-width=".8" stroke-linejoin="round"/>
    <path d="M10 17 C10 14 12 13 13 12.5" stroke="#ff9a8a" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  watermelon: `
    <path d="M3 12 A13 13 0 0 0 29 12 Z" fill="#3fa35b" stroke="#22683a" stroke-width="1.2"/>
    <path d="M5.5 12 A10.5 10.5 0 0 0 26.5 12 Z" fill="#e8475a"/>
    <circle cx="11" cy="16" r="1" fill="#2a1a1a"/><circle cx="16" cy="19" r="1" fill="#2a1a1a"/><circle cx="21" cy="16" r="1" fill="#2a1a1a"/>`,
  dragonfruit: `
    <ellipse cx="16" cy="18" rx="10" ry="11" fill="#e0478f" stroke="#8a1f55" stroke-width="1.2"/>
    <path d="M9 12 L5 9 L11 10 Z M23 12 L27 9 L21 10 Z M8 20 L3 20 L8 17 Z M24 20 L29 20 L24 17 Z M13 27 L10 31 L15 28 Z M19 27 L22 31 L17 28 Z M16 7 L16 2 L18 8 Z" fill="#7fc04a" stroke="#3f7a2a" stroke-width=".8" stroke-linejoin="round"/>`,
  pepper: `
    <path d="M13 9 C20 8 26 12 26 18 C26 25 18 30 9 29 C14 26 17 22 16 18 C15 14 12 12 13 9 Z" fill="#c4221f" stroke="#6e1010" stroke-width="1.2"/>
    <path d="M12 9 C12 7 13 6 15 6 C16 6 17 7 17 9 Z" fill="#4f9a3a"/>
    <path d="M14.5 6 C14 4 15 2 17 2" stroke="#3f7a2a" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M21 13 C23 14 24 16 24 18" stroke="#ff7a6a" stroke-width="1.5" fill="none" stroke-linecap="round"/>`,
  durian: `
    <path d="M16 3 L18 7 L22 5 L22.5 9.5 L27 9 L25.5 13 L29 16 L25.5 19 L27 23 L22.5 22.5 L22 27 L18 25 L16 29 L14 25 L10 27 L9.5 22.5 L5 23 L6.5 19 L3 16 L6.5 13 L5 9 L9.5 9.5 L10 5 L14 7 Z" fill="#a3a637" stroke="#5c5e18" stroke-width="1.1" stroke-linejoin="round"/>
    <circle cx="16" cy="16" r="6" fill="#c4c75a"/>
    <path d="M16 3 L16 0.5" stroke="#6b4a2a" stroke-width="2" stroke-linecap="round"/>`,
  garlic: `
    <path d="M16 6 C18 10 27 13 26 21 C25 27 20 29 16 29 C12 29 7 27 6 21 C5 13 14 10 16 6 Z" fill="#efe9da" stroke="#9a907a" stroke-width="1.2"/>
    <path d="M16 9 C14 15 13 22 14 29 M16 9 C18 15 19 22 18 29 M12 14 C9 19 9 25 11 28 M20 14 C23 19 23 25 21 28" stroke="#b5ab94" stroke-width="1" fill="none"/>
    <path d="M16 7 L16 2" stroke="#9a907a" stroke-width="2" stroke-linecap="round"/>`,
  onion: `
    <path d="M16 8 C20 13 28 15 27 22 C26 28 20 30 16 30 C12 30 6 28 5 22 C4 15 12 13 16 8 Z" fill="#c98ac4" stroke="#7a3f75" stroke-width="1.2"/>
    <path d="M16 10 C13 16 13 24 15 30 M16 10 C19 16 19 24 17 30" stroke="#a05a9a" stroke-width="1" fill="none"/>
    <path d="M16 9 C15 5 13 3 11 2 M16 9 C17 5 19 3 21 2" stroke="#5a9a3a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  pomegranate: `
    <circle cx="16" cy="19" r="11" fill="#9e1e3c" stroke="#5a0c1f" stroke-width="1.2"/>
    <path d="M12 9 L11 4 L14 6 L16 3 L18 6 L21 4 L20 9 Z" fill="#b8344f" stroke="#5a0c1f" stroke-width="1" stroke-linejoin="round"/>
    <path d="M10 16 C10 13 12 12 13.5 11.5" stroke="#e07a8a" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
};

function cropIcon(id, size = 28) {
  return `<svg class="ico" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${ICONS[id]}</svg>`;
}
