export type KevType =
  | "cool"
  | "sexy"
  | "dental"
  | "jokey"
  | "musical"
  | "regular"
  | "travel"
  | "teacher"
  | "cooking"
  | "bookstore";

export type KevOption = {
  id: KevType;
  name: string;
  emoji: string;
  description: string;
  image: string;
};

export type ActivityOption = {
  id: string;
  name: string;
  emoji: string;
  description: string;
};

export type ExtraOption = {
  id: string;
  name: string;
  emoji: string;
  priceLabel?: string;
};

export const kevOptions: KevOption[] = [
  {
    id: "bookstore",
    name: "Bookstore Kev",
    emoji: "📖",
    description:
      "Let's wander through a bookstore, find something awesome, and spend an afternoon discussing it over tea.",
    image: "/images/kev/bookstore-kev.png",
  },
  {
    id: "travel",
    name: "Travel Kev",
    emoji: "✈️",
    description:
      "Tea, comfort, luggage help, and a shoulder reserved for sleeping on.",
    image: "/images/kev/travel-kev.png",
  },
  {
    id: "cool",
    name: "Cool Kev",
    emoji: "😎",
    description:
      "Sunglasses may remain on indoors.",
    image: "/images/kev/cool-kev.png",
  },
  {
    id: "sexy",
    name: "Sexy Kev",
    emoji: "🔥",
    description:
      "NOT. THAT. INNOCENT. 😈",
    image: "/images/kev/sexy-kev.png",
  },
  {
    id: "dental",
    name: "Dental Kev",
    emoji: "🦷",
    description:
      "Confident smile and zero dental qualifications",
    image: "/images/kev/dental-kev.png",
  },
  {
    id: "jokey",
    name: "Jokey Kev",
    emoji: "😂",
    description:
      "Playful with lots of wordplay... too much wordplay 😅",
    image: "/images/kev/jokey-kev.jpeg",
  },
  {
    id: "musical",
    name: "Musical Kev",
    emoji: "🎵",
    description:
      "Dance or sing or guitar or balalaika or all 4!",
    image: "/images/kev/musical-kev.png",
  },
  {
    id: "regular",
    name: "Regular Kev",
    emoji: "❤️",
    description:
      "Belongs to Alexandra every day",
    image: "/images/kev/regular-kev.jpeg",
  },
  {
    id: "teacher",
    name: "Teacher Kev",
    emoji: "📚",
    description:
      "Professor of cuddling and tea appreciation. Homework may involve kissing",
    image: "/images/kev/teacher-kev.png",
  },
  {
    id: "cooking",
    name: "Cooking Kev",
    emoji: "🍳",
    description:
      "Dinner, dessert, or breakfast made with love... and maybe dancing.",
    image: "/images/kev/cooking-kev.png",
  },
];

export const activities: ActivityOption[] = [
  {
    id: "napsupport",
    name: "Nap Support",
    emoji: "😴",
    description:
      "Fall into my arms and sleep as long as you want.",
  },
  {
    id: "playlist",
    name: "Playlist",
    emoji: "🎧",
    description:
      "Good songs, road memories, and you.",
  },

  {
    id: "cuddle",
    name: "Cuddle",
    emoji: "🫂",
    description: "The best cuddling.",
  },
  {
    id: "movie",
    name: "Movie Night",
    emoji: "🍿",
    description: "Close together and easily distracted.",
  },
  {
    id: "coffee",
    name: "Cafe Date",
    emoji: "☕",
    description: "Hot Drinks, conversation, and hand holding.",
  },
  {
    id: "walk",
    name: "Walk Somewhere Pretty",
    emoji: "🌲",
    description: "Holding hands and enjoying views",
  },
  {
    id: "dinner",
    name: "Dinner Together",
    emoji: "🍝",
    description: "We can make something delicious!",
  },
  {
    id: "game",
    name: "Play Something",
    emoji: "🎮",
    description: "Pick any game... I hear there's a pretty good one on the homepage",
  },
  {
    id: "adventure",
    name: "Go Somewhere New",
    emoji: "🗺️",
    description: "Исследуем!",
  },
  {
    id: "nothing",
    name: "Absolutely Nothing",
    emoji: "❤️",
    description: "No plans. Just us.",
  },
];

export const extras: ExtraOption[] = [
  {
    id: "kisses",
    name: "Unlimited Kisses",
    emoji: "💋",
    priceLabel: "FREE",
  },
  {
    id: "forehead-kisses",
    name: "Forehead Kisses",
    emoji: "😘",
    priceLabel: "FREE",
  },
  {
    id: "cuddles",
    name: "Extra Cuddles",
    emoji: "🫂",
    priceLabel: "FREE",
  },
  {
    id: "tea",
    name: "Tea",
    emoji: "🍵",
    priceLabel: "FREE",
  },
  {
    id: "flowers",
    name: "flower bouquet",
    emoji: "💐",
    priceLabel: "FREE",
  },
  {
    id: "joke",
    name: "Terrible Joke",
    emoji: "😂",
    priceLabel: "UNFORTUNATELY FREE",
  },
  {
    id: "spiderman",
    name: "Spider-Man Costume",
    emoji: "🕷️",
    priceLabel: "FREE",
  },
];