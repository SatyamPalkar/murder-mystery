// Story of Death at Blackmere: every word of the case, and nothing but data.
// SPOILERS. The truth, the clue table and the fairness check are in design/mystery.md.
//
// How to read it:
// - Clue, question, puzzle and event ids share one namespace. Any `requires` or `trigger.all` lists ids that must
//   ALL be done: clue found, question asked, puzzle solved, event played. An empty list means open from the start.
// - A clue with `puzzle` cannot be picked up. Its object opens that puzzle, and solving it gives the clue.
//   A clue with `object: null` has no object in the room and comes only from its puzzle.
// - `lines` and `beats` are {speaker?, expr, text}. No speaker, or speaker null, means narration.
// - Portrait moods: calm guarded shaken angry.
// - `accusation` and `endings` follow the assumptions listed at the top of rules.js.

export const title = {
  name: 'Death at Blackmere',
  case: 'Case No. 001',
  tagline: 'A storm has cut off the manor. Your host is dead. His piano is still playing. And someone has bought your debts.',
  date: 'Blackmere Manor, Cornwall. 14 November 1932.',
};

// ---------------------------------------------------------------------------------------------
// The opening is played: `acts` are its steps in order, and a reload comes back to the one it left. The narrator speaks over
// what is going on, so every line is short. What the case needs from it is listed in design/mystery.md.
export const prologue = {
  acts: ['hall', 'door', 'storm', 'lie', 'note'],
  hall: {
    place: 'Entrance hall, 9:15 pm', goal: 'Take your lantern to the old clock.', touch: 'Tap where you want to walk.', keys: 'Click where you want to walk, or use the arrow keys.',
    tell: 'Somebody has bought your debts, and sent you here to dinner. Behind closed doors your host, Edmund Vale, is playing the piano. Nobody is allowed to watch.',
    thing: 'Long-case clock',
  },
  shot: { place: 'Entrance hall, 9:17 pm', goal: 'It came from the study.',
    tell: 'One shot, through the study door. It has killed the clock beside you. Behind the other door, the piano did not miss a note.' },
  door: {
    place: 'The study door', goal: 'Break it down.', together: 'Break it down, all of you.', how: 'Push when the rings meet.',
    tell: 'The study is locked from the inside.',
    // Said once the door has given way by so much.
    asides: [
      { at: .22, text: 'An hour ago he carved for you, badly and left-handed, and raised his glass. “After the music,” he said, “I shall say something unpleasant.”' },
      { at: .66, text: 'You have your backs to the house. Anyone could be passing behind you.' },
    ],
    time: '9:25 pm', open: 'It took you eight minutes.',
  },
  storm: {
    place: 'Study, 9:25 pm', goal: 'Save what you can from the storm.',
    tell: 'Edmund Vale is dead beside his desk, and the storm has got in. Save what you can.',
    seconds: 60, wedged: 'The last thing the wind finds is a book, and what was marking the page.',
    over: 'You force the window shut. Whatever is wet now will have to be looked at again when it is dry.',
    all: 'You have it all, and the window shut behind it.',
  },
  // Things to save, and how many seconds each will last. `clue`: it goes into the case book. The others are worth knowing and never needed.
  // `vera`: what she says when it is held up to her.
  things: [
    { id: 'papers', clue: 'torn_envelope', name: 'Papers on the desk', at: [720, 190], stand: [720, 322], face: 'back', lasts: 32,
      saved: 'An envelope for the relief fund accounts. It has been torn open, and it is empty.', lost: 'The papers have gone over the desk and into the wet.',
      vera: 'That is Iris’s department. Do put it down, it is dripping.' },
    { id: 'telegram', name: 'Paper in the hearth', at: [212, 800], stand: [330, 806], face: 'left', lasts: 42,
      saved: 'A telegram, singed along one edge. “Constable crossing by first tide. Say nothing at table.”', lost: 'The draught has put the paper in the hearth on the fire.',
      vera: 'A constable. He might have told me to lay another place.' },
    { id: 'diary', name: 'Desk diary', at: [600, 205], stand: [600, 322], face: 'back', lasts: 50,
      saved: 'His diary. For tomorrow, “Solicitor, ten o’clock.” For tonight, one line. “Tell them after the music.”', lost: 'Rain has turned the diary to blue water.',
      vera: 'He wrote down everything he meant to do. It saved him from doing it.' },
    { id: 'sill', clue: 'open_window', name: 'Window sill', at: [1050, 62], stand: [1064, 164], face: 'back', lasts: 60,
      saved: 'Mud on the sill, and a latch lifted from the inside. He let somebody in.', lost: 'The rain has reached the sill before you.',
      vera: 'Mud. In November, in Cornwall. How very suspicious.' },
    { id: 'letter', clue: 'deeds_letter', name: 'Book by the armchair', at: [1120, 836], stand: [1060, 800], face: 'right', lasts: 60,
      saved: 'A letter from his solicitor, marking the page. Somebody who wears scent has read it before you.', lost: null },
  ],
  lie: {
    place: 'Study, 9:30 pm', guest: 'vera', at: { x: 757, y: 800, view: 'back' }, proof: 'letter', goal: 'She is lying. Show her what proves it.',
    arrives: 'Vera Vale is in the doorway. She was married to him until a quarter of an hour ago.',
    says: [
      { speaker: 'vera', expr: 'shaken', text: 'No. Do not tell me. I can see his hand.' },
      { speaker: 'vera', expr: 'calm', text: 'You will want to know whether we were happy. We were. There was no trouble at all between Edmund and me.' },
    ],
    others: [{ id: 'hole', name: 'The hole in the door', vera: 'A hole in a door. He is past minding the draught.' }],
    caught: [
      { speaker: 'vera', expr: 'guarded', text: 'Oh. You read other people’s books.' },
      { speaker: 'vera', expr: 'guarded', text: 'I said that there was no trouble. That was a kindness to Edmund, and now you have spoiled it.' },
      { speaker: 'vera', expr: 'calm', text: 'I shall be in the gallery. When you have a better question, bring it upstairs.' },
      { expr: 'calm', text: 'She lied, and now you both know it. Everyone in this house will lie to you tonight. Show them the right thing.' },
    ],
    not: 'She has an answer for that. Try something else.',
  },
  note: {
    eyebrow: 'In your own pocket', title: 'A folded note', sign: 'The Collector',
    tell: 'You put the letter in your coat. There is something in the pocket that was not there at dinner.', each: 'There is one in every coat.',
    text: 'I hold your debts. Tonight I shall offer to forgive them, a little at a time, in return for small favours. Nobody need ever know that you said yes.',
    after: 'Your coats hung on the rail all through dinner. The tide has the causeway until dawn. There are three other people in this house, and one of them has killed a man.',
    begin: 'Begin the investigation',
  },
};

// ---------------------------------------------------------------------------------------------
export const detectives = [
  { id: 'ash', name: 'Ash', background: 'Once an inspector at Scotland Yard, now a name on a frosted door.',
    stake: 'In June a harbour widow wrote to you to ask where the relief money had gone. You marked the letter “No action”. You have it in your coat.' },
  { id: 'reed', name: 'Reed', background: 'Examines claims for a London insurer, and is seldom thanked for it.',
    stake: 'You ruled that the fishing boat Morwenna was unfit for sea, and nine families were paid nothing. You signed it on a Friday, in a hurry.' },
  { id: 'third', name: 'Cole', background: 'A surgeon in the war, and a card player since.',
    stake: 'Three years ago you set the bones of Edmund Vale’s right hand and swore it would mend. You never wrote to ask.' },
  { id: 'fourth', name: 'Wren', background: 'Crime reporter for a paper that prefers weddings.',
    stake: 'You praised the Harbour Relief concert in print before it took place. It never did take place, and you never printed that.' },
];

// ---------------------------------------------------------------------------------------------
// Dealt in order: rules.dealLetters(). One player gets all four. Two players get 1+3 and 2+4.
export const letters = [
  { id: 'letter_order', title: 'What you saw at dinner',
    text: 'You watched Edmund turn three wheels on his red box. First came the flower, then the ship’s anchor, last the thing that rings.' },
  { id: 'letter_anchor', title: 'A chandler’s invoice',
    text: 'It was folded in with your invitation. In the margin someone has sketched an anchor beside the number 4.' },
  { id: 'letter_bell', title: 'An engraver’s receipt',
    text: 'For cutting the wheels of one dispatch box. The engraver lists the bell as 8 and the crown as 2.' },
  { id: 'letter_rose', title: 'A florist’s card',
    text: 'Pinned to the flowers in your room. A note on the back reads, “The rose stands for 6.”' },
];

// ---------------------------------------------------------------------------------------------
// `first` is said on the first visit, then `later` and `again` take turns.
export const rooms = [
  { id: 'hall', name: 'Entrance hall',
    first: 'The floor points in eight directions. The tide has closed all of them.',
    later: 'Glass still ticks underfoot by the clock.',
    again: ['The hall again. Your footsteps get here before you do.', 'Back under the great stairs. The house waits to see which way you will go.'] },
  { id: 'music', name: 'Music room',
    first: 'The nocturne is here, going round. It is a warm room, and nobody in it looks warm.',
    later: 'Candles, lilies, and an empty piano stool.',
    again: ['The music room. The chairs still face a man who is not coming.', 'Wax has run down the candlesticks, and nobody has trimmed a wick.'] },
  { id: 'study', name: 'Study',
    first: 'The fire is lit, the lamp is lit, and the host is on the floor.',
    later: 'Edmund keeps the room as he left it.',
    again: ['The study. The fire has burned a little lower since you were here.', 'Rain on the glass, and one man who keeps perfectly still.'] },
  { id: 'garden', name: 'Winter garden',
    first: 'Broken panes, wet tiles, orchids under glass. The storm has been let in, and it has not been alone.',
    later: 'Water falls from the statue’s jug as if nothing had happened.',
    again: ['The winter garden. Green shadows, and the sea somewhere below them.', 'Every leaf in here is listening to the rain.'] },
  { id: 'gallery', name: 'Gallery',
    first: 'Up here the dead Vales hang in good frames. The camera has its back to them.',
    later: 'The portraits look past you, towards the stairs.',
    again: ['The gallery. A wall of painted Vales, and not one of them will be called as a witness.', 'Up the stairs again, and into the company of the dead.'] },
  { id: 'cloakroom', name: 'Cloakroom',
    first: 'Rows of coats, all standing very still.',
    later: 'Wet wool, lilies, and somebody else’s scent.',
    again: ['The cloakroom. Empty sleeves, all of them pointing at the floor.', 'Rain is still running out of the coats.'] },
];

// ---------------------------------------------------------------------------------------------
// tags: what the clue bears on. `hints`: [nudge, where, solution], used by rules.hintText(). With no third line, the
// standard “Show me” line from rules.js is used.
export const clues = [
  { id: 'hall_clock', room: 'hall', object: 'Long-case clock', title: 'The murdered clock', shown: 'You tell them about the murdered clock.',
    text: 'This clock stopped years ago; the cobwebs are older than the bullet. The shot came through the study door from the inside and burst its case. Your own watch said 9:17.',
    shortNote: 'One shot, fired inside the study at 9:17.',
    tags: ['time_of_death'], requires: [],
    hints: ['The shot broke more than the silence.', 'Look at the tall clock in the entrance hall.'] },

  { id: 'body', room: 'study', object: 'Dust sheet by the desk', title: 'Edmund Vale', shown: 'You tell them how Edmund died.',
    text: 'One wound, and powder burns on the shirt: whoever fired was within arm’s reach. The door key is in his own waistcoat pocket, and the open desk drawer holds only a revolver’s shape in green baize. Two fingers of his right hand are drawn tight to the palm by an old injury.',
    shortNote: 'Shot at arm’s length with his own missing revolver. He had locked the door himself. Old injury to the right hand.',
    tags: ['he_met_someone', 'could_not_play', 'weapon'], requires: [],
    hints: ['Start with the dead man himself.', 'Lift the dust sheet beside the study desk.'] },

  { id: 'torn_silk', room: 'study', object: 'Edmund’s left hand', title: 'Torn silk', shown: 'You show the torn silk.',
    text: 'His left hand is shut on a scrap of black silk no bigger than a stamp. One silver thread has pulled loose from it. It is too small to show a pattern.',
    shortNote: 'Edmund tore black silk with silver thread from whoever shot him.',
    tags: ['points_vera', 'points_felix', 'touched_killer'], requires: ['body'],
    hints: ['Edmund did not let go of everything.', 'Look in his left hand, under the dust sheet.'] },

  { id: 'open_window', room: 'study', object: 'The far window', title: 'The unlatched window', shown: 'You tell them the study window was off its latch.',
    text: 'Somebody has pulled it to against the rain, but the latch is up. It was lifted from the inside, and nothing is forced. There is mud on the sill, some coming in and some going out. A terrace runs beneath it towards the winter garden.',
    shortNote: 'Edmund let his visitor in by the window. The visitor left the same way.',
    tags: ['route', 'he_met_someone'], requires: [],
    hints: ['Rain is getting into the study, so something else could have.', 'Look at the far window, behind the study desk.'] },

  { id: 'torn_envelope', room: 'study', object: 'Papers on the desk', title: 'An empty envelope', shown: 'You show the empty envelope.', note: { order: 3, mark: 'III', pitch: 'C' },
    text: 'The sleeve is marked “Relief fund accounts, Miss Bell to keep”, and there is nothing in it. The torn flap is limp with rain, in the shape of a wet thumb. Someone has pencilled “III · C” in the corner.',
    shortNote: 'Someone came in from the rain looking for the relief accounts, which Iris kept. III · C.',
    tags: ['motive_fund', 'route', 'points_iris', 'piano_mark'], requires: [],
    hints: ['Somebody has been through the paperwork.', 'Look at the loose papers on the study desk.'] },

  // New object: the books on the round table beside the armchair, at about (1120,836) in study.jpg.
  { id: 'deeds_letter', room: 'study', object: 'Books by the armchair', title: 'The solicitor’s letter', shown: 'You show the solicitor’s letter.',
    text: 'It is marking a page. “As you ask, Mrs Vale’s name can be struck from the deeds of Blackmere on the 15th. She need not be told until it is done.” That is tomorrow, and the letter has been folded and unfolded by somebody who wears scent.',
    shortNote: 'Edmund meant to take Vera’s name off the house tomorrow without telling her. Somebody had already read the letter.',
    tags: ['points_vera'], requires: [],
    hints: ['Edmund had been reading, and not for pleasure.', 'Look at the books on the round table by the study armchair.'] },

  { id: 'dispatch_box', room: 'study', object: 'Red dispatch box', title: 'The relief accounts', shown: 'You show the relief accounts.', puzzle: 'box',
    text: 'Harbour Relief Fund, 9 May: £800 to Grey Concerts for a benefit at Truro that never took place. The voucher is countersigned “I. Bell”. Edmund has written beneath it, “One of them has lied to me. Police by the first tide.”',
    shortNote: '£800 of relief money is gone. Paid to Felix’s company, signed for by Iris. Edmund had sent for the police.',
    tags: ['motive_fund', 'points_felix', 'points_iris'], requires: [],
    hints: ['Somebody at the table watched Edmund open something red.', 'The dispatch box on the study desk has three wheels. Your private letters hold the numbers.', 'Flower, anchor, bell. Set the wheels to 6, 4, 8.'] },

  { id: 'gramophone', room: 'music', object: 'Gramophone', title: 'The gramophone', shown: 'You ask about the gramophone.',
    text: 'The label reads “Edmund Vale, Nocturne, 3 minutes”, and the repeat lever is set to ON. The motor casing is hot to the hand, though you could not say how long that takes.',
    shortNote: 'A three-minute record of the nocturne, set to repeat. The motor is hot.',
    tags: ['alibi_record'], requires: [],
    hints: ['Edmund owned more than one thing that could play.', 'Look at the gramophone in the music room.'] },

  { id: 'programme', room: 'music', object: 'Music stand', title: 'The running order', shown: 'You show the running order.',
    text: 'It is in Edmund’s cramped left hand. “9:10, the nocturne, and Miss Bell’s camera to begin on the first note. 9:25, supper and the truth. Doors closed throughout. I need only ten minutes.”',
    shortNote: 'Edmund planned to slip away. The nocturne and the camera were to start at 9:10, and supper was at 9:25.',
    tags: ['he_met_someone', 'camera_start'], requires: [],
    hints: ['Somebody planned this evening to the minute.', 'Look at the music stand, beside the gramophone.'] },

  { id: 'piano_keys', room: 'music', object: 'Piano keyboard', title: 'Pollen on the keys', shown: 'You tell them about the pollen on the keys.',
    text: 'The lilies on the piano have been shedding all evening. Orange pollen lies across the lower keys as evenly as frost. There is not one fingermark in it.',
    shortNote: 'Nobody has touched the bass keys of the piano tonight.',
    tags: ['alibi_record', 'no_live_player'], requires: ['q_felix_where', 'q_iris_saw'],
    hints: ['Two people have something to say about the recital: whoever says they were playing, and whoever watched the hall.', 'Ask at the piano who was playing, and ask Miss Bell what she saw. Then look closely at the piano keys.', 'Go to the music room and look at the lower keys of the piano, under the lilies.'] },

  { id: 'piano_drawer', room: 'music', object: 'Piano fretwork', title: 'The letter in the piano', shown: 'You show the letter from the piano.', puzzle: 'piano',
    text: '“Vera, you were always quicker than me. I have put the relief money back with our own silver, and the disc will hold the house while I see one of them alone, for someone I trusted ought to have the chance to explain. After that we shall be poor and honest. E.”',
    shortNote: 'The recital was a record. Edmund used it to meet, in private, someone he had trusted with the fund.',
    tags: ['alibi_record', 'motive_fund', 'clears_vera_motive'], requires: ['piano_keys'],
    hints: ['Edmund left small musical marks about the house. They are numbered.', 'Play the four marked notes on the piano, in the order of their numerals.', 'I, II, III, IV. Play E, G, C, D.'] },

  { id: 'invitation', room: 'hall', object: 'Books beside the decanter', title: 'A dinner invitation', shown: 'You show the dinner invitation.', note: { order: 1, mark: 'I', pitch: 'E' },
    text: '“The Vale Harbour Relief Benefit. Formal dress required.” On the back, in a left-handed pencil: “V. Twelve years tonight. Four notes, my dear, and no cheating.” Beneath it is a small mark, “I · E”.',
    shortNote: 'Edmund laid an anniversary puzzle for Vera: four numbered notes. I · E.',
    tags: ['piano_mark'], requires: [],
    hints: ['Not every invitation has been read on both sides.', 'Look at the books beside the decanter in the entrance hall.'] },

  { id: 'muddy_tracks', room: 'garden', object: 'Prints by the lower doors', title: 'Muddy prints', shown: 'You tell them about the muddy prints.', note: { order: 4, mark: 'IV', pitch: 'D' },
    text: 'One pair of soles, three times over: in from the terrace, down to the lower doors above the sea, and back towards the sofa. Something heavy could have gone over that rail, and nobody would hear it land. A brass plant tag by the doors is scratched “IV · D”.',
    shortNote: 'The killer came back through the garden, probably threw the gun into the sea, and stopped at the sofa. IV · D.',
    tags: ['route', 'weapon', 'piano_mark'], requires: [],
    hints: ['The storm brought somebody in with it.', 'Look at the floor by the lower doors of the winter garden.'] },

  { id: 'wet_shoes', room: 'garden', object: 'Shadow beside the wicker sofa', title: 'Wet galoshes', shown: 'You show the wet galoshes.',
    text: 'House galoshes, big enough to go over anybody’s shoes, pushed into the shadow of the sofa. The valet’s ticket is still tied to one heel: “Miss Bell, 3:40.” They are wet outside, dry within, and the lining is smeared with orange lily pollen.',
    shortNote: 'Lent to Iris at 3:40. Worn in the rain, over dry shoes with lily pollen on them, and then hidden.',
    tags: ['route', 'points_iris', 'points_felix'], requires: [],
    hints: ['Something was put away in a hurry, by somebody who had been outside.', 'Look beside the wicker sofa in the winter garden.'] },

  { id: 'plate_camera', room: 'gallery', object: 'Camera and plate rack', title: 'The plate for 9:17', shown: 'You show the plate for 9:17.', puzzle: 'plates',
    text: 'In plate eight Vera and Iris stand close together at the silver case, up a flight of stairs from the study. Something has just startled them, and both faces are quite clear.',
    shortNote: 'At 9:17 Vera and Iris were together in the gallery.',
    tags: ['clears_vera', 'clears_iris'], requires: ['hall_clock', 'programme'],
    hints: ['The camera in the gallery kept its own time. Learn when it started.', 'One plate a minute, and the first was taken on the first note. Choose the plate for the minute of the shot.', 'Plate one is 9:10, so plate eight is 9:17.'] },

  { id: 'silver_case', room: 'gallery', object: 'Silver display case', title: 'The family silver', shown: 'You ask about the family silver.',
    text: 'There is a saleroom ticket tucked under every piece, and Edmund has signed the slip: “Proceeds, £800, to the Harbour Relief Fund. My wife is not to be told.” It shows that he was paying the money back. It does not show who had taken it, or who wished that hidden.',
    shortNote: 'Edmund was selling the silver, behind Vera’s back, to pay £800 into the fund. It does not say who took the money out.',
    tags: ['motive_fund', 'points_vera'], requires: [],
    hints: ['The Vales may not be as rich as they look.', 'Look under the silver in the case, in the gallery.'] },

  { id: 'cloakroom_book', room: 'cloakroom', object: 'Open book on the desk', title: 'The valet’s book', shown: 'You show the valet’s book.',
    text: 'The valet keeps his accounts in the margins of an old guide to the manor. “Issued 7 o’clock, all brushed and sound. Mrs Vale, black silk wrap, forty silver tassels. Mr Grey, black silk jacket, silver chevrons at the cuff. Miss Bell, grey wool. One pair galoshes to Miss Bell, 3:40.”',
    shortNote: 'Vera and Felix both wore black silk with silver, whole at 7 pm. Iris borrowed the galoshes at 3:40.',
    tags: ['points_vera', 'points_felix', 'points_iris', 'jacket_whole_at_seven'], requires: [],
    hints: ['A good valet writes everything down.', 'Read the open book on the cloakroom desk.'] },

  { id: 'veras_wrap', room: 'cloakroom', object: 'Lower clothes rail', title: 'Vera’s wrap', shown: 'You show Vera’s wrap.',
    text: 'Black silk, silver fringe, and a long rip in the hem. The two edges of the rip still meet, and nothing is missing between them. You count forty tassels.',
    shortNote: 'Vera’s wrap is torn, but no piece of it is gone.',
    tags: ['points_vera', 'clears_vera'], requires: [],
    hints: ['One of the coats is not a coat.', 'Look along the lower rail in the cloakroom.'] },

  { id: 'unpaid_bills', room: 'cloakroom', object: 'Small silver box', title: 'Vera’s box', shown: 'You show the box of pawn tickets.', note: { order: 2, mark: 'II', pitch: 'G' },
    text: 'Pawn tickets for a widow’s worth of jewels, and she was not a widow until tonight. Under them is a final reminder for Edmund’s life policy: £2,000, payable to his wife. The lid is scratched inside with “II · G”.',
    shortNote: 'Vera has pawned her jewels. Edmund’s life was insured for £2,000. II · G.',
    tags: ['points_vera', 'piano_mark'], requires: [],
    hints: ['Somebody has been short of money, and careful to hide it.', 'Open the small silver box on the cloakroom desk.'] },

  { id: 'cough', room: 'gallery', object: null, title: 'The cough that kept time', shown: 'You tell them about the cough on the record.', puzzle: 'cough_time',
    text: 'By Vera’s account, the same small cough at 9:11, at 9:14 and at 9:17, and so again at 9:20. People cough. They do not cough by the clock.',
    shortNote: 'Vera says that the same cough came round every three minutes. Nobody else has mentioned it.',
    tags: ['alibi_record', 'no_live_player'], requires: ['q_vera_heard'],
    hints: ['Ask everyone what they heard of the recital. One of them was listening closely.', 'Vera, in the gallery, noticed a sound that came more than once. Look at the times.', '9:11, 9:14, 9:17. The next is 9:20.'] },
];

// ---------------------------------------------------------------------------------------------
export const puzzles = [
  { id: 'box', kind: 'dials', room: 'study', clue: 'dispatch_box', requires: [], letters: true, // it sends them to their private letters
    title: 'The dispatch box', prompt: 'Three brass wheels, numbered 0 to 9. A flower, an anchor and a bell are cut above them.',
    dials: ['flower', 'anchor', 'bell'], answer: [6, 4, 8],
    wrong: ['The lid does not move.', 'Not that. Somebody here knows a number you do not.', 'The box keeps its opinion.'],
    solved: 'The third wheel settles, and the lid lifts a finger’s width by itself.' },

  { id: 'piano', kind: 'notes', room: 'music', clue: 'piano_drawer', requires: ['piano_keys'],
    title: 'Four notes', prompt: 'The piano is in tune and nobody has asked it anything all night. Which four notes?',
    keys: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], answer: ['E', 'G', 'C', 'D'],
    wrong: ['The notes hang in the air and nothing answers.', 'Close enough to be sad. Not close enough.', 'Wrong. The order matters to somebody.'],
    solved: 'Four notes, and none of them from the nocturne. Something clicks behind the fretwork, and a shallow drawer slides out.' },

  { id: 'plates', kind: 'choice', room: 'gallery', clue: 'plate_camera', requires: ['hall_clock', 'programme'],
    title: 'The glass plates',
    prompt: 'Ten glass plates stand in a rack, numbered and still wet from the dish. The clockwork takes one as it starts and one every minute after. Which was taken at the moment of the shot?',
    locked: 'Ten glass plates, numbered but not timed. The clockwork takes one as it starts and one every minute after. You need the minute it started, and the minute of the shot.',
    options: [
      { id: 'plate_1', label: 'Plate 1', text: 'Vera fastens her pearls. Iris is a blur, stepping back from the lens.' },
      { id: 'plate_2', label: 'Plate 2', text: 'Both women at the silver case. Vera has begun to smile at something, and not kindly.' },
      { id: 'plate_3', label: 'Plate 3', text: 'Vera alone. Iris is gone from the frame.' },
      { id: 'plate_4', label: 'Plate 4', text: 'Both women. Iris is talking, and Vera is not listening.' },
      { id: 'plate_5', label: 'Plate 5', text: 'Both women. Vera has turned her head towards the floor, as if someone had spoken under it.' },
      { id: 'plate_6', label: 'Plate 6', text: 'Both women. Vera is looking at the stairs.' },
      { id: 'plate_7', label: 'Plate 7', text: 'Iris alone. Vera is gone from the frame.' },
      { id: 'plate_8', label: 'Plate 8', text: 'Both women, close together. Something has just startled them.' },
      { id: 'plate_9', label: 'Plate 9', text: 'Iris’s hand, very large, reaching for the camera.' },
      { id: 'plate_10', label: 'Plate 10', text: 'Black. The clockwork was stopped.' },
    ],
    answer: 'plate_8',
    wrong: ['Count again. The first plate cost no time at all.', 'The minutes and the numbers do not agree. When did the clockwork start?'],
    solved: 'Seven minutes after the first note is the eighth plate. You hold it to the candle.' },

  { id: 'cough_time', kind: 'time', room: 'gallery', clue: 'cough', requires: ['q_vera_heard'],
    title: 'A small sound', prompt: 'A cough at 9:11, at 9:14, and as the gun went off at 9:17. If nothing changed, when would it come next?',
    answer: '9:20', range: ['9:18', '9:29'],
    wrong: ['No. Count the gap between one and the next.', 'Too neat a sound for so untidy an answer. Try again.'],
    solved: '9:20. And 9:23, while you stood in the hall with splinters in your sleeves, and 9:26, over the body.' },
];

// ---------------------------------------------------------------------------------------------
// Question ids: q_<guest>_<topic>. Asked questions stay in the case book.
export const guests = [
  {
    id: 'vera', name: 'Vera Vale', role: 'The widow. She sang, once.', start: { room: 'gallery', x: 560, y: 650 },
    greeting: {
      calm: 'Do come in. Everyone else has.',
      guarded: 'You have the look of someone holding a list.',
      shaken: 'Ask me something ordinary first. The time, or the weather.',
      angry: 'I have buried a husband since dinner. Be brief.',
    },
    questions: [
      { id: 'q_vera_where', text: 'Where were you when the shot was fired?', requires: [],
        answer: [
          { expr: 'calm', text: 'In the gallery, with Iris and the silver. We were being photographed for a catalogue.' },
          { expr: 'guarded', text: 'I had wondered which of us was Lot One.' }],
        reveals: 'Alibi: gallery with Iris. True at 9:17, but she leaves out 9:16.' },

      { id: 'q_vera_heard', text: 'What did you hear of the recital?', requires: [],
        answer: [
          { expr: 'calm', text: 'Edmund’s nocturne, through the floor, and at 9:11 a little cough in the middle of it; again at 9:14, and again just as the gun went off.' },
          { expr: 'guarded', text: 'He always hated that cough; you might write down the times.' }],
        reveals: 'Opens the cough puzzle. She is testing you: she already knows what it means.' },

      { id: 'q_vera_edmund', text: 'When did you last speak to your husband?', requires: [],
        once: 'She touches the pearls at her throat, one after another.',
        answer: [
          { expr: 'calm', text: 'Five to nine, at the head of the stairs. I called him a coward, and he straightened my pearls.' },
          { expr: 'shaken', text: 'One is not told which conversation will be the last.' }],
        reveals: 'They quarrelled. She does not say what about.' },

      { id: 'q_vera_deeds', text: 'Did you know about the deeds?', requires: ['deeds_letter'],
        answer: [
          { expr: 'angry', text: 'I read it on Sunday. He was going to put me out of my own house the morning after our anniversary, and I called him a coward for it.' },
          { expr: 'guarded', text: 'You are wondering how angry I was. Very.' }],
        reveals: 'She admits a motive that runs out tomorrow. Iris can explain the letter.' },

      { id: 'q_vera_felix', text: 'How long have you known Felix Grey?', requires: ['q_vera_edmund'],
        answer: [
          { expr: 'calm', text: 'Longer than Edmund: Felix played for me when I sang; he brought his friend from the regiment to hear us, and I married the friend.' },
          { expr: 'guarded', text: 'He played at the wedding. Beautifully, and rather too slowly.' }],
        reveals: 'Felix once hoped to marry Vera.' },

      { id: 'q_vera_silk', text: 'Do you know this scrap of silk?', requires: ['torn_silk'],
        answer: [
          { expr: 'guarded', text: 'Black silk and silver. I dressed in it tonight, and I was not the only one.' },
          { expr: 'calm', text: 'The gown is whole, as you see. For the rest, better you hear it from me than from the valet.' }],
        reveals: 'She admits that it could be hers, and points to the valet’s book.' },

      { id: 'q_vera_wrap', text: 'Where is your wrap?', requires: ['torn_silk', 'cloakroom_book'],
        answer: [
          { expr: 'guarded', text: 'Downstairs. I was warm.' }],
        reveals: 'Evasion. The gallery is freezing.' },

      { id: 'q_vera_tear', text: 'How did your wrap come to be torn?', requires: ['veras_wrap', 'q_vera_wrap'],
        answer: [
          { expr: 'angry', text: 'On the foot of Iris’s camera, at nine o’clock, and I took it down to the rail myself.' },
          { expr: 'guarded', text: 'I did not say so because I saw what was in his hand when you covered him, and I can count tassels too.' }],
        reveals: 'Innocent explanation of the rip. Iris confirms it.' },

      { id: 'q_vera_bills', text: 'What happened to your jewels?', requires: ['unpaid_bills'],
        answer: [
          { expr: 'guarded', text: 'I pawned them in March to keep the house, and the insurance went unpaid in September, so if you hoped I shot him for two thousand pounds, I am sorry to disappoint you.' },
          { expr: 'shaken', text: 'He thought I had lost them, and I thought he had not noticed.' }],
        reveals: 'The policy had lapsed, so his death is worth nothing to her.' },

      { id: 'q_vera_silver', text: 'What was going to happen to the silver?', requires: ['silver_case'],
        answer: [
          { expr: 'angry', text: 'It was to be sold, and he would not say why. I supposed a woman. I am ashamed to say I hoped for a woman.' }],
        reveals: 'She did not know he was repaying the fund.' },

      { id: 'q_vera_money', text: 'What do you know about the £800?', requires: ['dispatch_box'],
        answer: [
          { expr: 'calm', text: 'That it should have fed nine families, and that Edmund went to all nine funerals.' },
          { expr: 'guarded', text: 'He stopped sleeping in October. I see now what he was adding up.' }],
        reveals: 'Edmund discovered the theft in October.' },

      { id: 'q_vera_hand', text: 'What was wrong with Edmund’s hand?', requires: ['body'],
        once: 'For the first time she looks away before she answers.',
        answer: [
          { expr: 'guarded', text: 'A boat winch, three years ago. He told the newspapers he preferred to play unseen.' },
          { expr: 'shaken', text: 'Felix plays, Edmund bows, and now you know something that would have finished him.' }],
        reveals: 'Edmund could not play. Seems to strengthen Felix’s alibi.' },

      { id: 'q_vera_record', text: 'Who started the record?', requires: ['gramophone'],
        answer: [
          { expr: 'guarded', text: 'Felix, I imagine; he never could leave a silence alone.' },
          { expr: 'calm', text: 'But if I were you I would not ask who, I would ask when.' }],
        reveals: 'A push towards the cough.' },

      { id: 'q_vera_stairs', text: 'Where did you go just before the shot?', requires: ['plate_camera'],
        answer: [
          { expr: 'shaken', text: 'To the head of the stairs, at sixteen minutes past, to listen; you were below me in the hall, looking at that dead clock.' },
          { expr: 'guarded', text: 'I was back beside Iris when it happened, and you have the photograph.' }],
        reveals: 'Explains plate seven. She could not have passed the detectives.' },

      { id: 'q_vera_cough', text: 'Whose cough was it?', requires: ['cough'],
        once: 'She laughs, once, and puts the back of her hand to her mouth.',
        answer: [
          { expr: 'shaken', text: 'Mine. Truro, two winters ago, in the room where they cut the record; Felix was at the piano, Edmund’s name was on the label, and nobody would pay for a second take.' }],
        reveals: 'The nocturne heard at 9:17 was the record.' },

      { id: 'q_vera_silence', text: 'Why did you say nothing?', requires: ['q_vera_cough', 'q_vera_hand'],
        answer: [
          { expr: 'shaken', text: 'Because the second time I heard it, I knew there was nobody at that piano, neither Edmund nor Felix.' },
          { expr: 'guarded', text: 'And because it is all that is left of my husband’s name. I wanted you to find it without my having said it.' }],
        reveals: 'Vera knew from 9:14 that the music was a record.' },

      { id: 'q_vera_letter', text: 'What did the four notes mean?', requires: ['piano_drawer'],
        once: 'She reads the letter twice, folds it along his folds, and does not give it back.',
        answer: [
          { expr: 'shaken', text: 'The first four he ever wrote me. He hid a letter behind them every anniversary, and I always let him think it had taken me an hour.' }],
        reveals: 'Explains the marks about the house.' },
    ],
    default: [
      { expr: 'calm', text: 'It is a house. It is full of things. I should not hang him on that one, whoever he is.' },
      { expr: 'guarded', text: 'How thorough of you. No.' }],
    accused: { expr: 'angry', text: 'I see. Then I shall sit with my husband, and you may talk to each other.' },
  },

  {
    id: 'felix', name: 'Felix Grey', role: 'The pianist. Edmund’s oldest friend.', start: { room: 'music', x: 900, y: 640 },
    greeting: {
      calm: 'Ah, the audience. Do sit, it makes people kinder.',
      guarded: 'Back so soon? I had hoped you were an encore.',
      shaken: 'Forgive me. I lost my place.',
      angry: 'We have done this movement. Is there another?',
    },
    questions: [
      { id: 'q_felix_where', text: 'Where were you when the shot was fired?', requires: [],
        once: 'He smiles with great ease, and keeps one cuff turned away from you.',
        answer: [
          { expr: 'calm', text: 'At the piano; Edmund slipped out after the opening bars and asked me to keep the music going, so I kept it going.' },
          { expr: 'calm', text: 'You heard me through the shot, I’m afraid. One does not stop in the middle of a bar; I thought it was the thunder.' }],
        reveals: 'LIE 1: he was playing live.' },

      { id: 'q_felix_edmund', text: 'How did you know Edmund?', requires: [],
        answer: [
          { expr: 'calm', text: 'We shared a dug-out and a piano with eleven missing keys. He was brave, and I was in tune.' },
          { expr: 'guarded', text: 'One does not get another friend of fifteen years, does one?' }],
        reveals: 'Old friends from the war.' },

      { id: 'q_felix_study', text: 'When were you last in the study?', requires: [],
        answer: [
          { expr: 'calm', text: 'Sunday, for sherry. I have not been near it tonight, and I would rather not go in now.' }],
        reveals: 'LIE. Matters once he talks about the rain on the papers.' },

      { id: 'q_felix_silk', text: 'Do you know this scrap of silk?', requires: ['torn_silk'],
        answer: [
          { expr: 'guarded', text: 'Black silk, with a little silver in it; Vera has a wrap like that, hasn’t she? I say it only because someone will.' }],
        reveals: 'He points at Vera, and says nothing about his own jacket.' },

      { id: 'q_felix_sleeve', text: 'What happened to your sleeve?', requires: ['torn_silk', 'cloakroom_book'],
        once: 'He lets you see the cuff at last. It has been folded under.',
        answer: [
          { expr: 'guarded', text: 'A nail in the garden gate, this afternoon. I expect the rest of it is halfway to Brittany by now.' }],
        reveals: 'LIE: the jacket was not his until seven.' },

      { id: 'q_felix_jacket', text: 'When were you given that jacket?', requires: ['q_felix_sleeve', 'cloakroom_book'],
        answer: [
          { expr: 'calm', text: 'This afternoon, or this evening, was it?' },
          { expr: 'shaken', text: 'Then I tore it this evening, and does it matter so very much which nail?' }],
        reveals: 'The gate story breaks.' },

      { id: 'q_felix_money', text: 'What do you know about the £800?', requires: ['dispatch_box'],
        answer: [
          { expr: 'guarded', text: 'A deposit on a hall in Truro that went bankrupt with my money in it. Edmund had the whole story, in writing.' },
          { expr: 'calm', text: 'You may read it for yourselves, if the rain has left anything of the papers on his desk.' }],
        reveals: 'LIE about the hall, and a SLIP: he says he has not been in the study tonight.' },

      { id: 'q_felix_papers', text: 'Would you repeat what you said about the papers?', requires: ['q_felix_money', 'q_felix_study', 'open_window'],
        once: 'He opens his mouth, and for a moment nothing is in it.',
        answer: [
          { expr: 'shaken', text: 'Someone said so. Iris said so.' },
          { expr: 'angry', text: 'It is a wet night, and there are such things as windows!' }],
        reveals: 'He knew the state of a room he claims not to have entered.' },

      { id: 'q_felix_hand', text: 'What was wrong with Edmund’s hand?', requires: ['body'],
        answer: [
          { expr: 'angry', text: 'It was finished, that is what was wrong with it, and I have been Edmund Vale for three years: every note mine, and every bow his.' },
          { expr: 'calm', text: 'So you see, it could only have been me you heard. I am almost glad to say it.' }],
        after: { requires: ['q_felix_cough'], answer: [
          { expr: 'angry', text: 'It was finished. I have been Edmund Vale for three years: every note mine, and every bow his.' },
          { expr: 'shaken', text: 'Even on the record. You have been listening to me all night, only not when I said.' }] },
        reveals: 'True in general and false tonight. His alibi now looks stronger.' },

      { id: 'q_felix_record', text: 'Who started the record?', requires: ['gramophone'],
        answer: [
          { expr: 'calm', text: 'I did; I stopped playing when you broke the door, and then I could not bear the quiet.' },
          { expr: 'guarded', text: 'Was that wrong of me? It seemed the decent thing, to let him finish.' }],
        after: { requires: ['q_felix_cough'], answer: [
          { expr: 'shaken', text: 'I did, at ten past nine, as he told me to. I have said so once, and I did not enjoy it.' }] },
        reveals: 'LIE 2: the record began after 9:25.' },

      { id: 'q_felix_keys', text: 'When did you last touch the piano?', requires: ['piano_keys', 'q_felix_where'],
        answer: [
          { expr: 'guarded', text: 'At twenty-five past nine. Both hands, the whole length of it, for a quarter of an hour. Why do you ask?' }],
        after: { requires: ['q_felix_cough'], answer: [
          { expr: 'shaken', text: 'Not tonight. You have the record, and you have the pollen. What more do you want from a man’s hands?' }] },
        reveals: 'LIE, contradicted by the unbroken pollen.' },

      { id: 'q_felix_cough', text: 'Whose cough was in the music?', requires: ['q_vera_cough', 'q_felix_where'],
        once: 'It is some time before he speaks. When he does, the charm has gone out of it.',
        answer: [
          { expr: 'shaken', text: 'Very well, it was the record from the start. Edmund wanted it so, and I set the needle at ten past nine and sat there like a dog told to stay.' },
          { expr: 'guarded', text: 'I was ashamed to say so, and that is all I have hidden. I never left the room.' }],
        reveals: 'Lies 1 and 2 break. LIE 3: he never left the music room.' },

      { id: 'q_felix_galoshes', text: 'Do you know these galoshes?', requires: ['wet_shoes'],
        answer: [
          { expr: 'calm', text: 'I know they are hideous. Iris was wading about in something of the kind this afternoon.' }],
        reveals: 'He points at Iris.' },

      { id: 'q_felix_alone', text: 'Did you leave the music room?', requires: ['q_felix_cough', 'wet_shoes', 'muddy_tracks'],
        answer: [
          { expr: 'angry', text: 'I have told you what I did. If you mean to accuse me, have the manners to do it properly.' },
          { expr: 'shaken', text: 'If you don’t, might we have a little quiet?' }],
        reveals: 'He has run out of stories.' },

      { id: 'q_felix_vera', text: 'How long have you known Vera?', requires: ['q_vera_felix'],
        answer: [
          { expr: 'guarded', text: 'Since before she was anybody’s wife. I asked her a question once, and she said that I was a wonderful accompanist.' }],
        reveals: 'An old wound, but not the motive.' },

      { id: 'q_felix_iris', text: 'What did you promise Iris Bell?', requires: ['q_iris_blank'],
        answer: [
          { expr: 'calm', text: 'Dear Iris. She is a very good secretary, and she reads a great many novels.' }],
        reveals: 'Cruelty, and a denial. Compare it with what Iris says.' },
    ],
    default: [
      { expr: 'calm', text: 'Charming. Is there a tune that goes with it?' },
      { expr: 'guarded', text: 'I am a musician. Do I look like a man who notices furniture?' }],
    accused: { expr: 'angry', text: 'Then there is nothing more to say, is there? How restful.' },
  },

  {
    id: 'iris', name: 'Iris Bell', role: 'The secretary. She keeps the fund’s books.', start: { room: 'cloakroom', x: 900, y: 520 },
    greeting: {
      calm: 'I have made a note of where everyone was. It seemed better than crying.',
      guarded: 'Yes. Please be exact, and I shall try to be.',
      shaken: 'I’m sorry. I keep listening for him to call down a letter.',
      angry: 'I have answered that. I can show you where.',
    },
    questions: [
      { id: 'q_iris_where', text: 'Where were you when the shot was fired?', requires: [],
        answer: [
          { expr: 'calm', text: 'In the gallery with Mrs Vale, photographing the silver. The shutter fell at the same moment as the shot, and I thought the lens had burst.' }],
        reveals: 'Alibi: gallery. The camera caught the exact minute.' },

      { id: 'q_iris_saw', text: 'What did you see during the recital?', requires: [],
        once: 'She takes off her glasses, polishes them, and puts them on again before she looks at you.',
        answer: [
          { expr: 'calm', text: 'At 9:12 I went to the head of the stairs for more light, and Mr Vale crossed the hall below me, went into the study and locked himself in.' },
          { expr: 'shaken', text: 'The music never faltered, and I thought for a moment that I had seen a ghost.' }],
        reveals: 'Edmund left the music at 9:12. Explains plate three.' },

      { id: 'q_iris_edmund', text: 'How did you come to work for Edmund?', requires: [],
        answer: [
          { expr: 'calm', text: 'My brother Tom was on the Morwenna, and Mr Vale came to the house, and I asked him for work instead of money.' },
          { expr: 'guarded', text: 'I have typed every widow’s letter since, and I know most of them by heart.' }],
        reveals: 'The stolen money was meant for families like hers.' },

      { id: 'q_iris_camera', text: 'How does the camera work?', requires: ['q_iris_where'],
        answer: [
          { expr: 'calm', text: 'By clockwork. It takes a plate as it starts and one each minute after, and I started it on the first note, as Mr Vale asked.' },
          { expr: 'calm', text: 'I developed them at once, in the basin; one likes to have something to finish.' }],
        reveals: 'Plate one is the first note, not one minute later.' },

      { id: 'q_iris_silk', text: 'Do you know this scrap of silk?', requires: ['torn_silk'],
        answer: [
          { expr: 'guarded', text: 'I was in grey wool, and I can’t tell you whose it is.' },
          { expr: 'shaken', text: 'I mean that I would rather not guess. There are two people it might be.' }],
        reveals: 'She suspects Felix, and will not say so yet.' },

      { id: 'q_iris_wrap', text: 'What happened to Vera’s wrap?', requires: ['veras_wrap'],
        answer: [
          { expr: 'calm', text: 'It caught on my tripod at nine exactly. She said a word I did not know she knew, and took it downstairs.' }],
        reveals: 'Clears the wrap independently of Vera.' },

      { id: 'q_iris_silver', text: 'What was going to happen to the silver?', requires: ['silver_case'],
        answer: [
          { expr: 'guarded', text: 'It goes to a saleroom in Exeter on Thursday. He told me not to tell Mrs Vale, and I have not enjoyed it.' }],
        reveals: 'Edmund hid the sale from Vera.' },

      { id: 'q_iris_deeds', text: 'Why was Vera to come off the deeds?', requires: ['q_vera_deeds'],
        answer: [
          { expr: 'calm', text: 'If the relief fund came up short, they could sue whoever owned the house. There were two owners, and he wanted there to be only one.' },
          { expr: 'guarded', text: 'I begged him to tell her that. He said he would do it after the music.' }],
        reveals: 'Edmund was protecting Vera, not turning her out.' },

      { id: 'q_iris_galoshes', text: 'Do you know these galoshes?', requires: ['wet_shoes', 'cloakroom_book'],
        answer: [
          { expr: 'calm', text: 'I borrowed them at 3:40 to photograph the terrace, and left them by the wicker sofa at four. I left them dry, side by side.' },
          { expr: 'guarded', text: 'That pollen isn’t from the cloakroom; the valet snips the lilies there, to save the coats.' }],
        reveals: 'Someone used them after her. The only shedding lilies are on the piano.' },

      { id: 'q_iris_hand', text: 'What was wrong with Edmund’s hand?', requires: ['body'],
        answer: [
          { expr: 'guarded', text: 'He never spoke of it. But I typed everything he could avoid writing, and I have never once seen him at the piano.' }],
        reveals: 'Independent support for Vera and Felix.' },

      { id: 'q_iris_record', text: 'Who started the record?', requires: ['gramophone'],
        answer: [
          { expr: 'guarded', text: 'I don’t know. Mr Vale showed me how the lever worked last Monday, and on Tuesday he said not to trouble.' }],
        reveals: 'A half-truth. She is leaving out a name.' },

      { id: 'q_iris_money', text: 'Why did you sign for the £800?', requires: ['dispatch_box'],
        once: 'She squares the edges of a pile of paper that is already square.',
        answer: [
          { expr: 'guarded', text: 'It is my signature; I was told the hall wanted its deposit by noon, and I signed a blank voucher.' },
          { expr: 'shaken', text: 'I found out in October, and I told Mr Vale that night. I did not tell him who had asked me.' }],
        reveals: 'She signed in good faith and is protecting someone.' },

      { id: 'q_iris_blank', text: 'Who asked you to sign it?', requires: ['q_iris_money', 'q_iris_edmund'],
        once: 'She turns a ring that is not there.',
        answer: [
          { expr: 'shaken', text: 'Felix. He had asked me to marry him on the Sunday, and he asked me for the voucher on the Monday.' },
          { expr: 'angry', text: 'I have since put those two days next to each other.' }],
        reveals: 'Felix used her. She stops protecting him.' },

      { id: 'q_iris_needle', text: 'Who else was shown the lever?', requires: ['q_iris_record', 'q_iris_blank'],
        answer: [
          { expr: 'calm', text: 'Felix, on the Tuesday. Mr Vale said, “Felix will see to the needle, he won’t mind missing the applause.”' }],
        reveals: 'The record was planned, and Felix knew.' },

      { id: 'q_iris_dinner', text: 'What do you remember of dinner?', requires: ['q_felix_sleeve', 'q_iris_blank'],
        answer: [
          { expr: 'calm', text: 'Felix passed me the salt and turned his wrist so that I should admire the cuffs. Both of them, silver all the way round.' }],
        reveals: 'The cuff was whole at eight o’clock.' },
    ],
    default: [
      { expr: 'calm', text: 'I can enter it in the list, but I don’t know what to put beside it.' },
      { expr: 'guarded', text: 'I’m afraid that is not one of mine.' }],
    accused: { expr: 'shaken', text: 'I see. I should like that in writing, please, and I should like not to speak to you again.' },
  },
];

// ---------------------------------------------------------------------------------------------
// Showing a clue to a guest: confront[clueId][guestId]. Anything not listed uses the guest's `default` (pick either).
// `after` replaces the reaction once every id in after.requires is done.
export const confront = {
  invitation: {
    vera: { expr: 'guarded', text: 'He does this every year. I had made up my mind not to look, this time.', after: { requires: ['piano_drawer'], expr: 'calm', text: 'You found it for me. He would have called that cheating.' } },
    felix: { expr: 'calm', text: 'Edmund and his parlour games. It will be a poem, and it will not scan.', after: { requires: ['piano_drawer'], expr: 'guarded', text: 'So it was not a poem. I might have known that he would put it in writing.' } },
    iris: { expr: 'calm', text: 'I typed the front. The back is his own, and he turned it face down when I came in.' },
  },
  hall_clock: {
    vera: { expr: 'calm', text: 'It was his grandfather’s, and it never kept time either.' },
    felix: { expr: 'calm', text: 'Nine-seventeen. I was in the slow section, where people cough.', after: { requires: ['q_felix_cough'], expr: 'shaken', text: 'Nine-seventeen. The needle was in the slow section. I was only in the room.' } },
    iris: { expr: 'calm', text: 'Nine-seventeen agrees with mine. I wrote it on my cuff.' },
  },
  body: {
    vera: { expr: 'shaken', text: 'Leave the sheet where it is. I know what he looks like.' },
    felix: { expr: 'guarded', text: 'No. I have seen enough friends under sheets. Must I?' },
    iris: { expr: 'shaken', text: 'He kept the revolver in the second drawer. We all knew. He used to say it was there to frighten the bills.' },
  },
  torn_silk: {
    vera: { expr: 'guarded', text: 'It might be mine. Go and count.', after: { requires: ['veras_wrap'], expr: 'calm', text: 'You have counted, then. So it is not mine, and you know how few of us that leaves.' } },
    felix: { expr: 'guarded', text: 'What a small thing to make such a fuss over.', after: { requires: ['q_felix_jacket'], expr: 'shaken', text: 'Put it away. Please. I can see perfectly well what it is.' } },
    iris: { expr: 'shaken', text: 'He must have been holding on to someone. I had hoped it was the desk.' },
  },
  open_window: {
    vera: { expr: 'calm', text: 'Edmund could never manage that latch with a wet hand. He opened it for someone.' },
    felix: { expr: 'calm', text: 'A burglar, then. Is it too late in the evening for a burglar?' },
    iris: { expr: 'guarded', text: 'It was shut at six. I shut them all at six.' },
  },
  deeds_letter: {
    vera: { expr: 'guarded', text: 'So it is still where I left it. I did wonder whether he would notice.', after: { requires: ['q_iris_deeds'], expr: 'shaken', text: 'He was putting me ashore before she sank. He might have mentioned the ship.' } },
    felix: { expr: 'calm', text: 'Off the deeds? Poor Vera. I shouldn’t read anything into its being tomorrow.' },
    iris: { expr: 'guarded', text: 'I typed the letter that this answers. Has Mrs Vale seen it? Please ask her before you ask me.' },
  },
  torn_envelope: {
    vera: { expr: 'guarded', text: 'He pencilled that mark in the corner himself. The rest of it looks like somebody in a hurry.' },
    felix: { expr: 'calm', text: 'Empty? How like Edmund, to file the envelope.' },
    iris: { expr: 'calm', text: 'I moved the accounts to the red box on Friday, at his request. Whoever tore that did not know.' },
  },
  dispatch_box: {
    vera: { expr: 'angry', text: 'Eight hundred pounds. He let me think it was a woman.' },
    felix: { expr: 'guarded', text: 'A bankrupt hall and a tidy clerk. You will find the signature is not mine.', after: { requires: ['q_iris_blank'], expr: 'angry', text: 'She told you that? She would. She has a great deal of time in the evenings.' } },
    iris: { expr: 'shaken', text: 'Yes. That is my hand. I have been waiting since October for somebody to show it to me.' },
  },
  gramophone: {
    vera: { expr: 'guarded', text: 'A horrid machine. It gets every wrong note right.' },
    felix: { expr: 'calm', text: 'Company, that’s all. One gets used to hearing oneself.', after: { requires: ['q_felix_cough'], expr: 'shaken', text: 'Yes, yes. You have had that out of me already.' } },
    iris: { expr: 'calm', text: 'The motor takes twenty minutes to grow hot. I typed out the instructions.' },
  },
  programme: {
    vera: { expr: 'shaken', text: '“Supper and the truth.” He did like to put the courses in order.' },
    felix: { expr: 'calm', text: 'There, you see? He needed ten minutes, and I gave them to him.' },
    iris: { expr: 'guarded', text: 'He would not let me type that one. I ought to have asked why.' },
  },
  piano_keys: {
    vera: { expr: 'guarded', text: 'I told them lilies were for funerals.' },
    felix: { expr: 'guarded', text: 'Lilies shed. I played, they shed, and there you are. Do you garden?', after: { requires: ['q_felix_cough'], expr: 'shaken', text: 'I looked at those keys for an hour. I never saw it.' } },
    iris: { expr: 'calm', text: 'If someone had played for fifteen minutes, there would be marks. I should have expected marks.' },
  },
  piano_drawer: {
    vera: { expr: 'shaken', text: 'That is addressed to me. You might have knocked.' },
    felix: { expr: 'shaken', text: '“The chance to explain.” He would have dined out on that sentence for years.' },
    iris: { expr: 'shaken', text: 'He trusted me as well. I would have explained, if he had asked me.' },
  },
  muddy_tracks: {
    vera: { expr: 'calm', text: 'My shoes are satin. They would not have lasted to the fountain.' },
    felix: { expr: 'calm', text: 'The gardener, surely. They do leave feet everywhere.' },
    iris: { expr: 'guarded', text: 'The gardener went across at five, and the house staff before dinner. I counted them out.' },
  },
  wet_shoes: {
    vera: { expr: 'calm', text: 'I would be shot first. Forgive me, that was poor taste.' },
    felix: { expr: 'calm', text: 'They look about the size of anyone.', after: { requires: ['q_iris_galoshes'], expr: 'angry', text: 'So there is pollen in them. There is pollen in the whole wretched room!' } },
    iris: { expr: 'guarded', text: 'Those are the pair I borrowed. That is not how I left them.' },
  },
  plate_camera: {
    vera: { expr: 'calm', text: 'So that is what I look like when I become a widow.' },
    felix: { expr: 'guarded', text: 'Side by side. How lucky for them both, and how thoughtful of someone to have a camera.' },
    iris: { expr: 'calm', text: 'I would like a print, please. It is the only proof I have ever had of being anywhere.' },
  },
  silver_case: {
    vera: { expr: 'shaken', text: '“To the Harbour Relief Fund.” Oh, you fool. You dear, close-mouthed fool.' },
    felix: { expr: 'shaken', text: 'He was paying it back himself? He never said. He might have said.' },
    iris: { expr: 'calm', text: 'Forty-one pieces. I wrote the tickets, and he would not look at them.' },
  },
  cloakroom_book: {
    vera: { expr: 'calm', text: 'The valet disapproves of us all, but he does it accurately.' },
    felix: { expr: 'guarded', text: 'He irons well. I would not hang a man on his spelling.', after: { requires: ['q_felix_sleeve'], expr: 'shaken', text: 'Seven o’clock. Yes, I see. How very careful of him.' } },
    iris: { expr: 'calm', text: 'He is never wrong. I once tried to borrow an umbrella twice.' },
  },
  veras_wrap: {
    vera: { expr: 'guarded', text: 'Forty. I counted them before you did, in the dark, with my fingers.' },
    felix: { expr: 'calm', text: 'Torn? Poor Vera. I shouldn’t have liked to be the one to notice.' },
    iris: { expr: 'calm', text: 'The tripod did that. I have offered to mend it.' },
  },
  unpaid_bills: {
    vera: { expr: 'angry', text: 'You have been through my box. I hope it was dull.' },
    felix: { expr: 'calm', text: 'Two thousand pounds. I should not like to think it, but one does, doesn’t one?' },
    iris: { expr: 'guarded', text: 'That reminder is the third. Nobody paid the first two, and after the third they stop writing.' },
  },
  cough: {
    vera: { expr: 'shaken', text: 'You did write down the times. Now ask me properly.', after: { requires: ['q_vera_cough'], expr: 'calm', text: 'Three seconds of me, going round for ever. I should have liked a better part.' } },
    felix: { expr: 'guarded', text: 'It is November. Everybody coughs. Is there a law about how often?', after: { requires: ['q_vera_cough'], expr: 'shaken', text: 'I had stopped hearing it, you know. Two years, and I had stopped hearing it.' } },
    iris: { expr: 'calm', text: 'Every three minutes? That is not a cough, then. That is a machine.' },
  },
};

// ---------------------------------------------------------------------------------------------
// Staged moments. trigger: every id in `all` done, at least `minClues` clues found, and the party in `room` (null = any).
// effects: music 'stop' | lights 'fail' (a few seconds of dark) | moves: guest walks there and stays.
export const events = [
  { id: 'ev_lights', title: 'The lights fail', trigger: { all: [], minClues: 6, room: null },
    effects: { lights: 'fail', moves: [] },
    beats: [
      { expr: 'calm', text: 'Lightning, very close. Every candle in the house lies down at once.' },
      { expr: 'calm', text: 'In the dark somebody is humming the nocturne. It carries on for a bar after the thunder, and then remembers itself.' },
      { expr: 'calm', text: 'The flames stand up again. Nobody will admit to having hummed.' }] },

  { id: 'ev_silence', title: 'The music stops', trigger: { all: ['gramophone', 'cough'], minClues: 0, room: 'music' },
    effects: { music: 'stop', moves: [
      { guest: 'vera', room: 'music', x: 640, y: 790 },
      { guest: 'felix', room: 'garden', x: 1110, y: 640 }] },
    beats: [
      { expr: 'calm', text: 'You wait beside the horn with your watch in your hand. The cough comes, to the second. You lift the needle.' },
      { expr: 'calm', text: 'The house has not been quiet since ten past nine. You can hear the sea, and then feet on the stairs.' },
      { speaker: 'vera', expr: 'shaken', text: 'Thank you. I had begun to think I should have to do it myself.' },
      { speaker: 'felix', expr: 'guarded', text: 'It was only a record, Vera.' },
      { speaker: 'vera', expr: 'calm', text: 'Yes, Felix. That is what I have been sitting upstairs thinking.' },
      { expr: 'calm', text: 'He says that he needs some air, and goes through to the winter garden without looking at the piano.' }] },

  { id: 'ev_carbon', title: 'Something on the fire', trigger: { all: ['q_iris_money'], minClues: 0, room: 'study' },
    effects: { moves: [{ guest: 'iris', room: 'study', x: 390, y: 800 }] },
    beats: [
      { expr: 'calm', text: 'Iris has got here before you. She is standing at the study grate with a sheet of blue carbon paper, held near enough to the fire to scorch, and it has not caught.' },
      { speaker: 'iris', expr: 'shaken', text: 'It is the copy of the voucher. The sum is typed, but the payee was written in afterwards, in different ink.' },
      { speaker: 'iris', expr: 'guarded', text: 'It shows that I signed a blank. It also shows that I was a fool, and I could not decide which mattered more.' },
      { expr: 'calm', text: 'She holds it out to you. Edmund lies ten feet away, and she has not once looked round.' }] },

  { id: 'ev_terrace', title: 'The terrace door', trigger: { all: ['ev_silence', 'muddy_tracks', 'wet_shoes'], minClues: 0, room: 'garden' },
    effects: { moves: [{ guest: 'felix', room: 'hall', x: 1050, y: 620 }] },
    beats: [
      { expr: 'calm', text: 'Felix is standing at the terrace door with one hand flat against the wet glass. He is looking at the place where the causeway would be.' },
      { speaker: 'felix', expr: 'calm', text: 'What time does the tide turn, do you know? One ought to know that sort of thing.' },
      { expr: 'calm', text: 'His eyes go to the wicker sofa and come back much too quickly.' },
      { speaker: 'felix', expr: 'guarded', text: 'It is cold in here. I shall wait in the hall, where you can all admire me.' }] },
];

// ---------------------------------------------------------------------------------------------
// Muttered as you pass. `late` lines are for after the event ev_silence.
export const barks = {
  vera: {
    early: ['Don’t touch the frames.', 'Someone ought to eat something.', 'Twelve years today. I had almost forgiven him by the fish.', 'That piece has no ending. He could never find one.', 'You walk like bailiffs.'],
    late: ['Listen to that. Nothing at all.', 'He would have hated the fuss, and counted the house.', 'I keep turning to tell him about it.', 'Dawn is a long way off, for a small country.'],
  },
  felix: {
    early: ['Mind the piano, she’s sensitive.', 'Fifteen years, and I still count him in.', 'Is it still raining? How silly. Of course it is.', 'Shall I play something? No. Perhaps not.', 'What do they do for breakfast here, with no servants?'],
    late: ['Does nobody else find it quiet?', 'They always clap in the wrong place.', 'How long does a tide take?', 'One, two, three, and rest.', 'He could have asked me to sit down.'],
  },
  iris: {
    early: ['Seven o’clock, eight o’clock, ten past nine.', 'The two o’clock post never went.', 'I ought to telephone someone. The line is down.', 'Tom used to say the sea keeps its own books.', 'I left the lamp on. He always asks me to leave the lamp on.'],
    late: ['It is easier to add up when it’s quiet.', 'Nine names on that boat. I can say them.', 'He never did buy the ring.', 'I would sign nothing tonight, if I were you.'],
  },
};

// ---------------------------------------------------------------------------------------------
export const accusation = {
  opening: 'You ask them all into the hall. The candles have burned down to their last inch, and so has everyone’s patience.',
  who: {
    question: 'Who shot Edmund Vale?',
    choices: [{ id: 'vera', text: 'Vera Vale' }, { id: 'felix', text: 'Felix Grey' }, { id: 'iris', text: 'Iris Bell' }],
    answer: 'felix',
    proofs: ['torn_silk', 'cloakroom_book', 'veras_wrap', 'plate_camera', 'wet_shoes'],
  },
  why: {
    question: 'Why did Edmund have to die?',
    choices: [
      { id: 'inheritance', text: 'For the insurance, before the silver was gone' },
      { id: 'fund', text: 'To hide who took the relief money' },
      { id: 'old_love', text: 'Over an old love, and an old refusal' },
      { id: 'fame', text: 'To end three years of playing in secret' },
    ],
    answer: 'fund',
    proofs: ['dispatch_box', 'piano_drawer', 'torn_envelope'],
  },
  how: {
    question: 'How did the killer seem to be somewhere else?',
    choices: [
      { id: 'false_time', text: 'The shot was fired earlier than anyone thought' },
      { id: 'partner', text: 'Somebody else sat down and played instead' },
      { id: 'record', text: 'The nocturne was a record, and nobody was at the piano' },
      { id: 'false_plate', text: 'The photographs were taken on another night' },
    ],
    answer: 'record',
    proofs: ['cough', 'piano_keys', 'gramophone', 'piano_drawer'],
  },
};

// ---------------------------------------------------------------------------------------------
// confession / arrest / escape are chosen by rules.resolveEnding(). When the result is `escape` and the LAST charge
// named Vera or Iris, play wrong_vera or wrong_iris instead.
export const endings = {
  confession: {
    title: 'The last nocturne',
    beats: [
      { expr: 'calm', text: 'Nobody speaks. Felix looks at the scrap of silk in your palm, and then at his own wrist, as if the two had been introduced.',
        without: { clue: 'torn_silk', text: 'Nobody speaks. Felix looks down at his own wrist, and turns the cuff to the light, as if somebody had just introduced them.' } },
      { speaker: 'felix', expr: 'shaken', text: 'It was me, you know. On the record. Every note of it was me.' },
      { speaker: 'felix', expr: 'shaken', text: 'He opened the window for me himself. He had a paper for me to sign, and he was so kind about it, and the drawer was open.' },
      { speaker: 'felix', expr: 'angry', text: 'He caught hold of my sleeve. Not to stop me. I think he wanted to finish his sentence.' },
      { speaker: 'vera', expr: 'calm', text: 'You sat down there for an hour and let me listen to it.' },
      { speaker: 'felix', expr: 'shaken', text: 'I thought that as long as he was playing, I must be sitting beside him.' },
      { expr: 'calm', text: 'At dawn the police come over the wet sand in single file. Iris gives them the book, open at the page. For the first time since dinner, the only sound is the sea.' }],
  },
  arrest: {
    title: 'A cold morning',
    beats: [
      { expr: 'calm', text: 'Felix hears you out with his head a little to one side, as he might a pupil.' },
      { speaker: 'felix', expr: 'guarded', text: 'Some of that is rather good. I shall say nothing until I have someone here to turn the pages.' },
      { speaker: 'iris', expr: 'angry', text: 'It is all in my list, Felix. I shall read it to them myself.' },
      { expr: 'calm', text: 'They take him across at first light. He walks well, and does not look back, and never says that he did it.' },
      { speaker: 'vera', expr: 'shaken', text: 'He might have told me why. Edmund would have.' }],
  },
  escape: {
    title: 'The morning tide',
    beats: [
      { expr: 'calm', text: 'You have the right name, and nothing that will hold it down. Felix waits until you have quite finished.' },
      { speaker: 'felix', expr: 'calm', text: 'Is that all? I had expected a stronger ending.' },
      { expr: 'calm', text: 'Some time before six a door closes below, quite softly. His prints go out along the causeway, one pair, unhurried, and the tide takes them up behind him.' },
      { expr: 'calm', text: 'In the spring a small hall in Lisbon advertises a pianist. The programme is one nocturne, and he takes his own bow.' }],
  },
  wrong_vera: {
    title: 'The widow',
    beats: [
      { expr: 'calm', text: 'Vera listens to the end, and then asks Iris to fetch her a coat. Not the wrap.' },
      { speaker: 'vera', expr: 'calm', text: 'I called him a coward tonight. I suppose somebody ought to be punished for it.' },
      { speaker: 'felix', expr: 'guarded', text: 'Poor Vera. I shall see that she has a good lawyer. Might I go across ahead of the police?' },
      { expr: 'calm', text: 'He is on the up train before the police have reached the door, or anyone has thought to count the tassels. They let her go in a week, with an apology, to a house with nothing in it.' },
      { expr: 'calm', text: 'She plays the record once. When the cough comes, she lifts the needle, and she never tells you what you missed.' }],
  },
  wrong_iris: {
    title: 'The signature',
    beats: [
      { expr: 'calm', text: 'Iris takes down the charge in shorthand as you speak. At the end she corrects a date.' },
      { speaker: 'iris', expr: 'shaken', text: 'I did sign it. I have been waiting for somebody to be angry with me. I had not thought it would be for this.' },
      { speaker: 'felix', expr: 'calm', text: 'I blame myself. She was always so devoted. Will the tide be out by six?' },
      { expr: 'calm', text: 'The plate clears her within the month. By then Grey Concerts has closed its office, and nobody can say where the pianist has gone.' },
      { expr: 'calm', text: 'She writes to you once, enclosing nine names and the sum that each of them is owed.' }],
  },
};

// The last page of the reveal (rules.revealPages, kind 'truth'). Shown after every ending.
export const truth = [
  { time: 'May', text: 'Felix has Iris sign a blank voucher and takes £800 from the Harbour Relief Fund. The benefit concert is never held.' },
  { time: '9:10', text: 'Edmund’s hand has been useless for three years, and Felix has done his playing. Tonight Edmund has him start a record instead, so that both of them can slip away and talk.' },
  { time: '9:12', text: 'Edmund crosses the hall and locks himself in the study. Felix takes the galoshes from the winter garden, goes along the terrace, and is let in by the window.' },
  { time: '9:14', text: 'Upstairs, Vera hears her own cough come round again, and knows that there is nobody at the piano.' },
  { time: '9:17', text: 'Offered a confession to sign, Felix takes the revolver from the open drawer. Edmund catches his cuff. The shot goes through him, the door and the clock.' },
  { time: '9:20', text: 'Felix throws the gun into the sea, hides the galoshes by the sofa, and sits down beside the music. He says that it was him you heard. In a way it was.' },
];
