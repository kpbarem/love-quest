
import { randomInt } from "node:crypto";

export const drawCategories = [
    "classic",
    "funny",
    "romantic",
    "spooky",
    "impossible",
] as const;

export type DrawCategory =
    typeof drawCategories[number];

export type DrawPrompt = {
    id: string;
    category: DrawCategory;
    en: string;
    ru: string;
    aliases?: string[];
};

type PromptRow = [
    id: string,
    en: string,
    ru: string,
    aliases?: string[]
];

const library: Record<DrawCategory, PromptRow[]> = {
    classic: [
        ["penguin", "Penguin", "Пингвин"],
        ["lighthouse", "Lighthouse", "Маяк"],
        ["bicycle", "Bicycle", "Велосипед", ["Bike", "Велик"]],
        ["guitar", "Guitar", "Гитара"],
        ["umbrella", "Umbrella", "Зонт", ["Зонтик"]],
        ["butterfly", "Butterfly", "Бабочка"],
        ["snowman", "Snowman", "Снеговик"],
        ["elephant", "Elephant", "Слон"],
        ["airplane", "Airplane", "Самолёт", ["Plane"]],
        ["castle", "Castle", "Замок"],
        ["turtle", "Turtle", "Черепаха"],
        ["volcano", "Volcano", "Вулкан"],
        ["octopus", "Octopus", "Осьминог"],
        ["waterfall", "Waterfall", "Водопад"],
        ["hot-air-balloon", "Hot air balloon", "Воздушный шар"],
        ["cactus", "Cactus", "Кактус"],
        ["pirate-ship", "Pirate ship", "Пиратский корабль"],
        ["ice-cream", "Ice cream", "Мороженое"],
        ["treasure-chest", "Treasure chest", "Сундук с сокровищами"],
        ["telescope", "Telescope", "Телескоп"],
        ["jellyfish", "Jellyfish", "Медуза"],
        ["windmill", "Windmill", "Ветряная мельница"],
        ["piano", "Piano", "Пианино", ["Фортепиано"]],
        ["squirrel", "Squirrel", "Белка"],
        ["rocket", "Rocket", "Ракета"],
    ],

    funny: [
        ["cat-yoga", "A cat doing yoga", "Кот занимается йогой"],
        ["dancing-potato", "A dancing potato", "Танцующая картошка"],
        ["penguin-suit", "A penguin wearing a suit", "Пингвин в костюме"],
        ["banana-phone", "A banana using a phone", "Банан разговаривает по телефону"],
        ["angry-toaster", "An angry toaster", "Злой тостер"],
        ["cow-skateboard", "A cow riding a skateboard", "Корова на скейтборде"],
        ["frog-crown", "A frog wearing a crown", "Лягушка в короне"],
        ["chicken-detective", "A chicken detective", "Курица-детектив"],
        ["sleepy-sun", "A sleepy sun", "Сонное солнце"],
        ["dinosaur-dentist", "A dinosaur at the dentist", "Динозавр у стоматолога"],
        ["spider-knitting", "A spider knitting a sweater", "Паук вяжет свитер"],
        ["dog-chef", "A dog cooking dinner", "Собака готовит ужин"],
        ["banana-peel", "Someone slipping on a banana peel", "Человек поскользнулся на банановой кожуре"],
        ["duck-glasses", "A duck wearing sunglasses", "Утка в солнечных очках"],
        ["robot-crying", "A crying robot", "Плачущий робот"],
        ["mouse-gym", "A mouse lifting weights", "Мышь поднимает гантели"],
        ["snail-race", "A snail winning a race", "Улитка выигрывает гонку"],
        ["fancy-worm", "A worm wearing a bow tie", "Червяк в галстуке-бабочке"],
        ["pizza-running", "A running pizza", "Бегущая пицца"],
        ["cat-bath", "A cat taking a bubble bath", "Кот принимает ванну с пеной"],
        ["panda-ice-skating", "A panda ice skating", "Панда катается на коньках"],
        ["elephant-ballet", "An elephant dancing ballet", "Слон танцует балет"],
        ["goat-guitar", "A goat playing guitar", "Коза играет на гитаре"],
        ["hamster-pilot", "A hamster flying an airplane", "Хомяк управляет самолётом"],
        ["taco-hat", "A taco wearing a hat", "Тако в шляпе"],
    ],

    romantic: [
        ["star-kiss", "A kiss under the stars", "Поцелуй под звёздами"],
        ["picnic", "A romantic picnic", "Романтический пикник"],
        ["love-letter", "A love letter", "Любовное письмо"],
        ["heart-hands", "A heart made with hands", "Сердце из рук"],
        ["rain-dance", "Dancing in the rain", "Танец под дождём"],
        ["candle-dinner", "A candlelit dinner", "Ужин при свечах"],
        ["beach-walk", "Walking together on the beach", "Прогулка вдвоём по пляжу"],
        ["bouquet", "A bouquet of roses", "Букет роз"],
        ["wedding", "A wedding", "Свадьба"],
        ["proposal", "A marriage proposal", "Предложение руки и сердца"],
        ["sunset-hug", "Hugging at sunset", "Объятия на закате"],
        ["shared-umbrella", "Sharing an umbrella", "Вдвоём под одним зонтом"],
        ["breakfast-bed", "Breakfast in bed", "Завтрак в постель"],
        ["heart-lock", "A heart-shaped lock and key", "Замок в форме сердца и ключ"],
        ["tandem", "A bicycle for two", "Велосипед для двоих"],
        ["swing", "Two people on a swing", "Двое на качелях"],
        ["lovebirds", "Two lovebirds", "Два попугая-неразлучника"],
        ["moon-date", "A date on the moon", "Свидание на Луне"],
        ["message-bottle", "A love letter in a bottle", "Любовное письмо в бутылке"],
        ["couple-cooking", "Cooking together", "Готовить вместе"],
        ["heart-cloud", "A heart-shaped cloud", "Облако в форме сердца"],
        ["airport-reunion", "An airport reunion", "Встреча в аэропорту"],
        ["forehead-kiss", "A kiss on the forehead", "Поцелуй в лоб"],
        ["movie-date", "A movie date", "Свидание в кино"],
        ["growing-old", "Growing old together", "Состариться вместе"],
    ],

    spooky: [
        ["vampire-tea", "A vampire drinking tea", "Вампир пьёт чай"],
        ["haunted-castle", "A haunted castle", "Замок с привидениями"],
        ["witch-broom", "A witch flying on a broom", "Ведьма летит на метле"],
        ["ghost-hug", "Two ghosts hugging", "Два привидения обнимаются"],
        ["black-cat", "A black cat", "Чёрный кот"],
        ["werewolf", "Werewolf", "Оборотень"],
        ["pumpkin", "A Halloween pumpkin", "Тыква на Хэллоуин"],
        ["skeleton-dance", "A dancing skeleton", "Танцующий скелет"],
        ["zombie", "Zombie", "Зомби"],
        ["magic-potion", "A magic potion", "Волшебное зелье"],
        ["crystal-ball", "A crystal ball", "Хрустальный шар"],
        ["bat-moon", "A bat flying past the moon", "Летучая мышь на фоне Луны"],
        ["spider-web", "A spider in its web", "Паук в паутине"],
        ["mummy", "Mummy", "Мумия"],
        ["monster-bed", "A monster under the bed", "Монстр под кроватью"],
        ["haunted-doll", "A haunted doll", "Кукла с привидением"],
        ["ghost-pirate", "A ghost pirate", "Пират-призрак"],
        ["witch-cat", "A witch and her cat", "Ведьма и её кот"],
        ["vampire-mirror", "A vampire looking in a mirror", "Вампир смотрит в зеркало"],
        ["full-moon", "A full moon", "Полная луна", ["Полнолуние"]],
        ["cauldron", "A bubbling cauldron", "Кипящий котёл"],
        ["spooky-forest", "A haunted forest", "Лес с привидениями"],
        ["headless-horseman", "The Headless Horseman", "Всадник без головы"],
        ["zombie-wedding", "A zombie wedding", "Свадьба зомби"],
        ["ghost-piano", "A ghost playing piano", "Привидение играет на пианино"],
    ],

    impossible: [
        ["dinosaur-taxi", "A dinosaur driving a taxi", "Динозавр за рулём такси"],
        ["flying-whale", "A flying whale", "Летающий кит"],
        ["moon-fishing", "Fishing from the moon", "Рыбалка с Луны"],
        ["castle-cloud", "A castle in the clouds", "Замок в облаках"],
        ["underwater-fire", "A campfire underwater", "Костёр под водой"],
        ["invisible-man", "An invisible man", "Человек-невидимка"],
        ["giant-ant", "An ant bigger than a house", "Муравей больше дома"],
        ["walking-tree", "A walking tree", "Ходячее дерево"],
        ["rainbow-bridge", "Walking across a rainbow", "Прогулка по радуге"],
        ["space-mermaid", "A mermaid in outer space", "Русалка в космосе"],
        ["dragon-bakery", "A dragon baking bread", "Дракон печёт хлеб"],
        ["tiny-moon", "Holding the moon in your hands", "Держать Луну в руках"],
        ["time-machine", "A time machine", "Машина времени"],
        ["reverse-waterfall", "A waterfall flowing upward", "Водопад, текущий вверх"],
        ["fish-bicycle", "A fish riding a bicycle", "Рыба едет на велосипеде"],
        ["octopus-drums", "An octopus playing drums", "Осьминог играет на барабанах"],
        ["cloud-bed", "Sleeping on a cloud", "Спать на облаке"],
        ["alien-wedding", "An alien wedding", "Свадьба инопланетян"],
        ["pizza-planet", "A planet made of pizza", "Планета из пиццы"],
        ["robot-love", "A robot falling in love", "Робот влюбляется"],
        ["volcano-ice-cream", "A volcano erupting ice cream", "Вулкан извергает мороженое"],
        ["shark-airplane", "A shark flying an airplane", "Акула управляет самолётом"],
        ["mountain-walking", "A mountain going for a walk", "Гора вышла на прогулку"],
        ["sun-snowman", "A snowman living on the sun", "Снеговик живёт на Солнце"],
        ["door-space", "A door leading into outer space", "Дверь, ведущая в космос"],
    ],
};

export const drawPrompts: DrawPrompt[] =
    drawCategories.flatMap(category =>
        library[category].map(
            ([id, en, ru, aliases]): DrawPrompt => ({
                id: `${category}-${id}`,
                category,
                en,
                ru,
                ...(aliases ? { aliases } : {}),
            })
        )
    );

export function selectDrawPrompt(
    category: DrawCategory | "random",
    seenIds: ReadonlySet<string> = new Set()
): DrawPrompt | null {
    const available = drawPrompts.filter(prompt =>
        (category === "random" ||
            prompt.category === category) &&
        !seenIds.has(prompt.id)
    );

    if (available.length === 0) {
        return null;
    }

    return available[randomInt(available.length)];
}

export function getDrawPrompt(
    promptId: string
): DrawPrompt | undefined {
    return drawPrompts.find(
        prompt => prompt.id === promptId
    );
}

export function normalizeDrawGuess(
    value: string
): string {
    return value
        .normalize("NFKC")
        .toLowerCase()
        .replace(/ё/g, "е")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

export function matchesDrawPrompt(
    prompt: DrawPrompt,
    guess: string
): boolean {
    const normalized = normalizeDrawGuess(guess);

    if (!normalized) {
        return false;
    }

    const accepted = [
        prompt.en,
        prompt.ru,
        ...(prompt.aliases ?? []),
    ];

    return accepted.some(
        answer =>
            normalizeDrawGuess(answer) === normalized
    );
}
