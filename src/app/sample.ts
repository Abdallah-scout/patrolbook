// Made-up people, for trying the app.
import { lang, t } from './i18n'
import { newId, type Notebook } from './notebook'

const FR: Record<string, string> = {
  'Falcons': 'Faucons', 'Owls': 'Hiboux', 'Foxes': 'Renards', 'Peanuts. Pen in the red bag.': 'Arachides. Stylo dans le sac rouge.', 'Mother, +216 00 000 001': 'Mère, +216 00 000 001', 'Inhaler before the hike': 'Inhalateur avant la marche', 'Bee stings': 'Piqûres d’abeille',
  'Set up the tents': 'Monter les tentes', 'North field': 'Terrain nord', 'Map and compass walk': 'Marche à la carte et à la boussole', 'Forest gate': 'Entrée de la forêt', 'Two litres of water each': 'Deux litres d’eau chacun', 'Campfire': 'Feu de camp', 'Fire circle': 'Cercle du feu', 'Solar oven contest': 'Concours de fours solaires', 'One cardboard box per patrol': 'Un carton par patrouille',
}
const AR: Record<string, string> = {
  'Yassine Trabelsi': 'ياسين الطرابلسي', 'Ines Gharbi': 'إيناس الغربي', 'Omar Jlassi': 'عمر الجلاصي', 'Lina Ayari': 'لينا العياري', 'Adam Ferchichi': 'آدم الفرشيشي', 'Sarra Mansouri': 'سارة المنصوري', 'Rayen Hamdi': 'ريان الحمدي', 'Nour Baccouche': 'نور البكوش', 'Elyes Zouari': 'إلياس الزواري', 'Farah Khelifi': 'فرح الخليفي', 'Youssef Riahi': 'يوسف الرياحي', 'Malek Souissi': 'مالك السويسي', 'Hiba Louati': 'هبة اللواتي', 'Skander Ghanmi': 'إسكندر الغانمي', 'Maya Chebbi': 'مايا الشابي',
  'Falcons': 'الصقور', 'Owls': 'البوم', 'Foxes': 'الثعالب', 'Peanuts. Pen in the red bag.': 'الفول السوداني. القلم في الحقيبة الحمراء.', 'Mother, +216 00 000 001': 'الأم، +216 00 000 001', 'Inhaler before the hike': 'البخّاخ قبل المسير', 'Bee stings': 'لسعات النحل',
  'Set up the tents': 'نصب الخيام', 'North field': 'الساحة الشمالية', 'Map and compass walk': 'مسير بالخريطة والبوصلة', 'Forest gate': 'مدخل الغابة', 'Two litres of water each': 'لتران من الماء لكل واحد', 'Campfire': 'نار المخيّم', 'Fire circle': 'ساحة النار', 'Solar oven contest': 'مسابقة الأفران الشمسية', 'One cardboard box per patrol': 'صندوق كرتون لكل طليعة',
}
const own = (s: string) => ({ en: s, fr: FR[s] ?? s, ar: AR[s] ?? s })[lang]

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
      await g.set('member', id, 'name', own(name)); await g.set('member', id, 'patrol', own(patrol))
      for (const [f, v] of Object.entries(notes)) await g.set('member', id, f, own(v))
    }
    for (const [title, start, end, place, note] of [
      ['Set up the tents', at(9), at(11), 'North field', ''], ['Map and compass walk', at(14), at(17), 'Forest gate', 'Two litres of water each'],
      ['Campfire', at(20, 30), at(22), 'Fire circle', ''], ['Solar oven contest', at(10, 0, 1), at(12, 0, 1), 'North field', 'One cardboard box per patrol']] as const) {
      const id = newId()
      for (const [f, v] of Object.entries({ title, start, end, place, note })) if (v) await g.set('programme', id, f, own(v))
    }
    for (const [name, count, watts, hours] of [['Phone', 6, 10, 2.5], ['Lamp', 8, 5, 5]] as const) { const id = newId(); for (const [f, v] of Object.entries({ name: t(name), count, watts, hours })) await g.set('power', id, f, v) }
    const s = newId(); await g.set('session', s, 'title', ''); await g.set('session', s, 'start', new Date().toISOString())
    for (const id of ids.slice(0, 9)) await g.set('session', s, `here:${id}`, true)
  })
}
