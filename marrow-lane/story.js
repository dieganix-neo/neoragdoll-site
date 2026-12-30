// Every word in the game.
export const PAGES = [
  { head: 'Marrow Lane, 9 January 1941', text: 'Three hundred slept on the platforms tonight. They bring blankets and a gramophone. I have asked them to turn the gramophone off at eleven.\n\nMr Harrow says the signal must be at danger from the last train until morning, so that nothing comes through while they are lying there. That is my job now. One lever and one lamp.\n\nA. Pell, signalman' },
  { head: '10 January', text: 'A lad ran the length of platform one after lights out and trod on a woman\'s hand. I told him what I tell everybody.\n\nNo running. No lights. Quiet after eleven.\n\nHe said I looked like a lamp post. The children call me that now. I do not mind it.' },
  { head: '11 January', text: 'Heavy tonight. Dust comes down from the roof every time.\n\nI told them that nobody goes up until the siren sounds the All Clear. One long note that does not rise or fall. The one that goes up and down means stay where you are.\n\nThey trust me to know which is which.' },
  { head: '12 January', text: 'It hit the street above. The escalators are gone and so is the ticket hall. It is very quiet up there.\n\nThe siren was on the roof of the ticket hall.\n\nI have kept the signal at danger. Nobody has sounded the All Clear.' },
  { head: 'No date', text: 'They are asking when they can go up. I said not until the All Clear.\n\nA man tried to walk out along the tunnel with a torch. I brought him back.\n\nI brought all of them back.' },
  { head: 'No date', text: 'They have built a new ticket hall and new stairs. They have put tiles over the doors. People fall asleep on the trains and wake up here, and they run about with lights.\n\nIt is not safe upstairs. Why does nobody listen?\n\nI bring them back to the shelter.' },
  { head: 'No date', text: 'There is a hand siren here in the cabin, for practice. I could sound it myself, but I will not. It would be a lie. I was never told.\n\nSomebody has to tell me.\n\nTurn the handle and keep it steady. One long note. Then I could put the lamp out and go home.' },
];
export const NOTES = {
  memo: { head: 'To all night staff', text: 'Would whoever keeps writing the Lost Property code on the door please stop doing it.\n\nIt is the year on the brass plate down in the deep shelter. If you can\'t remember it, go and look at it.\n\nSupervisor' },
  plaque: { head: 'Brass plate', text: 'IN MEMORY OF THOSE\nWHO SHELTERED HERE\n12 JANUARY 1941\n\nThey were told to wait.' },
  rota: { head: 'Mess room rota', text: 'Mon  Cooper, Adeyemi\nTue  Cooper, Shah\nWed  Shah, Adeyemi\nThu  Pell\nFri  Pell\nSat  Pell\nSun  Pell\n\nUnderneath, in pencil: who is Pell?' },
  rules: { head: 'Shelter rules', text: 'NO RUNNING.\nNO LIGHTS AFTER ELEVEN.\nQUIET, PLEASE.\n\nNobody goes up until the All Clear.' },
  cat: { head: 'Missing', text: 'NEO. White cat with a brown face and blue eyes.\n\nLast seen wearing a cape. Do not chase him, he thinks it is a game.' },
};
export const PHONE = [["phone1", "Don't hang up. You're in Marrow Lane. We closed it in 1941."], ["phone2", "The shutters stay down until morning. Nobody down there lasts until morning."], ["phone3", "There is a staff train at quarter past one. It won't stop at a dark platform. Find three fuses and put the current on."], ["phone4", "The staff key is on the counter. And listen. Don't run, and don't shine a light in his face. He is still on duty."]];
export const CALLS = {
  closed: 'This station is closed. Please make your way to the surface.', running: 'Would the passenger on platform one please stop running.', sleeping: 'Please put out your light. People are sleeping.',
  service: 'There is a good service on all other lines.', power: 'Traction current is on. Keep clear of the rails.', last: 'The train now approaching platform one is the last train. Stand clear of the doors.',
  clear: 'All clear. All clear. Please take all your belongings with you.', shelter: 'It is not safe upstairs. Please return to the shelter.', gap: 'Mind the gap.',
};
export const GOALS = {
  torch: 'Find a light', out: 'Go up the escalators and get out', phone: 'Answer the phone in the ticket office', key: 'Take the staff key',
  fuses: 'Find three fuses', fusebox: 'Put the fuses in the box in the substation', signal: 'Change the signal, at the end of the platform 2 tunnel', train: 'Get back to platform 1. The train is coming', walk: 'Go home. The train is at platform 1',
};
/** A nudge for somebody who is stuck, by goal. */
export const HINTS = {
  torch: 'There is a cleaner\'s trolley on platform 1.', out: 'The passages on the south side of platform 1 lead to the concourse. The escalators are at its east end.', phone: 'The ticket office is upstairs, past the barriers. Follow the ringing.', key: 'It is on the counter, by the phone.',
  fuse1: 'One fuse is in the deep shelter, behind the staff door at the west end of the concourse.', fuse2: 'One fuse is in the driver\'s cab of the dead train on platform 2. The cab key is in the mess room.', fuse3: 'One fuse is in Lost Property, upstairs. The note in the ticket office is about the code.',
  fusebox: 'The substation is in the staff corridor, west of the concourse.', signal: 'Walk through the dead train to the far half of platform 2, climb down and follow the tunnel east. Stay off the live rail.', train: 'Go back the way you came and keep moving.', walk: 'Nobody will stop you now.',
};
export const ENDINGS = {
  shift: { name: 'The last train', text: 'The doors close. He stands on the platform with his lamp at red, and he does not wave.\n\nYou stay awake this time. You watch every station go by.\n\nThe eleventh one has cream tiles and a red stripe.' },
  clear: { name: 'All clear', text: 'One long note. It does not rise and it does not fall.\n\nHe listens to all of it. Then he puts out his lamp, takes off his cap, and somewhere behind him three hundred people begin to fold their blankets.\n\nThe train comes up into daylight at ten to six.' },
};
