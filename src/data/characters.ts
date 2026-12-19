export interface CharDef { id: string; name: string; tag: string; outfit: string }
// Eight selectable personas. All share one licensed rigged body (see docs/CHARACTERS.md): they differ by outfit colour and name.
export const CHARACTERS: CharDef[] = [
  { id: 'adrian', name: 'Adrian', tag: 'The collector', outfit: '#3b4a54' }, { id: 'elena', name: 'Elena', tag: 'The designer', outfit: '#7a5c52' },
  { id: 'marcus', name: 'Marcus', tag: 'The engineer', outfit: '#2f4a3c' }, { id: 'sofia', name: 'Sofia', tag: 'The photographer', outfit: '#8a7f6a' },
  { id: 'theo', name: 'Theo', tag: 'The historian', outfit: '#4d3d33' }, { id: 'naomi', name: 'Naomi', tag: 'The racer', outfit: '#25343d' },
  { id: 'luca', name: 'Luca', tag: 'The restorer', outfit: '#6b3f3a' }, { id: 'camille', name: 'Camille', tag: 'The curator', outfit: '#9a9488' },
]
export const OUTFITS = ['#3b4a54', '#2f4a3c', '#6b3f3a', '#8a7f6a', '#25343d', '#9a9488', '#7a5c52', '#4d3d33', '#18483B', '#C6AD7B']
