/** Which small picture goes with a word, for English and French lyrics. */
const GROUPS: Record<string, string> = {
  butterfly: "butterfly papillon",
  bird: "bird fly flying wing oiseau voler vole aile",
  city: "city town building street home house ville rue maison immeuble",
  heart: "heart love loving lover kiss coeur amour aime aimer bisou embrasse",
  broken: "broken break hurt pain brise casse douleur mal",
  sun: "sun sunny summer day light shine morning soleil ete jour lumiere brille matin",
  moon: "moon night midnight dream sleep lune nuit minuit reve dormir",
  star: "star sky shine stars etoile ciel",
  rain: "rain cry tear pluie pleure pleurer larme",
  water: "water sea ocean river wave eau mer ocean riviere vague",
  fire: "fire burn burning flame hot feu brule bruler flamme chaud",
  cold: "cold snow ice winter freeze froid neige glace hiver",
  cloud: "cloud wind air nuage vent",
  music: "music song sing dance beat musique chanson chante chanter danse danser",
  car: "car drive road ride voiture route rouler conduire",
  plane: "plane away leave gone travel avion partir parti loin voyage",
  flower: "flower rose bloom garden fleur jardin",
  tree: "tree forest leaf arbre foret feuille",
  money: "money cash rich gold argent thune riche or",
  crown: "king queen crown roi reine couronne",
  eye: "eye eyes see look watch yeux oeil voir regarde regarder",
  phone: "phone call telephone appel appelle",
  clock: "time wait hour forever temps heure attendre toujours",
  world: "world earth everywhere monde terre partout",
  ghost: "ghost dead death die fantome mort mourir",
  smile: "happy smile laugh fun heureux sourire rire joie",
  me: "i me my mine myself je moi mon ma mes",
  you: "you your girl boy man woman tu toi ton ta tes fille garcon homme femme",
  friends: "we us our they friend people crew nous on notre ami gens",
  walk: "go going walk run running step move aller vais va marche marcher cours courir pars",
  talk: "say said tell talk words speak dis dire parle parler mots",
  mind: "think thought mind know remember pense penser sais savoir souviens",
  party: "party celebrate birthday fete anniversaire",
  hand: "hand hold touch take give main tiens tenir touche prends donne",
  baby: "baby child kid bebe enfant",
  free: "free freedom soul libre liberte ame",
  door: "door open inside come porte ouvre entre viens reviens",
  key: "key secret cle",
  lock: "lock keep stay garde rester reste",
  drink: "drink wine glass drunk boire verre vin ivre",
  bulb: "idea truth know why idee verite pourquoi",
  rocket: "high higher up rise haut monte monter envole",
  down: "down fall falling low bas tombe tomber",
  no: "no not never dont cant wont non pas jamais rien",
  yes: "yes yeah ok right oui ouais vrai",
  forever: "ever always forever again toujours encore eternel",
  lost: "lost find where way perdu cherche trouve chemin",
  energy: "power wild crazy young alive fou folle jeune vivant",
  diamond: "diamond shine pretty beautiful diamant belle beau",
  bed: "bed lit coucher",
  mountain: "mountain hill montagne",
  gift: "gift need want cadeau veux voudrais besoin",
  voice: "voice hear listen sound voix entends ecoute bruit son",
};

const LOOKUP = new Map<string, string>();
for (const [icon, words] of Object.entries(GROUPS)) for (const w of words.split(" ")) if (!LOOKUP.has(w)) LOOKUP.set(w, icon);

const plain = (s: string) => s.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[^a-z]/g, "");

export function iconFor(word: string): string | null {
  const w = plain(word.split(/['’]/).pop()!);
  return LOOKUP.get(w) ?? LOOKUP.get(w.replace(/ies$/, "y")) ?? LOOKUP.get(w.replace(/(es|s|x)$/, "")) ?? LOOKUP.get(w.replace(/s$/, "")) ?? null;
}

const FILLERS = ["spark", "music", "disc", "wave"];

/** One entry per word. A plain picture fills in so that one or two words never stay bare for long. */
export function iconsForLine(words: string[]): (string | null)[] {
  let bare = 0, extra = 0;
  return words.map((word) => {
    let icon = iconFor(word);
    // Longer words get a filler sooner than short link words.
    if (!icon && (bare >= 2 || (bare >= 1 && plain(word).length > 3))) icon = FILLERS[extra++ % FILLERS.length];
    bare = icon ? 0 : bare + 1;
    return icon;
  });
}
