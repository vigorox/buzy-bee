// Deck definitions - can be loaded without CORS issues
const AVAILABLE_DECKS = [
  {
    title: "Sample Animals",
    words: "cat, dog, elephant, giraffe, lion",
  },
  {
    title: "Spelling Bee Grade 1-1",
    words:
    "stroke,scarecrow,anyway,bookstore,basketball,beautiful,walrus,search,herself,llama,plenty,himself,stuff,berry,scream,breakfast,clinic,machine,daylight,kangaroo,fade,triangle,sidewalk,neither,subject,require,starfish,against,quicksand,otter,terrible,escape,mistake,adult,toward,raccoon,slate,hamster,policeman,paddle,social,promise"
  },
  {
    title: "Spelling Bee Grade 1-2",
    words:
    "sentence,somebody,chatter,apple,force,skinny,blaze,mountain,choke,gingerbread,station,gingerbread,gather,understand,forward,ostrich,likely,pushy,subtract,public,behind,raise,aircraft,master,happen,homework,factory,guess,tomorrow,everything,message,coyote,starfish,already"
  },
  {
    title: "Spelling Bee Grade 1-3",
    words:
    "guy,fade,gingerbread,clinic,neither,machine,otter,policeman,paddle,social,promise,scarecrow,station,slate,hamster,subject,require,terrible,welcome,believe,among,discover,escape,fade,factory,forward,gather,gleam,mistake,myself,public,quicksand,raise,riddle,search"
  },
  {
    title: "Spelling Bee Grade 2A - Part 1 & 2",
    words:
    "ace, actor, almond, alphabet, amount, arrow, article, badger, barber, basic, battle, beginner, bind, borrow, bother, cactus, cartoon, center, checkers, chimney, claim, clerk, click, cliff, clue, cocoon, control, corner, cue, daydream, disk, drill, dust, enemy, equal, erase, example, field, firefly, fireworks, firm, flash, flight, fresh, giant, grand, harbor, haunt, history, hungry"
  },
  {
    title: "Spelling Bee Grade 2A - Part 3 & 4",
    words:
    "iron, island, jellyfish, knight, know-how, ladybird, lighthouse, lonely, maple, meter, middle, mole, narrow, offer, onion, period, plain, powerful, pretend, pride, recess, record, result, rude, season, settle, share, speech, steak, steel, Stone Age, strawberry, success, sundown, sunlit, sunrise, supper, telephone, thirsty, thread, toilet, total, trash, value, vote, wasp, wildcat, willow, yourself, youth"
  },
  {
    title: "Spelling Bee Grade 3A - Part 1 & 2",
    words:
      "account, addition, announce, approach, apron, arrest, attack, avocado, bagpipe, bamboo, basement, beagle, behold, billboard, bookcase, brief, broad, buttermilk, capitalize, catnip, cease, chapter, charm, churn, clever, colony, combine, comfortable, compare, complete, condition, consent, construct, content, couple, crater, creature, delight, depend, display, electric, entrap, everybody, explode, familiar, favorite, feature, freedom, funnel, grace"
  },
  {
    title: "Spelling Bee Grade 3A - Part 3 & 4",
    words:
      "grunt, hobby, hospital, human, improve, include, invite, jacket, knock, latter, leaning, library, lobster, locate, locket, madness, matching, model, needle, owe, panther, perfect, plastic, pour, prison, quest, range, rank, recall, remind, scale, scrapbook, shiny, solid, spruce, stray, tender, terror, thunder, tower, twine, twirl, unto, upper, upset, upstairs, vanish, westward, worth, written"
  },
  {
    title: "Spelling Bee Grade 3B - Part 1 & 2",
    words:
      "absolute, actual, adopt, amiss, anew, applesauce, astray, awful, bloodhound, capture, carefree, clump, cobweb, concern, conduct, course, crystal, egret, farther, fiber, fortune, fountain, gentle, glory, godfather, greenhouse, handsome, hollow, honest, joined, kingdom, liberty, limit, location, loose, magnet, meaning, metal, midnight, mink, mistreat, misuse, moral, motion, murder, noble, observe, occur, odor, oneself"
  },
  {
    title: "Spelling Bee Grade 3B - Part 3 & 4",
    words:
      "operate, oriole, otherwise, pause, perfume, pollute, powder, prefer, prevent, private, proper, provide, recent, reduce, regular, royal, rumble, sailor, scatter, scent, seize, servant, shoplift, silkworm, skyrocket, snowstorm, sputter, steady, straight, sturdy, style, surface, sweat, tangle, task, tease, temple, thief, thigh, tour, twice, union, usual, vapor, volume, wander, wealth, whenever, wound, zigzag"
  }
];