/** Shared, non-cosmetic meaning. Light surfaces pair with dark inks so the
 * earned player palette can recolor the shell without flattening the cues.
 * Labels and explicit actions always carry the meaning as well as color. */
export const visualSemantics={
  done:{surface:'#dcebdc',ink:'#28513b',border:'#aec6ad'},
  pending:{surface:'#f7e4ba',ink:'#64451d',border:'#d7bd8d'},
  muted:{surface:'#e9e1ef',ink:'#554661',border:'#c5b9d0'},
  care:{surface:'#dceee6',ink:'#245747',border:'#acd0bf'},
  prayer:{surface:'#f8e7c1',ink:'#6d4e22',border:'#daca9f'},
  deadline:{surface:'#f3ddd3',ink:'#6b3b3c',border:'#d1ada7'},
  plan:{surface:'#e0eaf1',ink:'#314e66',border:'#b6cbd8'},
  secondaryLink:'#a6dcd1',
  paperLink:'#285b53',
} as const;
