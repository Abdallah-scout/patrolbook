// Made-up people, for trying the app.
import { newId, type Notebook } from './notebook'

const PEOPLE: [string, string, { allergies?: string; medicine?: string; contact?: string }?][] = [
  ['Yassine Trabelsi', 'Falcons', { allergies: 'Peanuts. Pen in the red bag.', contact: 'Mother, +216 00 000 001' }], ['Ines Gharbi', 'Falcons'], ['Omar Jlassi', 'Falcons'], ['Lina Ayari', 'Falcons', { medicine: 'Inhaler before the hike' }], ['Adam Ferchichi', 'Falcons'],
  ['Sarra Mansouri', 'Owls'], ['Rayen Hamdi', 'Owls', { allergies: 'Bee stings' }], ['Nour Baccouche', 'Owls'], ['Elyes Zouari', 'Owls'], ['Farah Khelifi', 'Owls'],
  ['Youssef Riahi', 'Foxes'], ['Malek Souissi', 'Foxes'], ['Hiba Louati', 'Foxes'], ['Skander Ghanmi', 'Foxes'], ['Maya Chebbi', 'Foxes'],
]
export async function fill(book: Notebook) {
  const at = (h: number, m = 0, d = 0) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(h, m, 0, 0); return x.toISOString() }
  await book.change(async (g) => {
    const ids: string[] = []
    for (const [name, patrol, notes = {}] of PEOPLE) {
      const id = newId(); ids.push(id)
      await g.set('member', id, 'name', name); await g.set('member', id, 'patrol', patrol)
      for (const [f, v] of Object.entries(notes)) await g.set('member', id, f, v)
    }
    for (const [title, start, end, place, note] of [
      ['Set up the tents', at(9), at(11), 'North field', ''], ['Map and compass walk', at(14), at(17), 'Forest gate', 'Two litres of water each'],
      ['Campfire', at(20, 30), at(22), 'Fire circle', ''], ['Solar oven contest', at(10, 0, 1), at(12, 0, 1), 'North field', 'One cardboard box per patrol']] as const) {
      const id = newId()
      for (const [f, v] of Object.entries({ title, start, end, place, note })) if (v) await g.set('programme', id, f, v)
    }
    const s = newId(); await g.set('session', s, 'title', ''); await g.set('session', s, 'start', new Date().toISOString())
    for (const id of ids.slice(0, 9)) await g.set('session', s, `here:${id}`, true)
  })
}
