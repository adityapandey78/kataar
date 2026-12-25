import type { EventType } from '@kataar/shared';

/** Where something like this takes place. */
export type Place =
  | 'hall'
  | 'club'
  | 'cafe'
  | 'ground'
  | 'lawn'
  | 'studio'
  | 'gallery'
  | 'kitchen'
  | 'trail'
  | 'water'
  | 'centre';

export interface Kind {
  place: Place;
  /** When it starts, in India. */
  hour: number;
  hours: number;
  /** In rupees, the lowest and the highest that its cheapest ticket costs. */
  rupees: [number, number];
  /** On one ticket. One unless it says. */
  days?: number;
  /** Its day in the year, as 'MM-DD', for each name in turn. */
  on?: string[];
  /** Only where it makes sense. Everywhere unless it says. */
  near?: string[];
  names: [string, string, string, string, string];
  about: [string, string];
}

const HILLS = [
  'Manali',
  'Dharamshala',
  'Shimla',
  'Dehradun',
  'Rishikesh',
  'Darjeeling',
  'Gangtok',
  'Shillong',
  'Srinagar',
  'Leh',
  'Itanagar',
  'Kohima',
  'Pune',
  'Nashik',
  'Bengaluru',
  'Kochi',
  'Coimbatore',
  'Mysuru',
];
const COAST = [
  'Goa',
  'Kochi',
  'Visakhapatnam',
  'Puducherry',
  'Mangaluru',
  'Port Blair',
  'Puri',
  'Chennai',
  'Mumbai',
  'Kozhikode',
  'Thiruvananthapuram',
  'Rishikesh',
];

/** Everything here is invented: no real artist, organizer or venue. */
export const KINDS: Record<EventType, Kind> = {
  // Music
  'film-and-pop': {
    place: 'lawn',
    hour: 19,
    hours: 4,
    rupees: [499, 2499],
    names: [
      'Playback Night',
      'Ninety Songs from the Nineties',
      'The Antakshari Orchestra',
      'Rain Songs, Live',
      'One Mic, Forty Hits',
    ],
    about: [
      'A nineteen-piece band plays the songs your parents fell in love to. Singing along is not optional.',
      'Two voices, a string section and every chorus you know. The last half hour is requests only.',
    ],
  },
  'indie-and-rock': {
    place: 'club',
    hour: 20,
    hours: 3,
    rupees: [399, 1499],
    names: [
      'Small Town Amplifiers',
      'Loud and Unsigned',
      'The Second Album Tour',
      'Guitars After Dark',
      'Tin Roof Sessions',
    ],
    about: [
      'Three bands, one small room and no backing tracks. Come early, the opener is the one you will talk about.',
      'New songs played in public for the first time, by a band that still carries its own amplifiers.',
    ],
  },
  'hip-hop': {
    place: 'club',
    hour: 21,
    hours: 4,
    rupees: [299, 1299],
    names: [
      'Gully Cypher',
      'Sixteen Bars',
      'Bassline and Bhasha',
      'Mic Check Republic',
      'Beat Tape Live',
    ],
    about: [
      'Eight rappers, four languages and one open circle. The mic goes round until the lights come on.',
      'A producer builds each beat on stage, and the rappers hear it when you do.',
    ],
  },
  electronic: {
    place: 'club',
    hour: 22,
    hours: 5,
    rupees: [599, 1999],
    names: [
      'Low Frequency Club',
      'Warehouse Raag',
      'Strobe Season',
      'Midnight Modular',
      'The Long Techno Night',
    ],
    about: [
      'Five hours of techno from two residents and one guest. For people over 21.',
      'Analogue machines, no laptop on stage, and a sound system that you feel in the floor.',
    ],
  },
  'indian-classical': {
    place: 'hall',
    hour: 18,
    hours: 3,
    rupees: [250, 1500],
    names: [
      'Morning Raag, Evening Raag',
      'Strings of the Tanpura',
      'The Unhurried Alap',
      'Veena and Violin',
      'Baithak in the Courtyard',
    ],
    about: [
      'Two ragas, no hurry. A senior sitar player and a young tabla player meet on stage for the first time.',
      'An evening of khayal in the old style: a small hall, no amplification for the first half, tea in between.',
    ],
  },
  'ghazal-and-sufi': {
    place: 'hall',
    hour: 19,
    hours: 3,
    rupees: [499, 1999],
    names: [
      'Sham-e-Ghazal',
      'Qawwali Under Lamps',
      'Letters in Urdu',
      'The Mehfil Returns',
      'Songs for a Slow Evening',
    ],
    about: [
      'One voice, a harmonium and couplets you will want to write down. Translations are projected behind the stage.',
      'Nine qawwals, one long crescendo. The front rows sit on the floor.',
    ],
  },
  'folk-music': {
    place: 'lawn',
    hour: 18,
    hours: 3,
    rupees: [199, 999],
    names: [
      'Songs the River Knows',
      'Baul Moon',
      'Desert Strings',
      'Drums of the Delta',
      "Grandmother's Songbook",
    ],
    about: [
      'Singers from four villages bring songs that were never written down. Bring something to sit on.',
      'Folk songs with the stories behind them, told between two verses by the people who sing them.',
    ],
  },
  'jazz-and-blues': {
    place: 'cafe',
    hour: 20,
    hours: 3,
    rupees: [599, 1799],
    names: [
      'Blue Hour Quartet',
      'Trumpet and Filter Coffee',
      'The Late Set',
      'Brass on the Balcony',
      'Twelve Bars, No Hurry',
    ],
    about: [
      'Two sets by a quartet that rehearses on Mondays and never plays a song the same way twice.',
      'Slow blues, small tables and a kitchen that stays open until the last solo.',
    ],
  },
  devotional: {
    place: 'hall',
    hour: 18,
    hours: 2.5,
    rupees: [0, 499],
    names: [
      'Bhajan Jamming',
      'Abhang Sandhya',
      'Kirtan by Candlelight',
      'Hundred Voices, One Bhajan',
      'Songs of the Saints',
    ],
    about: [
      'An evening of bhajans that everyone sings. The words are on the screen, and shoes stay outside.',
      'Abhangs, kirtan and a silence at the end that nobody wants to break.',
    ],
  },
  'jams-and-karaoke': {
    place: 'cafe',
    hour: 19,
    hours: 3,
    rupees: [0, 399],
    names: [
      'Bring Your Own Guitar',
      'Karaoke for the Shy',
      'The Tuesday Jam',
      'Drum Circle at Dusk',
      'Sing It Badly',
    ],
    about: [
      'Put your name on the board and play. The house band follows, whatever key you choose.',
      'Karaoke with a kind audience. The first song is always sung by everyone.',
    ],
  },
  // Nightlife
  'club-nights': {
    place: 'club',
    hour: 22,
    hours: 4,
    rupees: [499, 1999],
    names: [
      'Bollywood After Hours',
      'Retro Friday',
      'Rooftop Heat',
      'Ladies First Night',
      'Vinyl Only',
    ],
    about: [
      'Three DJs, one dance floor and nothing slower than 110 beats a minute until one in the morning.',
      'Old songs, new mixes. Dress for dancing and leave your coat at the door.',
    ],
  },
  'themed-parties': {
    place: 'club',
    hour: 20,
    hours: 5,
    rupees: [699, 2499],
    names: [
      'The Fake Sangeet',
      'Silent Disco in the Dark',
      'Neon Holi',
      'Back to School, 1999',
      'The Masquerade',
    ],
    about: [
      'A wedding with everything except a couple: dhol, mehendi, an uncle who dances and a full dinner.',
      'Three channels, three moods, five hundred headphones. Take yours off for a minute, it is worth it.',
    ],
  },
  'quiz-and-game-nights': {
    place: 'cafe',
    hour: 19,
    hours: 2.5,
    rupees: [0, 499],
    names: [
      'The Pub Quiz',
      'Tambola Unlimited',
      'Board Games and Biryani',
      'Mafia at Midnight',
      'Who Remembers Doordarshan?',
    ],
    about: [
      'Six rounds, teams of up to five, and a prize that is better than it sounds. Come alone and we will find you a team.',
      'Forty games on the shelf and three people who know all the rules.',
    ],
  },
  'social-mixers': {
    place: 'cafe',
    hour: 18,
    hours: 3,
    rupees: [299, 999],
    names: [
      'Strangers at One Table',
      'New in Town',
      'Speed Friending',
      'Singles, Not Desperate',
      'The Sunday Supper Mixer',
    ],
    about: [
      'Twenty strangers, one long table and questions on cards, so nobody has to begin with the weather.',
      'For people who moved here this year. Swap numbers, plans and a good plumber.',
    ],
  },
  // Comedy
  'stand-up': {
    place: 'hall',
    hour: 20,
    hours: 1.5,
    rupees: [299, 1499],
    names: [
      'My Mother Is Watching',
      'Log Kya Kahenge',
      'Fully Vegetarian Jokes',
      'Notice Period',
      'Middle Seat, Middle Class',
    ],
    about: [
      'An hour of stand-up about family, rent and other emergencies. In Hindi and English. For people over 16.',
      'A new solo show, tried out in twelve cities and still finding out what is funny.',
    ],
  },
  'comedy-open-mics': {
    place: 'cafe',
    hour: 20,
    hours: 2,
    rupees: [0, 199],
    names: [
      'Five Minutes Each',
      'First Time Funny',
      'The Trial Room',
      'Jokes in Progress',
      'Monday Misfires',
    ],
    about: [
      'Twelve comics, five minutes each, all of it new. Some of it works.',
      "The place where next year's specials are bad for the first time. Be kind, laugh loudly.",
    ],
  },
  'improv-and-sketch': {
    place: 'cafe',
    hour: 19,
    hours: 1.5,
    rupees: [249, 799],
    names: [
      'Yes, And Chai',
      'Unscripted Circus',
      'The Roast of Nobody Famous',
      'Made Up on the Spot',
      'Sketchy People',
    ],
    about: [
      'You shout a word, they make a scene of it. No two evenings are alike, and neither are the mistakes.',
      'Six players, no script and a musician who follows them wherever they go.',
    ],
  },
  // Theatre
  plays: {
    place: 'hall',
    hour: 19,
    hours: 2,
    rupees: [299, 1199],
    names: [
      'The House with No Doors',
      'Aadhi Raat ke Baad',
      'Three Sisters and a Scooter',
      'The Last Postman',
      'Khidki',
    ],
    about: [
      'Two families, one wall and a secret that is older than both. A new play in two acts.',
      'A comedy about a funeral, in Hindi and English, 90 minutes without an interval.',
    ],
  },
  musicals: {
    place: 'hall',
    hour: 18,
    hours: 2.5,
    rupees: [499, 2499],
    names: [
      'Monsoon, the Musical',
      'Platform Number Nine',
      'The Tailor of Chor Bazaar',
      'City of Umbrellas',
      'Sing, Savitri',
    ],
    about: [
      'Thirty performers, eleven songs and real rain on stage. For the whole family.',
      'A love story on a railway platform, with a live band in the ticket office.',
    ],
  },
  'childrens-theatre': {
    place: 'hall',
    hour: 11,
    hours: 1,
    rupees: [199, 599],
    names: [
      'The Elephant Who Forgot',
      'Moon in a Bucket',
      'Captain Chutney',
      'The Very Late Tortoise',
      'Goodnight, Tiger',
    ],
    about: [
      'For children from four and the adults they bring. 50 minutes, and you may talk back.',
      'Masks, shadow puppets and one very large elephant. The actors stay for photos.',
    ],
  },
  'magic-and-circus': {
    place: 'hall',
    hour: 17,
    hours: 2,
    rupees: [299, 1299],
    names: [
      'The Vanishing Rupee',
      'Rope, Hoop, Fire',
      "The Mind Reader's Mistake",
      'Kathputli Kingdom',
      'Small Wonders',
    ],
    about: [
      'Close-up magic on a big stage, with cameras over the table so that you can see how you are fooled.',
      'Acrobats, jugglers and a clown who takes his job seriously. No animals.',
    ],
  },
  'folk-theatre': {
    place: 'lawn',
    hour: 19,
    hours: 3,
    rupees: [99, 499],
    names: [
      'Yakshagana by Firelight',
      'Nautanki Express',
      'Jatra Nights',
      'Tamasha Tonight',
      'The Mask of Ravana',
    ],
    about: [
      'Drums, painted faces and a story that everyone here knows by heart. An introduction in English at the start.',
      'A travelling company, a wooden stage and a villain you are expected to boo.',
    ],
  },
  // Dance
  'classical-and-folk-dance': {
    place: 'hall',
    hour: 18,
    hours: 2,
    rupees: [199, 999],
    names: ['Ghungroo', 'Nine Rasas', 'Kathak in Two Cities', 'Temple Steps', 'Margam'],
    about: [
      'A full margam with live music. The dancer explains each piece before it begins.',
      'Two styles, one stage: Kathak and Bharatanatyam answer each other until neither leads.',
    ],
  },
  'contemporary-dance': {
    place: 'hall',
    hour: 19,
    hours: 1.5,
    rupees: [299, 1199],
    names: [
      'Bodies of Water',
      'Gravity, Slowly',
      'Concrete Garden',
      'What the Hands Say',
      'Bolly Ballet',
    ],
    about: [
      'Seven dancers and a floor covered in sand. Fifty minutes, then a talk with the choreographer.',
      'Contemporary dance that began as an argument between two friends, and still is one.',
    ],
  },
  'social-dance': {
    place: 'club',
    hour: 20,
    hours: 4,
    rupees: [299, 899],
    names: [
      'Salsa on a School Night',
      'Bachata Basement',
      'Swing the Verandah',
      'Tango for Beginners and Liars',
      'Latin Sunday',
    ],
    about: [
      'A class for beginners in the first hour, then social dancing until late. No partner needed.',
      'Two rooms, two DJs, salsa and bachata. Bring shoes that slide.',
    ],
  },
  // Sports
  matches: {
    place: 'ground',
    hour: 16,
    hours: 4,
    rupees: [199, 1999],
    names: ['City Derby', 'The T20 Final', 'Kabaddi Under Lights', 'Hockey Sunday', 'Akhada Night'],
    about: [
      'Gates open two hours before the start. Bring your colours and leave your drum, the stands have their own.',
      'The last match of the league, under lights, with everything still open.',
    ],
  },
  'match-screenings': {
    place: 'lawn',
    hour: 19,
    hours: 4,
    rupees: [0, 499],
    names: [
      'Big Screen, Bigger Noise',
      'The Fan Park',
      'Watch It Together',
      'Half Time Vada',
      'Final on the Lawn',
    ],
    about: [
      'A screen as wide as a bus, bean bags at the front and food from eight stalls.',
      'Watch the match with two thousand people who shout at the umpire as well.',
    ],
  },
  'runs-and-rides': {
    place: 'ground',
    hour: 6,
    hours: 4,
    rupees: [299, 1499],
    names: [
      'Sunrise Ten K',
      'The Lakeside Half',
      'Cyclothon',
      'Run Before Breakfast',
      'The Midnight Five K',
    ],
    about: [
      'A flat course, water at every second kilometre and breakfast for everyone who finishes. Bib and medal included.',
      'Roads closed from five to nine. Walkers are welcome and nobody is last on their own.',
    ],
  },
  tournaments: {
    place: 'ground',
    hour: 9,
    hours: 8,
    rupees: [199, 1499],
    names: [
      'Box Cricket Bash',
      'Pickleball Open',
      'Checkmate Weekend',
      'Carrom Kings',
      'Smash, a Badminton Day',
    ],
    about: [
      'Teams of eight, five overs each, and a final under lights. The ticket is for one player.',
      'Three levels, so beginners play beginners. Rackets can be borrowed.',
    ],
  },
  // Outdoors
  treks: {
    place: 'trail',
    hour: 5,
    hours: 9,
    rupees: [799, 2999],
    near: HILLS,
    names: [
      'Fort at First Light',
      'The Pine Ridge Trek',
      'Cloud Pass',
      'Waterfall Trail',
      'Above the Tea Gardens',
    ],
    about: [
      'Eleven kilometres, four hours on foot and a view that explains why. Breakfast and a guide are included.',
      'A walk for people who have done one or two. Shoes with grip, two litres of water, no speakers.',
    ],
  },
  camping: {
    place: 'trail',
    hour: 16,
    hours: 18,
    rupees: [1299, 3999],
    near: HILLS,
    names: [
      'Tents by the Lake',
      'Count the Meteors',
      'Fireflies and Filter Coffee',
      'One Night Off the Grid',
      "The Stargazers' Camp",
    ],
    about: [
      'A night in a tent for two, dinner by the fire and a telescope for the rest. We bring the sleeping bags.',
      'No signal, no plan, one lake. Buses leave the city at two in the afternoon.',
    ],
  },
  'water-sports': {
    place: 'water',
    hour: 8,
    hours: 4,
    rupees: [999, 3499],
    near: COAST,
    names: [
      'First Wave',
      'Kayak Through the Mangroves',
      'Rapids for Beginners',
      'Paddle at Dawn',
      'Below the Surface',
    ],
    about: [
      'Two hours on the water with an instructor for every four people. Life jackets are ours, courage is yours.',
      'For beginners who can swim. Photos are included, dry clothes are not.',
    ],
  },
  'adventure-sports': {
    place: 'trail',
    hour: 9,
    hours: 5,
    rupees: [1499, 5999],
    near: HILLS,
    names: [
      'Jump Once',
      'Paraglide the Valley',
      'Rock, Rope, Repeat',
      'Zipline Over the Gorge',
      'The Cave Day',
    ],
    about: [
      'One jump, two instructors and a video that your mother should not see. Weight limit 100 kg.',
      'A day on real rock with ropes, helmets and patient people.',
    ],
  },
  'nature-walks': {
    place: 'trail',
    hour: 6,
    hours: 3,
    rupees: [0, 599],
    names: [
      'Birds Before Breakfast',
      'Butterflies of the Old Park',
      'The Tree Walk',
      'Tide Pools',
      'Snakes, Kindly',
    ],
    about: [
      'Three hours, thirty birds if we are lucky, and one person who knows all of them by their call. Binoculars can be borrowed.',
      'A slow walk with a botanist who will not let you pass a single tree.',
    ],
  },
  'walks-and-day-trips': {
    place: 'trail',
    hour: 7,
    hours: 4,
    rupees: [199, 1499],
    names: [
      'Old City, New Eyes',
      'Seven Doors, Seven Stories',
      'The Street Food Walk',
      'Strawberry Picking',
      'A Day at the Farm',
    ],
    about: [
      'Two kilometres in three hours, because there is a story at every corner. Breakfast on the way.',
      'Eleven stops, eleven bites. Come hungry and in shoes you do not love.',
    ],
  },
  // Festivals
  garba: {
    place: 'lawn',
    hour: 19,
    hours: 5,
    rupees: [199, 1499],
    names: [
      'Dandiya Under the Stars',
      'Nine Circles',
      'Disco Dandiya',
      'The Big Garba',
      'Raas and Rhythm',
    ],
    about: [
      'Live dhol, a wooden floor and circles that never quite stop. Dandiya sticks at the gate.',
      'Beginners get a lesson in the first half hour, and then nobody can tell.',
    ],
  },
  holi: {
    place: 'lawn',
    hour: 10,
    hours: 6,
    rupees: [499, 1999],
    on: ['03-22'],
    names: [
      'Colour Outside the Lines',
      'Holi on the Lawns',
      'Rang Barse',
      'Phoolon ki Holi',
      'The Organic Holi Party',
    ],
    about: [
      'Herbal colours, a rain dance, thandai and three DJs. Wear something you do not want back.',
      'Petals instead of powder in the morning, music and lunch after that. Good for children.',
    ],
  },
  'new-year': {
    place: 'club',
    hour: 20,
    hours: 5,
    rupees: [1499, 6999],
    on: ['12-31'],
    names: [
      'Ten, Nine, Eight',
      'The Last Night of the Year',
      'Countdown by the Water',
      'Midnight, Twice',
      'New Year, Old Songs',
    ],
    about: [
      'Dinner, two bands and a countdown that nobody will miss. The kitchen is open until two.',
      'One ticket covers dinner, drinks without alcohol and a seat for the fireworks.',
    ],
  },
  christmas: {
    place: 'lawn',
    hour: 17,
    hours: 5,
    rupees: [0, 799],
    on: ['12-26', '12-27'],
    names: [
      'The Christmas Market',
      'Carols on the Steps',
      'Plum Cake Social',
      'Santa Is Late',
      'Lights and Mulled Juice',
    ],
    about: [
      'Sixty stalls, a choir on the hour and more plum cake than is sensible.',
      'Carols by lamplight. Song sheets are at the gate, and tuning is optional.',
    ],
  },
  celebrations: {
    place: 'lawn',
    hour: 18,
    hours: 5,
    rupees: [0, 999],
    on: ['01-13', '01-14', '01-26', '02-14', '03-20'],
    names: [
      'Lohri Bonfire',
      'Pongal in the Courtyard',
      'Republic Day Parade of Food',
      'Love, Actually Live',
      'Spring Mela',
    ],
    about: [
      'A big fire, peanuts, rewri and a dhol player who does not get tired.',
      'Food, music and games the way they are done at home, for those who are far from it.',
    ],
  },
  'music-festivals': {
    place: 'lawn',
    hour: 15,
    hours: 8,
    days: 2,
    rupees: [1499, 5999],
    names: [
      'Two Stages, One Sunset',
      'Hillside',
      'The Monsoon Circuit',
      'Banyan Fest',
      'Loud Green Field',
    ],
    about: [
      'Two days, two stages, thirty acts. One wristband for both days, and camping next door.',
      'From folk at three in the afternoon to techno at eleven at night, with real food in between.',
    ],
  },
  'food-festivals': {
    place: 'lawn',
    hour: 12,
    hours: 10,
    days: 2,
    rupees: [99, 499],
    names: [
      'The Biryani Census',
      'Street Food Republic',
      'Mango Season',
      'Chaat Chaat Chaat',
      'Smoke and Spice',
    ],
    about: [
      'Fifty kitchens on one lawn. The ticket is for entry, plates begin at fifty rupees.',
      'Every biryani that claims to be the original, next to each other at last.',
    ],
  },
  'fairs-and-markets': {
    place: 'lawn',
    hour: 11,
    hours: 10,
    days: 3,
    rupees: [0, 149],
    names: ['The Flea', 'Handloom Haat', 'Sunday Bazaar', 'Makers and Menders', 'The Winter Mela'],
    about: [
      "A hundred and twenty stalls: pottery, block prints, old cameras and somebody's grandmother's pickles.",
      'Weavers from eleven states sell what they made themselves. Cards and UPI at every stall.',
    ],
  },
  'fan-events': {
    place: 'centre',
    hour: 10,
    hours: 9,
    days: 2,
    rupees: [299, 1499],
    names: [
      'Panel by Panel',
      'Cosplay City',
      'Anime Weekend',
      'Capes and Chai',
      'Lightstick Night',
    ],
    about: [
      'Artists, a cosplay stage, a hundred tables of comics and a queue for the signing that moves.',
      'Two days of anime on a big screen, with a costume parade on the second.',
    ],
  },
  'art-and-book-festivals': {
    place: 'lawn',
    hour: 10,
    hours: 9,
    days: 3,
    rupees: [0, 499],
    names: [
      'The Book Lawn',
      'Sahitya Sabha',
      'Films from Small Rooms',
      'Ink and Paper Days',
      "The Readers' Republic",
    ],
    about: [
      'Forty conversations in six languages, under trees. Books are cheaper here, and so is the tea.',
      'Three days of short films by people whose name you do not know yet.',
    ],
  },
  // Workshops
  'art-and-craft': {
    place: 'studio',
    hour: 11,
    hours: 3,
    rupees: [799, 2499],
    names: [
      'Clay for Beginners',
      'Block Print Your Own',
      'Madhubani on Paper',
      'Resin and Petals',
      'The Candle Lab',
    ],
    about: [
      'Three hours, all the materials, and something to take home that is nearly straight.',
      'A small group and a teacher who has done this for thirty years. No talent needed.',
    ],
  },
  cooking: {
    place: 'kitchen',
    hour: 11,
    hours: 3,
    rupees: [999, 2999],
    names: [
      'Dosa, From Scratch',
      'Sourdough Sunday',
      'Six Chutneys',
      'Handmade Pasta',
      "Grandmother's Mithai",
    ],
    about: [
      'Cook it, eat it, take the recipe home. Eight people at one counter.',
      'We begin with flour and end with lunch. Aprons are ours to wash.',
    ],
  },
  'photo-film-and-writing': {
    place: 'studio',
    hour: 10,
    hours: 4,
    rupees: [499, 1999],
    names: [
      'Shoot on Your Phone',
      'Write the First Page',
      'Portraits in One Light',
      'Edit a Short Film',
      'Stories from the Bus Stop',
    ],
    about: [
      'Bring your phone. Leave with twelve pictures that you would hang on a wall.',
      'Write for two hours, read for one. Nobody marks anything.',
    ],
  },
  'music-and-dance-classes': {
    place: 'studio',
    hour: 17,
    hours: 2,
    rupees: [299, 1199],
    names: [
      'Tabla in a Day',
      'Learn the Garba Steps',
      'Ukulele Four Chords',
      'Bollywood Basics',
      'Find Your Voice',
    ],
    about: [
      'Four chords, two songs, one evening. Instruments are there for whoever has none.',
      'Step by step and then once more, for people who say that they cannot dance.',
    ],
  },
  'yoga-and-wellness': {
    place: 'studio',
    hour: 7,
    hours: 1.5,
    rupees: [0, 999],
    names: [
      'Slow Sunday Yoga',
      'Sound Bath',
      'Breathe, Properly',
      'Ice, Fire, Tea',
      'Yoga Under the Neem',
    ],
    about: [
      'Ninety minutes of slow yoga and ten of doing nothing at all. Mats are there.',
      'Lie down, close your eyes and listen to seven bowls. Most people fall asleep.',
    ],
  },
  'business-and-tech': {
    place: 'centre',
    hour: 10,
    hours: 6,
    rupees: [0, 2499],
    names: [
      'Ship It in a Day',
      'Your First Hundred Customers',
      'AI for the Rest of Us',
      'Speak So They Listen',
      'Money, Explained',
    ],
    about: [
      'Build one small thing from nothing to live between ten and four. Bring a laptop.',
      'A founder who failed twice explains the third time, with numbers.',
    ],
  },
  'childrens-camps': {
    place: 'studio',
    hour: 9,
    hours: 4,
    days: 3,
    rupees: [999, 3999],
    names: [
      'Little Scientists',
      'Mud, Paint, Repeat',
      "The Storytellers' Camp",
      'Robots and Rakhi',
      'Junior Detectives',
    ],
    about: [
      'Three mornings for children from seven to twelve. They build, break and build again.',
      'One ticket covers all three days, snacks and a show for the parents at the end.',
    ],
  },
  // Food
  'supper-clubs': {
    place: 'kitchen',
    hour: 20,
    hours: 3,
    rupees: [1499, 4999],
    names: [
      'Twelve at the Table',
      'The Bohri Thaal',
      'A Kitchen in Kodagu',
      'Naga Night',
      "Dinner at a Stranger's Home",
    ],
    about: [
      'Seven courses, twelve seats and the cook at the head of the table. Tell us what you do not eat.',
      'A home kitchen opens its door for one night. Menu by whatever the market had.',
    ],
  },
  tastings: {
    place: 'cafe',
    hour: 18,
    hours: 2,
    rupees: [599, 2499],
    names: [
      'Six Coffees, One Farm',
      'Tea Before Words',
      'Cheese from the Hills',
      'Chocolate, Bean to Bar',
      'Eight Honeys',
    ],
    about: [
      'Taste six cups side by side and find out what you have been drinking all along.',
      'Small pours, good bread and a farmer who answers questions.',
    ],
  },
  feasts: {
    place: 'lawn',
    hour: 12,
    hours: 4,
    rupees: [499, 1999],
    names: [
      'Sadhya on a Banana Leaf',
      'The Long Brunch',
      'Dawat',
      'Thali of Eleven States',
      'High Tea, No Manners',
    ],
    about: [
      'Twenty-six dishes, one leaf, no spoon. Three sittings, please be in time for yours.',
      'Sit down at noon, get up at four. Seconds are the point.',
    ],
  },
  // Talks
  lectures: {
    place: 'hall',
    hour: 18,
    hours: 2,
    rupees: [0, 299],
    names: [
      'How Rivers Move',
      'The Mathematics of Kolam',
      'Why We Dream in Languages',
      'A Short History of Salt',
      'What the Stones Say',
    ],
    about: [
      'An hour by someone who has spent their life on it, and an hour of your questions.',
      'A talk for people who did not like the subject at school. Slides, stories and one experiment.',
    ],
  },
  'poetry-and-storytelling': {
    place: 'cafe',
    hour: 19,
    hours: 2,
    rupees: [0, 499],
    names: [
      'Kavi Sammelan',
      'Mushaira by Moonlight',
      'True Stories, Badly Told',
      'Dastangoi',
      'Poems for the Last Metro',
    ],
    about: [
      'Nine poets, three languages and an audience that says wah out loud.',
      'Six people tell a true story without notes. The theme is given at the door.',
    ],
  },
  conferences: {
    place: 'centre',
    hour: 9,
    hours: 8,
    days: 2,
    rupees: [999, 5999],
    names: [
      'Design in the Open',
      'The Climate Desk',
      'Founders and Failures',
      'Data, Honestly',
      'Public Health Forum',
    ],
    about: [
      'Two days, twenty-four talks and long breaks, because that is where it happens. Lunch included.',
      'Practitioners only: nobody on stage who has not done the work.',
    ],
  },
  meetups: {
    place: 'cafe',
    hour: 11,
    hours: 2,
    rupees: [0, 199],
    names: [
      "The Slow Readers' Club",
      'Coders and Coffee',
      'Speak Tamil With Us',
      'Plant Parents',
      'Women Who Ride',
    ],
    about: [
      'One subject, one table, two hours. New people sit in the middle.',
      'Bring the book, finished or not. We do not check.',
    ],
  },
  // Exhibitions
  'art-and-photography': {
    place: 'gallery',
    hour: 11,
    hours: 8,
    days: 21,
    rupees: [0, 499],
    names: [
      'Faces of the Night Shift',
      'Blue, Mostly',
      'The Partition Letters',
      'Rooms Without People',
      'Sixty Rupees a Day',
    ],
    about: [
      'Ninety photographs from trains, factories and kitchens after midnight. One ticket, any one day.',
      'New work by eleven painters who share a studio and nothing else.',
    ],
  },
  'immersive-shows': {
    place: 'gallery',
    hour: 11,
    hours: 9,
    days: 30,
    rupees: [399, 1499],
    names: [
      'Walk Into a Painting',
      'The Room of Rain',
      'Stars Indoors',
      'Raagmala in Light',
      'The Forest at Night',
    ],
    about: [
      'Forty projectors, one room and no straight lines. Allow an hour, stay for two.',
      'Light, sound and mist that follow you as you walk. Good for children from five.',
    ],
  },
  'trade-fairs': {
    place: 'centre',
    hour: 10,
    hours: 8,
    days: 3,
    rupees: [0, 299],
    names: [
      'The Home Expo',
      'Wheels',
      'Study Abroad Fair',
      'Farm and Future',
      'The Craft Export Show',
    ],
    about: [
      'Three halls, two hundred stands and people who explain things without a brochure.',
      'See it, touch it, compare it. Free entry for students with a card.',
    ],
  },
};

/** Who sells what. */
export const ORGANIZERS = [
  { person: 'Ishaan Dutta', name: 'Loud Monsoon Live', slug: 'loud-monsoon', category: 'music' },
  { person: 'Zoya Merchant', name: 'After Ten', slug: 'after-ten', category: 'nightlife' },
  { person: 'Rohit Sawant', name: 'Punchline Post', slug: 'punchline-post', category: 'comedy' },
  {
    person: 'Ananya Pillai',
    name: 'Curtain Rope Company',
    slug: 'curtain-rope',
    category: 'theatre',
  },
  { person: 'Kaveri Iyer', name: 'Ghungroo House', slug: 'ghungroo-house', category: 'dance' },
  { person: 'Harpreet Gill', name: 'Maidan Sports', slug: 'maidan-sports', category: 'sports' },
  { person: 'Tenzin Norbu', name: 'Longest Way Up', slug: 'longest-way-up', category: 'outdoors' },
  { person: 'Bhavna Shah', name: 'Season of Lamps', slug: 'season-of-lamps', category: 'festival' },
  {
    person: 'Neel Chatterjee',
    name: 'Made on Sunday',
    slug: 'made-on-sunday',
    category: 'workshop',
  },
  { person: 'Fatima Qureshi', name: 'The Long Table', slug: 'the-long-table', category: 'food' },
  { person: 'Vikram Rao', name: 'Open Page Society', slug: 'open-page', category: 'talk' },
  {
    person: 'Mira Fernandes',
    name: 'White Wall Projects',
    slug: 'white-wall',
    category: 'exhibition',
  },
] as const;

/** Every state, the big cities more often. Some are written the old way or are suburbs, as organizers write them. */
export const CITIES: Record<string, number> = {
  Mumbai: 9,
  Thane: 2,
  'Navi Mumbai': 2,
  Delhi: 7,
  'New Delhi': 2,
  Gurugram: 3,
  Noida: 2,
  Bengaluru: 8,
  Bangalore: 1,
  Hyderabad: 6,
  Chennai: 6,
  Kolkata: 6,
  Pune: 6,
  Ahmedabad: 5,
  Jaipur: 3,
  Udaipur: 2,
  Jodhpur: 1,
  Jaisalmer: 1,
  Lucknow: 3,
  Varanasi: 2,
  Agra: 1,
  Kanpur: 1,
  Prayagraj: 1,
  Chandigarh: 3,
  Amritsar: 2,
  Ludhiana: 1,
  Shimla: 1,
  Manali: 1,
  Dharamshala: 1,
  Srinagar: 1,
  Jammu: 1,
  Leh: 1,
  Dehradun: 2,
  Rishikesh: 2,
  Bhopal: 2,
  Indore: 3,
  Gwalior: 1,
  Raipur: 1,
  Nagpur: 2,
  Nashik: 2,
  Kolhapur: 1,
  Surat: 2,
  Vadodara: 2,
  Rajkot: 1,
  Bhuj: 1,
  Goa: 4,
  Patna: 2,
  Ranchi: 2,
  Jamshedpur: 1,
  Bhubaneswar: 2,
  Puri: 1,
  Cuttack: 1,
  Guwahati: 2,
  Shillong: 2,
  Kohima: 1,
  Imphal: 1,
  Agartala: 1,
  Aizawl: 1,
  Itanagar: 1,
  Gangtok: 1,
  Darjeeling: 1,
  Siliguri: 1,
  Visakhapatnam: 2,
  Vijayawada: 1,
  Tirupati: 1,
  Warangal: 1,
  Mysuru: 2,
  Mangaluru: 1,
  Hubballi: 1,
  Hampi: 1,
  Kochi: 3,
  Thiruvananthapuram: 2,
  Kozhikode: 1,
  Thrissur: 1,
  Coimbatore: 2,
  Madurai: 1,
  Tiruchirappalli: 1,
  Puducherry: 2,
  'Port Blair': 1,
};

const GROUNDS = [
  'Neem Court',
  'Peepal Street',
  'Old Mill',
  'Blue Gate',
  'Tamarind',
  'Copper Lane',
  'Palm Grove',
  'Clocktower',
  'Station Road',
  'Gulmohar',
  'Red Earth',
  'Paper Boat',
  'Old Well',
  'Silver Oak',
  'Two Rivers',
  'Kite Hill',
  'Jasmine',
  'Lamp Street',
  'Cotton Yard',
  'Stone Bridge',
];
const HOUSES: Record<Place, string[]> = {
  hall: ['Auditorium', 'Theatre', 'Hall'],
  club: ['Basement', 'Rooftop', 'Ballroom'],
  cafe: ['Cafe', 'Back Room', 'Terrace'],
  ground: ['Stadium', 'Ground', 'Sports Club'],
  lawn: ['Lawns', 'Gardens', 'Maidan'],
  studio: ['Studio', 'Loft', 'Workshop'],
  gallery: ['Gallery', 'Art House', 'Museum Rooms'],
  kitchen: ['Kitchen', 'Table', 'Bakehouse'],
  trail: ['Trailhead', 'Base Camp', 'Bus Stop'],
  water: ['Jetty', 'Boat House', 'Beach Camp'],
  centre: ['Convention Centre', 'Expo Halls', 'Campus'],
};

/** Two houses of each kind in a city, always the same ones. */
export const venueIn = (city: string, place: Place, which: number): string => {
  const seed = [...`${city}${place}`].reduce(
    (sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973,
    7,
  );
  const houses = HOUSES[place];
  return `${GROUNDS[(seed + (which % 2) * 7) % GROUNDS.length]} ${houses[(seed + which) % houses.length]}`;
};
