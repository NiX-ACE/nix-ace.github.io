// Everything that is text. Change it here, nothing else needs touching. (Then start the site with START SITE.cmd, or run: node assets/tools/make_plain.mjs)
export const SITE = { url: 'https://nix-ace.github.io', search: false, title: 'aCe | Unique Artwork', person: 'Arshia Shirvani',      // url = the public address. search: false = search engines are asked not to list it
  credits: ['Robot arms: Franka Emika Panda, Franka Robotics, Apache License 2.0, changed.', 'Props and textures: Poly Haven, CC0.', '3D engine: three.js, MIT License.', 'Fonts: Doto and Archivo, SIL Open Font License 1.1.'] };
export const HERO = { name: ['UNIQUE ARTWORK'], sub: ['// ACE PORTFOLIO', '2026'],
  body: 'Video editor and designer building films, brands and websites for people who want to be remembered.',
  face: 'photo' };                                                     // 'photo' = aCe's profile picture (hero/face.webp), 'dummy' = the free 3D head

// a number = that many pictures, a list = only these, in this order. '6#loop' = picture 6 is a short silent film
const pics = (k, n) => (Array.isArray(n) ? n : Array.from({ length: n }, (_, i) => i + 1)).map(i => { const [a, b] = String(i).split('#'); return `./work/${k}-${a}.webp${b ? '#' + b : ''}`; });
const loops = (k, n) => pics(k, Array.from({ length: n }, (_, i) => `${i + 1}#loop`));
export const PROJECTS = [                                              // key = the room behind the screen (public/rooms)
  { key: 'films', name: 'Club & festival films', pics: loops('films', 8), role: ['Editing', 'Colour', 'Motion design'],
    info: 'Aftermovies for DJs, clubs and open airs in Berlin and beyond. Cut on the kick, with type that moves with the crowd.' },
  { key: 'tamlux', name: 'TamLux Restaurant', pics: pics('tamlux', [1, '6#loop', 2, 3, 4, 5]), role: ['Branding', 'Menu design', 'Website', 'Film'],
    info: 'Afghan and Persian kitchen in Berlin. New colours, a seven page menu, a business card, a short film and a website built around one plate.' },
  { key: 'kit', name: 'Agentic OS', pics: pics('kit', 6), role: ['Product', 'Design', 'Development'],
    info: 'A desk full of small AI workers that find clients, draft messages and watch the inbox. Nothing goes out until the owner says yes. Boxed and ready for other studios.' },
  { key: 'wedding', name: 'Wedding films', pics: loops('wedding', 7), role: ['Editing', 'Colour', 'Titles'],
    info: 'One day, a few minutes, no filler. The look on his face, the light in the room, the first turn on the floor.' },
  { key: 'palm', name: 'Palm Washingtonia', pics: pics('palm', 6), role: ['Design', 'Development', 'Motion'],
    info: 'A website for a palm nursery. Scroll and the seed becomes a root, the root becomes a palm, and every size turns in front of you.' },
  { key: 'tracker', name: 'Boost Tracker', pics: pics('tracker', 6), role: ['Product', 'Design', 'Development'],
    info: 'The back office of a gaming team. Orders, boosters, deadlines and payouts on one screen, live rates included.' },
  { key: 'reels', name: 'Brand reels', pics: loops('reels', 6), role: ['Editing', 'Colour', 'Motion design'],
    info: 'Short films for a grill house, a pasta kitchen, a rider, a jewellery school, a gym and a kitchen maker. Made to be watched twice.' },
  { key: 'agentic', name: 'Unique Artwork OS', pics: pics('os', 5), role: ['Product', 'Design', 'Development'],
    info: 'My own control room. A table where the AI models sit, a map of every market, and a vault of notes wired together like a small galaxy.' },
  { key: 'doomsday', name: 'Doomsday', pics: pics('doomsday', 4), role: ['Product', 'Design', 'Development'],
    info: 'An AI workstation that needs no internet. Local models, voice notes and a private vault, all running on one PC.' },
  { key: 'freight', name: 'Freight & factory systems', pics: pics('desk', 8), role: ['Teamwork', 'Advice', 'Tools'],      // by = whose project it is, with = partners
    by: [{ name: 'Parham Nematian', tag: '@parham._.nm', href: 'https://www.instagram.com/parham._.nm/' }, { name: 'Parham Enteshari', tag: '@e.parham.i', href: 'https://www.instagram.com/e.parham.i/' }],
    info: 'Two systems by two friends. One finds truck loads and writes the waybills, the other prices cartons and keeps the books of the factory. Their projects. I worked alongside them with advice, tools and help.' },
];

export const RESUME = './Arshia_Shirvani_Resume.pdf';                    // the file lies in public/. A new version: same name, just overwrite it
export const ABOUT = { title: 'About me',                             // rows = small label, then the fact. button = [text, link] or [text, '#contact']
  text: ['I cut video and design brands that people remember.', 'Most editors deliver a file. I deliver the thing around it: the look, the pacing, the motion, the page it lives on.'],
  rows: [['I do', 'Video editing and motion. Branding and posters. Websites. Tools that take the boring work off your desk.'],
    ['Tools', 'Premiere Pro, After Effects, DaVinci Resolve, Blender, Photoshop'], ['Craft', '7+ years, behind the camera and in the edit'], ['Speak', 'Persian, English, Arabic']],
  button: ['See my resume', RESUME] };
export const CLIENTS = { title: 'Who I work with',
  text: ['DJs, clubs, couples, restaurants, shops and studios, in Iran, Europe and the Gulf.', 'Two worlds, one desk. Big or small, every job is shaped around what it has to sell.'],
  rows: [['Start', 'Tell me what you sell and who should care.'], ['Then', 'I come back with a look, a plan and a date.']],
  button: ['Start a project', '#contact'] };
// copy = a click also copies this and shows it, because not everyone has a mail program
export const LINKS = [{ label: 'Email', href: 'mailto:arshia.ace0007@gmail.com', copy: 'arshia.ace0007@gmail.com' }, { label: 'Telegram', href: 'https://t.me/NIX_ACE' },
  { label: 'Instagram', href: 'https://www.instagram.com/nix_ace/' }, { label: 'Resume', href: RESUME }];
