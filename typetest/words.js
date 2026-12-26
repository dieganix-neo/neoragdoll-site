// The words the typing test draws from: common, everyday English.
export const WORDS = `the be of and a to in he have it that for they with as not on she at by this we you do but from or which one would
all will there say who make when can more if no man out other so what time up go about than into could state only new year some take come
these know see use get like then first any work now may such give over think most even find day also after way many must look before great
back through long where much should well people down own just because good each those feel seem how high too place little world very still
nation hand old life tell write become here show house both between need mean call under last right move thing general school never same
another begin while number part turn real leave might want point form off child few small since against ask late home large person end
open public follow during present without again hold around possible head word program problem however lead system set order eye plan run
keep face fact group play stand early course change help line city put close case force meet once water upon build hear light unite live
every country bring centre let side try provide continue name certain power pay result question study woman member until far night always
service away report something company week church toward start social room figure nature though young less enough almost read include
nothing yet better big boy cost business value second why clear expect family complete act sense mind experience art next near direct car
law industry important girl god several matter usual rather per often kind among white reason action return foot care simple within love
human along appear doctor believe speak active student month drive concern best door hope example inform body ever least probable
understand reach effect different idea whole control condition field pass fall note special talk particular today measure walk teach low
hour type carry rate remain full street easy although record sit determine level local sure receive thus moment spirit train college
religion perhaps music grow free cause serve age book board recent sound office cut step class true history position above strong friend
necessary add court deal tax support party whether either land material happen education death agree arm mother across quite anything
town past view society manage answer break organise half fire lose money stop actual already effort wait department able political learn
voice air together shall cover common subject draw short wife treat limit road letter colour behind produce send term total university rise
century success minute remember purpose test fight watch situation south ago difference stage father table rest bear entire market
prepare explain offer plant charge ground west picture hard front lie modern dark surface rule regard dance peace observe future wall
farm claim firm operation further pressure property morning amount top outside`.split(/\s+/);

const pick = list => list[Math.floor(Math.random() * list.length)];
const capital = w => w[0].toUpperCase() + w.slice(1);

// Makes words one at a time, never the same one twice in a row, optionally with numbers and punctuation.
export function wordMaker({ punctuation = false, numbers = false } = {}) {
  let last = '', sentenceStart = true;
  return () => {
    let w;
    do w = pick(WORDS); while (w === last);
    last = w;
    if (numbers && Math.random() < 0.12) w = String(Math.floor(Math.random() * 10 ** (1 + Math.floor(Math.random() * 4))));
    if (!punctuation) return w;
    if (sentenceStart) { w = capital(w); sentenceStart = false; }
    const r = Math.random();
    if (r < 0.1) { sentenceStart = true; return w + pick(['.', '.', '.', '?', '!']); }
    if (r < 0.18) return w + ',';
    if (r < 0.2) return `"${w}"`;
    if (r < 0.22) return `(${w})`;
    if (r < 0.235) return w + ':';
    if (r < 0.25) return w + ';';
    if (r < 0.265) return `${w}-${pick(WORDS)}`;
    return w;
  };
}
