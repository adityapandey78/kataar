import { EVENT_TYPE, type EventType } from './event-types.ts';

/** For the organizer's choice and for the search. `words` find a type: what people call it, in more than one language. `tells` apart two that people mix up. */
export const TYPE_WORDS: Readonly<Record<EventType, { words: string; tells?: string }>> = {
  [EVENT_TYPE.FILM_AND_POP]: {
    words:
      'bollywood, kollywood, tollywood, mollywood, film songs, playback, old songs, retro, orchestra, ganamela, tribute, live band, punjabi',
  },
  [EVENT_TYPE.INDIE_AND_ROCK]: {
    words: 'gig, band, metal, alternative, fusion, acoustic, singer songwriter',
  },
  [EVENT_TYPE.HIP_HOP]: { words: 'rap, rapper, desi hip hop, cypher, beatbox' },
  [EVENT_TYPE.ELECTRONIC]: {
    words: 'electronic, house, trance, psytrance, bass, rave, dj set',
    tells: 'People come for the artist.',
  },
  [EVENT_TYPE.INDIAN_CLASSICAL]: {
    words:
      'hindustani, carnatic, kutcheri, kacheri, raag, raga, baithak, mehfil, khayal, dhrupad, sitar, tabla, veena, natya sangeet, bhavgeet, sugam sangeet, rabindra sangeet, sangeet',
  },
  [EVENT_TYPE.GHAZAL_AND_SUFI]: { words: 'gazal, qawali, kawwali, mehfil, sham e ghazal' },
  [EVENT_TYPE.FOLK_MUSIC]: {
    words:
      'lokgeet, lok sangeet, baul, bihu, manganiyar, nadan pattu, koli geet, powada, pahadi, tappa',
  },
  [EVENT_TYPE.JAZZ_AND_BLUES]: { words: 'soul, funk, swing, big band' },
  [EVENT_TYPE.DEVOTIONAL]: {
    words:
      'bhajan, bhajan clubbing, bhajan jamming, kirtan, keertan, jagran, jagrata, mata ki chowki, satsang, abhang, shabad, gospel, worship night, katha, pravachan',
  },
  [EVENT_TYPE.JAMS_AND_KARAOKE]: {
    words:
      'jam session, jamming, sing along, karaoke, antakshari, drum circle, open mic, music open mic',
  },
  [EVENT_TYPE.CLUB_NIGHTS]: {
    words: 'dj, club, party, bollywood night, ladies night, retro night, after party',
    tells: 'People come for the night.',
  },
  [EVENT_TYPE.THEMED_PARTIES]: {
    words:
      'pool party, boat party, silent disco, halloween, 90s party, fake shaadi, fake wedding, fake sangeet, sangeet',
  },
  [EVENT_TYPE.QUIZ_AND_GAME_NIGHTS]: {
    words: 'trivia, pub quiz, tambola, housie, bingo, board games, mafia',
  },
  [EVENT_TYPE.SOCIAL_MIXERS]: {
    words: 'singles, speed dating, blind date, meet new people, strangers meet',
    tells: 'To meet people.',
  },
  [EVENT_TYPE.STAND_UP]: {
    words: 'standup, comedian, solo, trial show, crowd work, hasya',
    tells: 'Known comedians, ready material.',
  },
  [EVENT_TYPE.COMEDY_OPEN_MICS]: {
    words: 'open mic, openmic, new jokes, line up show',
    tells: 'New jokes, many names.',
  },
  [EVENT_TYPE.IMPROV_AND_SKETCH]: { words: 'roast, improvisation, musical improv' },
  [EVENT_TYPE.PLAYS]: {
    words: 'natak, nataka, natakam, nadakam, nadagam, natok, drama, ekankika, one act, monologue',
  },
  [EVENT_TYPE.MUSICALS]: { words: 'broadway, opera, sangeet natak' },
  [EVENT_TYPE.CHILDRENS_THEATRE]: { words: 'bal natya, balnatya, kids play, story time' },
  [EVENT_TYPE.MAGIC_AND_CIRCUS]: {
    words: 'jadoo, jaadu, magician, mentalist, illusion, kathputli, puppet, acrobat',
  },
  [EVENT_TYPE.FOLK_THEATRE]: {
    words:
      'yakshagana, jatra, tamasha, nautanki, bhavai, koothu, therukoothu, ramlila, ram leela, dashavatar',
  },
  [EVENT_TYPE.CLASSICAL_AND_FOLK_DANCE]: {
    words:
      'bharatanatyam, kathak, odissi, kuchipudi, mohiniyattam, kathakali, manipuri, arangetram, lavani, ghoomar, bhangra, chhau',
  },
  [EVENT_TYPE.CONTEMPORARY_DANCE]: {
    words: 'contemporary, modern dance, ballet, hip hop dance, dance battle, dance competition',
  },
  [EVENT_TYPE.SOCIAL_DANCE]: { words: 'salsa, bachata, kizomba, zouk, tango, swing, latin night' },
  [EVENT_TYPE.MATCHES]: {
    words:
      'cricket, football, kabaddi, hockey, tennis, kushti, dangal, wrestling, boxing, mma, league, final',
    tells: 'People watch.',
  },
  [EVENT_TYPE.MATCH_SCREENINGS]: { words: 'live screening, big screen, fan park, world cup' },
  [EVENT_TYPE.RUNS_AND_RIDES]: {
    words: 'marathon, half marathon, 5k, 10k, run club, walkathon, cyclothon, cycling, triathlon',
  },
  [EVENT_TYPE.TOURNAMENTS]: {
    words: 'box cricket, turf, pickleball, badminton, chess, carrom, esports, gaming, bgmi',
    tells: 'People play.',
  },
  [EVENT_TYPE.TREKS]: {
    words: 'trekking, hike, hiking, fort trek, killa, monsoon trek, night trek, sunrise trek',
  },
  [EVENT_TYPE.CAMPING]: {
    words: 'tent, lake camping, star party, meteor shower, astronomy, fireflies, kajwa',
    tells: 'A night in a tent.',
  },
  [EVENT_TYPE.WATER_SPORTS]: {
    words: 'rafting, kayaking, surfing, scuba, snorkelling, paddling, sailing',
  },
  [EVENT_TYPE.ADVENTURE_SPORTS]: {
    words:
      'adventure, paragliding, parasailing, bungee, skydiving, hot air balloon, zipline, climbing, rappelling, caving',
  },
  [EVENT_TYPE.NATURE_WALKS]: {
    words: 'bird watching, birding, butterfly, forest walk, nature trail, tide pool, tree walk',
  },
  [EVENT_TYPE.WALKS_AND_DAY_TRIPS]: {
    words:
      'heritage walk, city walk, food walk, photo walk, one day trip, picnic, farm visit, agri tourism, hurda party, strawberry picking',
  },
  [EVENT_TYPE.GARBA]: {
    words: 'raas, ras garba, dandiya raas, disco dandiya, navratri, navaratri, garba pass',
    tells: 'The night itself.',
  },
  [EVENT_TYPE.HOLI]: {
    words: 'rang, rang panchami, dhulivandan, colours, rain dance, phoolon ki holi',
  },
  [EVENT_TYPE.NEW_YEAR]: { words: 'nye, 31st night, 31st party, thirty first, countdown' },
  [EVENT_TYPE.CHRISTMAS]: { words: 'xmas, carols, christmas market, santa' },
  [EVENT_TYPE.CELEBRATIONS]: {
    words:
      'deepavali, onam, durga puja, pujo, ganeshotsav, ganpati, dahi handi, janmashtami, lohri, pongal, vishu, bihu, baisakhi, ugadi, gudi padwa, eid, valentine',
    tells: 'The day in the calendar is the reason.',
  },
  [EVENT_TYPE.MUSIC_FESTIVALS]: {
    words: 'music fest, college fest',
    tells: 'The music is the reason.',
  },
  [EVENT_TYPE.FOOD_FESTIVALS]: {
    words: 'food fest, street food, food truck, mango festival, beer fest, wine fest',
    tells: 'Walk from stall to stall.',
  },
  [EVENT_TYPE.FAIRS_AND_MARKETS]: {
    words:
      'mela, flea market, flea, bazaar, haat, numaish, exhibition cum sale, handloom, craft fair, carnival, pop up shop, thrift, jatra',
    tells: 'Anybody can shop.',
  },
  [EVENT_TYPE.FAN_EVENTS]: {
    words: 'comic con, cosplay, anime, manga, k-pop, fan meet, gaming con',
  },
  [EVENT_TYPE.ART_AND_BOOK_FESTIVALS]: {
    words:
      'literature festival, lit fest, book fair, pustak mela, boi mela, sahitya sammelan, film festival, theatre festival',
  },
  [EVENT_TYPE.ART_AND_CRAFT]: {
    words:
      'pottery, painting, resin, candle making, block printing, paint and sip, rangoli, mehendi, crochet, warli, madhubani, calligraphy, diy',
  },
  [EVENT_TYPE.COOKING]: { words: 'baking, cake, chocolate, barista, sushi, pasta' },
  [EVENT_TYPE.PHOTO_FILM_AND_WRITING]: {
    words:
      'photography class, filmmaking, acting, screenwriting, creative writing, content creation',
  },
  [EVENT_TYPE.MUSIC_AND_DANCE_CLASSES]: {
    words:
      'garba workshop, garba class, salsa class, singing class, guitar, tabla class, choreography',
    tells: 'To learn it, step by step.',
  },
  [EVENT_TYPE.YOGA_AND_WELLNESS]: {
    words:
      'meditation, dhyan, pranayam, breathwork, sound bath, sound healing, ice bath, zumba, fitness, retreat',
  },
  [EVENT_TYPE.BUSINESS_AND_TECH]: {
    words: 'startup, coding, ai, marketing, public speaking, finance, career, hackathon',
  },
  [EVENT_TYPE.CHILDRENS_CAMPS]: {
    words: 'summer camp, holiday camp, diwali camp, shibir, hobby class, kids camp',
    tells: 'Days with a programme, for children.',
  },
  [EVENT_TYPE.SUPPER_CLUBS]: { words: 'chef table, pop up dinner, home chef, tasting menu' },
  [EVENT_TYPE.TASTINGS]: {
    words: 'wine tasting, whisky, gin, craft beer, coffee, cupping, tea, cheese',
  },
  [EVENT_TYPE.FEASTS]: {
    words:
      'onam sadhya, sadya, thali, iftar, sehri, daawat, dawat, high tea, buffet, christmas lunch',
    tells: 'Sit down and be served.',
  },
  [EVENT_TYPE.LECTURES]: {
    words: 'lecture, vyakhyan, panel, debate, book launch, author talk, reading',
  },
  [EVENT_TYPE.POETRY_AND_STORYTELLING]: {
    words:
      'kavi sammelan, hasya kavi sammelan, mushaira, shayari, kavita, spoken word, dastangoi, qissa, open mic, poetry open mic',
  },
  [EVENT_TYPE.CONFERENCES]: { words: 'summit, conclave, seminar, symposium, convention' },
  [EVENT_TYPE.MEETUPS]: {
    words: 'community, book club, founders meet, networking, language exchange',
    tells: 'To talk about one subject.',
  },
  [EVENT_TYPE.ART_AND_PHOTOGRAPHY]: {
    words: 'gallery, painting exhibition, photo exhibition, sculpture',
  },
  [EVENT_TYPE.IMMERSIVE_SHOWS]: {
    words: '360, projection, light show, digital art, planetarium, virtual reality',
  },
  [EVENT_TYPE.TRADE_FAIRS]: {
    words: 'trade show, auto expo, property expo, job fair, education fair',
    tells: 'Companies show what they make.',
  },
};
