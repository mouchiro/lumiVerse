import { ArrowDown, AudioLines, Baby, BedDouble, Brain, Check, Compass, Disc3, DoorOpen, Feather, Footprints, Gem, Gift, Hand, Infinity as Forever, Key, Lightbulb, Lock, MessageCircle, Mic, Mountain, PartyPopper, Rocket, User, UserRound, Users, Wine, X, Zap, Bird, Building2, Car, Cloud, CloudRain, Clock, Crown, DollarSign, Droplet, Eye, Flame, Flower2, Ghost, Globe, Heart, HeartCrack, Moon, Music, Phone, Plane, Smile, Snowflake, Sparkles, Star, Sun, TreePine } from "lucide";

type Node = [string, Record<string, string | number>][];

// Lucide has no butterfly, so this one is ours.
const BUTTERFLY: Node = [
  ["path", { d: "M12 8v11" }], ["path", { d: "M12 8 9 3M12 8l3-5" }],
  ["path", { d: "M12 10C9 5 2 4 3 9c0 3 2 5 5 4-4 1-4 7 0 7 2 0 4-3 4-6" }],
  ["path", { d: "M12 10c3-5 10-6 9-1 0 3-2 5-5 4 4 1 4 7 0 7-2 0-4-3-4-6" }],
];

const ICONS: Record<string, Node> = {
  butterfly: BUTTERFLY,
  bird: Bird as Node, city: Building2 as Node, heart: Heart as Node, broken: HeartCrack as Node, sun: Sun as Node,
  moon: Moon as Node, star: Star as Node, rain: CloudRain as Node, water: Droplet as Node, fire: Flame as Node,
  cold: Snowflake as Node, cloud: Cloud as Node, music: Music as Node, car: Car as Node, plane: Plane as Node,
  flower: Flower2 as Node, tree: TreePine as Node, money: DollarSign as Node, crown: Crown as Node, eye: Eye as Node,
  phone: Phone as Node, clock: Clock as Node, world: Globe as Node, ghost: Ghost as Node, smile: Smile as Node,
  spark: Sparkles as Node, me: UserRound as Node, you: User as Node, friends: Users as Node, walk: Footprints as Node,
  talk: MessageCircle as Node, mind: Brain as Node, party: PartyPopper as Node, hand: Hand as Node, baby: Baby as Node,
  free: Feather as Node, door: DoorOpen as Node, key: Key as Node, lock: Lock as Node, drink: Wine as Node,
  bulb: Lightbulb as Node, rocket: Rocket as Node, down: ArrowDown as Node, no: X as Node, yes: Check as Node,
  forever: Forever as Node, lost: Compass as Node, energy: Zap as Node, diamond: Gem as Node, bed: BedDouble as Node,
  mountain: Mountain as Node, gift: Gift as Node, voice: Mic as Node, disc: Disc3 as Node, wave: AudioLines as Node,
};

/** Shapes that look right with a tinted inside. */
const SOLID = new Set(["butterfly", "bird", "city", "heart", "broken", "moon", "star", "fire", "water", "cloud", "rain", "crown", "energy", "diamond", "talk", "me", "you", "friends", "spark", "gift", "lock", "mountain", "car", "tree"]);

const cache = new Map<string, Path2D>();

function path(name: string) {
  let p = cache.get(name);
  if (p) return p;
  p = new Path2D();
  for (const [tag, a] of ICONS[name] ?? ICONS.spark) {
    const n = (k: string) => Number(a[k] ?? 0);
    if (tag === "path") p.addPath(new Path2D(String(a.d)));
    else if (tag === "circle") { p.moveTo(n("cx") + n("r"), n("cy")); p.arc(n("cx"), n("cy"), n("r"), 0, Math.PI * 2); }
    else if (tag === "rect") p.roundRect(n("x"), n("y"), n("width"), n("height"), n("rx"));
    else if (tag === "line") { p.moveTo(n("x1"), n("y1")); p.lineTo(n("x2"), n("y2")); }
    else if (tag === "polyline" || tag === "polygon") {
      const pts = String(a.points).trim().split(/[\s,]+/).map(Number);
      p.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
      if (tag === "polygon") p.closePath();
    }
  }
  cache.set(name, p);
  return p;
}

/** Strokes the icon centred on the origin. */
export function drawIcon(ctx: CanvasRenderingContext2D, name: string, size: number, color: string) {
  ctx.save();
  ctx.scale(size / 24, size / 24);
  ctx.translate(-12, -12);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.3;
  if (SOLID.has(name)) {
    ctx.save();
    ctx.globalAlpha *= 0.4;
    ctx.fillStyle = color;
    ctx.fill(path(name));
    ctx.restore();
  }
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.stroke(path(name));
  ctx.restore();
}
