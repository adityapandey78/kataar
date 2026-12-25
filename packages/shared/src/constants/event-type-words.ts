import type { EventType } from './event-types.ts';

/** For the organizer's choice and for the search. `words` find a type: what people call it, in more than one language. `tells` apart two that people mix up. */
export const TYPE_WORDS: Readonly<Record<EventType, { words: string; tells?: string }>> = {
  'film-and-pop': {
    words:
      'bollywood, kollywood, tollywood, mollywood, film songs, playback, old songs, retro, orchestra, ganamela, tribute, live band, punjabi',
  },
  'indie-and-rock': { words: 'gig, band, metal, alternative, fusion, acoustic, singer songwriter' },
  'hip-hop': { words: 'rap, rapper, desi hip hop, cypher, beatbox' },
  electronic: {
    words: 'electronic, house, trance, psytrance, bass, rave, dj set',
    tells: 'People come for the artist.',
  },
  'indian-classical': {
    words:
      'hindustani, carnatic, kutcheri, kacheri, raag, raga, baithak, mehfil, khayal, dhrupad, sitar, tabla, veena, natya sangeet, bhavgeet, sugam sangeet, rabindra sangeet, sangeet',
  },
  'ghazal-and-sufi': { words: 'gazal, qawali, kawwali, mehfil, sham e ghazal' },
  'folk-music': {
    words:
      'lokgeet, lok sangeet, baul, bihu, manganiyar, nadan pattu, koli geet, powada, pahadi, tappa',
  },
  'jazz-and-blues': { words: 'soul, funk, swing, big band' },
  devotional: {
    words:
      'bhajan, bhajan clubbing, bhajan jamming, kirtan, keertan, jagran, jagrata, mata ki chowki, satsang, abhang, shabad, gospel, worship night, katha, pravachan',
  },
  'jams-and-karaoke': {
    words:
      'jam session, jamming, sing along, karaoke, antakshari, drum circle, open mic, music open mic',
  },
  'club-nights': {
    words: 'dj, club, party, bollywood night, ladies night, retro night, after party',
    tells: 'People come for the night.',
  },
  'themed-parties': {
    words:
      'pool party, boat party, silent disco, halloween, 90s party, fake shaadi, fake wedding, fake sangeet, sangeet',
  },
  'quiz-and-game-nights': { words: 'trivia, pub quiz, tambola, housie, bingo, board games, mafia' },
  'social-mixers': {
    words: 'singles, speed dating, blind date, meet new people, strangers meet',
    tells: 'To meet people.',
  },
  'stand-up': {
    words: 'standup, comedian, solo, trial show, crowd work, hasya',
    tells: 'Known comedians, ready material.',
  },
  'comedy-open-mics': {
    words: 'open mic, openmic, new jokes, line up show',
    tells: 'New jokes, many names.',
  },
  'improv-and-sketch': { words: 'roast, improvisation, musical improv' },
  plays: {
    words: 'natak, nataka, natakam, nadakam, nadagam, natok, drama, ekankika, one act, monologue',
  },
  musicals: { words: 'broadway, opera, sangeet natak' },
  'childrens-theatre': { words: 'bal natya, balnatya, kids play, story time' },
  'magic-and-circus': {
    words: 'jadoo, jaadu, magician, mentalist, illusion, kathputli, puppet, acrobat',
  },
  'folk-theatre': {
    words:
      'yakshagana, jatra, tamasha, nautanki, bhavai, koothu, therukoothu, ramlila, ram leela, dashavatar',
  },
  'classical-and-folk-dance': {
    words:
      'bharatanatyam, kathak, odissi, kuchipudi, mohiniyattam, kathakali, manipuri, arangetram, lavani, ghoomar, bhangra, chhau',
  },
  'contemporary-dance': {
    words: 'contemporary, modern dance, ballet, hip hop dance, dance battle, dance competition',
  },
  'social-dance': { words: 'salsa, bachata, kizomba, zouk, tango, swing, latin night' },
  matches: {
    words:
      'cricket, football, kabaddi, hockey, tennis, kushti, dangal, wrestling, boxing, mma, league, final',
    tells: 'People watch.',
  },
  'match-screenings': { words: 'live screening, big screen, fan park, world cup' },
  'runs-and-rides': {
    words: 'marathon, half marathon, 5k, 10k, run club, walkathon, cyclothon, cycling, triathlon',
  },
  tournaments: {
    words: 'box cricket, turf, pickleball, badminton, chess, carrom, esports, gaming, bgmi',
    tells: 'People play.',
  },
  treks: {
    words: 'trekking, hike, hiking, fort trek, killa, monsoon trek, night trek, sunrise trek',
  },
  camping: {
    words: 'tent, lake camping, star party, meteor shower, astronomy, fireflies, kajwa',
    tells: 'A night in a tent.',
  },
  'water-sports': { words: 'rafting, kayaking, surfing, scuba, snorkelling, paddling, sailing' },
  'adventure-sports': {
    words:
      'adventure, paragliding, parasailing, bungee, skydiving, hot air balloon, zipline, climbing, rappelling, caving',
  },
  'nature-walks': {
    words: 'bird watching, birding, butterfly, forest walk, nature trail, tide pool, tree walk',
  },
  'walks-and-day-trips': {
    words:
      'heritage walk, city walk, food walk, photo walk, one day trip, picnic, farm visit, agri tourism, hurda party, strawberry picking',
  },
  garba: {
    words: 'raas, ras garba, dandiya raas, disco dandiya, navratri, navaratri, garba pass',
    tells: 'The night itself.',
  },
  holi: { words: 'rang, rang panchami, dhulivandan, colours, rain dance, phoolon ki holi' },
  'new-year': { words: 'nye, 31st night, 31st party, thirty first, countdown' },
  christmas: { words: 'xmas, carols, christmas market, santa' },
  celebrations: {
    words:
      'deepavali, onam, durga puja, pujo, ganeshotsav, ganpati, dahi handi, janmashtami, lohri, pongal, vishu, bihu, baisakhi, ugadi, gudi padwa, eid, valentine',
    tells: 'The day in the calendar is the reason.',
  },
  'music-festivals': { words: 'music fest, college fest', tells: 'The music is the reason.' },
  'food-festivals': {
    words: 'food fest, street food, food truck, mango festival, beer fest, wine fest',
    tells: 'Walk from stall to stall.',
  },
  'fairs-and-markets': {
    words:
      'mela, flea market, flea, bazaar, haat, numaish, exhibition cum sale, handloom, craft fair, carnival, pop up shop, thrift, jatra',
    tells: 'Anybody can shop.',
  },
  'fan-events': { words: 'comic con, cosplay, anime, manga, k-pop, fan meet, gaming con' },
  'art-and-book-festivals': {
    words:
      'literature festival, lit fest, book fair, pustak mela, boi mela, sahitya sammelan, film festival, theatre festival',
  },
  'art-and-craft': {
    words:
      'pottery, painting, resin, candle making, block printing, paint and sip, rangoli, mehendi, crochet, warli, madhubani, calligraphy, diy',
  },
  cooking: { words: 'baking, cake, chocolate, barista, sushi, pasta' },
  'photo-film-and-writing': {
    words:
      'photography class, filmmaking, acting, screenwriting, creative writing, content creation',
  },
  'music-and-dance-classes': {
    words:
      'garba workshop, garba class, salsa class, singing class, guitar, tabla class, choreography',
    tells: 'To learn it, step by step.',
  },
  'yoga-and-wellness': {
    words:
      'meditation, dhyan, pranayam, breathwork, sound bath, sound healing, ice bath, zumba, fitness, retreat',
  },
  'business-and-tech': {
    words: 'startup, coding, ai, marketing, public speaking, finance, career, hackathon',
  },
  'childrens-camps': {
    words: 'summer camp, holiday camp, diwali camp, shibir, hobby class, kids camp',
    tells: 'Days with a programme, for children.',
  },
  'supper-clubs': { words: 'chef table, pop up dinner, home chef, tasting menu' },
  tastings: { words: 'wine tasting, whisky, gin, craft beer, coffee, cupping, tea, cheese' },
  feasts: {
    words:
      'onam sadhya, sadya, thali, iftar, sehri, daawat, dawat, high tea, buffet, christmas lunch',
    tells: 'Sit down and be served.',
  },
  lectures: { words: 'lecture, vyakhyan, panel, debate, book launch, author talk, reading' },
  'poetry-and-storytelling': {
    words:
      'kavi sammelan, hasya kavi sammelan, mushaira, shayari, kavita, spoken word, dastangoi, qissa, open mic, poetry open mic',
  },
  conferences: { words: 'summit, conclave, seminar, symposium, convention' },
  meetups: {
    words: 'community, book club, founders meet, networking, language exchange',
    tells: 'To talk about one subject.',
  },
  'art-and-photography': { words: 'gallery, painting exhibition, photo exhibition, sculpture' },
  'immersive-shows': {
    words: '360, projection, light show, digital art, planetarium, virtual reality',
  },
  'trade-fairs': {
    words: 'trade show, auto expo, property expo, job fair, education fair',
    tells: 'Companies show what they make.',
  },
};
